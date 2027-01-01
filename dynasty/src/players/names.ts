export const FIRST = 'Aaron Adrian Aiden Alex Amari Andre Andrew Anthony Antwan Asher Austin Avery Ben Blake Brady Brandon Braxton Brayden Brock Bryce Byron Caleb Calvin Cam Camden Carson Carter Cedric Chance Charles Chase Chris Christian Clay Cody Colby Cole Colin Colton Connor Cooper Corey Cortez Dalton Damien Damon Dante Darius Darnell Darren David Davion Dawson DeAndre Demetrius Derek Desmond Devin Devon Dillon Dominic Donovan Drew Dylan Easton Eli Elijah Elliott Emmanuel Eric Ethan Evan Ezekiel Gabriel Garrett Gavin Grant Grayson Griffin Hayden Henry Hudson Hunter Ian Isaac Isaiah Ivan Jace Jack Jackson Jacob Jaden Jake Jalen Jamal James Jamir Jared Jason Javon Jaxon Jay Jaylen Jeremiah Jermaine Jerome Jesse Joel John Jonah Jonathan Jordan Joseph Josh Josiah Juan Julian Justin Kaden Kai Kareem Keegan Keenan Kendrick Kenny Kevin Khalil Kingston Kobe Kyle Kyler Lamar Landon Lawrence Leo Levi Liam Logan Lucas Luke Malachi Malcolm Malik Marcus Mario Mark Marquis Marshall Mason Matt Maurice Max Messiah Micah Michael Miles Mitchell Myles Nate Nathan Nick Noah Nolan Omar Oscar Owen Parker Patrick Peyton Preston Quentin Quincy Rashad Raymond Reggie Rhett Riley Robert Roman Ronnie Rory Ryan Ryder Sam Sawyer Sean Seth Shane Sione Solomon Spencer Stephen Sterling Tanner Tavita Terrance Terrell Theo Thomas Tobias Travis Trent Trevor Trey Tristan Troy Tucker Ty Tyler Tyrell Tyrone Victor Vincent Walker Walter Warren Wesley Will Wyatt Xavier Zach Zane Zion'.split(' ');
export const LAST = 'Abbott Adams Aldridge Alexander Allen Anderson Andrews Armstrong Arnold Atkins Austin Bailey Baker Baldwin Banks Barber Barnes Barnett Barrett Bates Battle Baxter Beasley Beck Bell Bennett Benson Berry Best Bishop Black Blackwell Blair Blake Bolden Bond Booker Boone Bowen Bowman Boyd Bradford Bradley Bradshaw Brady Branch Brewer Bridges Briggs Britt Brooks Brown Bryant Buchanan Buckner Burke Burns Burton Bush Butler Byrd Cain Caldwell Calhoun Callahan Campbell Cannon Carlson Carr Carroll Carson Carter Castillo Chambers Chandler Chapman Chavez Childs Clark Clay Clayton Cobb Cohen Cole Coleman Collins Conley Conner Cook Cooper Copeland Cox Crawford Crosby Cross Cruz Cummings Cunningham Curry Dalton Daniels Davenport Davidson Davis Dawson Day Dean Delgado Dennis Diaz Dixon Dorsey Douglas Doyle Drake Dudley Duncan Dunn Edwards Ellis Ellison English Evans Farmer Faulkner Ferguson Fields Fisher Fleming Fletcher Flores Floyd Ford Foster Fowler Fox Francis Franklin Frazier Freeman Fuller Gaines Garcia Gardner Garrett Gates George Gibbs Gibson Gilbert Giles Glenn Glover Gordon Graham Grant Graves Gray Green Greene Griffin Gross Hale Hall Hamilton Hampton Hancock Hardin Hardy Harmon Harper Harrington Harris Harrison Hart Harvey Hawkins Hayes Haynes Henderson Henry Herring Hicks Higgins Hill Hines Hinton Hodge Hoffman Holland Holloway Holmes Holt Hood Hooper Hopkins Horton House Houston Howard Howell Hubbard Hudson Huff Hughes Hunt Hunter Ingram Jackson Jacobs James Jefferson Jenkins Jennings Jensen Johns Johnson Jones Jordan Joseph Joyner Kaufusi Keller Kelley Kelly Kemp Kennedy Kent Kerr King Kirby Knight Knox Lamb Lambert Lancaster Lane Larson Lawson Leavitt Lee Leonard Lewis Lindsey Little Livingston Lloyd Logan Long Lopez Love Lowe Lucas Lynch Lyons Mack Maddox Malone Manning Marsh Marshall Martin Martinez Mason Massey Mathis Matthews Maxwell May Mays McBride McCall McCarthy McClain McCoy McCray McDaniel McDonald McGee McKay McKenzie McKinney McLaughlin McMillan McNeil Meadows Mercer Merritt Middleton Miles Miller Mills Mitchell Monroe Montgomery Moody Moore Morales Moran Morgan Morris Morrison Morton Moses Moss Mullins Murphy Murray Myers Nash Neal Nelson Newman Newton Nichols Nixon Noble Norman Norris Norwood Oliver Olson Osborne Owens Pace Page Palmer Parker Parks Parrish Patterson Patton Payne Pearson Perkins Perry Peters Phelps Phillips Pierce Pittman Poole Porter Potter Powell Powers Pratt Price Prince Pruitt Quinn Ramirez Ramsey Randall Randolph Ray Reed Reese Reeves Reid Reyes Reynolds Rhodes Rice Richards Richardson Riley Rivera Rivers Robbins Roberts Robertson Robinson Rodgers Rogers Roman Ross Rowe Russell Salas Sampson Sanders Saunders Savage Sawyer Schmidt Schultz Scott Sellers Sexton Sharp Shaw Shelton Shepherd Sherman Silva Simmons Simon Simpson Sims Singletary Singleton Skinner Slater Sloan Small Smith Snyder Solomon Sparks Spears Spencer Stafford Stanley Stanton Steele Stephens Stevens Stevenson Stewart Stokes Stone Strickland Strong Sullivan Summers Sutton Swanson Tate Taylor Terrell Terry Thomas Thompson Thornton Tillman Toleafoa Townsend Travis Trujillo Tucker Turner Tyler Underwood Valentine Vance Vaughn Vega Vincent Wade Walker Wallace Walls Walsh Walters Walton Ward Ware Warren Washington Waters Watkins Watson Watts Weaver Webb Weber Webster Weeks Welch Wells West Whitaker White Whitehead Whitfield Wiggins Wilcox Wilkerson Wilkins Williams Williamson Willis Wilson Winston Wise Wolfe Wood Woodard Woods Workman Wright Wyatt Yates York Young Zimmerman'.split(' ');
export interface Town { city: string; state: string; lat: number; lon: number }
/** state:share of the talent pool in percent:towns. The twelve biggest shares are mined, the rest split the remainder. */
const SRC = `TX:14.5:Houston 29.76 -95.37,Dallas 32.78 -96.80,Duncanville 32.65 -96.91,Katy 29.79 -95.82,Austin 30.27 -97.74,San Antonio 29.42 -98.49,Fort Worth 32.76 -97.33,Longview 32.50 -94.74,Lubbock 33.58 -101.86,Beaumont 30.08 -94.13,El Paso 31.76 -106.49,Allen 33.10 -96.67
FL:12.5:Miami 25.76 -80.19,Fort Lauderdale 26.12 -80.14,Tampa 27.95 -82.46,Orlando 28.54 -81.38,Jacksonville 30.33 -81.66,Lakeland 28.04 -81.95,Bradenton 27.50 -82.57,Tallahassee 30.44 -84.28,Pensacola 30.42 -87.22,West Palm Beach 26.72 -80.05
GA:8.7:Atlanta 33.75 -84.39,Buford 34.12 -84.00,Marietta 33.95 -84.55,Savannah 32.08 -81.09,Macon 32.84 -83.63,Valdosta 30.83 -83.28,Augusta 33.47 -81.97,Columbus 32.46 -84.99
CA:8.5:Los Angeles 34.05 -118.24,Long Beach 33.77 -118.19,Santa Ana 33.75 -117.87,Corona 33.88 -117.57,San Diego 32.72 -117.16,Oakland 37.80 -122.27,Sacramento 38.58 -121.49,Fresno 36.74 -119.79,Concord 37.98 -122.03
OH:4.2:Cleveland 41.50 -81.69,Columbus 39.96 -83.00,Cincinnati 39.10 -84.51,Akron 41.08 -81.52,Toledo 41.65 -83.54,Massillon 40.80 -81.52
AL:4.1:Birmingham 33.52 -86.80,Mobile 30.69 -88.04,Montgomery 32.37 -86.30,Hoover 33.41 -86.81,Huntsville 34.73 -86.59,Phenix City 32.47 -85.00
LA:3.6:New Orleans 29.95 -90.07,Baton Rouge 30.45 -91.19,Shreveport 32.53 -93.75,Lafayette 30.22 -92.02,Monroe 32.51 -92.12
NC:3.1:Charlotte 35.23 -80.84,Raleigh 35.78 -78.64,Greensboro 36.07 -79.79,Fayetteville 35.05 -78.88
MI:3.0:Detroit 42.33 -83.05,Grand Rapids 42.96 -85.67,Belleville 42.20 -83.49,Flint 43.01 -83.69
SC:2.5:Columbia 34.00 -81.03,Greenville 34.85 -82.40,Charleston 32.78 -79.93,Rock Hill 34.92 -81.03
VA:2.4:Virginia Beach 36.85 -75.98,Richmond 37.54 -77.44,Hampton 37.03 -76.35,Alexandria 38.80 -77.05
TN:2.3:Memphis 35.15 -90.05,Nashville 36.16 -86.78,Knoxville 35.96 -83.92,Chattanooga 35.05 -85.31
MS:2.2:Jackson 32.30 -90.18,Gulfport 30.37 -89.09,Starkville 33.45 -88.82,Hattiesburg 31.33 -89.29
PA:2.2:Philadelphia 39.95 -75.17,Pittsburgh 40.44 -79.99,Harrisburg 40.27 -76.88,Erie 42.13 -80.09
NJ:2.1:Newark 40.74 -74.17,Camden 39.93 -75.12,Montvale 41.05 -74.02
MD:1.9:Baltimore 39.29 -76.61,Hyattsville 38.96 -76.95,Olney 39.15 -77.07
IL:1.9:Chicago 41.88 -87.63,Joliet 41.53 -88.08,East St. Louis 38.62 -90.15
AZ:1.7:Phoenix 33.45 -112.07,Chandler 33.31 -111.84,Tucson 32.22 -110.97
IN:1.4:Indianapolis 39.77 -86.16,Fort Wayne 41.08 -85.14,Evansville 37.97 -87.57
OK:1.3:Oklahoma City 35.47 -97.52,Tulsa 36.15 -95.99
MO:1.3:St. Louis 38.63 -90.20,Kansas City 39.10 -94.58,Columbia 38.95 -92.33
AR:1.1:Little Rock 34.75 -92.29,Fayetteville 36.06 -94.16
KY:1.1:Louisville 38.25 -85.76,Lexington 38.04 -84.50
WA:1.1:Seattle 47.61 -122.33,Tacoma 47.25 -122.44,Spokane 47.66 -117.43
UT:1.1:Salt Lake City 40.76 -111.89,Provo 40.23 -111.66,Lehi 40.39 -111.85
CO:.8:Denver 39.74 -104.99,Aurora 39.73 -104.83,Colorado Springs 38.83 -104.82
NV:.8:Las Vegas 36.17 -115.14,Reno 39.53 -119.81
KS:.7:Wichita 37.69 -97.34,Overland Park 38.98 -94.67
WI:.7:Milwaukee 43.04 -87.91,Madison 43.07 -89.40
HI:.7:Honolulu 21.31 -157.86,Kahuku 21.68 -157.95
MN:.6:Minneapolis 44.98 -93.27,Rochester 44.02 -92.47
IA:.6:Des Moines 41.59 -93.62,Cedar Rapids 41.98 -91.67
NE:.5:Omaha 41.26 -95.93,Lincoln 40.81 -96.70
OR:.5:Portland 45.52 -122.68,Salem 44.94 -123.04
NY:.5:Brooklyn 40.68 -73.94,Buffalo 42.89 -78.88
CT:.4:Hartford 41.77 -72.67,Cheshire 41.50 -72.90
MA:.4:Boston 42.36 -71.06,Springfield 42.10 -72.59
DC:.4:Washington 38.91 -77.04
ID:.3:Boise 43.62 -116.20,Idaho Falls 43.49 -112.03
NM:.3:Albuquerque 35.08 -106.65,Las Cruces 32.32 -106.77
WV:.3:Charleston 38.35 -81.63,Huntington 38.42 -82.45
DE:.2:Wilmington 39.74 -75.55
ND:.2:Fargo 46.88 -96.79
SD:.2:Sioux Falls 43.54 -96.73
MT:.2:Billings 45.78 -108.50
WY:.1:Cheyenne 41.14 -104.82
NH:.1:Manchester 42.99 -71.46
RI:.1:Providence 41.82 -71.41
ME:.1:Portland 43.66 -70.26
VT:.1:Burlington 44.48 -73.21
AK:.1:Anchorage 61.22 -149.90`;
export const STATE_SHARE: Record<string, number> = {};
export const TOWNS: (Town & { w: number })[] = SRC.split('\n').flatMap((l) => {
  const i = l.indexOf(':'), j = l.indexOf(':', i + 1), state = l.slice(0, i), share = +l.slice(i + 1, j), list = l.slice(j + 1).split(',');
  STATE_SHARE[state] = share;
  return list.map((t) => { const m = /^(.*) (\S+) (\S+)$/.exec(t)!; return { city: m[1]!, state, lat: +m[2]!, lon: +m[3]!, w: share / list.length }; });
});
