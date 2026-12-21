import type { Server, Socket } from 'socket.io';
import { Game } from './engine/game.js';
import type { Phase, PlayerState, DealState } from './engine/state.js';
import type { DealResult } from './engine/scoring.js';
import type { Card, Suit } from './engine/cards.js';
import { diag, recordError } from './diag.js';

// ---------------------------------------------------------- константы ботов ---

/** Пауза хода бота: минимальная задержка + случайная добавка (мс). */
const BOT_TURN_DELAY_BASE_MS = 700;
const BOT_TURN_DELAY_JITTER_MS = 800;

/**
 * Сколько ждём ход отключившегося игрока, прежде чем сыграть за него
 * случайную легальную карту (иначе партия зависала бы навсегда).
 */
const OFFLINE_TURN_DELAY_MS = 30_000;

// ------------------------------------------------------- клиентские типы ---

/** Игрок в состоянии, которое видит клиент (руки не раскрываются). */
export interface ClientPlayer {
  seat: number;
  nickname: string;
  team: 0 | 1;
  connected: boolean;
  /** Компьютерный соперник (клиент показывает 🤖). */
  isBot: boolean;
}

/**
 * Раздача в клиентском представлении.
 *
 * ВАЖНО: чужие руки НИКОГДА не отправляются целиком — только количество карт.
 * Полные карты есть лишь в поле `hand`, и оно заполняется только для своего места.
 */
export interface ClientDeal {
  dealNumber: number;
  dealerSeat: number;
  /** Своя рука; null — если игрок не сидит (наблюдатель). */
  hand: Card[] | null;
  /** Количество карт на руках у каждого места (индекс = seat). */
  handCounts: [number, number, number, number];
  /** Карты, сыгранные в текущей взятке (в порядке хода). */
  currentTrick: { card: Card; player: number }[];
  /** Масть ведущей карты текущей взятки. */
  ledSuit: Suit | null;
  /** Место игрока, который должен пойти сейчас. */
  turnSeat: number;
  /** Очки, взятые каждой командой в этой раздаче. */
  teamPoints: [number, number];
  /** Сколько трюков взяла каждая команда. */
  tricksTaken: [number, number];
}

/** Полное состояние для одного клиента (отличается только полем `hand`). */
export interface ClientState {
  phase: Phase;
  /** 4 места; null — место свободно. */
  players: (ClientPlayer | null)[];
  /** Штрафные очки команд [т0, т1]. */
  penalties: [number, number];
  /** Команда-«козёл» (заполняется после gameOver). */
  goatTeam: 0 | 1 | null;
  /** Итог последней завершившейся раздачи. */
  lastResult: DealResult | null;
  /** Текущая раздача; null — до первой раздачи. */
  deal: ClientDeal | null;
}

// ------------------------------------------------------------------- room ---

/**
 * Обёртка над одним экземпляром Game (одна комната, in-memory).
 *
 * Отвечает за: приём событий от сокетов, валидацию входа, построение
 * клиентского состояния (скрытие чужих рук), рассылку 'state' и событий
 * движка 'event', перезапуск матча, а также за компьютерных ботов
 * ('addBot') и авто-ход за отключившегося игрока (scheduleTurn/autoPlay).
 */
export class Room {
  private game = new Game();
  private readonly io: Server;
  /** socket.id -> место игрока за этим соединением. */
  private readonly seatBySocket = new Map<string, number>();
  /**
   * Таймер отложенного хода: бот играет через небольшую паузу (имитация
   * раздумья), отключившийся игрок — через OFFLINE_TURN_DELAY_MS.
   */
  private turnTimer: NodeJS.Timeout | null = null;

  constructor(io: Server) {
    this.io = io;
  }

  /** Привязать обработчики соединения к комнате. */
  handleConnection(socket: Socket): void {
    socket.on('join', (payload: unknown) =>
      this.guarded('join', () => this.onJoin(socket, payload)),
    );
    socket.on('addBot', () => this.guarded('addBot', () => this.onAddBot(socket)));
    socket.on('playCard', (payload: unknown) =>
      this.guarded('playCard', () => this.onPlayCard(socket, payload)),
    );
    socket.on('nextDeal', () => this.guarded('nextDeal', () => this.onNextDeal(socket)));
    socket.on('restart', () => this.guarded('restart', () => this.onRestart(socket)));
    socket.on('disconnect', () =>
      this.guarded('disconnect', () => this.onDisconnect(socket)),
    );
  }

  /**
   * Обёртка обработчика события (прода-диагностика, см. diag.ts): счётчик
   * вызовов + перехват исключений. Без обёртки исключение внутри
   * process.nextTick роняло бы процесс без следа в логах.
   */
  private guarded(name: string, fn: () => void): void {
    diag.events++;
    if (name === 'join') diag.joins++;
    try {
      fn();
    } catch (e) {
      recordError(diag.handlerErrors, e);
    }
  }

