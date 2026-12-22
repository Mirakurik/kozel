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
 * @param ledCard ведущая карта взятки ({ id, suit } | null — игрок ведёт взятку)
 * @param forcedCardId принудительная карта (первая взятка матча: ♦A) или null
 * @returns массив id карт
 */
export function legalCardIds(hand, ledCard, forcedCardId = null) {
  if (forcedCardId) {
    return hand.filter((c) => c.id === forcedCardId).map((c) => c.id);
  }
  if (ledCard === null) return hand.map((c) => c.id);

  if (isTrump(ledCard)) {
    // Ведут козырь (любой из 12, в том числе Q/J ♠♥♦) — отыгрываемся
    // козырем, если он есть.
    const trumps = hand.filter(isTrump);
    return (trumps.length > 0 ? trumps : hand).map((c) => c.id);
  }

  // Ведут не-козырь — отыгрываемся обычными картами этой масти, если есть.
  const normal = hand.filter((c) => c.suit === ledCard.suit && !isTrump(c));
  if (normal.length > 0) return normal.map((c) => c.id);

  // Отвал: mustTrumpWhenVoid = false — любая карта.
  return hand.map((c) => c.id);
}

/**
 * Эвристика принудительной ♦A (зеркалит Game.legalCards:
 * firstDeal && пустая взятка && трюков не сыграно). Сервер шлёт поле
 * firstDeal в ClientDeal (server/src/room.ts); для старых серверов —
 * fallback на dealNumber === 1.
 */
export function forcedCardIdFor(deal) {
  const firstTrick = deal.tricksTaken[0] + deal.tricksTaken[1] === 0;
  const isFirstDeal = deal.firstDeal ?? deal.dealNumber === 1;
  return isFirstDeal && deal.currentTrick.length === 0 && firstTrick
    ? 'Ad'
    : null;
}
