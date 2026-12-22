/**
 * Общие типы клиента «Подкидного дурака».
 * Зеркалят протокол сервера (server/src/room.ts, server/src/engine/*).
 */

// ------------------------------------------------------------- карты (движок) ---

export type Suit = 'clubs' | 'spades' | 'hearts' | 'diamonds';

/** Ранги в колоде из 24 карт: 6, 10, J, Q, K, A. */
export type Rank = '6' | '10' | 'J' | 'Q' | 'K' | 'A';

export interface Card {
  /** Уникальный id вида "Qc" (ранг + suit). */
  id: string;
  rank: Rank;
  suit: Suit;
}

/** Символ масти для отображения. */
export const SUIT_SYMBOL: Record<Suit, string> = {
  clubs: '♣',
  spades: '♠',
  hearts: '♥',
  diamonds: '♦',
};

const SUIT_ORDER: Suit[] = ['clubs', 'spades', 'hearts', 'diamonds'];
const RANK_ORDER: Rank[] = ['6', '10', 'J', 'Q', 'K', 'A'];

/** Стабильный порядок сортировки: масти ♣♠♥♦, ранги 6,10,J,Q,K,A. */
export function sortCards(cards: Card[]): Card[] {
  return [...cards].sort((a, b) => {
    const s = SUIT_ORDER.indexOf(a.suit) - SUIT_ORDER.indexOf(b.suit);
    if (s !== 0) return s;
    return RANK_ORDER.indexOf(a.rank) - RANK_ORDER.indexOf(b.rank);
  });
}

// ------------------------------------------------------------- фазы и события ---

export type Phase = 'waiting' | 'playing' | 'dealEnd' | 'gameOver';

/** Причина перебора (передачи карт заново). */
export type RedealReason = 'noQueen' | 'draw6060';

/**
 * Итог одной завершившейся раздачи.
 * Зеркалит server/src/engine/scoring.ts (DealResult).
 */
export interface DealResult {
  /** Очки, набранные каждой командой за раздачу. */
  teamPoints: [number, number];
  /** Победившая команда (0 или 1) или null при ничьей 60:60. */
  winner: 0 | 1 | null;
  /** Штраф проигравшей команде: 0 (ничья), 2 («пара») или 4 («черпак»). */
  penalty: 0 | 2 | 4;
  /** Был ли черпак (6♣ поймал Q♣)? */
  catchTriggered: boolean;
}

/** Событие игрового движка (сервер шлёт их как 'event'). */
export type GameEvent =
  | { type: 'playerJoined'; seat: number; nickname: string }
  | { type: 'playerLeft'; seat: number }
  | {
      type: 'dealStart';
      dealNumber: number;
      dealerSeat: number;
      leaderSeat: number;
      redeal: boolean;
    }
  | { type: 'play'; seat: number; card: Card; trickSize: number }
  | {
      type: 'trickEnd';
      winnerSeat: number;
      team: 0 | 1;
      points: number;
      cards: Card[];
    }
  | {
      type: 'catch';
      catcherSeat: number;
      queenSeat: number;
      penaltyTeam: 0 | 1;
    }
  | { type: 'dealEnd'; result: DealResult; penalties: [number, number] }
  | { type: 'redeal'; reason: RedealReason }
  | { type: 'scoreReset' }
  | { type: 'gameOver'; goatTeam: 0 | 1; penalties: [number, number] };

// ------------------------------------------------------- клиентское состояние ---

/** Игрок в состоянии, которое видит клиент (руки не раскрываются). */
export interface ClientPlayer {
  seat: number;
  nickname: string;
  team: 0 | 1;
  connected: boolean;
  /** Компьютерный соперник (показывается 🤖). */
  isBot: boolean;
}

/**
 * Раздача в клиентском представлении.
 * Чужие руки никогда не отправляются — только количество карт (handCounts).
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
   * Первый розыгрыш матча: в ПЕРВОЙ взятке ведущий обязан сыграть ♦A
   * (зеркало серверного условия в playCard/legalCards).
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

/** Подтверждение входа от сервера. */
export interface JoinedPayload {
  seat: number;
  nickname: string;
  team: 0 | 1;
}
