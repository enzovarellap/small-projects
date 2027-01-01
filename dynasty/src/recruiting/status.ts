import type { Recruit, RecruitAction, World } from '../core/types';
import { letter, MOTIVATION_LABEL } from '../core/util';
import { team as seed } from '../data/teams';
import { PITCHES } from '../players/pitches';
import { deps } from './deps';
import { ACTION_HOURS, ACTION_LABEL, DEALBREAKER_CAP, SCHOLARSHIP_HOURS, dealbreakerOk, isOpenSeason, planOf, type Plan } from './rules';
import { classRankings, signeeValue, type ClassRank } from './class';
import { canOffer, canToggle } from './user';
import { weeklyGain } from './week';

/** One prospect in plain words: a tag to filter by, where the race is, and what moves it. */
export const TAGS = ['Signed up', 'Gave his word', 'Leading', 'Close', 'Behind', 'Needs an offer', 'Dealbreaker', 'Leaning away', 'Out'] as const;
export type Tag = (typeof TAGS)[number];
export interface Status { tag: Tag; mood: 'good' | 'warn' | 'bad' | 'dim'; line: string; /** influence the leader needs for his next step */ goal: number | null }
/** What each stage is waiting for. */
export const NEXT_STEP = { open: [35, 'he names a Top 5'], top5: [75, 'he cuts to a Top 3'], top3: [100, 'he gives someone his word'], verbal: [100, 'he locks in'], committed: [100, ''] } as const;
export const rivalOf = (r: Recruit, t: number): number | null => r.top.filter((x) => x !== t).sort((a, b) => (r.influence[b] ?? 0) - (r.influence[a] ?? 0))[0] ?? null;

export function statusOf(w: World, t: number, r: Recruit): Status {
  const me = Math.round(r.influence[t] ?? 0), rv = rivalOf(r, t), it = rv === null ? 0 : Math.round(r.influence[rv] ?? 0), name = rv === null ? 'Nobody else' : seed(rv).name, [goal, then] = NEXT_STEP[r.stage];
  if (r.committedTo === t) return r.stage === 'committed' ? { tag: 'Signed up', mood: 'good', goal: null, line: 'He is locked in. Nobody can take him from you.' } : { tag: 'Gave his word', mood: me - it > 15 ? 'good' : 'warn', goal, line: `He is yours unless someone passes you. You have ${me}, ${name} has ${it}. At 100 he locks in.` };
  if (r.stage === 'committed') return { tag: 'Out', mood: 'dim', goal: null, line: `He is locked in with ${seed(r.committedTo!).name}.` };
  if (r.stage !== 'open' && !r.top.includes(t)) return { tag: 'Out', mood: 'dim', goal: null, line: `You did not make his ${r.stage === 'top5' ? 'Top 5' : 'Top 3'}.` };
  const d = r.player.dealbreaker;
  if (d && !dealbreakerOk(w, t, r)) { // two grades can share a letter and still differ
    const want = letter(d.min), have = letter(deps().gradeFor(w, t, r.player, d.key)), what = MOTIVATION_LABEL[d.key].toLowerCase();
    return { tag: 'Dealbreaker', mood: 'bad', goal, line: want === have ? `He will not commit yet. Your ${have} in ${what} is just short of what he wants.` : `He will not commit. He wants ${want} or better in ${what} and you have ${have}.` };
  }
  if (r.stage === 'verbal') return { tag: 'Leaning away', mood: 'bad', goal, line: `He gave his word to ${seed(r.committedTo!).name}. Pass their ${Math.round(r.influence[r.committedTo!] ?? 0)} with an offer out and he backs out. You have ${me}.` };
  if (isOpenSeason(w) && !planOf(w, t, r.id)?.scholarship) return { tag: 'Needs an offer', mood: 'warn', goal, line: `You have ${me}, ${name} has ${it}. Without a scholarship offer you stop at ${DEALBREAKER_CAP} and he cannot pick you.` };
  const gap = me - it; return { tag: gap > 0 ? 'Leading' : gap >= -10 ? 'Close' : 'Behind', mood: gap > 0 ? 'good' : gap >= -10 ? 'warn' : 'bad', goal, line: `You have ${me}, ${name} has ${it}. When the leader reaches ${goal}, ${then}.` };
}

/** The single best thing to add to this plan now, counting only what the coach knows. Null when hours or stage leave nothing. */
export interface Move { label: string; hours: number; gain: number; action: RecruitAction | 'offer'; pitch?: string }
export function bestMove(w: World, t: number, r: Recruit): Move | null {
  const plan = planOf(w, t, r.id); if (!plan || r.stage === 'committed') return null;
  if (!plan.scholarship && !canOffer(w, t, r.id)) return { label: 'Offer a scholarship', hours: SCHOLARSHIP_HOURS, gain: 2, action: 'offer' };
  const now = weeklyGain(w, t, r, plan), known = r.player.motivations.slice(0, r.knownMotivations); let best: Move | null = null;
  const pitch = plan.pitch ?? PITCHES.map((p) => ({ k: p.key, n: p.motivations.filter((m) => known.includes(m)).length, g: p.motivations.reduce((s, m) => s + deps().gradeFor(w, t, r.player, m), 0) })).sort((a, b) => b.n - a.n || b.g - a.g)[0]!.k;
  for (const a of ['house', 'friends', 'dm', 'social', 'hard', 'soft'] as const) {
    if (plan.actions.includes(a) || canToggle(w, t, r.id, a)) continue; const sell = a === 'hard' || a === 'soft'; if (sell && known.length < 2) continue;
    const actions = [...plan.actions.filter((x) => !sell || (x !== 'hard' && x !== 'soft')), a], next: Plan = { ...plan, actions, ...(sell ? { pitch } : {}) }, gain = weeklyGain(w, t, r, next) - now;
    if (gain > 0.3 && (!best || gain > best.gain)) best = { label: ACTION_LABEL[a], hours: ACTION_HOURS[a], gain, action: a, ...(sell ? { pitch } : {}) };
  }
  return best;
}

/** Your class against the school right above it, and what one more prospect would be worth. */
export function classOutlook(w: World, t: number): { me: ClassRank; above: ClassRank | null; short: number; list: Recruit[] } {
  const all = classRankings(w), me = all.find((c) => c.teamId === t)!, above = me.rank > 1 ? all[me.rank - 2]! : null;
  return { me, above, short: above ? Math.round((above.points - me.points) * 10) / 10 : 0, list: Object.values(w.recruiting.recruits).filter((r) => r.committedTo === t).sort((a, b) => signeeValue(b) - signeeValue(a)) };
}
