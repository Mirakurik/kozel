import { type Card, type Suit } from './cards.js';
import { isTrump } from './trumps.js';

/** Ход одной карты в текущей взятке. */
export interface TrickPlay {
  seat: number;
  card: Card;
}

/**
 * Является ли ведущая масть «козырной»?
 * Козырная масть одна — трефы: все 6 карт ♣ входят в список козырей
 * (6♣, Q♣, J♣, A♣, 10♣, K♣). Для ♠♥♦ ведущая масть никогда не козырь:
 * их Q и J — постоянные козыри других мастей.
 */
export function ledSuitIsTrump(ledSuit: Suit): boolean {
  return ledSuit === 'clubs';
}

/** Карты масти в руке, которые НЕ являются козырями (обычные масти). */
function normalSuitCards(hand: Card[], suit: Suit): Card[] {
  return hand.filter((c) => c.suit === suit && !isTrump(c));
}

/**
 * Проверка легальности хода.
 *
 * Правила отыгрыша:
 * - Ведущая карта — любая (кроме случая первого роздача: ♦A, см. game.ts).
 * - Ведут козырь (трефы) — обязаны ходить козырем, если он есть в руке
 *   (даже если это единственный Q♣ или 6♣).
 * - Ведут обычную масть (♠♥♦) — обязаны отыгаться этой мастью, если есть
 *   обычные карты этой масти (Q/J этой масти — козыри, «отыграться» ими нельзя).
 * - При отвале (mustTrumpWhenVoid = false) можно ходить любой картой,
 *   козырять не обязательно.
 *
 * @param hand рука игрока
 * @param card сыгрываемая карта (должна быть в руке)
 * @param ledSuit масть ведущей карты (null — игрок ведёт взятку)
 * @param mustTrumpWhenVoid обязательство козырять при отвале
 * @param forcedCardId если задан — обязан сыграть именно эту карту
 */
export function isLegalPlay(
  hand: Card[],
  card: Card,
  ledSuit: Suit | null,
  mustTrumpWhenVoid: boolean,
  forcedCardId?: string | null,
): boolean {
  if (!hand.some((c) => c.id === card.id)) return false;

  // Принудительная карта (первый роздач: ♦A).
  if (forcedCardId) return card.id === forcedCardId;

  // Ведущая карта — любая.
  if (ledSuit === null) return true;

  const trumpsInHand = hand.filter(isTrump);

  if (ledSuitIsTrump(ledSuit)) {
    // Ведут козырь — обязаны отыгаться козырем, если есть.
    if (trumpsInHand.length > 0) return isTrump(card);
    return true;
  }

  // Ведут обычную масть — отыгрываемся, если есть обычные карты этой масти.
  const suitCards = normalSuitCards(hand, ledSuit);
  if (suitCards.length > 0) {
    return card.suit === ledSuit && !isTrump(card);
  }

  // Отвал: при mustTrumpWhenVoid — только козырь, иначе любая карта.
  if (mustTrumpWhenVoid && trumpsInHand.length > 0) {
    return isTrump(card);
  }
  return true;
}
