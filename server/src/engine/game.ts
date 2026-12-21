import { CARD_POINTS, type Card } from './cards.js';
import { DEFAULT_CONFIG, type GameConfig } from './config.js';
import { createDeck, shuffle, deal } from './deck.js';
import { checkQueenCatch, CATCHER_CARD } from './catch.js';
import { scoreDeal, type DealResult } from './scoring.js';
import { isLegalPlay } from './trick.js';
import { winnerOfTrick } from './trumps.js';
import type {
  Phase,
  PlayerState,
  DealState,
  GameEvent,
  GameState,
  RedealReason,
} from './state.js';

export type {
  Phase,
  PlayerState,
  DealState,
  GameEvent,
  GameState,
  RedealReason,
};

/** Магазин: 4 места, команды 0+2 vs 1+3. */
const SEAT_TEAMS: (0 | 1)[] = [0, 1, 0, 1];

/** Максимум попыток перебора при отсутствии дам (защита от зацикливания). */
const MAX_REDEAL_ATTEMPTS = 50;

/**
 * Игровой движок одной комнаты (MVP, in-memory).
 *
 * Жизненный цикл:
 * - `join` — игроки занимают места (0..3); когда все 4 на месте — начинается матч;
 * - `playCard` — ход игрока; валидирует, применяет, проверяет черпак,
 *   завершает взятку/раздачу;
 * - `nextDeal` — сервер вызывает после показа итогов раздачи (dealEnd),
 *   чтобы начать следующую раздачу;
 * - при достижении порога штрафов (≥12) игра завершается (gameOver).
 */
export class Game {
  readonly players: (PlayerState | null)[] = [null, null, null, null];
  state: GameState;
  config: GameConfig;

  private nextSeatToAssign = 0;
  private dealCounter = 0;
  private dealerSeat = 0;
  private isFirstDeal = true;

  constructor(config: Partial<GameConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.state = {
      phase: 'waiting',
      penalties: [0, 0],
      deal: null,
      lastResult: null,
      goatTeam: null,
    };
  }

  /** Команда игрока по месту (0+2 — команда 0; 1+3 — команда 1). */
  teamOf(seat: number): 0 | 1 {
    return SEAT_TEAMS[seat]!;
  }

  /** Игроки, заполнившие все 4 места. */
  private allSeatsFilled(): boolean {
    return this.players.every((p) => p !== null);
  }

  /**
   * Игрок (или бот) занимает свободное место.
   * @param opts.isBot — компьютерный соперник (ходит автоматически через Room).
   * @returns seat игрока или null, если мест нет.
   */
  join(nickname: string, opts: { isBot?: boolean } = {}): number | null {
    // Первое свободное место (могут быть пропуски после leave).
    let seat = this.nextSeatToAssign;
    while (seat < 4 && this.players[seat] !== null) seat++;
    if (seat >= 4) return null;
    this.nextSeatToAssign = seat + 1;
    this.players[seat] = {
      seat,
      nickname,
      team: SEAT_TEAMS[seat]!,
      connected: true,
      isBot: opts.isBot ?? false,
    };
    this.emit({ type: 'playerJoined', seat, nickname });

    if (this.allSeatsFilled() && this.state.phase === 'waiting') {
      this.startNewDeal();
    }
    return seat;
  }

  /** Игрок покидает комнату (место освобождается для нового игрока). */
  leave(seat: number): void {
    const p = this.players[seat];
    if (!p) return;
    p.connected = false;
    // MVP: место остаётся за игроком, но помечаем offline.
    // Если игра ещё не началась — освобождаем место.
    if (this.state.phase === 'waiting' && this.state.deal === null) {
      this.players[seat] = null;
      const free = this.players.findIndex((pp) => pp === null);
      if (free !== -1) this.nextSeatToAssign = free;
    }
    this.emit({ type: 'playerLeft', seat });
  }

