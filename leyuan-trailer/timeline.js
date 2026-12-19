export const BPM=120, BEAT=.5, BAR=2, DUR=36;
export const b=n=>n*BEAT;
// [cut, name, ride, in, out], values after ride are seconds on the ride clock.
const edit=[
  [0, 'flyby', 'tower', 37.95,41.70],
  [3.75, 'catch', 'tower', 41.70,43.15],
  [4.5, 'drop', 'tower', 43.15,58.4],
  [7.5, 'crest', 'coaster',34.3,37],
  [9, 'plunge', 'coaster',37,42.8],
  [11.5, 'bridge', 'coaster',42.8,45.6],
  [13.5, 'roll', 'coaster',64.3,66.9],
  [15.5,'spray','coaster',71.45,73.05],
  [17,'pass','pendulum',50.4,52.9],
  [19.5,'inversion','pendulum',56.3,59.5],
  [22,'corridor','haunted',23.2,24.7],
  [23.5,'hands','haunted',19.56,21.06],
  [25,'bats','haunted',47.28,48.28],
  [26,'gate','haunted',59.27,60.77],
  [27.5,'approach','haunted',68.39,69.39],
  [28.5,'wheel','exterior',0,2],
  [30.5,'wish','wheel',49.5,55]
];
export const SHOTS=edit.map(([t0,id,ride,start,end],i)=>({t0,t1:edit[i+1]?.[0]??DUR,id,ride,start,end}));
export const HOLDS=[],DROPS=[4.5];
export const CUES=[{t:1.55,sfx:'jet'},{t:3.75,sfx:'catch'},{t:4.5,sfx:'fall'},{t:32.6,sfx:'title'}];
export function shotAt(t){return SHOTS.find(s=>s.t1>t)||SHOTS.at(-1)}
