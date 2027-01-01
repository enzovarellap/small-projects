/**
 * Season node. Call order in a year: buildSchedule, updatePoll (preseason), then each week applyResult per game,
 * updatePoll, heismanWatch. Week 14: makeConfChampionships. Week 15: makePostseason. Weeks 16 to 18: advancePostseason(1..3).
 * After the final: updatePoll, finalAwards, updateRecords, archiveSeason, all before player.stats is cleared.
 * make* and advance* push their games into world.schedule; buildSchedule only returns them.
 */
export { buildSchedule } from './schedule';
export { RIVALRIES, rivalryOf, type Rivalry } from './rivalries';
export { applyResult, standings, winPct } from './results';
export { updatePoll, ratingOf, fullRanking } from './poll';
export { makeConfChampionships, makePostseason, advancePostseason, cfpField, confChampions, seedsOf, winnerOf, loserOf, type PlayoffGame } from './postseason';
export { heismanWatch, finalAwards, production, type AwardsResult } from './awards';
export { initRecords, updateRecords, archiveSeason, careerTotal } from './records';
export { leaders, passerRating, statLineText, type StatOf } from './stats';