  /**
   * Переподключить игрока на его место (rejoin по нику в room.ts):
   * offline-игрок снова connected=true, место сохраняется.
   * @returns false, если на месте нет игрока, это бот или он уже connected.
   */
  reconnect(seat: number): boolean {
    const p = this.players[seat];
    if (!p || p.isBot || p.connected) return false;
    p.connected = true;
    return true;
  }

  // ---------------------------------------------------------------- deal ---

  /** Есть ли у команды (seats a и b) хотя бы одна дама любой масти. */
  private teamHasQueen(hands: Card[][], a: number, b: number): boolean {
    return (
      hands[a]!.some((c) => c.rank === 'Q') ||
      hands[b]!.some((c) => c.rank === 'Q')
    );
  }

  /**
   * Раздать карты. Если config.noQueenRedeal и у какой-то команды нет ни одной
   * дамы — перетасовать и раздать заново (до MAX_REDEAL_ATTEMPTS попыток).
   */
  private dealHands(): { hands: Card[][]; redeal: boolean } {
    for (let attempt = 0; attempt < MAX_REDEAL_ATTEMPTS; attempt++) {
      const cards = shuffle(createDeck());
      const hands = deal(cards, 4, this.config.cardsPerPlayer);
      const ok =
        !this.config.noQueenRedeal ||
        (this.teamHasQueen(hands, 0, 2) && this.teamHasQueen(hands, 1, 3));
      if (ok) {
        if (attempt > 0) this.emit({ type: 'redeal', reason: 'noQueen' });
        return { hands, redeal: attempt > 0 };
      }
    }
    // Экстренный случай: 50 попыток не удалось (вероятно, невозможно).
    // Раздаём без проверки, чтобы не зависать.
    this.emit({ type: 'redeal', reason: 'noQueen' });
    const cards = shuffle(createDeck());
    return { hands: deal(cards, 4, this.config.cardsPerPlayer), redeal: true };
  }

  /**
   * Кто ведёт первую взятку:
   * - первый розыгрыш матча — владелец ♦A (ведёт именно ей);
   * - иначе — следующий после раздающего (по часовой стрелке).
   */
  private determineLeader(hands: Card[][], dealer: number, firstDeal: boolean): number {
    if (!firstDeal) return (dealer + 1) % 4;
    for (let seat = 0; seat < 4; seat++) {
      if (hands[seat]!.some((c) => c.id === 'Ad')) return seat;
    }
    // Теоретически невозможно: ♦A всегда в колоде.
    return (dealer + 1) % 4;
  }

  /** Начать новую раздачу: тасовка, раздача, определение ведущего. */
  private startNewDeal(): void {
    this.dealCounter++;
    const { hands, redeal } = this.dealHands();
    const leader = this.determineLeader(hands, this.dealerSeat, this.isFirstDeal);

    this.state.deal = {
      dealNumber: this.dealCounter,
      dealerSeat: this.dealerSeat,
      hands,
      currentTrick: [],
      ledSuit: null,
      turnSeat: leader,
      teamPoints: [0, 0],
      tricksTaken: [0, 0],
      firstDeal: this.isFirstDeal,
      catchInfo: null,
    };
    this.state.phase = 'playing';
    this.state.lastResult = null;

    this.emit({
      type: 'dealStart',
      dealNumber: this.dealCounter,
      dealerSeat: this.dealerSeat,
      leaderSeat: leader,
      redeal,
    });
  }

