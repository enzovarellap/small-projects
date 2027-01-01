import type { Recruit, World } from '../core/types';
import { money } from '../core/util';
import * as R from '../recruiting';
import { act } from './store';
const week = (g: number) => (Math.abs(g) < 0.05 ? 'No change' : `${g > 0 ? '+' : '-'}${Math.abs(g).toFixed(1)} a week`);
/** How much money goes with the offer, from little influence to a lot. One tap sends it. */
export function MoneyBlocks({ w, r, done }: { w: World; r: Recruit; done?: () => void }) {
  const t = w.userTeam, plan = R.planOf(w, t, r.id), sent = !!plan?.scholarship, tiers = R.moneyTiers(w, t, r), stop = sent ? null : R.canOffer(w, t, r.id); if (!plan) return null;
  return <div role="group" aria-label={sent ? 'Change the money offer' : 'Offer a scholarship with money'}>{stop ? <p className="mb-2 text-sm text-warn">{stop}</p> : null}
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{tiers.map((x, i) => { const on = sent && plan.nil === x.n; return <button key={x.n} aria-pressed={on} disabled={!!stop || (!on && !!x.no)} onClick={() => { if (!on && act((W) => R.offerWith(W, W.userTeam, r.id, x.n), sent ? `Offer set to ${money(x.n)}` : `Scholarship offered${x.n ? ` with ${money(x.n)}` : ''}`)) done?.(); }} className={`grid content-start gap-1 rounded-md border-2 bg-raised p-2.5 text-left text-ink transition active:scale-[.98] disabled:opacity-45 ${on ? 'border-[var(--team)]' : x.expected ? 'border-dim' : 'border-transparent'}`}>
      <span className="flex gap-0.5" aria-hidden>{tiers.map((_, k) => <i key={k} className={`h-1.5 flex-1 rounded-full ${k <= i ? (x.gain < -0.05 ? 'bg-warn' : 'bg-good') : 'bg-line'}`} />)}</span><span className="text-sm">{x.label}</span><b className="head num text-2xl leading-none">{money(x.n)}</b>
      <span className={`num text-sm font-semibold ${x.gain < -0.05 ? 'text-bad' : x.gain > 0.05 ? 'text-good' : 'text-dim'}`}>{week(x.gain)}</span>{on ? <span className="text-xs text-dim">On the table</span> : x.no ? <span className="text-xs text-dim">{x.no}</span> : x.cost ? <span className="num text-xs text-bad">Costs {Math.round(x.cost)} influence now</span> : null}</button>; })}</div>
    <p className="mt-2 text-sm text-dim">{sent ? 'Influence from the money alone, on top of your contact.' : `Each block sends the scholarship (${R.SCHOLARSHIP_HOURS} hours) with that money. The influence comes every week.`}</p></div>;
}
