/**
 * Правила «Подкидного дурака» для клиентской подсветки нелегальных карт.
 * Зеркалит серверную логику (server/src/engine/trumps.ts и trick.ts).
 * Финальную валидацию всё равно выполняет сервер — здесь это лишь UX-подсказка.
 */
import type { Card, Suit } from './state';

/**
 * 12 постоянных козырей (козырной масти нет), по убыванию силы:
 * 6♣ > Q♣ > Q♠ > Q♥ > Q♦ > J♣ > J♠ > J♥ > J♦ > A♣ > 10♣ > K♣
 */
export const TRUMP_ORDER: Card['id'][] = [
  '6c', 'Qc', 'Qs', 'Qh', 'Qd',
  'Jc', 'Js', 'Jh', 'Jd',
  'Ac', '10c', 'Kc',
];

/** Карта — козырь? */
export function isTrump(card: Card): boolean {
  return TRUMP_ORDER.includes(card.id);
}

/**
 * Является ли ведущая масть «козырной»?
 * Козырь — трефы: все 6 карт ♣ входят в список козырей.
 * Для ♠♥♦ ведущая масть никогда не козырь: их Q и J — постоянные козыри.
 */
export function ledSuitIsTrump(ledSuit: Suit): boolean {
  return ledSuit === 'clubs';
}

/**
 * Проверка легальности хода (клиентская версия, для подсветки).
 *
 * - Ведущая карта — любая (первый розыгрыш матча: ведущий обязан сыграть ♦A —
 *   клиент эту проверку не эмулирует, сервер отклонит).
 * - Ведут козырь (трефы) — обязаны ходить козырем, если он есть в руке.
 * - Ведут обычную масть (♠♥♦) — обязаны отыгаться этой мастью, если есть
 *   обычные карты этой масти (Q/J этой масти — козыри, «отыграться» ими нельзя).
 * - При отвале (mustTrumpWhenVoid = false) можно ходить любой картой.
 *
 * @param hand рука игрока
 * @param card сыгрываемая карта
 * @param ledSuit масть ведущей карты (null — игрок ведёт взятку)
 */
export function isLegalPlay(
  hand: Card[],
  card: Card,
  ledSuit: Suit | null,
): boolean {
  if (!hand.some((c) => c.id === card.id)) return false;

  // Ведущая карта — любая.
  if (ledSuit === null) return true;

  const trumpsInHand = hand.filter(isTrump);

  if (ledSuitIsTrump(ledSuit)) {
    // Ведут козырь — обязаны отыгаться козырем, если есть.
    if (trumpsInHand.length > 0) return isTrump(card);
    return true;
  }

  // Ведут обычную масть — отыгрываемся обычными картами этой масти, если есть.
  const suitCards = hand.filter((c) => c.suit === ledSuit && !isTrump(c));
  if (suitCards.length > 0) {
    return card.suit === ledSuit && !isTrump(card);
  }

  // Отвал: любая карта (mustTrumpWhenVoid = false).
  return true;
}