  // ------------------------------------------------------------ обработчики ---

  private onJoin(socket: Socket, payload: unknown): void {
    // Если соединение уже заиграло за место — повторный join игнорируем.
    if (this.seatBySocket.has(socket.id)) return;

    const raw = (payload as { nickname?: unknown } | null | undefined)?.nickname;
    if (typeof raw !== 'string') {
      this.fail(socket, 'Ожидается объект вида { nickname: string }');
      return;
    }
    const nickname = raw.trim();
    if (nickname.length < 1 || nickname.length > 20) {
      this.fail(socket, 'Никнейм должен быть от 1 до 20 символов');
      return;
    }

    // MVP-решение по дублям: ник уникален в рамках комнаты; при совпадении
    // с уже сидящим игроком (в т.ч. отключившимся — его место пока занято)
    // вход отклоняем. Переподключение по nik-у не реализуем.
    if (this.game.players.some((p) => p !== null && p.nickname === nickname)) {
      this.fail(socket, `Никнейм «${nickname}» уже занят`);
      return;
    }

    const seat = this.game.join(nickname);
    if (seat === null) {
      this.fail(socket, 'Все места заняты');
      return;
    }

    this.seatBySocket.set(socket.id, seat);
    const player = this.game.players[seat];
    socket.emit('joined', {
      seat,
      nickname: player?.nickname ?? nickname,
      team: player?.team ?? this.game.teamOf(seat),
    });
    this.sync();
  }

  /**
   * Добавить компьютерного бота на первое свободное место.
   * Доступно только до начала матча (фаза 'waiting'): после автоматического
   * старта при 4 игроках боты не добавляются.
   */
  private onAddBot(socket: Socket): void {
    const seat = this.seatBySocket.get(socket.id);
    if (seat === undefined) {
      this.fail(socket, 'Сначала займите место событием join');
      return;
    }
    if (this.game.state.phase !== 'waiting') {
      this.fail(socket, 'Ботов можно добавить только до начала матча');
      return;
    }
    if (!this.game.players.some((p) => p === null)) {
      this.fail(socket, 'Все места заняты');
      return;
    }
    const nickname = this.nextBotNickname();
    const botSeat = this.game.join(nickname, { isBot: true });
    if (botSeat === null) {
      this.fail(socket, 'Не удалось добавить бота');
      return;
    }
    // Если этим join занялось последнее место — матч стартовал автоматически,
    // scheduleTurn (внутри sync) сам назначит первый ход, если он у бота.
    this.sync();
  }

  /** Свободное имя для бота: «Бот 1»…«Бот 4» без коллизий с занятыми никами. */
  private nextBotNickname(): string {
    const taken = new Set(
      this.game.players.filter((p) => p !== null).map((p) => p.nickname),
    );
    for (let i = 1; i <= 4; i++) {
      const name = `Бот ${i}`;
      if (!taken.has(name)) return name;
    }
    // Практически недостижимо: ботом может занять место максимум 3 игрока.
    return `Бот ${Date.now() % 1000}`;
  }

  private onPlayCard(socket: Socket, payload: unknown): void {
    // Место берём из соединения, а не из payload — клиент не может сыграть
    // за другого игрока.
    const seat = this.seatBySocket.get(socket.id);
    if (seat === undefined) {
      this.fail(socket, 'Сначала займите место событием join');
      return;
    }
    const cardId = (payload as { cardId?: unknown } | null | undefined)?.cardId;
    if (typeof cardId !== 'string') {
      this.fail(socket, 'Ожидается объект вида { cardId: string }');
      return;
    }
    if (!this.game.playCard(seat, cardId)) {
      this.fail(socket, 'Нелегальный ход');
      return;
    }
    this.sync();
  }

  private onNextDeal(socket: Socket): void {
    const seat = this.seatBySocket.get(socket.id);
    if (seat === undefined) {
      this.fail(socket, 'Сначала займите место событием join');
      return;
    }
    // Следующую раздачу может начать любой сидящий игрок, но только в фазе dealEnd.
    if (this.game.state.phase !== 'dealEnd') {
      this.fail(socket, 'Следующая раздача доступна только после итогов раздачи');
      return;
    }
    if (!this.game.nextDeal()) {
      this.fail(socket, 'Следующая раздача недоступна');
      return;
    }
    this.sync();
  }

  private onRestart(socket: Socket): void {
    if (this.game.state.phase !== 'gameOver') {
      this.fail(socket, 'Перезапуск доступен только после окончания игры');
      return;
    }
    this.restartMatch();
    this.sync();
  }

