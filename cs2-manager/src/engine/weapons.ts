import type { Side, Weapon, WeaponId } from '../core/types';

type Cat = Weapon['cat'];
/** Números de combate. Dano, penetração, cadência e queda por distância seguem o jogo; precisão e alcance são ajuste nosso. */
export interface Gun {
  id: WeaponId; cat: Cat; dmg: number; /** fração do dano que passa pelo colete */ pen: number; head: number; /** segundos entre tiros */ gap: number;
  /** multiplicador de dano a cada 500 unidades */ fall: number; /** chance base de acerto por tiro */ acc: number; /** distância em que a precisão cai a 1/e */ range: number;
  clip: number; speed: number; /** 0 a 5, para comparar e trocar de arma */ tier: number;
}
const WEAPON_LIST: Weapon[] = [];
export const GUNS: Record<WeaponId, Gun> = {};
function gun(id: WeaponId, name: string, cat: Cat, price: number, award: number, side: Side | 0, n: [dmg: number, pen: number, rpm: number, fall: number, acc: number, range: number, clip: number, speed: number, tier: number], head = 4) {
  WEAPON_LIST.push(side ? { id, name, price, award, cat, side } : { id, name, price, award, cat });
  GUNS[id] = { id, cat, dmg: n[0], pen: n[1], head, gap: 60 / n[2], fall: n[3], acc: n[4], range: n[5], clip: n[6], speed: n[7], tier: n[8] };
}
gun('glock', 'Glock-18', 'pistol', 200, 300, 'T', [30, 0.47, 300, 0.85, 0.385, 1000, 20, 240, 1]);
gun('usp_silencer', 'USP-S', 'pistol', 200, 300, 'CT', [35, 0.505, 270, 0.91, 0.408, 1250, 12, 240, 1.05]);
gun('hkp2000', 'P2000', 'pistol', 200, 300, 'CT', [35, 0.505, 270, 0.91, 0.396, 1150, 13, 240, 1]);
gun('p250', 'P250', 'pistol', 300, 300, 0, [38, 0.64, 290, 0.9, 0.396, 1000, 13, 240, 1.3]);
gun('elite', 'Dual Berettas', 'pistol', 300, 300, 0, [38, 0.575, 330, 0.79, 0.373, 800, 30, 240, 1.25]);
gun('tec9', 'Tec-9', 'pistol', 500, 300, 'T', [33, 0.906, 340, 0.79, 0.396, 850, 18, 240, 1.45]);
gun('fiveseven', 'Five-SeveN', 'pistol', 500, 300, 'CT', [32, 0.911, 320, 0.81, 0.408, 950, 20, 240, 1.45]);
gun('cz75a', 'CZ75-Auto', 'pistol', 500, 300, 0, [31, 0.777, 600, 0.85, 0.35, 650, 12, 240, 1.4]);
gun('deagle', 'Desert Eagle', 'pistol', 700, 300, 0, [53, 0.932, 170, 0.85, 0.42, 1500, 7, 230, 1.5]);
gun('revolver', 'R8 Revolver', 'pistol', 600, 300, 0, [86, 0.932, 100, 0.94, 0.443, 1400, 8, 220, 1.4]);
gun('mac10', 'MAC-10', 'smg', 1050, 600, 'T', [29, 0.575, 800, 0.8, 0.31, 800, 30, 240, 2.2]);
gun('mp9', 'MP9', 'smg', 1250, 600, 'CT', [26, 0.6, 857, 0.87, 0.31, 900, 30, 240, 2.3]);
gun('mp7', 'MP7', 'smg', 1400, 600, 0, [29, 0.625, 750, 0.85, 0.32, 900, 30, 220, 2.3]);
gun('mp5sd', 'MP5-SD', 'smg', 1400, 600, 0, [27, 0.625, 750, 0.85, 0.32, 900, 30, 235, 2.3]);
gun('ump45', 'UMP-45', 'smg', 1200, 600, 0, [35, 0.65, 666, 0.75, 0.31, 850, 25, 230, 2.2]);
gun('bizon', 'PP-Bizon', 'smg', 1300, 600, 0, [27, 0.575, 750, 0.8, 0.31, 750, 64, 240, 2]);
gun('p90', 'P90', 'smg', 2350, 300, 0, [26, 0.69, 857, 0.86, 0.32, 1000, 50, 230, 2.6]);
gun('galilar', 'Galil AR', 'rifle', 1800, 300, 'T', [30, 0.775, 666, 0.98, 0.31, 1650, 35, 215, 3.4]);
gun('famas', 'FAMAS', 'rifle', 1950, 300, 'CT', [30, 0.7, 666, 0.96, 0.31, 1650, 25, 220, 3.3]);
gun('ak47', 'AK-47', 'rifle', 2700, 300, 'T', [36, 0.775, 600, 0.98, 0.34, 2000, 30, 215, 4.2]);
gun('m4a1', 'M4A4', 'rifle', 2900, 300, 'CT', [33, 0.7, 666, 0.97, 0.36, 2050, 30, 225, 4.1]);
gun('m4a1_silencer', 'M4A1-S', 'rifle', 2900, 300, 'CT', [38, 0.7, 600, 0.94, 0.37, 2150, 20, 225, 4.1]);
gun('sg556', 'SG 553', 'rifle', 3000, 300, 'T', [30, 1, 545, 0.98, 0.35, 2200, 30, 210, 4.1]);
gun('aug', 'AUG', 'rifle', 3300, 300, 'CT', [28, 0.9, 600, 0.98, 0.37, 2200, 30, 220, 4.1]);
gun('ssg08', 'SSG 08', 'sniper', 1700, 300, 0, [88, 0.85, 48, 0.98, 0.56, 6000, 10, 230, 2.7]);
gun('awp', 'AWP', 'sniper', 4750, 100, 0, [115, 0.975, 41, 0.99, 0.7, 9000, 5, 200, 5]);
gun('scar20', 'SCAR-20', 'sniper', 5000, 300, 'CT', [80, 0.825, 240, 0.98, 0.4, 5000, 20, 215, 4.3]);
gun('g3sg1', 'G3SG1', 'sniper', 5000, 300, 'T', [80, 0.825, 240, 0.98, 0.4, 5000, 20, 215, 4.3]);
gun('nova', 'Nova', 'heavy', 1050, 900, 0, [120, 0.5, 68, 0.5, 0.6, 420, 8, 220, 1.9], 1.5);
gun('mag7', 'MAG-7', 'heavy', 1300, 900, 'CT', [130, 0.75, 71, 0.45, 0.6, 420, 5, 225, 2], 1.5);
gun('sawedoff', 'Sawed-Off', 'heavy', 1100, 900, 'T', [130, 0.75, 71, 0.4, 0.6, 350, 7, 210, 1.9], 1.5);
gun('xm1014', 'XM1014', 'heavy', 2000, 600, 0, [90, 0.8, 171, 0.55, 0.5, 420, 7, 215, 2.4], 1.5);
gun('m249', 'M249', 'heavy', 5200, 300, 0, [32, 0.8, 750, 0.97, 0.26, 1500, 100, 195, 3.5]);
gun('negev', 'Negev', 'heavy', 1700, 300, 0, [35, 0.71, 800, 0.97, 0.22, 1300, 150, 150, 3]);
/** Faca e granadas entram na tabela para a lista de abates achar nome e prêmio. */
WEAPON_LIST.push({ id: 'knife', name: 'Faca', price: 0, award: 1500, cat: 'knife' }, { id: 'he', name: 'Granada HE', price: 300, award: 300, cat: 'heavy' }, { id: 'fire', name: 'Molotov', price: 400, award: 300, cat: 'heavy' });
export const WEAPONS: Record<WeaponId, Weapon> = Object.fromEntries(WEAPON_LIST.map((w) => [w.id, w]));
export const GUN_LIST: Gun[] = Object.values(GUNS);
export const GUN_IX: Record<WeaponId, number> = Object.fromEntries(GUN_LIST.map((g, i) => [g.id, i]));
