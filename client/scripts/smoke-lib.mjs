/**
 * Общие хелперы headless-смоук-тестов.
 *
 * Зеркалят логику легальности из server/src/engine/trick.ts
 * (mustTrumpWhenVoid = false — см. server/src/engine/config.ts).
 * Сервер — авторитет: при расхождении он отклоняет ход, и смоук
 * ретраит следующими картами (см. playMyTurn в smoke-скриптах).
 */

/** 12 постоянных козырей, см. client/src/rules.ts. */
const TRUMPS = new Set([
  '6c', 'Qc', 'Qs', 'Qh', 'Qd',
  'Jc', 'Js', 'Jh', 'Jd',
  'Ac', '10c', 'Kc',
]);

/** Карта — козырь? */
export function isTrump(card) {
  return TRUMPS.has(card.id);
}

/**
 * Легальные id карт из руки для текущего хода.
 * @param hand рука игрока (массив { id, suit })
 * @param ledSuit масть ведущей карты или null (игрок ведёт взятку)
 * @param forcedCardId принудительная карта (первая взятка матча: ♦A) или null
 * @returns массив id карт
 */
export function legalCardIds(hand, ledSuit, forcedCardId = null) {
  if (forcedCardId) {
    return hand.filter((c) => c.id === forcedCardId).map((c) => c.id);
  }
  if (ledSuit === null) return hand.map((c) => c.id);

  if (ledSuit === 'clubs') {
    // Ведут козырь — отыгрываемся козырем, если он есть.
    const trumps = hand.filter(isTrump);
    return (trumps.length > 0 ? trumps : hand).map((c) => c.id);
  }

  // Ведут обычную масть — отыгрываемся обычными картами, если есть.
  const normal = hand.filter((c) => c.suit === ledSuit && !isTrump(c));
  if (normal.length > 0) return normal.map((c) => c.id);

  // Отвал: mustTrumpWhenVoid = false — любая карта.
  return hand.map((c) => c.id);
}

/**
 * Эвристика принудительной ♦A (зеркалит Game.legalCards:
 * firstDeal && пустая взятка && трюков не сыграно). Поле firstDeal
 * клиенту не шлётся, поэтому выводим из dealNumber — при расхождении
 * сервер ответит «Нелегальный ход», и вызывающий код ретраит.
 */
export function forcedCardIdFor(deal) {
  const firstTrick = deal.tricksTaken[0] + deal.tricksTaken[1] === 0;
  return deal.dealNumber === 1 && deal.currentTrick.length === 0 && firstTrick
    ? 'Ad'
    : null;
}
