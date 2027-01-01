/** ESPN code, city, nickname, main color, second color. */
export const NFL: readonly (readonly [string, string, string, string, string])[] = [
  ['ari', 'Arizona', 'Cardinals', '#97233f', '#ffb612'], ['atl', 'Atlanta', 'Falcons', '#a71930', '#000000'], ['bal', 'Baltimore', 'Ravens', '#241773', '#9e7c0c'], ['buf', 'Buffalo', 'Bills', '#00338d', '#c60c30'],
  ['car', 'Carolina', 'Panthers', '#0085ca', '#101820'], ['chi', 'Chicago', 'Bears', '#0b162a', '#c83803'], ['cin', 'Cincinnati', 'Bengals', '#fb4f14', '#000000'], ['cle', 'Cleveland', 'Browns', '#311d00', '#ff3c00'],
  ['dal', 'Dallas', 'Cowboys', '#041e42', '#869397'], ['den', 'Denver', 'Broncos', '#fb4f14', '#002244'], ['det', 'Detroit', 'Lions', '#0076b6', '#b0b7bc'], ['gb', 'Green Bay', 'Packers', '#203731', '#ffb612'],
  ['hou', 'Houston', 'Texans', '#03202f', '#a71930'], ['ind', 'Indianapolis', 'Colts', '#002c5f', '#a2aaad'], ['jax', 'Jacksonville', 'Jaguars', '#006778', '#d7a22a'], ['kc', 'Kansas City', 'Chiefs', '#e31837', '#ffb81c'],
  ['lv', 'Las Vegas', 'Raiders', '#101820', '#a5acaf'], ['lac', 'Los Angeles', 'Chargers', '#0080c6', '#ffc20e'], ['lar', 'Los Angeles', 'Rams', '#003594', '#ffa300'], ['mia', 'Miami', 'Dolphins', '#008e97', '#fc4c02'],
  ['min', 'Minnesota', 'Vikings', '#4f2683', '#ffc62f'], ['ne', 'New England', 'Patriots', '#002244', '#c60c30'], ['no', 'New Orleans', 'Saints', '#101820', '#d3bc8d'], ['nyg', 'New York', 'Giants', '#0b2265', '#a71930'],
  ['nyj', 'New York', 'Jets', '#125740', '#ffffff'], ['phi', 'Philadelphia', 'Eagles', '#004c54', '#a5acaf'], ['pit', 'Pittsburgh', 'Steelers', '#101820', '#ffb612'], ['sf', 'San Francisco', '49ers', '#aa0000', '#b3995d'],
  ['sea', 'Seattle', 'Seahawks', '#002244', '#69be28'], ['tb', 'Tampa Bay', 'Buccaneers', '#d50a0a', '#34302b'], ['ten', 'Tennessee', 'Titans', '#0c2340', '#4b92db'], ['wsh', 'Washington', 'Commanders', '#5a1414', '#ffb612'],
];
export const nflLogo = (code: string): string => `https://a.espncdn.com/i/teamlogos/nfl/500-dark/${code}.png`;
