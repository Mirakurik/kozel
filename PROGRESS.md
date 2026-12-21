# Progress — Козел (Kozel)

## Current State (as of 2026-12-21)

### Боты и авто-ход ✅ (Этап 1)
- **Движок**: `PlayerState.isBot: boolean`; `Game.join(nickname, { isBot })`; `Game.legalCards(seat): Card[]`
  — список легальных карт для хода (принудительная ♦A в первой взятке матча → фильтрует через `isLegalPlay`).
- **Сервер** (`room.ts`):
  - Событие `addBot` — бот садится только в фазе 'waiting'; никнеймы «Бот 1»…«Бот 4» с проверкой коллизий.
  - Ход бота: случайная легальная карта через `legalCards(seat)`, задержка 700 мс + до 800 мс джиттера
    (`BOT_TURN_DELAY_BASE_MS`), цепочка `scheduleTurn()` → `autoPlay()` → `clearTurnTimer()`.
  - **Авто-ход при отключении**: если ход отключившегося игрока (место занято, `connected: false`) —
    через 30 секунд (`OFFLINE_TURN_DELAY_MS`) сервер ходит за него; таймер пересоздаётся в `sync()`.
  - `restartMatch` сохраняет `isBot` игроков.
- **Клиент**: `ClientPlayer.isBot`; метод `GameClient.addBot()`; кнопка «🤖 Добавить бота» в WaitingScreen
  (при `filled < 4` и `status === 'connected'`); 🤖-маркеры в SeatSlot и OpponentBox.
- **Тесты**: +8 тестов ботов/legalCards в `game.test.ts` — **110/110 vitest passing**; `tsc --noEmit` сервера и клиента — 0 ошибок.

### Headless-смоук-тесты ✅ (2026-12-21)
- `client/scripts/smoke-lib.mjs` — зеркало легальности (TRUMPS, legalCardIds, эвристика принудительной ♦A).
- `client/scripts/smoke-bots.mjs` — 1 человек + 3 бота, полная партия: **УСПЕХ**
  (4 раздачи, 96 ходов = 24×4, штрафы 0:12, команда-козёл 2, 80 секунд, ошибок сервера нет).
- `client/scripts/smoke-offline.mjs` — 2 человека + 2 бота, обрыв соединения A после первой взятки: **УСПЕХ**
  (сервер сыграл за A через 31 секунду, карта Jh, партия не зависла).

### Деплой: Render.com ✅ (2026-12-21)
- **HF Spaces отклонён**: Docker Spaces теперь требуют платную подписку PRO (проверено через API и docs);
  free-тариф — только Static Spaces (статика, без Node-сервера). `server/Dockerfile` оставлен в репозитории для справочности.
- **GitHub**: https://github.com/Mirakurik/kozel (ветка `main`, публичный). Добавлены `.gitignore`, `render.yaml` (Blueprint).
- **Render**: web service `kozel`, free-план, регион Singapore, Node 24.13.0, авто-деплой из `main`.
  Настройки сервиса: build `cd server && npm ci && npm run build`, start `cd server && npm start`.
  Префикс `cd server` обязателен: `package.json` лежит в `server/`, а Root Directory у созданного сервиса не меняется.
