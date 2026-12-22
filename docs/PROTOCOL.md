# Socket.IO Protocol — Козел (Kozel)

## Session Flow

1. **Client connects** → opens Waiting screen.
2. **`join { nickname }`** — client sends `{ type: 'join', nickname }`.
   - Server assigns seat 0..3 (first-come, first-served).
   - Responds with `{ type: 'joined', seat, nickname }`.
   - Broadcasts `playerJoined` event to all clients.
   - If 4 players seated → auto-start: phase → 'playing', deal starts.
   - **Rejoin by nickname**: if a *disconnected, non-bot* player with the same
     nickname occupies a seat, the server does NOT reject the join — it returns
     the player to the same seat (`connected: true`, new socket.id) and emits
     `joined` again. The stale socket (if any) for that seat is disconnected.
     Any other nickname collision is still rejected with `error`.
3. **`playCard { cardId }`** — client sends card played by current player.
   - Server validates legality (isLegalPlay, forced ♦A on first trick of match).
     Legality is based on the **led card itself**: if the led card is a trump
     (any of the 12), followers must play a trump when they hold one; otherwise
     they must follow the led suit with non-trump cards of that suit.
   - On success: emits `play` to all (seat, card, trickSize), updates state, checks queen catch, resolves trick if 4 cards, emits `trickEnd`.
   - On failure: emits `error { message: 'Нелегальный ход' }` to the offending client.
4. **`nextDeal`** — client requests next deal (phase is 'dealEnd').
   - Server: dealerSeat = (dealerSeat + 1) % 4, isFirstDeal = false, starts new deal.
5. **`restart`** — client restarts the match.
   - Server resets penalties to [0,0], dealer rotates, new match begins.
6. **`addBot`** — client adds a computer player (phase must be 'waiting').
   - Server seats a bot («Бот N», N — first free number not colliding with existing nicknames) with `isBot: true`.
   - Responds with `playerJoined`; when all 4 seats are filled the match auto-starts.
   - Bot behavior: plays a random legal card after 700 ms + up to 800 ms jitter.
7. **Auto-play on disconnect** — if it's a disconnected player's turn (seat stays occupied, `connected: false`),
   the server plays a random legal card for them after 30 seconds. The timer is re-scheduled on every `sync()`,
   so reconnects and state changes reset the countdown.
8. **Connection keep-alive** — server `pingInterval: 30s`, `pingTimeout: 60s` (defaults 25s/20s drop
   throttled background tabs); client handshake `timeout: 20s` (Render cold start).
9. **Idle kick (30 min)** — a socket that sends no events for 30 minutes is disconnected (sweep every
   60 s, counter `diag.idleKicks`). Safe: the player keeps their seat during a match (auto-play covers
   their turn) and can return at any time via **rejoin by nickname** (step 2).

## Server → Client Events

| Event | Payload | Description |
|-------|---------|-------------|
| `joined` | `{ seat: number, nickname: string }` | Acknowledgment after join. |
| `state` | `{ phase: 'waiting'|'playing'|'dealEnd'|'gameOver', deal: ClientDeal|null, lastResult: DealResult|null, penalties: [number, number], players: PlayerState[] }` | Full state sent to each client. `deal` — per-socket view: own hand only (`hand`), чужие руки скрыты (`handCounts`). |
| `event` | `{ type: string, ... }` | Broadcast events: playerJoined, playerLeft, play, trickEnd, catch, dealEnd, gameOver, redeal, scoreReset. |
| `error` | `{ message: string }` | Sent to specific client on illegal action or invalid state transition. |

## Key Payload Types

- **Card**: `{ id: string, suit: Suit, rank: Rank }` — e.g. `6c`, `Qd`.
- **DealState**: `{ dealNumber, dealerSeat, hands: Card[][], currentTrick: {card, player}[], ledSuit: Suit|null, turnSeat: number, teamPoints: [number, number], tricksTaken: [number, number], firstDeal: boolean, catchInfo: null|{catcherSeat, queenSeat} }`.
  - `ledSuit` — informational (suit of the led card, used for trick resolution);
    play legality is computed from the led **card** (`currentTrick[0].card`).
- **ClientDeal** — wire-формат `state.deal` (собирается в `Room.buildClientDeal`,
  отличается для каждого сокета): `{ dealNumber, dealerSeat, hand: Card[]|null, handCounts: [number, number, number, number], currentTrick: {card, player}[], ledSuit: Suit|null, turnSeat: number, teamPoints: [number, number], tricksTaken: [number, number], firstDeal: boolean }`.
  - Чужие руки никогда не отправляются — только количество карт (`handCounts`);
    своя рука — в `hand` (null, если игрок не сидит / наблюдатель).
  - `firstDeal` — это ПЕРВАЯ раздача матча? Клиент по этому полю эмулирует
    принудительную ♦A в первой взятке (подсветка легальных ходов,
    `client/src/rules.ts`); сервер остаётся авторитетом и отклоняет нелегальный
    ход, поэтому расхождение эмуляции безопасно.
- **DealResult**: `{ teamPoints: [number, number], winner: 0|1|null, penalty: 0|2|4, catchTriggered: boolean }`.
- **PlayerState**: `{ seat: number, nickname: string, team: 0|1, connected: boolean, isBot: boolean }`.

## Session Example

```
Client A: join { nickname: 'Аня' }
→ Server: joined { seat: 0, nickname: 'Аня' }
→ Broadcast: playerJoined { seat: 0, nickname: 'Аня' }
Client B: join { nickname: 'Борис' }
→ ... seat: 1
Client C: join { nickname: 'Вика' }
→ ... seat: 2
Client D: join { nickname: 'Глеб' }
→ ... seat: 3
→ Auto-start: phase → 'playing', deal starts.
→ Server sends 'state' to all 4 clients with hands, turnSeat, etc.
Client D (turnSeat 3): playCard { cardId: '6c' }
→ Server validates, emits 'play' to all, updates trick.
→ Other players play their cards.
→ After 4th card: resolveTrick → emit 'trickEnd' with winner, points, cards.
→ Lead continues until 6 tricks played.
→ After 6th trick: finishDeal → emit 'dealEnd' with result, penalties.
→ If gameOver: emit 'gameOver' with goatTeam.
→ Connection drops (phone sleeps) → socket.io auto-reconnects → client re-sends
  join { nickname: 'Аня' } → server: rejoin by nickname → same seat, connected: true.
→ If a socket is silent for 30 min → server disconnects it (idle kick); the player
  can rejoin at any time with the same nickname.
```