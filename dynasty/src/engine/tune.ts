/** Every calibrated number in one place. Logits unless noted. Targets: docs/superpowers/specs/2027-01-01-dynasty-design.md */
export const T = {
  /** how much one rating point is worth across every matchup */ sens: 0.45,
  /** how far a team can play above or below itself on a given day, rating points (sd) */ day: 1.6,
  crowd: 2,            // rating points for the home team at homeEdge 1
  // pass protection
  pressure: -1.05, pressureK: 0.05, blitzPressure: 0.95, sack: -1.5, sackK: 0.05,
  // throws: screen, short, medium, deep
  comp: [1.9, 1.06, 0.46, -0.44] as const, compQb: 0.055, compOpen: 0.032, compPressure: -0.75,
  int: [0.006, 0.015, 0.032, 0.05] as const, intQb: -0.05, intOpen: -0.02,
  yac: [7.2, 3.4, 3.0, 4.2] as const, yacK: 0.018, yacBreak: 0.05,
  // runs
  blockK: 0.055, stuff: -1.5, stuffPush: -1, gain: 3.6, gainPush: 0.42, breakTackle: 0.165, breakaway: 0.24,
  optionRead: 0.72, // the triple option hides the ball: a defense never fully sells out to stop the run
  expectRun: 0.9, expectPass: 0.55, // how much a predictable call costs
  // ball security
  fumRush: 0.011, fumRec: 0.011, fumSack: 0.1, fumLost: 0.5,
  flag: 0.083, injury: 0.0062,
  runoff: 32.5, // seconds between snaps with the clock running, neutral tempo
};