- **URL**: https://kozel.onrender.com — health `GET /health` → `{"ok":true}` (HTTP 200).
- **Продакшн-смоук** (smoke-bots против https://kozel.onrender.com) — **ПРОВАЛ (расследуется)**:
  WebSocket-соединение устанавливается (engine.io handshake OK, sid выдаётся), но на `join`
  сервер не отвечает (0 раздач/ходов/ботов за 6 мин). То же при чистом polling и чистом websocket;
  сырой curl-проб: POST `join` принимается (200), затем сессия уничтожается (CLOSE + 400).
  Локально тот же билд (`npm ci && npm run build && node dist/index.js`) полностью работоспособен
  на Node 22.23.1 **и** Node 24.13.0 (проб скачанным бинарником v24.13.0) → проблема в окружении
  Render/прокси, не в коде и не в версии Node.
- **Диагностика прода** (временная мера, `server/src/diag.ts`): счётчики httpRequests/connections/
  events/joins, списки engineErrors/handlerErrors/uncaught и отпечаток последнего /socket.io/-запроса
  отдаются в `GET /health`. По ним будет определено, где обрыв: клиент→сервер, обработчики или ответ.
- Free-план Render: засыпание после 15 мин простоя, холодный старт ~30–60 с (Socket.IO переподключается сам).

### Engine ✅
- `cards.ts` — card type, `makeCard`, `CARD_POINTS` (A=11, 10=10, K=4, Q=3, J=2, 6=0).
- `deck.ts` — createDeck, shuffle, deal (24 cards, 6 per player).
- `trumps.ts` — TRUMP_ORDER (12 permanent trumps: 6♣ > Q♣ > Qs > Qh > Qd > Jc > Js > Jh > Jd > Ac > 10c > Kc), isTrump, trumpStrength, NORMAL_RANK_STRENGTH (A>10>K>6).
- `catch.ts` — checkQueenCatch, CATCHER_CARD='6c'. Queen catch: if Q♣ on table and opponent plays 6♣ → deal ends immediately, 4-point penalty to Q♣ team, trick points discarded.
- `scoring.ts` — scoreDeal(teamPoints, config) → DealResult {teamPoints, winner, penalty, catchTriggered}. ≥61 → loser gets 2 (31–59 pts) or 4 (≤30 pts). 60:60 → reset both penalties.
- `trick.ts` — ledSuitIsTrump, isLegalPlay (follow suit, trump obligatory if void=false, no forced trump when void).
- `game.ts` — Game class: join/leave, playCard (forced ♦A on first trick of match), resolveTrick (winner takes ALL points), finishDeal, nextDeal, dealer rotation, checkGameOver, auto-redeal if team has no Queen.
- `config.ts` — GameConfig: suitPoints=30, deckPoints=120, cardsPerPlayer=6, takeThreshold=61, penaltyPair=2, penaltyCherkak=4, loseThreshold=12, drawResetScores=true.

### Tests ✅
- 7 test files in `server/test/`: cards.test.ts, catch.test.ts, deck.test.ts, game.test.ts, scoring.test.ts, trumps.test.ts, trick.test.ts.
- **110/110 tests passing** (`npx vitest run`, 2026-12-21; +8 тестов ботов/legalCards).
- All 5 former failures in `game.test.ts` were test bugs, engine was correct; fixed:
  - `craftEndgame` helper rewritten: now takes `hands: Card[][]` (per-seat hands, no filler cards), `scores`, `tricksTaken = [0, 0]`; old version passed `Card[][]` where `Card[]` was expected and misused `makeCard('6c')` (wrong signature) producing garbage cards.
  - Follow-suit test: Boris's hand is now `[Kh, 6s]` so Kh is genuinely illegal (he holds a spade).
  - First-deal test: leader seat captured before plays (`deal` is mutated in place — the old assertion compared a value with itself).
  - Scoring tests updated to engine logic (winner takes ALL trick points): in trick As+Kh+Qd+10d the winner is seat 2 (Qd is a permanent trump), 28 points to team 0; «пара» test uses scores [30, 35] → final [58, 35]; tricksTaken seeded [3, 2] so the final trick ends the deal.
- `tsc --noEmit --strict` on test file: 0 errors.
- Language contamination cleaned: Latin «swojego» and Chinese «结束» fragments in test names replaced with proper Russian.

### Server ✅
- `src/index.ts` — Socket.IO entry, CORS `origin: '*'`, port 3000. Health: `{"ok":true}`.
- `src/room.ts` — Room wrapper: handleConnection, sync(), buildClientState/Deal, restartMatch.
- `dist/index.js` — build output verified.
- Production build: `npm run build` → `dist/index.js`, `/health` → `{"ok":true}`.
- Background server startup VERIFIED WORKING (2026-12-21): `node dist/index.js` in `server/` starts fine and responds on `/health`. The previously reported `Shell.NotFoundError` is NOT reproducible — closed.

### Client ✅
- `client/src/App.tsx`, `index.ts`, screens (Login, Waiting, Game), components.
- `client/src/rules.ts` — mirror of engine rules (TRUMP_ORDER, isTrump, ledSuitIsTrump, isLegalPlay). Verified matching with server.
- `npx tsc --noEmit` → 0 errors.
- E2E smoke test PASSED (`/tmp/kozel-smoke/smoke.mjs`): 4 sockets → join → illegal-play negative test → full deal 1 → dealEnd [35:85] → "пара" (2 pts to team 0) → deal 2 with dealer rotation.

### Protocol ✅
- `docs/PROTOCOL.md` — full Socket.IO protocol (all events, payloads, session flow), expanded from server/README.md.
  Обновлено: событие `addBot`, `isBot` в PlayerState, поведение ботов (700 мс + джиттер), авто-ход за отключившимся (30 с).

### Documentation ✅
- `README.md` — game description, architecture, dev/prod launch, links.
- `docs/PROTOCOL.md`, `docs/RULES.md` — protocol and game rules.
- `PROGRESS.md` — this file.
- `TODO.md` — backlog; only optional P2 items remain.

### Todo / Backlog
- [ ] Живой тест с пользователем: 1 человек + 3 бота на устройствах/эмуляторах через https://kozel.onrender.com.
- [ ] Этап 3: коды комнат (один инстанс комнаты = все подключившиеся с URL попадают в одну партию).

## History

- **2026-12-21**: Этап 1 — боты и авто-ход. Движок: `isBot`, `legalCards(seat)`. Сервер: `addBot`, ход ботов
  (700 мс + джиттер), авто-ход за отключившимся (30 с). Клиент: кнопка «Добавить бота», 🤖-маркеры.
  Тесты: 110/110. Headless-смоук: smoke-bots (полная партия с 3 ботами — УСПЕХ), smoke-offline
  (авто-ход через 31 с — УСПЕХ). Обновлены PROTOCOL.md, PROGRESS.md, TODO.md.
- **2026-12-21**: Fixed all 5 failing tests in `server/test/game.test.ts` — craftEndgame rewrite, hand composition (Борис `[Kh, 6s]`), self-referential first-deal assertion, scoring expectations to winner-takes-all logic. Cleaned language contamination in test file. Vitest: **102/102 passing**, 0 TS errors. Verified server startup works (`Shell.NotFoundError` not reproducible). Updated TODO.md / PROGRESS.md.
- **2026-12-21**: Project init — created README.md, PROGRESS.md, TODO.md, docs/ directory. Fixed auto-start test (`gameWithPlayers()`). Restored `craftEndgame` helper in test file.
- **Prior**: Engine modules implemented (cards, deck, trumps, trick, catch, scoring, game, config, state). Server with Socket.IO room. Expo client complete. E2E smoke test passed. 7 test files created.
- **Prior**: 3 tests failing in game.test.ts (craftEndgame missing, auto-start test, scoring expectations). Background server startup error.