/**
 * Игровая конфигурация (MVP, упрощения из исходного спека):
 * - `loser_zero_tricks_wipes_scores`: отключено (не реализовано в v1);
 * - `four_queens_redeal`: заменено на автоперебор, если у команды нет ни одной дамы;
 * - `must_trump_when_void`: false — при отвале можно ходить любой картой, козырять не обязательно;
 * - `draw_60_60`: сброс очков обеих команд и новый розыгрыш.
 */
export interface GameConfig {
  /** Очков на масти. */
  suitPoints: 30;
  /** Всего очков в колоде. */
  deckPoints: 120;
  /** Карт на игрока за роздачу. */
  cardsPerPlayer: 6;
  /** Сколько очков нужно набрать команде, чтобы «взять» розничку. */
  takeThreshold: 61;
  /** Штраф opposing-команде, если победившая взяла ≥61, а проигравшая набрала 31–59 («пара»). */
  penaltyPair: 2;
  /** Штраф opposing-команде, если победившая взяла ≥61, а проигравшая набрала ≤30 («черпак»). */
  penaltyCherkak: 4;
  /** Порог проигрыша: команда, набравшая ≥12 штрафных очков, «остаётся козлом». */
  loseThreshold: 12;
  /** Максимум очков проигравшей стороны для «черпака» (≤30 → 4 очка штрафа). */
  cherkakMaxLoserPoints: 30;
  /** Автоперебор, если у какой-то команды нет ни одной дамы (Q). */
  noQueenRedeal: boolean;
  /** При отвале обязательно козырять? (v1: false) */
  mustTrumpWhenVoid: boolean;
  /** Ничья 60:60 — сбросить очки обеих команд. */
  drawResetScores: boolean;
  /** Если команда взяла 0 трюков — стираются ли очки? (v1: false) */
  loserZeroTricksWipesScores: boolean;
}

export const DEFAULT_CONFIG: GameConfig = {
  suitPoints: 30,
  deckPoints: 120,
  cardsPerPlayer: 6,
  takeThreshold: 61,
  penaltyPair: 2,
  penaltyCherkak: 4,
  loseThreshold: 12,
  cherkakMaxLoserPoints: 30,
  noQueenRedeal: true,
  mustTrumpWhenVoid: false,
  drawResetScores: true,
  loserZeroTricksWipesScores: false,
};
