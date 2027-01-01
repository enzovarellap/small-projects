import type { Game, Pos, World } from '../core/types';
import { money } from '../core/util';
import { TEAMS } from '../data/teams';
import { equipmentSlots, FOCUS_MAX, EQUIPMENT, FACILITY, PERSUASIONS, STARTERS, staffSlots } from '../program';
import { REDSHIRT_GAMES, redshirtOf } from '../players';
import { hoursLeft, isOpenSeason } from '../recruiting';
import { overLimit, redshirtPicks } from './index';

/** One thing to do in this part of the year. `done` is read from the world, never from what was clicked. */
export interface Task { key: string; title: string; why: string; done: boolean; /** closes when the calendar moves on */ last: boolean; to: readonly [page: 'home' | 'season' | 'recruiting' | 'team' | 'program', tab: string] }
export interface Guide { /** 0..8 along ROAD */ at: number; title: string; line: string; tasks: Task[]; /** what the big button does */ then: string }
/** The year, in order. */
export const ROAD = ['Preseason', 'Season', 'Title games', 'Bowls', 'Recap', 'Leaving', 'Portal', 'Signing', 'Training'] as const;
const PHASES: readonly World['phase'][] = ['preseason', 'regular', 'ccg', 'bowls', 'recap', 'leaving', 'portal', 'signing', 'training'];
const roster = (w: World) => Object.values(w.players).filter((p) => p.teamId === w.userTeam);
const list = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function guide(w: World): Guide {
  const t = w.teams[w.userTeam]!, c = w.coaches[w.userCoach]!, tasks: Task[] = [], board = Object.keys(w.recruiting.boards[w.userTeam] ?? {}).map((i) => w.recruiting.recruits[+i]).filter((r) => !!r);
  const add = (key: string, title: string, why: string, done: boolean, to: Task['to'], last = false) => tasks.push({ key, title, why, done, last, to });
  const recruit = () => {
    if (w.autoRecruit) { add('hours', 'Recruiting is with your staff', 'Turn it off on the Recruit screen to run it yourself.', true, ['recruiting', 'board']); return; }
    const live = board.filter((r) => r.stage !== 'committed'); if (!live.length) { add('board', 'Put recruits on your board', 'You can only work on players who are on it.', false, ['recruiting', 'advice']); return; }
    const h = Math.max(0, hoursLeft(w, w.userTeam)); add('hours', 'Spend your recruiting hours', h >= 50 ? `${h} hours are free. They do not carry over.` : 'They repeat each week until you change them.', h < 50, ['recruiting', 'board']);
  };
  const coordinators = () => { if (t.oc === null || t.dc === null) add('coordinator', 'Hire a coordinator', 'A chair is empty. He adds half of his abilities to yours.', false, ['program', 'staff']); };
  const points = () => { if (c.points >= 15) add('points', `Spend ${c.points} Coach Points`, 'They do nothing until you buy an ability.', false, ['program', 'coach']); };
  let line = '', then = '';
  switch (w.phase) {
    case 'preseason': {
      line = 'Set up the year before the first kickoff.'; then = 'Starting the season locks your support staff.'; const over = overLimit(w), red = redshirtPicks(w).length, free = staffSlots(t) - t.staff.length;
      if (over) add('cuts', `Cut ${list(over, 'player')}`, 'You can carry 85. Left alone, your staff cuts the lowest rated.', false, ['team', 'roster'], true);
      add('staff', 'Hire support staff', free > 0 ? `${list(free, 'slot')} open, and ${money(t.dp)} to spend.` : 'Every slot is filled.', free <= 0, ['program', 'staff'], true);
      const room = equipmentSlots(t) - t.equipment.length, buy = EQUIPMENT.some((e) => e.cost <= t.dp && !t.equipment.some((x) => x.key === e.key));
      add('gear', 'Buy equipment', room > 0 && buy ? `${list(room, 'slot')} empty. It raises your facility grade.` : room > 0 ? 'Nothing left that you can afford.' : 'Every slot is filled.', room <= 0 || !buy, ['program', 'facilities']);
      if (w.autoRecruit) recruit(); else add('board', 'Build your recruiting board', board.length >= 10 ? `${board.length} on it. Scout them before week 1.` : `${board.length} on it. Aim for at least 10.`, board.length >= 10, ['recruiting', 'advice']);
      const f = t.focus?.length ?? 0; add('focus', 'Choose your focus states', f < FOCUS_MAX ? `${f} of ${FOCUS_MAX} picked. Influence grows faster there.` : 'All three are picked.', f >= FOCUS_MAX, ['recruiting', 'pipes']);
      add('redshirt', 'Choose your redshirts', red ? `${list(red, 'freshman', 'freshmen')} will hardly play. Save their year.` : 'Nobody else should sit out.', !red, ['team', 'redshirt']);
      add('depth', 'Check your depth chart', t.autoDepth ? 'Your staff keeps the best order.' : 'You set the order yourself.', true, ['team', 'depth']); points(); break;
    }
    case 'regular': {
      line = 'Recruit, get ready, then play.'; then = 'Playing the week uses up your recruiting hours and practice.'; recruit();
      if (w.autoPractice) add('practice', 'Practice is with your staff', 'They rest whoever is worn down.', true, ['team', 'practice']);
      else { const first = new Set((Object.keys(STARTERS) as Pos[]).flatMap((p) => t.depth[p].slice(0, STARTERS[p]))), tired = roster(w).filter((p) => first.has(p.id) && p.health < 55 && !p.injury && (p.practice === 'full' || p.practice === 'limited')).length; add('practice', 'Set practice', tired ? `${list(tired, 'starter is', 'starters are')} worn down and still practicing.` : 'No starter needs a rest.', !tired, ['team', 'practice']); }
      const four = roster(w).filter((p) => p.year === 0 && p.stats.gp === REDSHIRT_GAMES && redshirtOf(p) === 'auto' && (t.depth[p.pos].indexOf(p.id) >= STARTERS[p.pos] * 2)).length; if (four) add('four', `Decide on ${list(four, 'redshirt')}`, 'One more game and this season counts for them.', false, ['team', 'redshirt'], true);
      points(); break;
    }
    case 'ccg': case 'bowls': line = w.phase === 'ccg' ? 'The conference titles are decided this week.' : 'Bowls and the playoff, one round at a time.'; then = 'Recruits keep deciding while the games are played.'; recruit(); coordinators(); points(); break;
    case 'recap': {
      line = 'New budget, same roster. Decide who and what gets the money.'; then = 'Moving on closes roster pay and construction.'; if (w.fired) add('job', 'Pick your next job', 'The year cannot move on until you do.', false, ['program', 'jobs'], true);
      const short = roster(w).filter((p) => p.year < 3 && p.nil < p.nilExpected).length; add('pay', 'Pay your roster', short ? `${list(short, 'player gets', 'players get')} less than they want. You have ${money(t.dp)}.` : 'Everyone gets what they want.', !short, ['home', ''], true);
      const up = FACILITY[t.facility]; if (up || t.pendingFacility) { const can = !!up && t.dp >= up.upgrade; add('build', 'Decide on facilities', t.pendingFacility ? 'Construction is approved.' : can ? `You can build ${up!.name} for ${money(up!.upgrade)}.` : `${up!.name} costs ${money(up!.upgrade)}. Out of reach this year.`, !!t.pendingFacility || !can, ['program', 'facilities'], true); }
      if (!w.fired && w.jobOffers.length) add('offers', `Read ${list(w.jobOffers.length, 'job offer')}`, 'You can stay where you are.', false, ['program', 'jobs'], true); coordinators(); points(); break;
    }
    case 'leaving': {
      line = 'Last chance to talk players out of leaving.'; then = 'Moving on sends the rest to the draft and the portal.'; const mine = w.leavers.filter((l) => l.teamId === w.userTeam), can = mine.filter((l) => l.persuadable && !l.attempted).length, used = mine.filter((l) => l.attempted).length, left = Math.min(can, PERSUASIONS - used);
      add('talk', 'Talk to players who are leaving', left > 0 ? `${list(left, 'talk')} left. Best players first.` : used ? 'You used your talks.' : 'Nobody is open to staying.', left <= 0, ['home', ''], true); coordinators(); points(); break;
    }
    case 'portal': line = `Week ${w.step + 1} of 4. Transfers decide fast.`; then = w.step === 3 ? 'Next is signing day. Offers end here.' : 'Each week transfers pick a school.'; recruit(); coordinators(); points(); break;
    case 'signing': line = 'Your class is in. Nothing to sign today.'; then = 'Next, every player trains.'; coordinators(); points(); break;
    case 'training': line = 'See who got better.'; then = `Next is the ${w.year + 1} preseason.`; coordinators(); points(); break;
  }
  return { at: PHASES.indexOf(w.phase), title: ROAD[PHASES.indexOf(w.phase)]!, line, tasks, then };
}

