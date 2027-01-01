/** lat, lon, share of the recruiting class in percent (approximate beyond the top twelve). */
export const STATES: Record<string, [number, number, number]> = {
  AL: [32.8, -86.8, 4.1], AK: [61.2, -149.9, 0.05], AZ: [33.4, -112, 1.9], AR: [34.8, -92.3, 1.1], CA: [35.4, -119.2, 8.5], CO: [39.6, -105, 1], CT: [41.6, -72.7, 0.5], DE: [39.2, -75.5, 0.2], FL: [28, -81.7, 12.5], GA: [33.1, -83.9, 8.7],
  HI: [21.3, -157.8, 0.6], ID: [43.6, -116.2, 0.3], IL: [41, -88.5, 2.1], IN: [39.9, -86.2, 1.7], IA: [42, -93.5, 0.7], KS: [38.5, -97, 0.7], KY: [38, -85, 0.9], LA: [30.6, -91.6, 3.6], ME: [44.3, -69.8, 0.05], MD: [39.1, -76.8, 1.9],
  MA: [42.3, -71.5, 0.5], MI: [42.6, -84, 3], MN: [45, -93.5, 0.8], MS: [32.6, -89.7, 2], MO: [38.5, -92.3, 1.5], MT: [46.6, -111, 0.1], NE: [41, -97, 0.5], NV: [36.3, -115.3, 0.8], NH: [43.2, -71.5, 0.05], NJ: [40.3, -74.5, 2],
  NM: [34.7, -106.5, 0.3], NY: [41.5, -74.5, 1], NC: [35.6, -79.5, 3.1], ND: [46.9, -98.5, 0.1], OH: [40.2, -82.7, 4.2], OK: [35.5, -97, 1.4], OR: [44.6, -122.9, 0.5], PA: [40.4, -77.5, 2.1], RI: [41.7, -71.5, 0.05], SC: [33.9, -80.9, 2.5],
  SD: [43.6, -97.5, 0.1], TN: [35.7, -86.6, 2.3], TX: [31, -97, 14.5], UT: [40.5, -111.9, 1], VT: [44.2, -72.7, 0.02], VA: [37.4, -77.8, 2.4], WA: [47.4, -122, 1.2], WV: [38.6, -81, 0.3], WI: [43.6, -89.3, 0.9], WY: [42.5, -106, 0.05],
};
const NAMES = 'Alabama|Alaska|Arizona|Arkansas|California|Colorado|Connecticut|Delaware|Florida|Georgia|Hawaii|Idaho|Illinois|Indiana|Iowa|Kansas|Kentucky|Louisiana|Maine|Maryland|Massachusetts|Michigan|Minnesota|Mississippi|Missouri|Montana|Nebraska|Nevada|New Hampshire|New Jersey|New Mexico|New York|North Carolina|North Dakota|Ohio|Oklahoma|Oregon|Pennsylvania|Rhode Island|South Carolina|South Dakota|Tennessee|Texas|Utah|Vermont|Virginia|Washington|West Virginia|Wisconsin|Wyoming'.split('|');
/** Same order as the table above. */
export const STATE_NAME: Record<string, string> = Object.fromEntries(Object.keys(STATES).map((code, i) => [code, NAMES[i]!]));
