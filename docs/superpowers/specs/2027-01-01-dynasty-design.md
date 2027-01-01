# Dynasty: web program builder

**Intent.** Everything from College Football 27's Dynasty mode except playing the games: recruiting, simulation, rankings, awards, stats and talent generation. Personal project, not commercial. If it ever goes public, real names and logos get replaced by generic ones.

**Goals.** UI in English. The 138 FBS schools of CFB 27 with official logos (loaded from ESPN's CDN, never stored in the repo, so going generic means editing `teams.json` and `logoUrl`). Fictional players whose ratings follow each program's in-game overall (69 to 91). Up to 30 seasons. Mobile first, dark, saved in the browser.

**Non-goals in v1.** Team Builder, custom conferences, online leagues, FCS schools. **Out for good:** Coach Mode, camera, sound.

**Anti-goal.** Random stats. Every stat line comes from a simulated play whose odds depend on the eleven on eleven matchup, tactics, fatigue and weather.

## Approaches considered

1. **Play by play (chosen by the user).** Matchups drive odds, stats fall out. Hardest to calibrate.
2. Drive by drive. Faster, player stats become allocation.
3. Score first, stats later. What the user asked to avoid.

## Calibration targets

Measured on 336 real FBS home games from six 2025 Saturdays (ESPN play by play): points 27.0 per team (sd 14.8), home margin +10.2 (includes early mismatches), total yards 378, completions 19.0 of 30.3 (62.7%), 7.49 yards per attempt, 35.9 rushes at 4.19 (sacks count as rushes), first downs 20, third down 39.7%, turnovers 1.26, interceptions 0.78, sacks about 1.8, penalties 6 for 53, drives 11.6 per team, 5.8 plays per drive.
Rush gain percentiles without sacks (1,5,10,25,50,75,90,95,99): -4 -2 -1 1 3 6 12 17 40. Completions: -2 1 2 5 9 15 26 36 60. Third down conversion by distance 1..10: .77 .62 .56 .48 .42 .37 .34 .32 .31 .29. Field goals by distance: 20s .93, 30s .83, 40-44 .75, 45-49 .64, 50-54 .55. Drive results: punt 35%, TD 27%, FG 10%, downs 7%, INT 6.5%, fumble 3.5%, missed FG 3%.
Margin sd should be near 15 for even spreads and 21 overall (Sides and Harvill).

Progression and recruiting numbers come from data mining of CFB 27 and are not verified in game. Dynasty Point prices, weekly hour totals and pipeline weight are our own estimates.

## Graph

`data -> players -> engine -> season -> recruiting -> program -> world -> ui`. Each node has one builder and one separate validator (`src/<node>/*.test.ts`, run in order by `npm run graph`). A failing node blocks the ones after it and only that node goes back.

## Changes made while building

- 4 and 5 star recruits start about 2 overall points above the published averages. With the original numbers the top programs lost their edge over 30 seasons.
- A defense never fully reads the triple option (`optionRead`). Without it, flexbone teams lost a touchdown a game.
- Heisman voting weighs position, so quarterbacks win most years.
- Walk-ons fill any position left empty after the offseason.
