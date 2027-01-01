import type { Motivation, World } from '../core/types';
import { letter, money, MOTIVATION_LABEL } from '../core/util';
import { budgetFrom, FACILITY, PAYOUT } from './economy';
import { expectedWins } from './goals';
import { gradeFor } from './grades';
import { EQUIPMENT, facilityGrade, modsFor, STAFF, STAFF_TIER } from './mods';
import { equipmentSlots, staffCost, staffSlots } from './team';

export type ProgramTab = 'facilities' | 'staff' | 'coach' | 'school' | 'jobs';
/** What moves each grade, in the order it matters. Null means you cannot change it from here. */
export const RAISE: Record<Motivation, string | null> = {
  athleticFacilities: 'Upgrade the tier, or add equipment.', proPotential: 'Get more players drafted. It counts the last four years.', championshipContender: 'Climb the polls, raise your overall and sign four and five stars.',
  brandExposure: 'Win titles and playoff games. Program prestige follows.', coachPrestige: 'Win more games than expected.', coachStability: 'Raise job security and keep years on your contract.',
  playingStyle: 'Make your offense or your defense better.', stadiumAtmosphere: 'Win more often. Stadium size is fixed.', conferencePrestige: 'Mostly your league. Strong members help a little.',
  playingTime: 'Clear the depth chart ahead of him.', programTradition: 'Only titles add to it.', academicPrestige: null, campusLifestyle: null, proximityToHome: null,
};
/** One thing worth deciding now, most urgent first. */
export interface Decision { key: string; title: string; why: string; cost: string; tab: ProgramTab | 'roster' | 'board'; urgent: boolean }

/** Grades that cost you people today: how many on your roster and board want more than you have. */
export function weakGrades(w: World): { key: Motivation; have: number; need: number; roster: number; board: number }[] {
  const t = w.userTeam, m = new Map<Motivation, { key: Motivation; have: number; need: number; roster: number; board: number }>();
  const look = (p: World['players'][number], where: 'roster' | 'board') => {
    const d = p.dealbreaker; if (!d) return; const have = gradeFor(w, t, p, d.key); if (have >= d.min) return;
    const x = m.get(d.key) ?? { key: d.key, have, need: 0, roster: 0, board: 0 }; x[where]++; x.have = Math.min(x.have, have); x.need = Math.max(x.need, d.min); m.set(d.key, x);
  };
  for (const id in w.players) { const p = w.players[id]!; if (p.teamId === t && p.year < 3) look(p, 'roster'); }
  for (const id in w.recruiting.boards[t] ?? {}) { const r = w.recruiting.recruits[id]; if (r && r.stage !== 'committed') look(r.player, 'board'); }
  return [...m.values()].sort((a, b) => b.roster + b.board - a.roster - a.board);
}

/** What next year's budget would be with today's grades, before bonuses and roster deals. */
export function nextBudget(w: World) {
  const t = w.teams[w.userTeam]!, income = Math.round(budgetFrom(t.grades) * (1 + modsFor(w, t.id).dpIncome / 100));
  const tier = Math.max(1, t.facility), upkeep = FACILITY[tier - 1]!.maintenance, staff = t.staff.reduce((s, x) => s + staffCost(w, t.id, x.tier), 0);
  return { income, upkeep, staff, free: income - upkeep - staff };
}

