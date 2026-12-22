/**
 * Правила «Подкидного дурака» для клиентской подсветки нелегальных карт.
 * Зеркалит серверную логику (server/src/engine/trumps.ts и trick.ts).
 * Финальную валидацию всё равно выполняет сервер — здесь это лишь UX-подсказка.
 */
import type { Card } from './state';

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
 * Проверка легальности хода (клиентская версия, для подсветки).
 *
 * - Ведущая карта — любая (первый розыгрыш матча: ведущий обязан сыграть ♦A —
 *   эмулируется через forcedCardId; сервер — авторитет и в любом случае
 *   отклонит нелегальный ход).
 * - Ведут КОЗЫРЬ (любой из 12 постоянных козырей, в том числе Q/J ♠♥♦) —
 *   обязаны ходить козырем, если он есть в руке. Обязанность определяется
 *   самой ведущей КАРТОЙ, а не её мастью: ход J♦ обязывает отвечать козырем
 *   так же, как ход 6♣.
 * - Ведут НЕ-козырь ♠♥♦ (ранги 6/10/K/A) — обязаны отыгаться этой мастью,
 *   если есть обычные карты этой масти (Q/J этой масти — козыри, «отыграться»
 *   ими нельзя).
 * - При отвале (mustTrumpWhenVoid = false) можно ходить любой картой.
 *
 * @param hand рука игрока
 * @param card сыгрываемая карта
 * @param ledCard ведущая карта взятки (null — игрок ведёт взятку)
 * @param forcedCardId принудительная карта (первая взятка матча: ♦A) или null
 */
export function isLegalPlay(
  hand: Card[],
  card: Card,
  ledCard: Card | null,
  forcedCardId?: string | null,
): boolean {
  if (!hand.some((c) => c.id === card.id)) return false;

  // Принудительная карта (первый розыгрыш матча: ♦A). Зеркалит сервер:
  // если задана, легальна только она (server/src/engine/trick.ts).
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
  const suitCards = hand.filter((c) => c.suit === ledCard.suit && !isTrump(c));
  if (suitCards.length > 0) {
    return card.suit === ledCard.suit && !isTrump(card);
  }

  // Отвал: любая карта (mustTrumpWhenVoid = false).
  return true;
}