  /**
   * Завершить раздачу: подсчёт очков, начисление штрафа, проверка gameOver.
   * Вызывается из playCard, когда сыграны все 6 трюков.
   */
  private finishDeal(): void {
    const dealState = this.state.deal!;
    const [t0, t1] = dealState.teamPoints;

    // Черпак: розничка прервана, очки за трюки не начисляются,
    // команда владельца Q♣ получает 4 штрафных очка.
    if (dealState.catchInfo) {
      const { catcherSeat, queenSeat } = dealState.catchInfo;
      const queenTeam = this.teamOf(queenSeat);
      this.state.penalties[queenTeam]! += this.config.penaltyCherkak;
      const result: DealResult = {
        teamPoints: [0, 0],
        winner: null,
        penalty: this.config.penaltyCherkak,
        catchTriggered: true,
      };
      this.state.lastResult = result;
      this.state.phase = 'dealEnd';
      this.emit({ type: 'catch', catcherSeat, queenSeat, penaltyTeam: queenTeam });
      this.emit({
        type: 'dealEnd',
        result,
        penalties: [...this.state.penalties] as [number, number],
      });
      this.checkGameOver(queenTeam);
      return;
    }

    const result = scoreDeal(dealState.teamPoints, this.config);
    this.state.lastResult = result;
    this.state.phase = 'dealEnd';

    // Ничья 60:60 — сброс штрафных очков обеих команд, матч начинается заново.
    if (result.winner === null && this.config.drawResetScores) {
      this.emit({
        type: 'dealEnd',
        result,
        penalties: [...this.state.penalties] as [number, number],
      });
      this.state.penalties = [0, 0];
      this.emit({ type: 'scoreReset' });
      return;
    }

    // Штраф проигравшей команде.
    if (result.winner !== null && result.penalty > 0) {
      const loserTeam: 0 | 1 = result.winner === 0 ? 1 : 0;
      this.state.penalties[loserTeam]! += result.penalty;
      this.emit({
        type: 'dealEnd',
        result,
        penalties: [...this.state.penalties] as [number, number],
      });
      this.checkGameOver(loserTeam);
    }
  }

  /** Проверить условие окончания игры (штраф ≥ loseThreshold). */
  private checkGameOver(candidateTeam: 0 | 1): void {
    if (this.state.penalties[candidateTeam]! >= this.config.loseThreshold) {
      this.state.phase = 'gameOver';
      this.state.goatTeam = candidateTeam;
      this.emit({
        type: 'gameOver',
        goatTeam: candidateTeam,
        penalties: [...this.state.penalties] as [number, number],
      });
    }
  }

  // ----------------------------------------------------------------- play ---

  /**
   * Сыграть карту.
   * @returns true, если ход принят; false — ход нелегален (не ваш ход,
   *          нет такой карты, нарушение отыгрыша и т.п.).
   */
  playCard(seat: number, cardId: string): boolean {
    const dealState = this.state.deal;
    if (!dealState || this.state.phase !== 'playing') return false;
    if (dealState.turnSeat !== seat) return false;

    const hand = dealState.hands[seat]!;
    const card = hand.find((c) => c.id === cardId);
    if (!card) return false;

    // Первый розыгрыш матча: в ПЕРВОЙ взятке ведущий обязан сыграть ♦A.
    const firstTrick =
      dealState.tricksTaken[0] + dealState.tricksTaken[1] === 0;
    const forcedCardId =
      dealState.firstDeal && dealState.currentTrick.length === 0 && firstTrick
        ? 'Ad'
        : null;

    if (
      !isLegalPlay(
        hand,
        card,
        // Ведущая карта взятки (null — игрок ведёт): козырный ответ
        // определяется самой ведущей картой, а не её мастью.
        dealState.currentTrick[0]?.card ?? null,
        this.config.mustTrumpWhenVoid,
        forcedCardId,
      )
    ) {
      return false;
    }

    // Убрать карту из руки и положить на стол.
    dealState.hands[seat] = hand.filter((c) => c.id !== cardId);
    dealState.currentTrick.push({ card, player: seat });
    this.emit({ type: 'play', seat, card, trickSize: dealState.currentTrick.length });

    // Ведущая карта взятки задаёт масть.
    if (dealState.currentTrick.length === 1) {
      dealState.ledSuit = card.suit;
    }

    // Проверка черпака: 6♣ сыграна не ведущей, Q♣ уже на столе от соперника.
    if (card.id === CATCHER_CARD) {
      const queenSeat = checkQueenCatch(
        dealState.currentTrick.slice(0, -1),
        seat,
        SEAT_TEAMS,
      );
      if (queenSeat !== null) {
        dealState.catchInfo = { catcherSeat: seat, queenSeat };
        this.finishDeal();
        return true;
      }
    }

    // Взятка закрыта — подсчитать очки и определить ведущего следующей.
    if (dealState.currentTrick.length === 4) {
      const winnerSeat = this.resolveTrick();
      dealState.currentTrick = [];
      dealState.ledSuit = null;

      // Все 6 трюков сыграны — раздача окончена.
      if (dealState.tricksTaken[0] + dealState.tricksTaken[1] >= this.config.cardsPerPlayer) {
        this.finishDeal();
      } else {
        dealState.turnSeat = winnerSeat;
      }
      return true;
    }

    // Ход переходит по часовой стрелке.
    dealState.turnSeat = (seat + 1) % 4;
    return true;
  }