const nextUp = (w: World): Game | undefined => { const wk = w.phase === 'regular' ? w.week : w.phase === 'ccg' ? 14 : 15 + w.step; return w.schedule.find((g) => !g.played && g.week === wk && (g.home === w.userTeam || g.away === w.userTeam)); };
/** Why a long sim should hand the year back to you right now. Null when this step can run by itself. */
export function moment(w: World): { title: string; why: string } | null {
  const u = w.userTeam;
  if (w.phase === 'regular' || w.phase === 'ccg' || w.phase === 'bowls') {
    const g = nextUp(w); if (!g) return null; const opp = g.home === u ? g.away : g.home, rank = w.teams[opp]!.rank, name = `${rank ? `No. ${rank} ` : ''}${TEAMS[opp]!.name}`;
    if (g.kind === 'ccg') return { title: 'You play for the conference title', why: `${name} is next.` };
    if (g.kind === 'natty') return { title: 'You play for the national title', why: `${name} is next.` };
    if (g.kind !== 'reg') return { title: g.kind === 'bowl' ? 'You have a bowl game' : 'You have a playoff game', why: `${name} is next.` };
    if (g.rivalry) return { title: 'Rivalry week', why: `${name}, ${g.rivalry}.` };
    return rank && rank <= 25 ? { title: 'Ranked opponent', why: `${name} is next.` } : null;
  }
  if (w.phase === 'recap') return { title: 'The season is over', why: 'Roster pay and facilities are decided now.' };
  if (w.phase === 'leaving') return w.leavers.some((l) => l.teamId === u && l.persuadable) ? { title: 'Players want to leave', why: `You can talk to ${PERSUASIONS} of them.` } : null;
  if (w.phase === 'portal') return w.step === 0 && isOpenSeason(w) ? { title: 'The portal is open', why: 'Transfers pick a school within four weeks.' } : null;
  return w.phase === 'signing' ? { title: 'Signing day', why: 'Your class is in.' } : null;
}
