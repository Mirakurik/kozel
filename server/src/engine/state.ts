import { type Card, type Suit } from './cards.js';
import { type DealResult } from './scoring.js';

/** Фаза игры. */
export type Phase =
  | 'waiting'   // ожидание игроков (меньше 4)
  | 'playing'   // идёт розыгрыш раздачи
  | 'dealEnd'   // раздача завершена, показывается результат
  | 'gameOver'; // игра окончена (у команды ≥12 штрафных очков)

/** Причина перебора (передачи карт заново). */
export type RedealReason = 'noQueen' | 'draw6060';

/** Игрок в комнате. */
export interface PlayerState {
  seat: number;      // 0..3
  nickname: string;
  team: 0 | 1;       // 0 и 2 — команда 0; 1 и 3 — команда 1
  connected: boolean;
  /** Компьютерный соперник: ходит автоматически (см. room.ts). */
  isBot: boolean;
}

/** Состояние одной раздачи. */
export interface DealState {
  /** Номер раздачи в матче (1-based). */
  dealNumber: number;
  /** Место (seat) раздачающего. */
  dealerSeat: number;
  /** Руки игроков (индекс = seat), отсортированы. */
  hands: Card[][];
  /** Карты, сыгранные в текущей взятке (в порядке хода). */
  currentTrick: { card: Card; player: number }[];
  /** Масть ведущей карты текущей взятки (null — взятка не начата). */
  ledSuit: Suit | null;
  /** Место игрока, который должен пойти сейчас. */
  turnSeat: number;
  /** Очки, взятые каждой командой в этой раздаче. */
  teamPoints: [number, number];
  /** Число трюков, взятых каждой командой. */
  tricksTaken: [number, number];
  /** Первый розыгрыш матча: ведущий обязан сыграть ♦A. */
  firstDeal: boolean;
  /** Если задан — сработал черпак (раздача прервана). */
  catchInfo: { catcherSeat: number; queenSeat: number } | null;
}

/** Событие игрового движка (для трансляции клиентам и логов). */
export type GameEvent =
  | { type: 'playerJoined'; seat: number; nickname: string }
  | { type: 'playerLeft'; seat: number }
  | { type: 'dealStart'; dealNumber: number; dealerSeat: number; leaderSeat: number; redeal: boolean }
  | { type: 'play'; seat: number; card: Card; trickSize: number }
  | { type: 'trickEnd'; winnerSeat: number; team: 0 | 1; points: number; cards: Card[] }
  | { type: 'catch'; catcherSeat: number; queenSeat: number; penaltyTeam: 0 | 1 }
  | { type: 'dealEnd'; result: DealResult; penalties: [number, number] }
  | { type: 'redeal'; reason: RedealReason }
  | { type: 'scoreReset' }
  | { type: 'gameOver'; goatTeam: 0 | 1; penalties: [number, number] };

/** Полное состояние игры (одна комната, без БД). */
export interface GameState {
  phase: Phase;
  /** Накопленные штрафные очки команд (цель — не допустить ≥12). */
  penalties: [number, number];
  /** Раздача в процессе (null — до первой раздачи / после gameOver). */
  deal: DealState | null;
  /** Номер последней завершившейся раздачи (для UI). */
  lastResult: DealResult | null;
  /** Команда-«козёл» после gameOver. */
  goatTeam: 0 | 1 | null;
}


