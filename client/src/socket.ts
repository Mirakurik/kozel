/**
 * Обёртка над socket.io-client: подключение, авто-rejoin при переподключении,
 * статус соединения и рассылка серверных сообщений обработчикам приложения.
 */
import { io, type Socket } from 'socket.io-client';
import type { ClientState, GameEvent, JoinedPayload } from './state';

export type ConnectionStatus =
  | 'idle'         // ещё не подключались
  | 'connecting'   // первое подключение
  | 'connected'    // соединение установлено
  | 'reconnecting' // потеряли соединение,socket.io переподключается
  | 'disconnected'; // соединение закрыто (отключились или не удалось подключиться)

export interface GameClientHandlers {
  /** Полное клиентское состояние (приходит после каждого изменения). */
  onState: (state: ClientState) => void;
  /** Событие игрового движка (play, trickEnd, dealEnd, ...). */
  onEvent: (event: GameEvent) => void;
  /** Подтверждение входа: наше место, ник и команда. */
  onJoined: (payload: JoinedPayload) => void;
  /** Ошибка сервера («Никнейм уже занят», «Нелегальный ход», ...). */
  onError: (message: string) => void;
  /** Смена статуса соединения (для индикатора в шапке). */
  onStatus: (status: ConnectionStatus) => void;
}

export class GameClient {
  private socket: Socket | null = null;
  private nickname = '';

  constructor(private readonly handlers: GameClientHandlers) {}

  /** Подключиться к серверу и сразу занять место под указанным ником. */
  connect(url: string, nickname: string): void {
    this.disconnect();
    this.nickname = nickname.trim();

    const socket = io(url, {
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      // Handshake-таймаут с запасом: холодный старт Render может занимать 30–60 с.
      timeout: 20_000,
    });
    this.socket = socket;

    socket.on('connect', () => {
      this.handlers.onStatus('connected');
      // Первый вход и авто-rejoin после реконнекта: сервер привязывает место
      // к socket.id, поэтому при каждом новом соединении нужно слать join.
      // Для отключившегося игрока сервер принимает join с тем же ником и
      // возвращает на то же место (rejoin по нику); отказ («никнейм уже
      // занят») приходит только при коллизии с подключённым игроком.
      this.sendJoin();
    });

    socket.on('reconnect_attempt', () => {
      this.handlers.onStatus('reconnecting');
    });

    socket.on('disconnect', () => {
      this.handlers.onStatus('disconnected');
    });

    socket.on('joined', (payload: JoinedPayload) => {
      this.handlers.onJoined(payload);
    });

    socket.on('state', (state: ClientState) => {
      this.handlers.onState(state);
    });

    socket.on('event', (event: GameEvent) => {
      this.handlers.onEvent(event);
    });

    socket.on('error', (payload: { message?: unknown } | null) => {
      const message =
        typeof payload?.message === 'string' ? payload.message : 'Неизвестная ошибка';
      this.handlers.onError(message);
    });

    this.handlers.onStatus('connecting');
  }

  /** Занять место (или переподключиться к нему после реконнекта). */
  private sendJoin(): void {
    if (!this.socket || this.nickname.length === 0) return;
    this.socket.emit('join', { nickname: this.nickname });
  }

  /** Добавить компьютерного бота (только до начала матча). */
  addBot(): void {
    this.socket?.emit('addBot');
  }

  /** Сыграть карту из руки (сервер проверит легальность сам). */
  playCard(cardId: string): void {
    this.socket?.emit('playCard', { cardId });
  }

  /** Начать следующую раздачу (только в фазе dealEnd). */
  nextDeal(): void {
    this.socket?.emit('nextDeal');
  }

  /** Начать новый матч (только в фазе gameOver). */
  restart(): void {
    this.socket?.emit('restart');
  }

  /** Отключиться и снять все обработчики. */
  disconnect(): void {
    const socket = this.socket;
    this.socket = null;
    if (socket) {
      socket.removeAllListeners();
      socket.disconnect();
    }
  }
}
