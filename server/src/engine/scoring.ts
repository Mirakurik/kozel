import { type GameConfig } from './config.js';

/** Итог одного розыгрыша (раздачи). */
export interface DealResult {
  /** Очки, набранные каждой командой за роздачу (сумма = 120, если не было черпака). */
  teamPoints: [number, number];
  /** Победившая команда (0 или 1) или null при ничьей 60:60. */
  winner: 0 | 1 | null;
  /** Штраф, начисляемый проигравшей команде: 0 (ничья), 2 («пара») или 4 («черпак»). */
  penalty: 0 | 2 | 4;
  /** Был ли черпак (6♣ поймал Q♣)? */
  catchTriggered: boolean;
}

/**
 * Подсчитать итог розыгрыша по очкам команд.
 *
 * Правила:
 * - Если команда набрала ≥61 очко — она «берёт» розничку, проигравшая получает штраф:
 *   - проигравшая набрала ≤30 очков → 4 («черпак»);
 *   - проигравшая набрала 31–59 очков → 2 («пара»).
 * - 60:60 — ничья, штраф 0 (в игре сбрасываются накопленные очки обеих команд).
 *
 * Примечание: при черпаке розничка завершается досрочно, очки за трюки не начисляются,
 * и штраф 4 начисляется напрямую в game.ts — здесь такой случай не обрабатывается.
 */
export function scoreDeal(teamPoints: [number, number], config: GameConfig): DealResult {
  const [t0, t1] = teamPoints;

  // Ничья 60:60 (при 120 очках в колоде это единственная возможная ничья).
  if (t0 === t1) {
    return { teamPoints, winner: null, penalty: 0, catchTriggered: false };
  }

  const winner: 0 | 1 = t0 > t1 ? 0 : 1;
  const loserPoints = winner === 0 ? t1 : t0;

  // Порог «черпака»: проигравшая команда набрала не больше 30 очков.
  const cherkak = loserPoints <= config.cherkakMaxLoserPoints;

  return {
    teamPoints,
    winner,
    penalty: cherkak ? config.penaltyCherkak : config.penaltyPair,
    catchTriggered: false,
  };
}
