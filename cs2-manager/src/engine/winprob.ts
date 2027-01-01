/** Chance do T vencer o round. Logística ajustada em rounds do próprio simulador (o peso da vida foi fixado à mão para o abate pesar mais que o dano); engine.calib.test.ts confere. */
export const WP = {
  // viés, vivos, vida, equipamento, tempo gasto, tempo x vantagem
  pre: [-0.06, 0.37, 0.8, 2.3, -0.22, 0.05],
  post: [-0.21, 0.74, 0.5, 1.93, 4.09, 0.7],
};
export const FEAT = new Float64Array(6);
/** hp somado por time, eq = valor das armas dos vivos em milhares de dólares */
export function wpFeat(t: number, aT: number, aCT: number, hpT: number, hpCT: number, eqT: number, eqCT: number, left: number, planted: boolean): void {
  const u = planted ? 1 - left / 40 : t / 115, lr = Math.log((aT + 0.35) / (aCT + 0.35));
  FEAT[0] = 1; FEAT[1] = lr * 2; FEAT[2] = Math.log((hpT + 40) / (hpCT + 40)); FEAT[3] = Math.log((eqT + 4) / (eqCT + 4)); FEAT[4] = planted ? u * u : u * u * u; FEAT[5] = (aT - aCT) * u;
}
export function winProb(t: number, aT: number, aCT: number, hpT: number, hpCT: number, eqT: number, eqCT: number, left: number, planted: boolean, defuse: number): number {
  if (aCT === 0) return 1;
  if (aT === 0 && !planted) return 0;
  if (planted && left < defuse) return 1;
  wpFeat(t, aT, aCT, hpT, hpCT, eqT, eqCT, left, planted);
  const w = planted ? WP.post : WP.pre; let z = 0; for (let i = 0; i < 6; i++) z += w[i]! * FEAT[i]!;
  if (aT === 0) return left > defuse + 7 ? 0.03 : 0.4;
  if (!planted && t > 108) z -= (t - 108) * 0.6;
  return 1 / (1 + Math.exp(-z));
}
