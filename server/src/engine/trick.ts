import { type Card, type Suit } from './cards.js';
import { isTrump } from './trumps.js';

/** Ход одной карты в текущей взятке. */
export interface TrickPlay {
  seat: number;
  card: Card;
}

/** Карты масти в руке, которые НЕ являются козырями (обычные масти). */
function normalSuitCards(hand: Card[], suit: Suit): Card[] {
  return hand.filter((c) => c.suit === suit && !isTrump(c));
}

/**
 * Проверка легальности хода.
 *
 * Правила отыгрыша:
 * - Ведущая карта — любая (кроме случая первого розыгрыша матча: ♦A, см. game.ts).
 * - Ведут КОЗЫРЬ (любой из 12 постоянных козырей, в том числе Q/J ♠♥♦) —
 *   обязаны ходить козырем, если он есть в руке (даже если это единственный
 *   6♣ или Q♠). Обязанность определяется самой ведущей КАРТОЙ, а не её мастью:
 *   ход J♦ обязывает отвечать козырем так же, как ход 6♣.
 * - Ведут НЕ-козырь ♠♥♦ (ранги 6/10/K/A) — обязаны отыгаться этой мастью,
 *   если есть обычные карты этой масти (Q/J этой масти — козыри, «отыграться»
 *   ими нельзя).
 * - При отвале (mustTrumpWhenVoid = false) можно ходить любой картой,
 *   козырять не обязательно.
 *
 * @param hand рука игрока
 * @param card сыгрываемая карта (должна быть в руке)
 * @param ledCard ведущая карта взятки (null — игрок ведёт взятку)
 * @param mustTrumpWhenVoid обязательство козырять при отвале
 * @param forcedCardId если задан — обязан сыграть именно эту карту
 */
export function isLegalPlay(
  hand: Card[],
  card: Card,
  ledCard: Card | null,
  mustTrumpWhenVoid: boolean,
  forcedCardId?: string | null,
): boolean {
  if (!hand.some((c) => c.id === card.id)) return false;

  // Принудительная карта (первый розыгрыш матча: ♦A).
  if (forcedCardId) return card.id === forcedCardId;

  // Ведущая карта — любая.
  if (ledCard === null) return true;

  const trumpsInHand = hand.filter(isTrump);

  if (isTrump(ledCard)) {
    // Ведут козырь — обязаны отыгаться козырем, если есть.
    if (trumpsInHand.length > 0) return isTrump(card);
    return true;
  }

  // Ведут не-козырь — отыгрываемся обычными картами этой масти, если есть.
  const suitCards = normalSuitCards(hand, ledCard.suit);
  if (suitCards.length > 0) {
    return card.suit === ledCard.suit && !isTrump(card);
  }

  // Отвал: при mustTrumpWhenVoid — только козырь, иначе любая карта.
  if (mustTrumpWhenVoid && trumpsInHand.length > 0) {
    return isTrump(card);
  }
  return true;
}