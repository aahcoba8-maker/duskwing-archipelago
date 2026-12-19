// Duskwing Archipelago: world layout, palette and mission tuning.
// One place for every number the island, runway and rings are built from.

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const FOCAL = 920; // perspective focal length in pixels

export const SUN_AZIMUTH = 318; // degrees, low in the north-west
export const SUN_ELEVATION = 8;

// Blue hour after the storm: deep teal-navy overhead breaking to gold
// at the horizon, wet dark greens, a sea that reflects the lights.
export const PALETTE = {
  skyTop: "#0b1e3a",
  skyMid: "#17456b",
  skyLow: "#c96a3a",
  skyGlow: "#ffb347",
  sunCore: "#fff3c4",
  seaDeep: "#0a2e4a",
  seaShallow: "#14607a",
  sand: "#c9a877",
  grassLow: "#2e7a4e",
  grassHigh: "#1d5238",
  hillWarm: "#4a8a52",
  rock: "#6e6258",
  river: "#1d8ab0",
  asphalt: "#262b36",
  cream: "#fff2d8",
  coral: "#e4572e",
  navy: "#1d3557",
  gold: "#ffc93c",
  teal: "#2ee6c8",
  ink: "#0d1830",
  panel: "#101a2e",
  amber: "#ffb347",
  flare: "#ff7a1e",
};

// The main island is an ellipse; hills rise on its north-west shoulder.
export const ISLAND = { cx: 0, cz: 0, rx: 2500, rz: 2100, baseHeight: 175 };
export const HILLS = [
  { x: -900, z: -700, height: 300, spread: 950 },
  { x: -150, z: -1150, height: 235, spread: 800 },
  { x: 750, z: -550, height: 175, spread: 720 },
  { x: -1400, z: 250, height: 165, spread: 700 },
  { x: 250, z: -250, height: 120, spread: 900 },
];
export const ISLETS = [
  { x: -3500, z: -1900, r: 720, height: 130 },
  { x: 3700, z: -2500, r: 860, height: 150 },
  { x: -3200, z: 2600, r: 640, height: 105 },
  { x: 4300, z: 1900, r: 780, height: 120 },
  { x: -900, z: -3600, r: 900, height: 140 },
];

// The river runs from the high hills down to the south coast.
export const RIVER = [
  [-520, -980], [-380, -620], [-620, -260], [-300, 120],
  [-520, 520], [-160, 880], [120, 1240], [330, 1620], [420, 2050],
];

// Coastal runway, north-south; land heading 360, approach from the south.
export const RUNWAY = {
  cx: 1250, cz: 1050, length: 1500, width: 104, elevation: 10, heading: 0,
};
export const TOWN = { cx: 800, cz: 1380, radius: 330 };
export const LIGHTHOUSE = { x: 1980, z: 1620, height: 150 };
export const HARBOUR = { x: 430, z: 2320 };
// Stranded fishing boat off the lighthouse point, orange flare burning.
export const RESCUE_BOAT = { x: 1960, z: 1960 };

// Eight rings: a circuit of the island, then home to the runway.
export const RING_RADIUS = 112;
export const RINGS = [
  { x: 0, y: 350, z: 1580 },
  { x: -680, y: 405, z: 640 },
  { x: -1280, y: 440, z: -360 },
  { x: -460, y: 475, z: -1280 },
  { x: 660, y: 455, z: -1380 },
  { x: 1520, y: 415, z: -660 },
  { x: 1780, y: 365, z: 360 },
  { x: 1520, y: 310, z: 1280 },
];

export const START = {
  x: -420, y: 335, z: 3050, heading: 12, speed: 96, throttle: 0.62,
};
export const TUNING = {
  stallSpeed: 54, // knots; below this the nose drops
  cruiseSpeed: 96,
  maxSpeed: 152,
  boostSpeed: 172,
  approachSpeed: 66,
  fuelBurnPerSecond: 0.22, // percent at full throttle
  ringScore: 1000,
  centreBonus: 250,
};
export const CONTROLS_LINE =
  "W/S throttle · A/D bank · ↑/↓ pitch · B drop crate · C cockpit · Space boost";