export function decisions(w: World): Decision[] {
  const t = w.teams[w.userTeam]!, c = w.coaches[w.userCoach]!, out: Decision[] = [], add = (d: Decision) => out.push(d), season = ['preseason', 'regular', 'ccg', 'bowls'].includes(w.phase);
  if (w.fired) add({ key: 'fired', title: 'Pick your next job', why: 'The season cannot move on until you do.', cost: '', tab: 'jobs', urgent: true });
  const open = staffSlots(t) - t.staff.length;
  if (w.phase === 'preseason' && open > 0) {
    const pick = (['recruiting', 'analyst', 'agent', 'graduate', 'fundraising'] as const).find((k) => !t.staff.some((s) => s.type === k)), d = STAFF.find((s) => s.type === pick), tier = ([4, 3, 2, 1] as const).find((n) => staffCost(w, t.id, n) <= (t.dp * 0.5) / open);
    add({ key: 'staff', title: `Fill ${open} staff ${open === 1 ? 'slot' : 'slots'}`, why: `Hiring closes at kickoff. ${d && tier ? `You can afford ${STAFF_TIER[tier]} ${d.name}: ${d.desc[0]!.toLowerCase()}${d.desc.slice(1)}.` : 'An empty slot gives you nothing all year.'}`, cost: tier ? money(staffCost(w, t.id, tier)) : '', tab: 'staff', urgent: true });
  }
  for (const [id, n] of [[t.oc, 'offensive'], [t.dc, 'defensive']] as const) if (id === null && !['preseason', 'regular'].includes(w.phase)) add({ key: n, title: `Hire ${n === 'offensive' ? 'an' : 'a'} ${n} coordinator`, why: 'The chair is empty. Free agents cost nothing.', cost: 'Free and up', tab: 'staff', urgent: true });
  const up = FACILITY[t.facility];
  if (w.phase === 'recap' && up && !t.pendingFacility) { const more = up.maintenance - FACILITY[t.facility - 1]!.maintenance; add({ key: 'build', title: t.dp >= up.upgrade ? `Build ${up.name} facilities?` : `${up.name} facilities are out of reach`, why: `${t.dp >= up.upgrade ? 'This is the only time of the year you can.' : `You have ${money(t.dp)}.`} Upkeep goes up ${money(more)} a year.`, cost: money(up.upgrade), tab: 'facilities', urgent: t.dp >= up.upgrade }); }
  const room = equipmentSlots(t) - t.equipment.length;
  if (season && room > 0) {
    const e = EQUIPMENT.filter((x) => x.cost <= t.dp && x.weeks >= 16 && !t.equipment.some((y) => y.key === x.key)).sort((a, b) => b.grade - a.grade || a.cost - b.cost)[0];
    if (e) { const g = facilityGrade(t.facility, t.equipment), then = facilityGrade(t.facility, [...t.equipment, { key: e.key, weeks: e.weeks }]); add({ key: 'gear', title: `${room} equipment ${room === 1 ? 'slot is' : 'slots are'} empty`, why: `Best buy: ${e.name}. ${e.desc}.${letter(then) !== letter(g) ? ` Facilities go from ${letter(g)} to ${letter(then)}.` : ''}`, cost: money(e.cost), tab: 'facilities', urgent: false }); }
  }
  if (c.points >= 15) add({ key: 'points', title: `Spend ${c.points} Coach Points`, why: 'They do nothing until you buy an ability.', cost: `${c.points} CP`, tab: 'coach', urgent: false });
  if (w.phase === 'recap') add({ key: 'nil', title: 'Check your roster deals', why: 'Players paid under what they expect may leave. Deals close after the recap.', cost: '', tab: 'roster', urgent: true });
  const weak = weakGrades(w).find((g) => RAISE[g.key]);
  if (weak && weak.roster + weak.board >= 2) add({ key: 'grade', title: `${MOTIVATION_LABEL[weak.key]} is costing you`, why: `You have ${letter(weak.have)}. It is a dealbreaker for ${[weak.roster ? `${weak.roster} on your roster` : '', weak.board ? `${weak.board} on your board` : ''].filter(Boolean).join(' and ')}. ${RAISE[weak.key]}`, cost: '', tab: weak.key === 'athleticFacilities' ? 'facilities' : 'school', urgent: false });
  const firm = t.ad.goals.find((g) => g.firm && g.status === 'active' && g.key === 'wins');
  if (firm && w.phase === 'regular') { const left = w.schedule.filter((g) => !g.played && g.kind === 'reg' && (g.home === t.id || g.away === t.id)).length; if (firm.progress + left < firm.target) add({ key: 'wins', title: 'You can no longer reach the win goal', why: 'Missing it costs job security. Stretch goals can still win some back.', cost: '', tab: 'jobs', urgent: c.security < 45 }); }
  if (c.security < 35 && !w.fired) add({ key: 'seat', title: 'Your job is at risk', why: 'Under 20% at the recap you are let go. Wins over what is expected raise it fastest.', cost: '', tab: 'jobs', urgent: true });
  return out.sort((a, b) => Number(b.urgent) - Number(a.urgent));
}

/** When each choice is open. The screen marks the ones open today. */
export const CALENDAR: { what: string; when: string; phases: readonly World['phase'][] }[] = [
  { what: 'Hire or let go support staff', when: 'Preseason', phases: ['preseason'] },
  { what: 'Buy equipment', when: 'Preseason to the bowls', phases: ['preseason', 'regular', 'ccg', 'bowls'] },
  { what: 'Show interest in other jobs', when: 'Championship week and bowls', phases: ['ccg', 'bowls'] },
  { what: 'Hire coordinators', when: 'Championship week to training', phases: ['ccg', 'bowls', 'recap', 'leaving', 'portal', 'signing', 'training'] },
  { what: 'Upgrade facilities', when: 'Season recap', phases: ['recap'] },
  { what: 'Set roster pay', when: 'Season recap', phases: ['recap'] },
  { what: 'Spend Coach Points', when: 'Any time', phases: ['preseason', 'regular', 'ccg', 'bowls', 'recap', 'leaving', 'portal', 'signing', 'training'] },
];
/** The rules in the numbers the engine really uses. */
export function programRules(w: World): [string, string[]][] {
  const t = w.teams[w.userTeam]!;
  return [
    ['Money', ['You get one budget a year, at the season recap. What you do not spend is lost.', 'The budget comes from four grades: conference prestige, brand exposure, stadium atmosphere and program tradition.', `On top of it: ${money(PAYOUT.bowlWin)} for a bowl win, ${money(PAYOUT.confTitle)} for a conference title, ${money(PAYOUT.cfpGame)} for each playoff game, ${money(PAYOUT.title)} for the national title, and what your goals pay.`, 'Upkeep, staff and roster deals come out first. Offers to recruits use what is left.']],
    ['Facilities', ['The tier sets the letter: tier 5 is an A, tier 1 an F. Equipment only moves you inside that letter.', `Each tier adds an equipment slot and upkeep. You are at tier ${t.facility}, with ${equipmentSlots(t)} ${equipmentSlots(t) === 1 ? 'slot' : 'slots'}.`, 'An upgrade opens the next preseason. If you cannot pay upkeep, you drop a tier.']],
    ['Staff', [`Slots follow your program stars. You have ${staffSlots(t)}.`, 'Salaries come out of the budget every year until you let them go. Letting someone go returns half.', 'Coordinators give half of what the same ability gives you as head coach.']],
    ['Job security', ['An expected goal is worth 7 points. Missing one costs 11, more with an impatient athletic director. A stretch goal is worth 9 and costs 3.', `Every win over the expected total adds 3, every win under takes 4. With this roster and schedule that total is ${expectedWins(w, t.id).toFixed(1)}.`, 'Under 20% at the recap you are let go. With an expired contract the line is 35%.']],
  ];
}
