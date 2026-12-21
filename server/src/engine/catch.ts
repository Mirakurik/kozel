import { type Card } from './cards.js';

/** id карты Q♣ — её «ловят» 6♣. */
export const QUEEN_OF_CLUBS: Card['id'] = 'Qc';
/** id карты 6♣ — «черпак». */
export const CATCHER_CARD: Card['id'] = '6c';

/**
 * Проверка «взятия дамы» (черпака).
 *
 * Срабатывает, когда 6♣ сыграна НЕ ведущей картой и на столе уже лежит Q♣
 * игрока из ПРОТИВОПОЛОЖНОЙ команды (партнёры садятся напротив: 0+2 vs 1+3).
 *
 * НЕ срабатывает, если:
 * - 6♣ и Q♣ в одной команде;
 * - Q♣ ещё не легла на стол в текущей взятке (её должны были сыграть раньше в этой же взятке);
 * - 6♣ сыграна ведущей картой взятки (тогда Q♣ на столе точно нет).
 *
 * @param currentPlays карты, уже лежащие на столе в текущей взятке (до текущего хода).
 * @param catcher игрок, играющий 6♣.
 * @param teams маппинг seat -> team (0 и 2 — team 0; 1 и 3 — team 1).
 * @returns seat игрока, сыгравшего Q♣, если черпак сработал, иначе null.
 */
export function checkQueenCatch(
  currentPlays: { card: Card; player: number }[],
  catcherSeat: number,
  teams: number[],
): number | null {
  // Q♣ должна уже лежать на столе в этой взятке.
  const qc = currentPlays.find((p) => p.card.id === QUEEN_OF_CLUBS);
  if (!qc) return null;

  // 6♣ должен играть игрок из противоположной команды.
  const catcherTeam = teams[catcherSeat];
  const qcTeam = teams[qc.player];
  if (catcherTeam === qcTeam) return null;

  return qc.player;
}