  private onDisconnect(socket: Socket): void {
    const seat = this.seatBySocket.get(socket.id);
    if (seat === undefined) return;
    this.seatBySocket.delete(socket.id);
    // leave() помечает connected=false и освобождает место только если игра
    // ещё не началась (waiting). Во время матча место остаётся за игроком;
    // если очередь дойдёт до него — scheduleTurn сыграет за него авто-ходом
    // через OFFLINE_TURN_DELAY_MS (партия не зависает).
    this.game.leave(seat);
    this.sync();
  }

  // ------------------------------------------------------------- вспомогательное ---

  /** Сообщить соединению об ошибке входа/хода. */
  private fail(socket: Socket, message: string): void {
    socket.emit('error', { message });
  }

  /**
   * Рассылка после каждого изменения состояния:
   * 1. события движка — всем соединениям как 'event';
   * 2. клиентское состояние — каждому соединению индивидуально ('state'),
   *    с рукой только своего места (наблюдатели получают hand=null).
   */
  private sync(): void {
    for (const event of this.game.drainEvents()) {
      this.io.emit('event', event);
    }
    for (const [id, socket] of this.io.sockets.sockets) {
      socket.emit('state', this.buildClientState(this.seatBySocket.get(id) ?? null));
    }
    this.scheduleTurn();
  }

  /**
   * Отложенный ход: если сейчас ход бота — играем через паузу (имитация
   * раздумья); если ход отключившегося игрока — играем за него через
   * OFFLINE_TURN_DELAY_MS, чтобы партия не зависала. Ход онлайн-игрока
   * не трогает. Вызывается после каждого изменения состояния.
   */
  private scheduleTurn(): void {
    this.clearTurnTimer();
    const deal = this.game.state.deal;
    if (!deal || this.game.state.phase !== 'playing') return;

    const seat = deal.turnSeat;
    const player = this.game.players[seat];
    if (!player) return;

    let delayMs: number;
    if (player.isBot) {
      delayMs =
        BOT_TURN_DELAY_BASE_MS +
        Math.floor(Math.random() * BOT_TURN_DELAY_JITTER_MS);
    } else if (!player.connected) {
      delayMs = OFFLINE_TURN_DELAY_MS;
    } else {
      return; // онлайн-игрок — ждём его хода
    }

    this.turnTimer = setTimeout(() => {
      this.turnTimer = null;
      this.autoPlay(seat);
    }, delayMs);
  }

  /** Сыграть за место случайную легальную карту (бот или авто-ход). */
  private autoPlay(seat: number): void {
    const cards = this.game.legalCards(seat);
    if (cards.length === 0) {
      // Невозможно: у игрока всегда есть хотя бы одна легальная карта.
      console.error(`autoPlay: нет легальных карт у места ${seat}`);
      return;
    }
    const card = cards[Math.floor(Math.random() * cards.length)]!;
    if (!this.game.playCard(seat, card.id)) {
      console.error(`autoPlay: легальная карта ${card.id} отклонена движком`);
      return;
    }
    this.sync(); // рассылка + следующий ход (цепочка для ботов)
  }

  private clearTurnTimer(): void {
    if (this.turnTimer !== null) {
      clearTimeout(this.turnTimer);
      this.turnTimer = null;
    }
  }

  /** Состояние комнаты для клиента; seat=null — наблюдатель. */
  private buildClientState(seat: number | null): ClientState {
    const state = this.game.state;
    return {
      phase: state.phase,
      players: this.game.players.map((p) =>
        p === null
          ? null
          : {
              seat: p.seat,
              nickname: p.nickname,
              team: p.team,
              connected: p.connected,
              isBot: p.isBot,
            },
      ),
      penalties: state.penalties,
      goatTeam: state.goatTeam,
      lastResult: state.lastResult,
      deal: state.deal === null ? null : this.buildClientDeal(state.deal, seat),
    };
  }

  /** Раздача без чужих рук: только количество карт на месте. */
  private buildClientDeal(deal: DealState, seat: number | null): ClientDeal {
    return {
      dealNumber: deal.dealNumber,
      dealerSeat: deal.dealerSeat,
      hand: seat === null ? null : (deal.hands[seat] ?? null),
      handCounts: deal.hands.map((h) => h.length) as [number, number, number, number],
      currentTrick: deal.currentTrick,
      ledSuit: deal.ledSuit,
      turnSeat: deal.turnSeat,
      teamPoints: deal.teamPoints,
      tricksTaken: deal.tricksTaken,
    };
  }

  /**
   * Перезапуск матча: движок не имеет метода reset, поэтому создаём новый
   * Game и зановосажаем тех же игроков (join в порядке мест 0..3 возвращает
   * им те же места; при 4 игроках новый матч стартует автоматически).
   */
  private restartMatch(): void {
    const previous = this.game.players;
    this.game = new Game();
    for (const p of previous) {
      if (p !== null) this.game.join(p.nickname, { isBot: p.isBot });
    }
  }
}
