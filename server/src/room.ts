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

/**
 * Сокет, молчащий дольше этого времени, отключается (idle-кик):
 * требование игрока — «не выкидывать за долгое ожидание, но через
 * 30 минут — можно». Безопасно благодаря rejoin по нику: место во время
 * матча сохраняется, авто-ход прикроет очередь, а игрок вернётся в любой
 * момент, прислав join с тем же ником.
 */
const IDLE_KICK_MS = 30 * 60_000;

/** Период проверки молчащих сокетов (мс). */
const IDLE_SWEEP_INTERVAL_MS = 60_000;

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
  /**
   * Это ПЕРВАЯ раздача матча? Клиент по этому полю эмулирует принудительную
   * ♦A в первой взятке (подсветка легальных ходов) — см. client/src/rules.ts.
   */
  firstDeal: boolean;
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
   * Место -> socket.id активного соединения этого места. Нужно для rejoin:
   * если у места всё ещё числится «живой», но засохший сокет (телефон уснул,
   * TCP не закрылся), при rejoine по нику мы его отключаем.
   */
  private readonly socketIdBySeat = new Map<number, string>();
  /** socket.id -> время последнего полученного от него события (мс). */
  private readonly lastSeenBySocket = new Map<string, number>();
  /**
   * Таймер отложенного хода: бот играет через небольшую паузу (имитация
   * раздумья), отключившийся игрок — через OFFLINE_TURN_DELAY_MS.
   */
  private turnTimer: NodeJS.Timeout | null = null;
  /** Таймер периодической проверки молчащих сокетов (idle-кик). */
  private idleSweepTimer: NodeJS.Timeout | null = null;

  constructor(io: Server) {
    this.io = io;
    this.idleSweepTimer = setInterval(() => this.sweepIdle(), IDLE_SWEEP_INTERVAL_MS);
    // Не удерживать процесс при остановке.
    this.idleSweepTimer.unref();
  }

  /**
   * Административная очистка комнаты (POST /admin/clear-room, см. index.ts):
   * сброс в фазу 'waiting', удаление всех ботов и дисконнект-игроков
   * («призраков», занимающих места после обрыва связи). Подключённые
   * живые игроки НЕ удаляются — они пересаживаются заново (в порядке мест
   * 0..3) и остаются за своими сокетами (привязки seatBySocket /
   * socketIdBySeat пересобираются). Отложенный ход отменяется.
   *
   * Детерминированно и идемпотентно: повторный вызов на чистой комнате
   * ничего не меняет. Если после очистки за местами остались все 4 живых
   * игрока — движок автоматически начнёт новый матч (его инвариант:
   * полная комната в 'waiting' → раздача).
   *
   * @returns { removed, kept } — сколько мест очищено и сколько живых
   *   игроков осталось.
   */
  clearRoom(): { removed: number; kept: number } {
    const old = this.game;

    // Кто остаётся: живые не-боты. Боты и призраки (connected=false) — удаляются.
    const kept: { nickname: string; oldSeat: number }[] = [];
    let removed = 0;
    for (const p of old.players) {
      if (p === null) continue;
      if (p.isBot || !p.connected) removed++;
      else kept.push({ nickname: p.nickname, oldSeat: p.seat });
    }

    // Сброс: новый Game, живые игроки пересаживаются через join (он же
    // рассылает playerJoined и при 4 игроках стартует матч).
    this.clearTurnTimer();
    this.game = new Game();
    const seatRemap = new Map<number, number>();
    for (const k of kept) {
      const newSeat = this.game.join(k.nickname);
      if (newSeat !== null) seatRemap.set(k.oldSeat, newSeat);
    }

    // Пересборка привязок сокетов: старые seat'ы больше недействительны.
    // Оставляем только «активные» привязки мест (для rejoin) — устаревшие
    // записи disconnect-обработчик и так уже удалил.
    const seatBySocket = new Map<string, number>();
    const socketIdBySeat = new Map<number, string>();
    for (const [socketId, oldSeat] of this.seatBySocket) {
      const newSeat = seatRemap.get(oldSeat);
      if (newSeat === undefined) continue;
      if (this.socketIdBySeat.get(oldSeat) !== socketId) continue;
      seatBySocket.set(socketId, newSeat);
      socketIdBySeat.set(newSeat, socketId);
    }
    this.seatBySocket.clear();
    for (const [k, v] of seatBySocket) this.seatBySocket.set(k, v);
    this.socketIdBySeat.clear();
    for (const [k, v] of socketIdBySeat) this.socketIdBySeat.set(k, v);

    diag.clears++;
    this.sync();
    return { removed, kept: kept.length };
  }

  /** Привязать обработчики соединения к комнате. */
  handleConnection(socket: Socket): void {
    this.lastSeenBySocket.set(socket.id, Date.now());
    socket.on('join', (payload: unknown) =>
      this.guarded(socket, 'join', () => this.onJoin(socket, payload)),
    );
    socket.on('addBot', () => this.guarded(socket, 'addBot', () => this.onAddBot(socket)));
    socket.on('playCard', (payload: unknown) =>
      this.guarded(socket, 'playCard', () => this.onPlayCard(socket, payload)),
    );
    socket.on('nextDeal', () => this.guarded(socket, 'nextDeal', () => this.onNextDeal(socket)));
    socket.on('restart', () => this.guarded(socket, 'restart', () => this.onRestart(socket)));
    socket.on('disconnect', () =>
      this.guarded(socket, 'disconnect', () => this.onDisconnect(socket)),
    );
  }

  /**
   * Обёртка обработчика события (прода-диагностика, см. diag.ts): счётчик
   * вызовов + обновление времени последней активности (idle-кик) +
   * перехват исключений. Без обёртки исключение внутри process.nextTick
   * роняло бы процесс без следа в логах.
   */
  private guarded(socket: Socket, name: string, fn: () => void): void {
    this.lastSeenBySocket.set(socket.id, Date.now());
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

    // Rejoin по нику: отключившийся (не бот) игрок возвращается на своё место
    // вместо отказа «никнейм уже занят». Это спасает после обрывов связи
    // (телефон/вкладка уснули, Render уснул): авто-rejoin клиента с тем же
    // ником снова сажает его за тот же стол.
    const existing = this.game.players.find(
      (p): p is PlayerState =>
        p !== null && p.nickname === nickname && !p.isBot && !p.connected,
    );
    if (existing !== undefined) {
      this.rejoin(socket, existing.seat);
      return;
    }

    // MVP-решение по дублям: ник уникален в рамках комнаты; при совпадении
    // с уже сидящим (подключённым) игроком вход отклоняем.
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
    this.socketIdBySeat.set(seat, socket.id);
    const player = this.game.players[seat];
    socket.emit('joined', {
      seat,
      nickname: player?.nickname ?? nickname,
      team: player?.team ?? this.game.teamOf(seat),
    });
    this.sync();
  }

  /**
   * Rejoin по нику: посадить offline-игрока на его место заново.
   * Если за местом всё ещё числится старый сокет (связь пропала без
   * закрытия TCP) — отключаем его; его обработчик disconnect уже не найдёт
   * привязки места и не тронет новое соединение.
   */
  private rejoin(socket: Socket, seat: number): void {
    const staleId = this.socketIdBySeat.get(seat);
    if (staleId !== undefined && staleId !== socket.id) {
      const stale = this.io.sockets.sockets.get(staleId);
      this.seatBySocket.delete(staleId);
      this.lastSeenBySocket.delete(staleId);
      stale?.disconnect(true);
    }

    if (!this.game.reconnect(seat)) {
      this.fail(socket, 'Не удалось вернуться на место');
      return;
    }

    this.seatBySocket.set(socket.id, seat);
    this.socketIdBySeat.set(seat, socket.id);
    diag.rejoins++;
    const player = this.game.players[seat];
    socket.emit('joined', {
      seat,
      nickname: player?.nickname ?? '',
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
    this.lastSeenBySocket.delete(socket.id);
    const seat = this.seatBySocket.get(socket.id);
    if (seat === undefined) return;
    this.seatBySocket.delete(socket.id);
    // Если это соединение было активным для места — снимаем привязку
    // (для rejoin по нику). Устаревшая привязка не трогается: у места уже
    // есть новое соединение.
    if (this.socketIdBySeat.get(seat) === socket.id) {
      this.socketIdBySeat.delete(seat);
    }
    // leave() помечает connected=false и освобождает место только если игра
    // ещё не началась (waiting). Во время матча место остаётся за игроком;
    // если очередь дойдёт до него — scheduleTurn сыграет за него авто-ходом
    // через OFFLINE_TURN_DELAY_MS (партия не зависает). Игрок может вернуться
    // в любой момент: join с тем же ником → rejoin на то же место.
    this.game.leave(seat);
    this.sync();
  }

  /**
   * Idle-кик: отключить сокеты, молчащие дольше IDLE_KICK_MS (30 минут).
   * Вызывается каждые IDLE_SWEEP_INTERVAL_MS. Сокет без единого события
   * (ещё не сделал join) тоже молчит с момента подключения — lastSeen
   * ставится в handleConnection.
   */
  private sweepIdle(): void {
    const now = Date.now();
    for (const [id, socket] of this.io.sockets.sockets) {
      const lastSeen = this.lastSeenBySocket.get(id);
      if (lastSeen === undefined) continue;
      if (now - lastSeen < IDLE_KICK_MS) continue;
      diag.idleKicks++;
      socket.disconnect(true);
    }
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
      firstDeal: deal.firstDeal,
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
