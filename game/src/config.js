// Golden Hour GP — every tuning number, colour and name in one place.
// A sunset circuit racer: 3 laps, 5 cars, drift chains that charge a mini-turbo.
export const STEP = 1 / 60;
export const LAPS = 3;
export const RACERS = 5;

export const TRACK = {
  // Control points of the Sunset Ring circuit (x, z, metres). A closed loop with a
  // long start straight, a hairpin, an S-bend and a fast sweeping final corner.
  points: [
    [0, -260], [120, -250], [210, -190], [235, -100], [200, -10],
    [230, 90], [180, 180], [90, 230], [0, 210], [-90, 250],
    [-190, 220], [-250, 140], [-235, 40], [-270, -60], [-210, -160], [-110, -230],
  ],
  halfWidth: 8,
  samples: 1400,
  curbWidth: 1.2,
};

export const CAR = {
  topSpeed: 62,          // m/s, about 223 km/h
  accel: 30,
  brake: 52,
  drag: 0.35,
  offTrackDrag: 2.2,
  offTrackCap: 26,
  steerRate: 2.4,        // rad/s at low speed
  steerAtSpeed: 0.9,     // rad/s at top speed
  grip: 7.5,             // how fast slip angle returns to zero
  driftSlip: 0.55,       // slip angle where drifting starts
  driftCharge: 1.6,      // seconds of drift to a full charge
  turboBoost: 1.45,
  turboTime: 1.1,
  length: 4.4,
  width: 2.0,
};

export const AI = {
  // Pace bands (m/s cruise) per driver, slowest to fastest; rubber-banding moves
  // each band a little toward the player's progress so the field stays close.
  pace: [46, 48.5, 50, 51.5, 53],
  rubberBand: 0.09,      // fraction of the gap, per 100 m
  maxRubber: 6,          // m/s of help or hindrance, at most
  cornerSlow: 0.72,      // speed factor through the tightest corners
};

export const DRIVERS = [
  { name: 'YOU', color: 0xff5a3c, paint: '#ff5a3c', accent: '#ffd23e' },
  { name: 'NOVA', color: 0x2f7bff, paint: '#2f7bff', accent: '#7fe3ff' },
  { name: 'MIRA', color: 0xffc93e, paint: '#ffc93e', accent: '#ff7a3c' },
  { name: 'KAI', color: 0x35d07f, paint: '#35d07f', accent: '#d8ff7a' },
  { name: 'LUNA', color: 0xc05aff, paint: '#c05aff', accent: '#ff7ad9' },
];

export const PALETTE = {
  skyTop: '#2b3a6e',
  skyMid: '#e86a8a',
  skyHorizon: '#ffb347',
  sun: '#ffd98a',
  fog: '#f2a56b',
  grass: '#4d7a3a',
  grassDry: '#8a7a3d',
  asphalt: '#33363d',
  curbRed: '#d8443c',
  curbWhite: '#f2ede2',
  rail: '#e8e4da',
  railRed: '#c93a32',
  text: '#fff6e8',
  muted: '#ffd9a8',
  panel: 'rgba(24, 16, 40, 0.55)',
  panelBorder: 'rgba(255, 214, 150, 0.35)',
  accent: '#ffb347',
};

export const FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';
export const BEST_KEY = 'golden-hour-gp.best-lap-ms';
