import type { StatLine } from '../core/types';
import { avg, pct } from './fmt';
export type Col = [label: string, show: (s: StatLine) => string | number, sort: (s: StatLine) => number];
const n = (k: keyof StatLine, l: string): Col => [l, (s) => (s[k] ?? 0).toLocaleString('en-US'), (s) => s[k] ?? 0];
export const passRating = (s: StatLine) => { const a = s.passAtt ?? 0; return a ? (8.4 * (s.passYds ?? 0) + 330 * (s.passTD ?? 0) + 100 * (s.passCmp ?? 0) - 200 * (s.passInt ?? 0)) / a : 0; };
export const CATS: Record<string, { label: string; has: (s: StatLine) => boolean; cols: Col[] }> = {
  passing: { label: 'Passing', has: (s) => !!s.passAtt, cols: [n('passYds', 'Yds'), ['C/A', (s) => `${s.passCmp ?? 0}/${s.passAtt ?? 0}`, (s) => s.passCmp ?? 0], ['Pct', (s) => pct(s.passCmp ?? 0, s.passAtt ?? 0), (s) => (s.passCmp ?? 0) / (s.passAtt || 1)], ['Y/A', (s) => avg(s.passYds ?? 0, s.passAtt ?? 0), (s) => (s.passYds ?? 0) / (s.passAtt || 1)], n('passTD', 'TD'), n('passInt', 'INT'), n('sacked', 'Sck'), ['Rtg', (s) => passRating(s).toFixed(1), passRating]] },
  rushing: { label: 'Rushing', has: (s) => !!s.rushAtt, cols: [n('rushYds', 'Yds'), n('rushAtt', 'Att'), ['Avg', (s) => avg(s.rushYds ?? 0, s.rushAtt ?? 0), (s) => (s.rushYds ?? 0) / (s.rushAtt || 1)], n('rushTD', 'TD'), n('rushLong', 'Lng'), n('fum', 'Fum')] },
  receiving: { label: 'Receiving', has: (s) => !!s.tgt || !!s.rec, cols: [n('recYds', 'Yds'), n('rec', 'Rec'), n('tgt', 'Tgt'), ['Avg', (s) => avg(s.recYds ?? 0, s.rec ?? 0), (s) => (s.recYds ?? 0) / (s.rec || 1)], n('recTD', 'TD'), n('recLong', 'Lng'), n('drops', 'Drp')] },
  defense: { label: 'Defense', has: (s) => !!(s.tkl || s.sacks || s.int || s.pd || s.pressures || s.ff || s.fr), cols: [n('tkl', 'Tkl'), n('tfl', 'TFL'), n('sacks', 'Sck'), n('pressures', 'Prs'), n('int', 'INT'), n('pd', 'PD'), n('ff', 'FF'), n('fr', 'FR'), n('defTD', 'TD')] },
  blocking: { label: 'Blocking', has: (s) => !!(s.pbSnaps || s.rbSnaps), cols: [n('pbSnaps', 'Pass snaps'), n('pressuresAllowed', 'Prs allowed'), n('sacksAllowed', 'Sck allowed'), n('rbSnaps', 'Run snaps'), ['Win %', (s) => pct(s.rbWins ?? 0, s.rbSnaps ?? 0), (s) => (s.rbWins ?? 0) / (s.rbSnaps || 1)]] },
  kicking: { label: 'Kicking', has: (s) => !!(s.fga || s.xpa), cols: [n('fgm', 'FG'), n('fga', 'Att'), ['Pct', (s) => pct(s.fgm ?? 0, s.fga ?? 0), (s) => (s.fgm ?? 0) / (s.fga || 1)], n('fgLong', 'Lng'), n('xpm', 'XP'), n('xpa', 'XPA')] },
  punting: { label: 'Punting', has: (s) => !!s.punts, cols: [n('punts', 'No'), ['Avg', (s) => avg(s.puntYds ?? 0, s.punts ?? 0), (s) => (s.puntYds ?? 0) / (s.punts || 1)], n('puntIn20', 'In 20')] },
  returns: { label: 'Returns', has: (s) => !!(s.kr || s.pr), cols: [n('kr', 'KR'), n('krYds', 'KR yds'), n('krTD', 'KR TD'), n('pr', 'PR'), n('prYds', 'PR yds'), n('prTD', 'PR TD')] },
};