  /**
   * Легальные карты места в его текущем ходе — для ботов и авто-хода
   * при отключении игрока (room.ts). Логика принудительной ♦A
   * полностью повторяет playCard.
   * @returns пустой массив, если игра не идёт или место не ходит.
   */
  legalCards(seat: number): Card[] {
    const dealState = this.state.deal;
    if (!dealState || this.state.phase !== 'playing') return [];
    if (dealState.turnSeat !== seat) return [];

    const hand = dealState.hands[seat]!;
    // Первый розыгрыш матча: в ПЕРВОЙ взятке ведущий обязан сыграть ♦A.
    const firstTrick = dealState.tricksTaken[0] + dealState.tricksTaken[1] === 0;
    const forcedCardId =
      dealState.firstDeal && dealState.currentTrick.length === 0 && firstTrick
        ? 'Ad'
        : null;

    return hand.filter((card) =>
      isLegalPlay(
        hand,
        card,
        // Ведущая карта взятки (null — игрок ведёт): козырный ответ
        // определяется самой ведущей картой, а не её мастью.
        dealState.currentTrick[0]?.card ?? null,
        this.config.mustTrumpWhenVoid,
        forcedCardId,
      ),
    );
  }

  /**
   * Начать следующую раздачу. Вызывается сервером, когда фаза dealEnd
   * (действие клиента «Следующая раздача»). Раздачающий ходит по кругу.
   */
  nextDeal(): boolean {
    if (this.state.phase !== 'dealEnd') return false;
    this.dealerSeat = (this.dealerSeat + 1) % 4;
    this.isFirstDeal = false;
    this.startNewDeal();
    return true;
  }

  // ------------------------------------------------------------- helpers ---

  /**
   * Разрешить завершённую взятку: определить победителя, начислить его
   * команде очки за карты и засчитать взятку. @returns место победителя.
   */
  private resolveTrick(): number {
    const dealState = this.state.deal!;
    const plays = dealState.currentTrick;
    const ledSuit = dealState.ledSuit!;

    const winnerCardId = winnerOfTrick(plays, ledSuit);
    const winnerPlay = plays.find((p) => p.card.id === winnerCardId)!;
    const winnerSeat = winnerPlay.player;

    const points = plays.reduce((sum, p) => sum + CARD_POINTS[p.card.rank], 0);
    const winnerTeam = this.teamOf(winnerSeat);
    dealState.teamPoints[winnerTeam] += points;
    dealState.tricksTaken[winnerTeam] += 1;

    this.emit({
      type: 'trickEnd',
      winnerSeat,
      team: winnerTeam,
      points,
      cards: plays.map((p) => p.card),
    });
    return winnerSeat;
  }

  // -------------------------------------------------------------- events ---

  private eventLog: GameEvent[] = [];

  private emit(event: GameEvent): void {
    this.eventLog.push(event);
  }

  /** Забрать все накопленные события с прошлого вызова (сервер трансляет их). */
  drainEvents(): GameEvent[] {
    const events = this.eventLog;
    this.eventLog = [];
    return events;
  }
}
