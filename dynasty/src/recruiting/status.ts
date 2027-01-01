import type { Recruit, RecruitAction, World } from '../core/types';
import { letter, MOTIVATION_LABEL } from '../core/util';
import { team as seed } from '../data/teams';
import { PITCHES } from '../players/pitches';
import { deps } from './deps';
import { ACTION_HOURS, ACTION_LABEL, actionHours, DEALBREAKER_CAP, emptyPlan, nilExpectedFor, state, takeBackCost, hoursLeft, RECRUIT_CAP, SCHOLARSHIP_HOURS, dealbreakerOk, isOpenSeason, planOf } from './rules';
import { classRankings, signeeValue, type ClassRank } from './class';
import { canOffer, offerScholarship, setNil } from './user';
import { previewGain } from './week';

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
  if (d && !dealbreakerOk(w, t, r)) {
    const want = letter(d.min), have = letter(deps().gradeFor(w, t, r.player, d.key)), what = MOTIVATION_LABEL[d.key].toLowerCase();
    return { tag: 'Dealbreaker', mood: 'bad', goal, line: `He will not commit. He wants ${want} or better in ${what} and you have ${have}.` };
  }
  if (r.stage === 'verbal') return { tag: 'Leaning away', mood: 'bad', goal, line: `He gave his word to ${seed(r.committedTo!).name}. Pass their ${Math.round(r.influence[r.committedTo!] ?? 0)} with an offer out and he backs out. You have ${me}.` };
  if (isOpenSeason(w) && !planOf(w, t, r.id)?.scholarship) return { tag: 'Needs an offer', mood: 'warn', goal, line: `You have ${me}, ${name} has ${it}. Without a scholarship offer you stop at ${DEALBREAKER_CAP} and he cannot pick you.` };
  const gap = me - it; return { tag: gap > 0 ? 'Leading' : gap >= -10 ? 'Close' : 'Behind', mood: gap > 0 ? 'good' : gap >= -10 ? 'warn' : 'bad', goal, line: `You have ${me}, ${name} has ${it}. When the leader reaches ${goal}, ${then}.` };
}

/** The best week you can give him now, counting only what the coach knows. Null when hours or stage leave nothing better. */
export interface Move { label: string; /** hours on top of what he already takes */ hours: number; gain: number; action: RecruitAction | 'offer'; /** the whole week once it is done */ actions: RecruitAction[]; /** it takes something off to make room */ swap: boolean; pitch?: string }
const WORK = ['house', 'hard', 'friends', 'soft', 'dm', 'social'] as const;
/** Every mix that fits in one prospect's week. */
const MIXES = Array.from({ length: 64 }, (_, n) => WORK.filter((_, i) => n & (1 << i))).filter((m) => m.length && !(m.includes('hard') && m.includes('soft')) && m.reduce((s, a) => s + ACTION_HOURS[a], 0) <= RECRUIT_CAP);
export function bestMove(w: World, t: number, r: Recruit): Move | null {
  const plan = planOf(w, t, r.id); if (!plan || r.stage === 'committed' || !isOpenSeason(w)) return null;
  if (!plan.scholarship && !canOffer(w, t, r.id)) return { label: 'Offer a scholarship', hours: SCHOLARSHIP_HOURS, gain: 2, action: 'offer', actions: plan.actions, swap: false };
  const now = previewGain(w, t, r, plan), used = actionHours(plan), have = hoursLeft(w, t) + used, known = r.player.motivations.slice(0, r.knownMotivations), sells = r.stage !== 'open' && known.length >= 2;
  const pitch = plan.pitch ?? PITCHES.map((p) => ({ k: p.key, n: p.motivations.filter((m) => known.includes(m)).length, g: p.motivations.reduce((s, m) => s + deps().gradeFor(w, t, r.player, m), 0) })).sort((a, b) => b.n - a.n || b.g - a.g)[0]!.k; let best: Move | null = null;
  for (const m of MIXES) {
    const sell = m.includes('hard') || m.includes('soft'), hours = m.reduce((s, a) => s + ACTION_HOURS[a], 0); if (hours > have || (sell && !sells)) continue;
    const swap = plan.actions.some((a) => !(m as readonly RecruitAction[]).includes(a)), gain = previewGain(w, t, r, { ...plan, actions: [...m], ...(sell ? { pitch } : {}) }) - now;
    if (gain <= (swap ? 1 : 0.3) || (best && gain <= best.gain + 1e-9)) continue; const fresh = m.filter((a) => !plan.actions.includes(a)), list = fresh.length ? fresh : m;
    best = { label: list.map((a) => ACTION_LABEL[a]).join(', '), hours: hours - used, gain, action: list[0]!, actions: [...m], swap, ...(sell ? { pitch } : {}) };
  }
  return best;
}
/** One block of the money menu, from the least influence to the most. */
export interface MoneyTier { label: string; n: number; /** influence the money alone adds or costs each week */ gain: number; expected: boolean; /** influence lost right now for taking back what he counted on */ cost: number; /** why it cannot be picked */ no: string | null }
export function moneyTiers(w: World, t: number, r: Recruit): MoneyTier[] {
  const e = nilExpectedFor(w, t, r), plan = planOf(w, t, r.id) ?? emptyPlan(), at = (n: number) => previewGain(w, t, r, { ...plan, scholarship: true, nil: n }), zero = at(e), seen = new Set<number>();
  const list: [string, number][] = e ? [['No money', 0], ['Half', e / 2], ['What he expects', e], ['A bit more', e * 1.25], ['A lot more', e * 1.5], ['The most', Math.max(10, e * 2)]] : [['No money', 0], ['A little', 3], ['More', 6], ['The most', 10]];
  // what he expects comes first so that rounding never hides it
  return list.map(([label, x]) => ({ label, n: Math.round(x), expected: Math.round(x) === e })).sort((a, b) => Number(b.expected) - Number(a.expected)).filter((x) => !seen.has(x.n) && seen.add(x.n)).sort((a, b) => a.n - b.n)
    .map((x) => ({ ...x, gain: at(x.n) - zero, cost: takeBackCost(w, t, r, plan, x.n), no: x.n - plan.nil > Math.max(0, state(w, t).dp) ? 'Not enough money' : null }));
}
/** The scholarship and its money in one go. Nothing happens unless both can. */
export function offerWith(w: World, t: number, id: number, n: number): string | null {
  const plan = planOf(w, t, id); if (!plan?.scholarship) { const e = canOffer(w, t, id); if (e) return e; }
  const e = plan!.nil === n ? null : setNil(w, t, id, n); if (e) return e; return plan!.scholarship ? null : offerScholarship(w, t, id);
}
/** Does what bestMove says. */
export function makeMove(w: World, t: number, id: number): string | null {
  const r = w.recruiting.recruits[id], m = r && bestMove(w, t, r); if (!m) return 'There is nothing better to do this week.'; if (m.action === 'offer') return offerScholarship(w, t, id);
  const plan = planOf(w, t, id)!; plan.actions = m.actions; if (m.pitch) plan.pitch = m.pitch; return null;
}

/** Your class against the school right above it, and what one more prospect would be worth. */
export function classOutlook(w: World, t: number): { me: ClassRank; above: ClassRank | null; short: number; list: Recruit[] } {
  const all = classRankings(w), me = all.find((c) => c.teamId === t)!, above = me.rank > 1 ? all[me.rank - 2]! : null;
  return { me, above, short: above ? Math.round((above.points - me.points) * 10) / 10 : 0, list: Object.values(w.recruiting.recruits).filter((r) => r.committedTo === t).sort((a, b) => signeeValue(b) - signeeValue(a)) };
}
