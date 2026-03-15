// ═══════════════════════════════════════════════════════════════════════════════
// PART 1 — CORE ENGINE SETUP
// ═══════════════════════════════════════════════════════════════════════════════
const CREATOR = 'ABID';
const W = () => window.innerWidth;
const H = () => window.innerHeight;

const renderer = new THREE.WebGLRenderer({antialias:true, powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(W(), H());
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.getElementById('canvas-container').appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x000005);
scene.fog = new THREE.FogExp2(0x000005, 0.00002);

const camera = new THREE.PerspectiveCamera(60, W()/H(), 0.01, 100000);
camera.position.set(0, 200, 400);
camera.lookAt(0, 0, 0);

window.addEventListener('resize', () => {
  camera.aspect = W()/H();
  camera.updateProjectionMatrix();
  renderer.setSize(W(), H());
});

// Global lights
scene.add(new THREE.AmbientLight(0x111133, 1.5));
const gcLight = new THREE.PointLight(0xFF8833, 2.0, 6000);
scene.add(gcLight);
const sunLight = new THREE.PointLight(0xFFEEAA, 0, 800);
sunLight.castShadow = true;
sunLight.shadow.mapSize.width = sunLight.shadow.mapSize.height = 2048;
scene.add(sunLight);

// ── Shared globals (exposed on window so astroplayer.js can read/write them) ──
var currentMode = null;
var sceneObjects = [];
var allClickable = [];
var labelEls = [];
var paused = false;
var orbitSpeed = 1;
var labelsVisible = true;
var dialogOpen = false;
var camAnim = null;
var camLookTarget = new THREE.Vector3(0,0,0);
var spherical = {theta:0.6, phi:1.1, radius:400};
var isDragging = false, prevMouse = {x:0,y:0};
var velocity = {theta:0, phi:0};
var clickBlocked = false;
const DAMPING = 0.88;
const mouse = new THREE.Vector2();
const raycaster = new THREE.Raycaster();

// ═══════════════════════════════════════════════════════════════════════════════
// PART 2 — SOLAR SYSTEM DATA
// ═══════════════════════════════════════════════════════════════════════════════
const SOLAR_DATA = [
  {name:'Sun',type:'G-TYPE MAIN SEQUENCE STAR',icon:'☀️',radius:7,orbitR:0,speed:0,tilt:0,
   colors:[0xFFF5A0,0xFFAA00,0xFF4400],emissive:0xFF6600,emissiveI:1.5,isSun:true,
   stats:[{label:'Diameter',value:'1,392,700 km'},{label:'Mass',value:'1.989×10³⁰ kg'},
          {label:'Surface Temp',value:'5,778 K'},{label:'Core Temp',value:'15,000,000 K'},
          {label:'Age',value:'4.6 Billion Yrs'},{label:'Type',value:'G2V Yellow Dwarf'}],
   desc:'The Sun is the star at the center of our Solar System — a G-type main-sequence star generating energy through nuclear fusion of hydrogen into helium.',
   moons:[], ringColor:null},
  {name:'Mercury',type:'TERRESTRIAL PLANET',icon:'🪨',radius:0.9,orbitR:18,speed:0.0174,tilt:0.034,
   colors:[0xAAAAAA,0x888888,0x666666],emissive:0x222222,emissiveI:0.05,
   stats:[{label:'Diameter',value:'4,879 km'},{label:'Orbit Period',value:'88 Days'},
          {label:'Distance',value:'0.39 AU'},{label:'Temp Range',value:'-180 to 430°C'},
          {label:'Moons',value:'0'},{label:'Gravity',value:'3.7 m/s²'}],
   desc:'Mercury is the smallest planet and closest to the Sun. Its surface is heavily cratered with extreme temperature swings due to virtually no atmosphere.',
   moons:[], ringColor:null},
  {name:'Venus',type:'TERRESTRIAL PLANET',icon:'🌕',radius:1.4,orbitR:26,speed:0.0126,tilt:177.4,
   colors:[0xFFDD88,0xCC9933,0xAA7722],emissive:0x8B6914,emissiveI:0.2,
   stats:[{label:'Diameter',value:'12,104 km'},{label:'Orbit Period',value:'225 Days'},
          {label:'Distance',value:'0.72 AU'},{label:'Surface Temp',value:'465°C'},
          {label:'Atmosphere',value:'96.5% CO₂'},{label:'Pressure',value:'92 atm'}],
   desc:'Venus is the hottest planet due to a runaway greenhouse effect. It rotates retrograde — the Sun rises in the west. Its thick CO₂ atmosphere creates crushing pressures.',
   moons:[], ringColor:null},
  {name:'Earth',type:'TERRESTRIAL PLANET',icon:'🌍',radius:1.5,orbitR:36,speed:0.01,tilt:23.5,
   colors:[0x1166AA,0x228833,0x0044AA],emissive:0x001133,emissiveI:0.08,
   stats:[{label:'Diameter',value:'12,742 km'},{label:'Orbit Period',value:'365.25 Days'},
          {label:'Distance',value:'1.00 AU'},{label:'Surface Temp',value:'-88 to 58°C'},
          {label:'Atmosphere',value:'78% N₂, 21% O₂'},{label:'Moons',value:'1 (Luna)'}],
   desc:'Earth is the only known planet harboring life. Its liquid water oceans, oxygen-rich atmosphere, and magnetic field create a unique biosphere.',
   moons:[{name:'Luna',orbitR:3.2,radius:0.38,colors:[0xAAAAAA,0x888888],speed:0.05}], ringColor:null,
   hideInSolar:true},
  {name:'Mars',type:'TERRESTRIAL PLANET',icon:'🔴',radius:1.1,orbitR:48,speed:0.0081,tilt:25.2,
   colors:[0xCC3300,0xAA2200,0x882200],emissive:0x4a1000,emissiveI:0.08,
   stats:[{label:'Diameter',value:'6,779 km'},{label:'Orbit Period',value:'687 Days'},
          {label:'Distance',value:'1.52 AU'},{label:'Surface Temp',value:'-125 to 20°C'},
          {label:'Moons',value:'2 (Phobos, Deimos)'},{label:'Olympus Mons',value:'21.9 km tall'}],
   desc:'Mars hosts Olympus Mons — the tallest volcano in the Solar System. Evidence of ancient river valleys suggests liquid water once flowed on its surface.',
   moons:[{name:'Phobos',orbitR:2.5,radius:0.22,colors:[0x998877,0x776655],speed:0.09},
          {name:'Deimos',orbitR:3.5,radius:0.18,colors:[0x887766,0x665544],speed:0.06}], ringColor:null},
  {name:'Jupiter',type:'GAS GIANT',icon:'🟠',radius:4.2,orbitR:70,speed:0.0044,tilt:3.1,
   colors:[0xCC8833,0xAA6622,0xEEAA55],emissive:0x3a1a00,emissiveI:0.08,
   stats:[{label:'Diameter',value:'139,820 km'},{label:'Orbit Period',value:'11.86 Yrs'},
          {label:'Distance',value:'5.20 AU'},{label:'Wind Speed',value:'620 km/h'},
          {label:'Moons',value:'95 known'},{label:'Great Red Spot',value:'>350 year storm'}],
   desc:'Jupiter is the largest planet — so massive it could contain all other planets combined. Its Great Red Spot is a storm larger than Earth raging for over 350 years.',
   moons:[{name:'Io',orbitR:6.5,radius:0.42,colors:[0xFFDD44,0xCC9900],speed:0.07},
          {name:'Europa',orbitR:8.0,radius:0.38,colors:[0xCCDDEE,0xAABBCC],speed:0.055},
          {name:'Ganymede',orbitR:9.8,radius:0.52,colors:[0xAA9988,0x887766],speed:0.04},
          {name:'Callisto',orbitR:11.5,radius:0.48,colors:[0x887766,0x665544],speed:0.03}], ringColor:null},
  {name:'Saturn',type:'GAS GIANT',icon:'🪐',radius:3.6,orbitR:95,speed:0.00325,tilt:26.7,
   colors:[0xEEDD99,0xCCBB66,0xAA9944],emissive:0x4a3a10,emissiveI:0.08,
   stats:[{label:'Diameter',value:'116,460 km'},{label:'Orbit Period',value:'29.46 Yrs'},
          {label:'Distance',value:'9.58 AU'},{label:'Ring Span',value:'282,000 km'},
          {label:'Moons',value:'146 known'},{label:'Density',value:'0.687 g/cm³'}],
   desc:'Saturn\'s iconic ring system is made of ice and rock particles. It is the least dense planet — it would float on water.',
   moons:[{name:'Titan',orbitR:7.5,radius:0.55,colors:[0xDDAA55,0xBB8833],speed:0.035},
          {name:'Enceladus',orbitR:5.5,radius:0.28,colors:[0xEEEEFF,0xCCCCDD],speed:0.055}], ringColor:0xCCBB66},
  {name:'Uranus',type:'ICE GIANT',icon:'🔵',radius:2.4,orbitR:118,speed:0.00228,tilt:97.8,
   colors:[0x55DDDD,0x33BBBB,0x119999],emissive:0x0a4444,emissiveI:0.15,
   stats:[{label:'Diameter',value:'50,724 km'},{label:'Orbit Period',value:'84 Yrs'},
          {label:'Distance',value:'19.2 AU'},{label:'Axial Tilt',value:'97.8°'},
          {label:'Moons',value:'28 known'},{label:'Temp',value:'-224°C'}],
   desc:'Uranus rotates on its side with an axial tilt of 98°, likely caused by a massive ancient collision. It is an ice giant composed mainly of water, methane, and ammonia ices.',
   moons:[{name:'Titania',orbitR:5.0,radius:0.32,colors:[0xBBCCDD,0x99AABB],speed:0.04},
          {name:'Oberon',orbitR:6.2,radius:0.30,colors:[0xAABBCC,0x8899AA],speed:0.03}], ringColor:0x55DDDD},
  {name:'Neptune',type:'ICE GIANT',icon:'🌀',radius:2.2,orbitR:140,speed:0.00182,tilt:28.3,
   colors:[0x2233CC,0x1122AA,0x334488],emissive:0x050a40,emissiveI:0.2,
   stats:[{label:'Diameter',value:'49,244 km'},{label:'Orbit Period',value:'165 Yrs'},
          {label:'Distance',value:'30.1 AU'},{label:'Wind Speed',value:'2,100 km/h'},
          {label:'Moons',value:'16 known'},{label:'Triton',value:'Retrograde orbit'}],
   desc:'Neptune has the strongest winds in the Solar System. Its largest moon Triton orbits retrograde, suggesting it was captured from the Kuiper Belt.',
   moons:[{name:'Triton',orbitR:5.5,radius:0.38,colors:[0xCCDDEE,0xAABBCC],speed:-0.04}], ringColor:null},
];

const ASTEROID_DATA = [
  {name:'Ceres',type:'DWARF PLANET',icon:'🪨',radius:0.55,orbitR:58,speed:0.0065,tilt:4,
   colors:[0x999988,0x777766,0x555544],emissive:0x111111,emissiveI:0.03,
   stats:[{label:'Diameter',value:'939 km'},{label:'Orbit Period',value:'4.6 Yrs'},
          {label:'Distance',value:'2.77 AU'},{label:'Water Ice',value:'Confirmed subsurface'},
          {label:'Bright Spots',value:'Sodium carbonate'},{label:'Mission',value:'NASA Dawn'}],
   desc:'Ceres is the largest object in the asteroid belt. NASA\'s Dawn spacecraft revealed bright spots of sodium carbonate on its surface.',
   moons:[], ringColor:null},
  {name:'Pluto',type:'DWARF PLANET — KUIPER BELT',icon:'🌑',radius:0.45,orbitR:165,speed:0.00115,tilt:122.5,
   colors:[0xCCBBAA,0xAA9988,0x887766],emissive:0x111100,emissiveI:0.02,
   stats:[{label:'Diameter',value:'2,376 km'},{label:'Orbit Period',value:'248 Yrs'},
          {label:'Distance',value:'39.5 AU'},{label:'Surface Temp',value:'-233°C'},
          {label:'Moons',value:'5 (Charon)'},{label:'Feature',value:'Heart-shaped N₂ plain'}],
   desc:'Pluto was reclassified as a dwarf planet in 2006. NASA\'s New Horizons revealed a heart-shaped nitrogen ice plain and towering ice mountains.',
   moons:[], ringColor:null},
];

// ═══════════════════════════════════════════════════════════════════════════════
// PART 3 — MILKY WAY DATA
// ═══════════════════════════════════════════════════════════════════════════════
const MW_ARMS = [
  {name:'Norma Arm',        color:0xFF6644, angle:0.0,  wind:1.0},
  {name:'Scutum-Centaurus', color:0xFFAA44, angle:1.57, wind:1.0},
  {name:'Sagittarius Arm',  color:0xAADDFF, angle:3.14, wind:1.0},
  {name:'Perseus Arm',      color:0xAAFFCC, angle:4.71, wind:1.0},
  {name:'Orion Arm',        color:0xFFFFAA, angle:5.50, wind:0.4},
  {name:'3kpc Arm',         color:0xFF99CC, angle:0.78, wind:0.5},
];

const MW_STARS_DATA = [
  {name:'Sagittarius A*',type:'SUPERMASSIVE BLACK HOLE',icon:'⚫',color:0xFF4400,radius:8,galX:0,galZ:0,
   stats:[{label:'Mass',value:'4.1 Million M☉'},{label:'Schwarzschild R',value:'12.4 million km'},
          {label:'Distance from Sun',value:'26,000 ly'},{label:'Event Horizon',value:'0.08 AU'},
          {label:'Nobel Prize',value:'2020'},{label:'First Image',value:'EHT 2022'}],
   desc:'Sagittarius A* is the supermassive black hole at the center of the Milky Way. In 2022 the Event Horizon Telescope captured its first direct image.'},
  {name:'Alpha Centauri',type:'TRIPLE STAR SYSTEM',icon:'⭐',color:0xFFEE88,radius:3.5,galX:0.08,galZ:0.06,
   stats:[{label:'Distance',value:'4.37 light-years'},{label:'Stars',value:'3 (A, B + Proxima)'},
          {label:'Alpha Cen A',value:'G2V — 1.1 M☉'},{label:'Alpha Cen B',value:'K1V — 0.9 M☉'},
          {label:'Proxima',value:'M5Ve — 0.12 M☉'},{label:'Exoplanet',value:'Proxima b'}],
   desc:'The nearest star system to our Sun. Proxima Centauri hosts Proxima b — a potentially habitable exoplanet in the habitable zone.'},
  {name:'Sirius',type:'BINARY STAR — A1V + DA2',icon:'💫',color:0xCCEEFF,radius:3.8,galX:0.09,galZ:-0.05,
   stats:[{label:'Distance',value:'8.6 light-years'},{label:'Sirius A',value:'2.02 M☉, 9,940 K'},
          {label:'Sirius B',value:'White Dwarf 1.02 M☉'},{label:'Luminosity',value:'25.4 L☉'},
          {label:'Magnitude',value:'-1.46 (brightest)'},{label:'Orbital Period',value:'50.1 years'}],
   desc:'Sirius is the brightest star in the night sky. Ancient Egyptians used its heliacal rising to predict the annual Nile floods.'},
  {name:'Betelgeuse',type:'RED SUPERGIANT — M1-M2 Ia',icon:'🔴',color:0xFF4400,radius:5.5,galX:-0.06,galZ:0.12,
   stats:[{label:'Distance',value:'~700 light-years'},{label:'Mass',value:'16.5–19 M☉'},
          {label:'Radius',value:'~887 R☉'},{label:'Temperature',value:'3,500 K'},
          {label:'Luminosity',value:'~100,000 L☉'},{label:'Status',value:'Pre-supernova'}],
   desc:'Betelgeuse is a red supergiant nearing the end of its life. It will explode as a Type II supernova — possibly visible in daylight.'},
  {name:'Rigel',type:'BLUE SUPERGIANT — B8 Ia',icon:'🔵',color:0x8899FF,radius:4.5,galX:-0.07,galZ:-0.10,
   stats:[{label:'Distance',value:'~860 light-years'},{label:'Mass',value:'~21 M☉'},
          {label:'Radius',value:'~78.9 R☉'},{label:'Temperature',value:'12,100 K'},
          {label:'Luminosity',value:'~120,000 L☉'},{label:'Magnitude',value:'0.13'}],
   desc:'Rigel is the brightest star in Orion and one of the most luminous in the Milky Way. It is actually a multiple star system with at least 4 components.'},
  {name:'Eta Carinae',type:'LUMINOUS BLUE VARIABLE',icon:'💥',color:0xFFCC44,radius:5.0,galX:-0.18,galZ:-0.22,
   stats:[{label:'Distance',value:'~7,500 light-years'},{label:'Mass',value:'100–150 M☉'},
          {label:'Luminosity',value:'~5 Million L☉'},{label:'Temperature',value:'~36,000 K'},
          {label:'Great Eruption',value:'1837–1856'},{label:'Status',value:'Hypernova candidate'}],
   desc:'Eta Carinae is one of the most massive and luminous star systems known. When it explodes it may produce a hypernova or gamma-ray burst visible from Earth.'},
  {name:'Vega',type:'MAIN SEQUENCE — A0Va',icon:'✨',color:0xDDEEFF,radius:3.0,galX:0.04,galZ:0.08,
   stats:[{label:'Distance',value:'25.04 light-years'},{label:'Mass',value:'2.135 M☉'},
          {label:'Radius',value:'2.362 R☉'},{label:'Temperature',value:'9,602 K'},
          {label:'Luminosity',value:'40.12 L☉'},{label:'Note',value:'Future North Star'}],
   desc:'Vega is the 5th brightest star in the night sky. It was the northern pole star around 12,000 BC and will be again around 13,727 AD.'},
  {name:'Omega Centauri',type:'GLOBULAR CLUSTER — NGC 5139',icon:'🌟',color:0xFFDDAA,radius:4.8,galX:-0.28,galZ:0.35,
   stats:[{label:'Distance',value:'~17,090 light-years'},{label:'Stars',value:'~10 Million'},
          {label:'Diameter',value:'~150 light-years'},{label:'Age',value:'~12 Billion Years'},
          {label:'Mass',value:'~4 Million M☉'},{label:'Type',value:'Largest MW globular'}],
   desc:'Omega Centauri is the largest globular cluster in the Milky Way. Some astronomers believe it may be the stripped core of a dwarf galaxy absorbed billions of years ago.'},
  {name:'Orion Nebula',type:'STELLAR NURSERY — HII REGION',icon:'🌌',color:0xFF88CC,radius:4.2,galX:-0.05,galZ:0.09,
   stats:[{label:'Distance',value:'~1,344 light-years'},{label:'Diameter',value:'~24 light-years'},
          {label:'Mass',value:'~2,000 M☉'},{label:'Temperature',value:'~10,000 K'},
          {label:'New Stars',value:'~700 young objects'},{label:'Visibility',value:'Naked eye — M42'}],
   desc:'The Orion Nebula is a giant cloud of gas and dust where new stars are actively forming. It is the nearest large star-forming region to Earth.'},
  {name:'Crab Nebula',type:'SUPERNOVA REMNANT',icon:'💫',color:0xFF6688,radius:3.5,galX:0.03,galZ:0.14,
   stats:[{label:'Distance',value:'~6,500 light-years'},{label:'Supernova Date',value:'1054 AD'},
          {label:'Expansion Speed',value:'~1,500 km/s'},{label:'Diameter',value:'~11 light-years'},
          {label:'Pulsar',value:'30 rotations/second'},{label:'Energy',value:'~100,000 L☉'}],
   desc:'The Crab Nebula is the remnant of a supernova recorded in 1054 AD. At its center is a pulsar spinning 30 times per second powering the entire nebula.'},
  {name:'Pleiades',type:'OPEN STAR CLUSTER — M45',icon:'✨',color:0xAADDFF,radius:3.8,galX:0.06,galZ:0.11,
   stats:[{label:'Distance',value:'~444 light-years'},{label:'Stars',value:'~1,000'},
          {label:'Age',value:'~100 Million Years'},{label:'Diameter',value:'~43 light-years'},
          {label:'Naked Eye',value:'Seven Sisters'},{label:'Nebulosity',value:'Merope Nebula'}],
   desc:'The Pleiades or Seven Sisters is one of the nearest and most famous open star clusters, dominated by hot blue stars surrounded by a reflection nebula.'},
  {name:'Proxima b',type:'EXOPLANET — HABITABLE ZONE',icon:'🌍',color:0x44AAFF,radius:2.5,galX:0.082,galZ:0.058,
   stats:[{label:'Distance',value:'4.24 light-years'},{label:'Host Star',value:'Proxima Centauri'},
          {label:'Orbital Period',value:'11.2 Earth days'},{label:'Mass',value:'≥1.07 Earth masses'},
          {label:'Habitable Zone',value:'Yes'},{label:'Discovery',value:'2016 — ESO'}],
   desc:'Proxima Centauri b is the closest known exoplanet to Earth, orbiting in the habitable zone. It is the primary target for future interstellar missions like Breakthrough Starshot.'},
];

// ═══════════════════════════════════════════════════════════════════════════════
// PART 4 — OTHER GALAXIES DATA
// ═══════════════════════════════════════════════════════════════════════════════
const GALAXIES_DATA = [
  {name:'Andromeda Galaxy',type:'SPIRAL GALAXY — M31',icon:'🌌',color:0xAABBFF,radius:60,
   pos:[0,0,0],
   stats:[{label:'Distance',value:'2.537 Million ly'},{label:'Diameter',value:'220,000 ly'},
          {label:'Stars',value:'~1 Trillion'},{label:'Mass',value:'~1.5×10¹² M☉'},
          {label:'Collision',value:'In ~4.5 Billion years'},{label:'Satellites',value:'~35 dwarf galaxies'}],
   desc:'The Andromeda Galaxy is the nearest large galaxy to the Milky Way. It is on a collision course with our galaxy and will merge in about 4.5 billion years to form a giant elliptical galaxy.'},
  {name:'Triangulum Galaxy',type:'SPIRAL GALAXY — M33',icon:'🌀',color:0xAAFFCC,radius:35,
   pos:[220,20,-80],
   stats:[{label:'Distance',value:'2.73 Million ly'},{label:'Diameter',value:'~60,000 ly'},
          {label:'Stars',value:'~40 Billion'},{label:'Mass',value:'~5×10¹⁰ M☉'},
          {label:'Type',value:'Unbarred spiral'},{label:'Group',value:'Local Group member'}],
   desc:'The Triangulum Galaxy is the third-largest in the Local Group. It is one of the most distant objects visible to the naked eye under perfect conditions.'},
  {name:'Large Magellanic Cloud',type:'IRREGULAR DWARF GALAXY',icon:'☁️',color:0xFFEEAA,radius:28,
   pos:[-180,-60,120],
   stats:[{label:'Distance',value:'~160,000 ly'},{label:'Diameter',value:'~14,000 ly'},
          {label:'Stars',value:'~30 Billion'},{label:'Mass',value:'~1×10¹⁰ M☉'},
          {label:'Satellite of',value:'Milky Way'},{label:'Feature',value:'Tarantula Nebula'}],
   desc:'The Large Magellanic Cloud is a satellite galaxy of the Milky Way visible to the naked eye from the Southern Hemisphere. It contains the Tarantula Nebula — the most active star-forming region in the Local Group.'},
  {name:'Small Magellanic Cloud',type:'IRREGULAR DWARF GALAXY',icon:'☁️',color:0xFFDDAA,radius:20,
   pos:[-140,-80,180],
   stats:[{label:'Distance',value:'~200,000 ly'},{label:'Diameter',value:'~7,000 ly'},
          {label:'Stars',value:'~3 Billion'},{label:'Mass',value:'~7×10⁹ M☉'},
          {label:'Satellite of',value:'Milky Way'},{label:'Linked to',value:'LMC by gas bridge'}],
   desc:'The Small Magellanic Cloud is a dwarf irregular galaxy and satellite of the Milky Way. It is connected to the Large Magellanic Cloud by a bridge of gas and stars.'},
  {name:'Whirlpool Galaxy',type:'SPIRAL GALAXY — M51',icon:'🌀',color:0xFF88AA,radius:40,
   pos:[300,40,-200],
   stats:[{label:'Distance',value:'~23 Million ly'},{label:'Diameter',value:'~76,000 ly'},
          {label:'Stars',value:'~160 Billion'},{label:'Companion',value:'NGC 5195'},
          {label:'Type',value:'Grand design spiral'},{label:'Black Hole',value:'Active nucleus'}],
   desc:'The Whirlpool Galaxy is a classic grand-design spiral galaxy interacting with its companion NGC 5195. It was the first galaxy to have its spiral structure identified.'},
  {name:'Sombrero Galaxy',type:'SPIRAL GALAXY — M104',icon:'🎩',color:0xFFCC88,radius:38,
   pos:[-260,30,200],
   stats:[{label:'Distance',value:'~28 Million ly'},{label:'Diameter',value:'~50,000 ly'},
          {label:'Stars',value:'~800 Billion'},{label:'Black Hole',value:'~1 Billion M☉'},
          {label:'Feature',value:'Prominent dust lane'},{label:'Halo',value:'Rich globular clusters'}],
   desc:'The Sombrero Galaxy is named for its resemblance to a Mexican hat. It has an unusually large central bulge and a prominent dust lane, and hosts one of the most massive black holes known.'},
  {name:'Centaurus A',type:'ELLIPTICAL GALAXY — NGC 5128',icon:'⚫',color:0xFFAA66,radius:45,
   pos:[180,-40,-260],
   stats:[{label:'Distance',value:'~13 Million ly'},{label:'Diameter',value:'~60,000 ly'},
          {label:'Stars',value:'~100 Billion'},{label:'Black Hole',value:'55 Million M☉'},
          {label:'Jets',value:'Radio jets 13,000 ly long'},{label:'Type',value:'Radio galaxy'}],
   desc:'Centaurus A is the nearest radio galaxy to Earth. Its supermassive black hole is actively shooting jets of particles thousands of light-years into space.'},
  {name:'Pinwheel Galaxy',type:'SPIRAL GALAXY — M101',icon:'🌀',color:0xAAFFFF,radius:42,
   pos:[-300,60,-150],
   stats:[{label:'Distance',value:'~21 Million ly'},{label:'Diameter',value:'~170,000 ly'},
          {label:'Stars',value:'~1 Trillion'},{label:'Type',value:'Face-on spiral'},
          {label:'HII Regions',value:'~3,000 star-forming'},{label:'Supernovae',value:'3 observed'}],
   desc:'The Pinwheel Galaxy is a face-on spiral galaxy twice the size of the Milky Way. It has an unusually high number of HII regions where new stars are actively forming.'},
];

// ═══════════════════════════════════════════════════════════════════════════════
// PART 5 — MOONS DATA
// ═══════════════════════════════════════════════════════════════════════════════
const MOONS_DATA = [
  {name:'Luna (Earth\'s Moon)',type:'NATURAL SATELLITE',icon:'🌕',radius:5,orbitR:60,speed:0.008,
   colors:[0xCCCCBB,0xAAAAAA,0x888877],
   stats:[{label:'Diameter',value:'3,474 km'},{label:'Distance',value:'384,400 km'},
          {label:'Orbital Period',value:'27.3 days'},{label:'Surface Temp',value:'-173 to 127°C'},
          {label:'Age',value:'4.5 Billion years'},{label:'Origin',value:'Giant impact hypothesis'}],
   desc:'The Moon is Earth\'s only natural satellite. It stabilizes Earth\'s axial tilt and drives ocean tides. Humans first landed on it on July 20, 1969 (Apollo 11).'},
  {name:'Titan',type:'MOON OF SATURN',icon:'🟠',radius:4.5,orbitR:100,speed:0.005,
   colors:[0xDDAA55,0xBB8833,0xAA7722],
   stats:[{label:'Diameter',value:'5,150 km'},{label:'Atmosphere',value:'Thick N₂ + methane'},
          {label:'Surface',value:'Liquid methane lakes'},{label:'Temp',value:'-179°C'},
          {label:'Orbital Period',value:'15.9 days'},{label:'Mission',value:'Cassini-Huygens'}],
   desc:'Titan is Saturn\'s largest moon and the only moon with a thick atmosphere. It has lakes and rivers of liquid methane and ethane, making it one of the most Earth-like worlds in the Solar System.'},
  {name:'Europa',type:'MOON OF JUPITER',icon:'🔵',radius:3.8,orbitR:140,speed:0.006,
   colors:[0xCCDDEE,0xAABBCC,0x8899AA],
   stats:[{label:'Diameter',value:'3,122 km'},{label:'Surface',value:'Smooth ice shell'},
          {label:'Ocean Depth',value:'~100 km subsurface'},{label:'Temp',value:'-160°C'},
          {label:'Orbital Period',value:'3.5 days'},{label:'Habitability',value:'High potential'}],
   desc:'Europa has a global subsurface ocean of liquid water beneath its icy crust. It is considered one of the most promising places to search for extraterrestrial life in the Solar System.'},
  {name:'Ganymede',type:'MOON OF JUPITER',icon:'🟤',radius:5.2,orbitR:180,speed:0.004,
   colors:[0xAA9988,0x887766,0x665544],
   stats:[{label:'Diameter',value:'5,268 km'},{label:'Type',value:'Largest moon in Solar System'},
          {label:'Magnetic Field',value:'Yes — unique among moons'},{label:'Subsurface Ocean',value:'Confirmed'},
          {label:'Orbital Period',value:'7.15 days'},{label:'Larger than',value:'Planet Mercury'}],
   desc:'Ganymede is the largest moon in the Solar System — even bigger than Mercury. It is the only moon known to have its own magnetic field and has a confirmed subsurface ocean.'},
  {name:'Io',type:'MOON OF JUPITER',icon:'🟡',radius:3.6,orbitR:220,speed:0.007,
   colors:[0xFFDD44,0xCC9900,0xAA7700],
   stats:[{label:'Diameter',value:'3,643 km'},{label:'Volcanoes',value:'400+ active volcanoes'},
          {label:'Surface',value:'Sulfur lava plains'},{label:'Temp',value:'-143 to 1,600°C'},
          {label:'Orbital Period',value:'1.77 days'},{label:'Tidal Heating',value:'Jupiter\'s gravity'}],
   desc:'Io is the most volcanically active body in the Solar System. Jupiter\'s immense gravity creates tidal forces that heat Io\'s interior, driving hundreds of active volcanoes.'},
  {name:'Enceladus',type:'MOON OF SATURN',icon:'⚪',radius:2.8,orbitR:260,speed:0.009,
   colors:[0xEEEEFF,0xCCCCDD,0xAAAABB],
   stats:[{label:'Diameter',value:'504 km'},{label:'Feature',value:'Geysers of water ice'},
          {label:'Ocean',value:'Global subsurface ocean'},{label:'Plumes',value:'Organic molecules detected'},
          {label:'Orbital Period',value:'1.37 days'},{label:'Albedo',value:'0.99 (most reflective)'}],
   desc:'Enceladus shoots geysers of water vapor and ice from its south pole into space. Its subsurface ocean contains organic molecules, making it a prime candidate for life.'},
  {name:'Triton',type:'MOON OF NEPTUNE',icon:'🔵',radius:3.4,orbitR:300,speed:-0.003,
   colors:[0xCCDDEE,0xAABBCC,0x8899BB],
   stats:[{label:'Diameter',value:'2,707 km'},{label:'Orbit',value:'Retrograde (backwards)'},
          {label:'Surface Temp',value:'-235°C (coldest known)'},{label:'Geysers',value:'Nitrogen geysers'},
          {label:'Origin',value:'Captured Kuiper Belt Object'},{label:'Fate',value:'Will be torn apart in ~3.6B yrs'}],
   desc:'Triton orbits Neptune backwards — the only large moon in the Solar System to do so. It was likely captured from the Kuiper Belt and will eventually be torn apart by Neptune\'s gravity.'},
  {name:'Callisto',type:'MOON OF JUPITER',icon:'⚫',radius:4.2,orbitR:340,speed:0.003,
   colors:[0x887766,0x665544,0x554433],
   stats:[{label:'Diameter',value:'4,821 km'},{label:'Surface',value:'Most cratered in Solar System'},
          {label:'Age',value:'~4.5 Billion years'},{label:'Subsurface Ocean',value:'Possible'},
          {label:'Orbital Period',value:'16.7 days'},{label:'Radiation',value:'Low — habitable candidate'}],
   desc:'Callisto has the oldest and most heavily cratered surface in the Solar System. Its low radiation environment makes it a candidate for a future human base in the outer Solar System.'},
];

// ═══════════════════════════════════════════════════════════════════════════════
// PART 5B — NOTABLE STARS (standalone mode) DATA
// ═══════════════════════════════════════════════════════════════════════════════
const STARS_DATA = [
  {name:'The Sun',type:'G-TYPE YELLOW DWARF',icon:'☀️',color:0xFFEE44,radius:12,
   pos:[0,0,0],
   stats:[{label:'Mass',value:'1 M☉ (reference)'},{label:'Radius',value:'1 R☉ (696,000 km)'},
          {label:'Temperature',value:'5,778 K'},{label:'Luminosity',value:'1 L☉'},
          {label:'Age',value:'4.6 Billion years'},{label:'Life Remaining',value:'~5 Billion years'}],
   desc:'Our Sun is a perfectly average star — a G-type yellow dwarf. It fuses 600 million tons of hydrogen per second. In 5 billion years it will expand into a red giant engulfing Mercury and Venus.'},
  {name:'Sirius A',type:'BLUE-WHITE MAIN SEQUENCE — A1V',icon:'💫',color:0xCCEEFF,radius:9,
   pos:[80,10,-30],
   stats:[{label:'Mass',value:'2.02 M☉'},{label:'Radius',value:'1.71 R☉'},
          {label:'Temperature',value:'9,940 K'},{label:'Luminosity',value:'25.4 L☉'},
          {label:'Distance',value:'8.6 light-years'},{label:'Magnitude',value:'-1.46 (brightest)'}],
   desc:'Sirius A is the brightest star in the night sky. It is twice as massive as the Sun and burns 25 times brighter. Its companion Sirius B is a white dwarf.'},
  {name:'Betelgeuse',type:'RED SUPERGIANT — M1-M2 Ia',icon:'🔴',color:0xFF3300,radius:22,
   pos:[-120,20,60],
   stats:[{label:'Mass',value:'16.5–19 M☉'},{label:'Radius',value:'887 R☉ (variable)'},
          {label:'Temperature',value:'3,500 K'},{label:'Luminosity',value:'100,000 L☉'},
          {label:'Distance',value:'~700 light-years'},{label:'Status',value:'Pre-supernova'}],
   desc:'Betelgeuse is so large that if placed at the center of our Solar System, it would engulf Jupiter. It will explode as a supernova within the next 100,000 years.'},
  {name:'Rigel',type:'BLUE SUPERGIANT — B8 Ia',icon:'🔵',color:0x8899FF,radius:16,
   pos:[140,-15,-80],
   stats:[{label:'Mass',value:'21 M☉'},{label:'Radius',value:'78.9 R☉'},
          {label:'Temperature',value:'12,100 K'},{label:'Luminosity',value:'120,000 L☉'},
          {label:'Distance',value:'~860 light-years'},{label:'Magnitude',value:'0.13'}],
   desc:'Rigel is a blue supergiant and the brightest star in Orion. It burns so intensely it will exhaust its fuel in just a few million more years.'},
  {name:'Proxima Centauri',type:'RED DWARF — M5Ve',icon:'🔴',color:0xFF6644,radius:5,
   pos:[60,5,40],
   stats:[{label:'Mass',value:'0.12 M☉'},{label:'Radius',value:'0.15 R☉'},
          {label:'Temperature',value:'3,042 K'},{label:'Luminosity',value:'0.0017 L☉'},
          {label:'Distance',value:'4.24 light-years'},{label:'Planet',value:'Proxima b (habitable zone)'}],
   desc:'Proxima Centauri is the closest star to the Sun. Despite being the nearest star, it is too faint to see with the naked eye. It hosts Proxima b, the closest known exoplanet.'},
  {name:'VY Canis Majoris',type:'RED HYPERGIANT',icon:'🔴',color:0xFF2200,radius:28,
   pos:[-200,30,-120],
   stats:[{label:'Mass',value:'~17 M☉'},{label:'Radius',value:'~1,420 R☉'},
          {label:'Temperature',value:'3,490 K'},{label:'Luminosity',value:'~270,000 L☉'},
          {label:'Distance',value:'~3,900 light-years'},{label:'Status',value:'Extreme mass loss'}],
   desc:'VY Canis Majoris is one of the largest known stars. If placed at the Sun\'s position, its surface would extend beyond the orbit of Saturn. It is losing mass at an extraordinary rate.'},
  {name:'Neutron Star PSR',type:'PULSAR — NEUTRON STAR',icon:'⚡',color:0x44FFFF,radius:4,
   pos:[100,40,-150],
   stats:[{label:'Mass',value:'~1.4 M☉'},{label:'Radius',value:'~10 km'},
          {label:'Density',value:'~10¹⁷ kg/m³'},{label:'Rotation',value:'Up to 716 times/sec'},
          {label:'Magnetic Field',value:'10¹² Gauss'},{label:'Origin',value:'Supernova remnant'}],
   desc:'Neutron stars are the collapsed cores of massive stars after supernova explosions. A teaspoon of neutron star material would weigh about a billion tons on Earth.'},
  {name:'White Dwarf Sirius B',type:'WHITE DWARF — DA2',icon:'⚪',color:0xFFFFFF,radius:3,
   pos:[90,8,-25],
   stats:[{label:'Mass',value:'1.02 M☉'},{label:'Radius',value:'0.0084 R☉ (Earth-sized)'},
          {label:'Temperature',value:'25,200 K'},{label:'Luminosity',value:'0.056 L☉'},
          {label:'Distance',value:'8.6 light-years'},{label:'Age',value:'~228 Million years'}],
   desc:'Sirius B is a white dwarf — the remnant of a star that exhausted its nuclear fuel. Despite being Earth-sized, it contains the mass of the Sun. It will slowly cool over billions of years.'},
];

// ═══════════════════════════════════════════════════════════════════════════════
// PART 6 — ALIEN SHIPS DATA
// ═══════════════════════════════════════════════════════════════════════════════
const ALIEN_DATA = [
  {name:'Oumuamua Probe',type:'INTERSTELLAR OBJECT — POSSIBLE PROBE',icon:'🛸',color:0xAAFFCC,
   pos:[0,0,0], orbitR:0, speed:0,
   stats:[{label:'Discovered',value:'October 19, 2017'},{label:'Length',value:'~400 m'},
          {label:'Shape',value:'Cigar/pancake shaped'},{label:'Acceleration',value:'Non-gravitational'},
          {label:'Origin',value:'Outside Solar System'},{label:'Theory',value:'Avi Loeb — light sail'}],
   desc:'Oumuamua was the first interstellar object detected passing through the Solar System. Its unusual shape, tumbling motion, and unexplained acceleration led Harvard astronomer Avi Loeb to suggest it could be an alien light sail.'},
  {name:'Zeta Cruiser',type:'CLASS-A WARP VESSEL — FICTIONAL',icon:'🚀',color:0x00FFCC,
   pos:[120,30,-60], orbitR:120, speed:0.003,
   stats:[{label:'Length',value:'2.4 km'},{label:'Crew',value:'12,000'},
          {label:'Propulsion',value:'Dark energy warp drive'},{label:'Speed',value:'100× light speed'},
          {label:'Weapons',value:'Plasma cannons × 48'},{label:'Origin',value:'Zeta Reticuli system'}],
   desc:'A fictional Class-A warp vessel from the Zeta Reticuli system. Powered by a dark energy warp drive capable of 100 times the speed of light, it serves as a deep-space exploration and defense vessel.'},
  {name:'Mothership Alpha',type:'COLONY SHIP — FICTIONAL',icon:'🛸',color:0xFF8844,
   pos:[-150,20,80], orbitR:150, speed:0.002,
   stats:[{label:'Length',value:'18 km'},{label:'Population',value:'500,000'},
          {label:'Propulsion',value:'Antimatter pulse drive'},{label:'Speed',value:'0.3× light speed'},
          {label:'Age',value:'~2,000 years in transit'},{label:'Destination',value:'Kepler-452b'}],
   desc:'A fictional generation ship carrying half a million colonists across the galaxy. It has been traveling for 2,000 years toward Kepler-452b, a potentially habitable exoplanet 1,400 light-years away.'},
  {name:'Recon Drone X7',type:'AUTONOMOUS SCOUT — FICTIONAL',icon:'⚡',color:0xFFFF44,
   pos:[80,-20,120], orbitR:80, speed:0.006,
   stats:[{label:'Size',value:'12 meters'},{label:'AI Level',value:'Sentient Class-5'},
          {label:'Propulsion',value:'Ion thruster array'},{label:'Range',value:'Unlimited'},
          {label:'Sensors',value:'Quantum entanglement array'},{label:'Mission',value:'Stellar mapping'}],
   desc:'A fictional autonomous scout drone with sentient AI. It uses quantum entanglement for instantaneous communication across any distance, mapping star systems and reporting back to its home civilization.'},
  {name:'Harvester Leviathan',type:'RESOURCE SHIP — FICTIONAL',icon:'🔴',color:0xFF4444,
   pos:[-80,40,-140], orbitR:200, speed:0.0015,
   stats:[{label:'Length',value:'45 km'},{label:'Mass',value:'~10¹⁵ kg'},
          {label:'Purpose',value:'Star material harvesting'},{label:'Energy Source',value:'Stellar plasma'},
          {label:'Crew',value:'AI-controlled'},{label:'Threat Level',value:'Extreme'}],
   desc:'A fictional megastructure-class vessel designed to harvest plasma directly from stars. Its energy collectors can drain a star\'s outer layers to fuel its journey across the galaxy.'},
  {name:'Watcher Sphere',type:'DYSON SPHERE FRAGMENT — FICTIONAL',icon:'🌐',color:0x8844FF,
   pos:[200,-30,60], orbitR:0, speed:0,
   stats:[{label:'Diameter',value:'~1 AU'},{label:'Purpose',value:'Total stellar energy capture'},
          {label:'Civilization',value:'Type II Kardashev'},{label:'Age',value:'~1 Million years'},
          {label:'Power Output',value:'3.8×10²⁶ Watts'},{label:'Status',value:'Partially constructed'}],
   desc:'A fictional partially-constructed Dyson Sphere — a megastructure surrounding a star to capture all its energy output. A Type II Kardashev civilization would have the technology to build such a structure.'},
];

// ═══════════════════════════════════════════════════════════════════════════════
// PART 7 — HELPER: GLOW, NEBULA, TEXTURES
// ═══════════════════════════════════════════════════════════════════════════════
function createGlow(color, scale, opacity=1){
  const cv=document.createElement('canvas'); cv.width=cv.height=256;
  const ctx=cv.getContext('2d'), hex='#'+color.toString(16).padStart(6,'0');
  const g=ctx.createRadialGradient(128,128,0,128,128,128);
  g.addColorStop(0,hex+'ff'); g.addColorStop(0.15,hex+'dd');
  g.addColorStop(0.4,hex+'66'); g.addColorStop(0.7,hex+'22'); g.addColorStop(1,hex+'00');
  ctx.fillStyle=g; ctx.fillRect(0,0,256,256);
  const s=new THREE.Sprite(new THREE.SpriteMaterial({
    map:new THREE.CanvasTexture(cv),transparent:true,
    blending:THREE.AdditiveBlending,depthWrite:false,opacity
  }));
  s.scale.setScalar(scale); return s;
}

function makePlanetTexture(colors, size=512, type='rocky'){
  const cv=document.createElement('canvas'); cv.width=cv.height=size;
  const ctx=cv.getContext('2d');
  const c0='#'+colors[0].toString(16).padStart(6,'0');
  const c1='#'+colors[1].toString(16).padStart(6,'0');
  const c2=colors[2]?'#'+colors[2].toString(16).padStart(6,'0'):c1;
  const g=ctx.createLinearGradient(0,0,size,size);
  g.addColorStop(0,c0); g.addColorStop(0.5,c1); g.addColorStop(1,c2);
  ctx.fillStyle=g; ctx.fillRect(0,0,size,size);
  if(type==='gas'){
    for(let i=0;i<700;i++){
      const x=Math.random()*size,y=Math.random()*size,r=Math.random()*3+1;
      ctx.beginPath();ctx.ellipse(x,y,r*24,r*0.65,0,0,Math.PI*2);
      ctx.fillStyle=`rgba(0,0,0,${Math.random()*0.22})`;ctx.fill();
    }
  } else if(type==='rocky'){
    for(let i=0;i<2800;i++){
      const x=Math.random()*size,y=Math.random()*size,r=Math.random()*2+0.5;
      ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);
      ctx.fillStyle=`rgba(0,0,0,${Math.random()*0.22})`;ctx.fill();
    }
    for(let i=0;i<90;i++){
      const x=Math.random()*size,y=Math.random()*size,r=Math.random()*10+2;
      ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);
      ctx.strokeStyle='rgba(0,0,0,0.25)';ctx.lineWidth=1.2;ctx.stroke();
    }
  } else if(type==='sun'){
    for(let i=0;i<500;i++){
      const x=Math.random()*size,y=Math.random()*size,r=Math.random()*7+1;
      ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);
      ctx.fillStyle=`rgba(255,${Math.floor(Math.random()*120)},0,${Math.random()*0.35})`;ctx.fill();
    }
  } else if(type==='ice'){
    for(let i=0;i<1500;i++){
      const x=Math.random()*size,y=Math.random()*size,r=Math.random()*3+0.5;
      ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);
      ctx.fillStyle=`rgba(200,230,255,${Math.random()*0.3})`;ctx.fill();
    }
  }
  return new THREE.CanvasTexture(cv);
}

function createOrbitRing(radius, opacity=0.15, color=0x00ffcc){
  const pts=[];
  for(let i=0;i<=180;i++){const a=(i/180)*Math.PI*2;pts.push(new THREE.Vector3(Math.cos(a)*radius,0,Math.sin(a)*radius));}
  return new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(pts),
    new THREE.LineBasicMaterial({color,transparent:true,opacity})
  );
}

function createPlanetRing(color, innerR=1.45, outerR=2.6){
  const geo=new THREE.RingGeometry(innerR,outerR,128);
  const rc=document.createElement('canvas'); rc.width=512; rc.height=32;
  const rctx=rc.getContext('2d'), hex='#'+color.toString(16).padStart(6,'0');
  const rg=rctx.createLinearGradient(0,0,512,0);
  rg.addColorStop(0,'transparent');rg.addColorStop(0.1,hex+'99');
  rg.addColorStop(0.3,hex+'cc');rg.addColorStop(0.5,hex+'55');
  rg.addColorStop(0.7,hex+'bb');rg.addColorStop(0.9,hex+'44');rg.addColorStop(1,'transparent');
  rctx.fillStyle=rg; rctx.fillRect(0,0,512,32);
  const ring=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({
    map:new THREE.CanvasTexture(rc),side:THREE.DoubleSide,
    transparent:true,opacity:0.78,depthWrite:false
  }));
  ring.rotation.x=Math.PI/2; return ring;
}

function createAtmosphere(radius, color, opacity){
  return new THREE.Mesh(
    new THREE.SphereGeometry(radius*1.08,32,32),
    new THREE.MeshPhongMaterial({color,transparent:true,opacity,side:THREE.FrontSide,depthWrite:false,blending:THREE.AdditiveBlending})
  );
}

function makePointCloud(positions, colors, size, opacity, blending=THREE.AdditiveBlending){
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.BufferAttribute(positions,3));
  if(colors) geo.setAttribute('color',new THREE.BufferAttribute(colors,3));
  const opts={size,transparent:true,opacity,sizeAttenuation:true,blending,depthWrite:false};
  if(colors) opts.vertexColors=true; else opts.color=0xffffff;
  return new THREE.Points(geo,new THREE.PointsMaterial(opts));
}

function makeLabel(text, color='#00ffcc'){
  const el=document.createElement('div');
  el.className='planet-label';
  el.textContent=text;
  el.style.color=color;
  el.style.textShadow=`0 0 6px ${color}`;
  document.body.appendChild(el);
  return el;
}

function trackObj(obj){ sceneObjects.push(obj); return obj; }

// ═══════════════════════════════════════════════════════════════════════════════
// PART 8 — SCENE CLEAR & BACKGROUND STARFIELD
// ═══════════════════════════════════════════════════════════════════════════════
function clearScene(){
  // Remove all tracked objects
  sceneObjects.forEach(obj=>{
    scene.remove(obj);
    if(obj.geometry) obj.geometry.dispose();
    if(obj.material){
      if(Array.isArray(obj.material)) obj.material.forEach(m=>m.dispose());
      else obj.material.dispose();
    }
  });
  sceneObjects=[];
  // Remove labels
  labelEls.forEach(l=>{ if(l.el && l.el.parentNode) l.el.parentNode.removeChild(l.el); });
  labelEls=[];
  allClickable=[];
  // Reset lights
  sunLight.intensity=0;
  sunLight.position.set(0,0,0);
  gcLight.intensity=2.0;
  gcLight.position.set(0,0,0);
  scene.fog=new THREE.FogExp2(0x000005,0.00002);
}

function buildBackgroundStars(){
  const N=8000;
  const pos=new Float32Array(N*3);
  const col=new Float32Array(N*3);
  for(let i=0;i<N;i++){
    const r=2000+Math.random()*8000;
    const th=Math.random()*Math.PI*2, ph=Math.acos(2*Math.random()-1);
    pos[i*3]=r*Math.sin(ph)*Math.cos(th);
    pos[i*3+1]=r*Math.sin(ph)*Math.sin(th);
    pos[i*3+2]=r*Math.cos(ph);
    const t=Math.random();
    if(t<0.1){col[i*3]=0.6;col[i*3+1]=0.7;col[i*3+2]=1.0;}
    else if(t<0.2){col[i*3]=1.0;col[i*3+1]=1.0;col[i*3+2]=1.0;}
    else if(t<0.5){col[i*3]=1.0;col[i*3+1]=0.95;col[i*3+2]=0.8;}
    else{col[i*3]=1.0;col[i*3+1]=0.7;col[i*3+2]=0.5;}
    const b=0.2+Math.random()*0.8;
    col[i*3]*=b; col[i*3+1]*=b; col[i*3+2]*=b;
  }
  const cloud=makePointCloud(pos,col,1.0,0.8);
  scene.add(cloud);
  sceneObjects.push(cloud);
}

// ═══════════════════════════════════════════════════════════════════════════════
// PART 9 — BUILD SOLAR SYSTEM SCENE
// ═══════════════════════════════════════════════════════════════════════════════
let bodyMeshes=[], asteroidMeshes=[];

function buildSolarSystem(){
  clearScene();
  buildBackgroundStars();
  bodyMeshes=[]; asteroidMeshes=[];
  currentMode='solar';
  spherical={theta:0.6,phi:1.1,radius:320};
  camLookTarget.set(0,0,0);
  scene.fog=new THREE.FogExp2(0x000005,0.0006);
  document.getElementById('hud-view').textContent='◈ SOLAR SYSTEM VIEW';

  sunLight.intensity=4.5;
  sunLight.position.set(0,0,0);
  gcLight.intensity=0;

  // Build each planet
  SOLAR_DATA.forEach(data=>{
    if(data.hideInSolar) return; // Earth has its own dedicated scene
    const pivot=new THREE.Object3D();
    scene.add(pivot); sceneObjects.push(pivot);
    if(data.orbitR>0){
      const ring=createOrbitRing(data.orbitR,0.15);
      scene.add(ring); sceneObjects.push(ring);
    }
    const isSun=data.isSun;
    const isGas=['Jupiter','Saturn','Uranus','Neptune'].includes(data.name);
    const mesh=new THREE.Mesh(
      new THREE.SphereGeometry(data.radius,64,64),
      new THREE.MeshPhongMaterial({
        map:makePlanetTexture(data.colors,512,isSun?'sun':isGas?'gas':'rocky'),
        emissive:new THREE.Color(data.emissive),
        emissiveIntensity:data.emissiveI,
        shininess:isSun?0:isGas?15:25,
        specular:new THREE.Color(isSun?0x000000:0x333333),
      })
    );
    mesh.position.x=data.orbitR;
    mesh.rotation.z=THREE.MathUtils.degToRad(data.tilt);
    mesh.castShadow=!isSun; mesh.receiveShadow=!isSun;
    pivot.add(mesh);
    sceneObjects.push(mesh);

    if(isSun){
      mesh.add(createGlow(0xFFAA00,data.radius*6,0.9));
      mesh.add(createGlow(0xFF4400,data.radius*9,0.4));
      mesh.add(createGlow(0xFFFF88,data.radius*3.5,0.6));
    } else {
      mesh.add(createGlow(data.colors[0],data.radius*3,0.35));
    }
    if(data.name==='Earth')   mesh.add(createAtmosphere(data.radius,0x4488ff,0.18));
    if(data.name==='Venus')   mesh.add(createAtmosphere(data.radius,0xffcc44,0.22));
    if(data.name==='Mars')    mesh.add(createAtmosphere(data.radius,0xff6633,0.10));
    if(data.name==='Neptune') mesh.add(createAtmosphere(data.radius,0x3344ff,0.20));
    if(data.name==='Uranus')  mesh.add(createAtmosphere(data.radius,0x44ddcc,0.18));
    if(data.ringColor){
      const ring=createPlanetRing(data.ringColor);
      ring.scale.setScalar(data.radius); mesh.add(ring);
    }

    // Moons
    const moonPivots=[];
    data.moons.forEach(m=>{
      const mPivot=new THREE.Object3D(); mesh.add(mPivot);
      const mMesh=new THREE.Mesh(
        new THREE.SphereGeometry(m.radius,32,32),
        new THREE.MeshPhongMaterial({map:makePlanetTexture(m.colors,256,'rocky'),shininess:10})
      );
      mMesh.position.x=m.orbitR; mMesh.castShadow=true; mPivot.add(mMesh);
      mesh.add(createOrbitRing(m.orbitR,0.07));
      moonPivots.push({pivot:mPivot,speed:m.speed,angle:Math.random()*Math.PI*2,mesh:mMesh});
      allClickable.push({mesh:mMesh,data:{
        name:m.name,type:'NATURAL SATELLITE',icon:'🌑',
        stats:[{label:'Orbit Radius',value:m.orbitR+' units'},{label:'Radius',value:m.radius+' units'},
               {label:'Speed',value:Math.abs(m.speed).toFixed(4)+' rad/f'},{label:'Parent',value:data.name},
               {label:'Surface',value:'Rocky / Icy'},{label:'Atmosphere',value:'None / Thin'}],
        desc:`${m.name} is a natural satellite of ${data.name}. It orbits in a ${m.speed<0?'retrograde':'prograde'} direction.`,
      }});
    });

    bodyMeshes.push({mesh,data,pivot,angle:Math.random()*Math.PI*2,moonPivots});
    allClickable.push({mesh,data});

    // Label
    const lc=isSun?'#FFEE88':'#00ffcc';
    labelEls.push({el:makeLabel(data.name.toUpperCase(),lc),mesh,maxDist:600});
  });

  // Asteroid belt
  const bP=new Float32Array(2500*3);
  for(let i=0;i<2500;i++){const r=52+Math.random()*10,a=Math.random()*Math.PI*2;bP[i*3]=Math.cos(a)*r;bP[i*3+1]=(Math.random()-.5)*2;bP[i*3+2]=Math.sin(a)*r;}
  const belt=makePointCloud(bP,null,0.3,0.7); scene.add(belt); sceneObjects.push(belt);

  // Kuiper belt
  const kP=new Float32Array(2000*3);
  for(let i=0;i<2000;i++){const r=150+Math.random()*30,a=Math.random()*Math.PI*2;kP[i*3]=Math.cos(a)*r;kP[i*3+1]=(Math.random()-.5)*5;kP[i*3+2]=Math.sin(a)*r;}
  const kuiper=makePointCloud(kP,null,0.22,0.5); kuiper.material.color.set(0x6688AA); scene.add(kuiper); sceneObjects.push(kuiper);

  // Named asteroids
  [...ASTEROID_DATA].forEach(data=>{
    const pivot=new THREE.Object3D(); scene.add(pivot); sceneObjects.push(pivot);
    scene.add(createOrbitRing(data.orbitR,0.07,data.orbitR>100?0x6688AA:0x887755));
    const mesh=new THREE.Mesh(
      new THREE.SphereGeometry(data.radius,24,24),
      new THREE.MeshPhongMaterial({map:makePlanetTexture(data.colors,256,'rocky'),emissive:new THREE.Color(data.emissive),emissiveIntensity:data.emissiveI,shininess:8})
    );
    mesh.position.x=data.orbitR; mesh.rotation.z=THREE.MathUtils.degToRad(data.tilt);
    mesh.castShadow=true; pivot.add(mesh); sceneObjects.push(mesh);
    mesh.add(createGlow(data.colors[0],data.radius*5,0.2));
    asteroidMeshes.push({mesh,data,pivot,angle:Math.random()*Math.PI*2});
    allClickable.push({mesh,data});
    labelEls.push({el:makeLabel(data.name.toUpperCase(),'#AABB88'),mesh,maxDist:400});
  });

  applySphericalToCamera();
}

// ═══════════════════════════════════════════════════════════════════════════════
// PART 10 — BUILD MILKY WAY SCENE
// ═══════════════════════════════════════════════════════════════════════════════
const GALAXY_R = 2200;
let galaxyGroup = null;

function buildMilkyWay(){
  clearScene();
  buildBackgroundStars();
  currentMode='milkyway';
  spherical={theta:0.55,phi:0.52,radius:3200};
  camLookTarget.set(0,0,0);
  scene.fog=new THREE.FogExp2(0x000003,0.000018);
  document.getElementById('hud-view').textContent='◈ MILKY WAY GALAXY VIEW';
  sunLight.intensity=0;
  gcLight.intensity=3.0; gcLight.position.set(0,0,0);

  galaxyGroup=new THREE.Group();
  scene.add(galaxyGroup);
  sceneObjects.push(galaxyGroup);

  const R=GALAXY_R;

  // 1. Spiral arm stars (80k)
  const armN=80000, armPos=new Float32Array(armN*3), armCol=new Float32Array(armN*3);
  for(let i=0;i<armN;i++){
    const arm=MW_ARMS[Math.floor(Math.random()*MW_ARMS.length)];
    const t=Math.pow(Math.random(),0.55), dist=t*R*0.92;
    const sa=arm.angle+dist*0.0028*arm.wind+(Math.random()-0.5)*0.5;
    const sc=(0.03+t*0.09)*R;
    armPos[i*3]=Math.cos(sa)*dist+(Math.random()-0.5)*sc;
    armPos[i*3+1]=(Math.random()-0.5)*sc*0.12;
    armPos[i*3+2]=Math.sin(sa)*dist+(Math.random()-0.5)*sc;
    const r=Math.random();
    let cr,cg,cb;
    if(r<0.08){cr=0.6;cg=0.7;cb=1.0;}
    else if(r<0.18){cr=0.85;cg=0.9;cb=1.0;}
    else if(r<0.45){cr=1.0;cg=0.95;cb=0.8;}
    else if(r<0.70){cr=1.0;cg=0.75;cb=0.5;}
    else{cr=1.0;cg=0.4;cb=0.2;}
    const b=0.25+Math.random()*0.75;
    armCol[i*3]=cr*b; armCol[i*3+1]=cg*b; armCol[i*3+2]=cb*b;
  }
  galaxyGroup.add(makePointCloud(armPos,armCol,1.2,0.85));

  // 2. Bright highlights (8k)
  const bN=8000, bPos=new Float32Array(bN*3), bCol=new Float32Array(bN*3);
  for(let i=0;i<bN;i++){
    const arm=MW_ARMS[Math.floor(Math.random()*MW_ARMS.length)];
    const t=0.1+Math.random()*0.85, dist=t*R*0.88;
    const sa=arm.angle+dist*0.0028*arm.wind+(Math.random()-0.5)*0.25;
    bPos[i*3]=Math.cos(sa)*dist+(Math.random()-0.5)*0.04*R;
    bPos[i*3+1]=(Math.random()-0.5)*0.04*R*0.08;
    bPos[i*3+2]=Math.sin(sa)*dist+(Math.random()-0.5)*0.04*R;
    const ac=new THREE.Color(arm.color), b=0.5+Math.random()*0.5;
    bCol[i*3]=ac.r*b; bCol[i*3+1]=ac.g*b; bCol[i*3+2]=ac.b*b;
  }
  galaxyGroup.add(makePointCloud(bPos,bCol,2.2,0.9));

  // 3. HII regions (2k)
  const hN=2000, hPos=new Float32Array(hN*3), hCol=new Float32Array(hN*3);
  for(let i=0;i<hN;i++){
    const arm=MW_ARMS[Math.floor(Math.random()*MW_ARMS.length)];
    const t=0.15+Math.random()*0.75, dist=t*R*0.85;
    const sa=arm.angle+dist*0.0028*arm.wind+(Math.random()-0.5)*0.15;
    hPos[i*3]=Math.cos(sa)*dist+(Math.random()-0.5)*30;
    hPos[i*3+1]=(Math.random()-0.5)*20;
    hPos[i*3+2]=Math.sin(sa)*dist+(Math.random()-0.5)*30;
    const b=0.6+Math.random()*0.4;
    hCol[i*3]=b; hCol[i*3+1]=b*0.3; hCol[i*3+2]=b*0.7;
  }
  galaxyGroup.add(makePointCloud(hPos,hCol,3.5,0.75));

  // 4. Disk background (30k)
  const dN=30000, dPos=new Float32Array(dN*3), dCol=new Float32Array(dN*3);
  for(let i=0;i<dN;i++){
    const r=Math.pow(Math.random(),0.6)*R, a=Math.random()*Math.PI*2;
    dPos[i*3]=Math.cos(a)*r; dPos[i*3+1]=(Math.random()-0.5)*R*0.035*(1-r/R*0.7); dPos[i*3+2]=Math.sin(a)*r;
    const b=0.08+Math.random()*0.22;
    dCol[i*3]=b; dCol[i*3+1]=b*0.85; dCol[i*3+2]=b*0.6;
  }
  galaxyGroup.add(makePointCloud(dPos,dCol,0.8,0.5));

  // 5. Core bulge (20k)
  const cN=20000, cPos=new Float32Array(cN*3), cCol=new Float32Array(cN*3);
  for(let i=0;i<cN;i++){
    const r=Math.pow(Math.random(),2.5)*R*0.22;
    const th=Math.random()*Math.PI*2, ph=Math.acos(2*Math.random()-1);
    cPos[i*3]=r*Math.sin(ph)*Math.cos(th);
    cPos[i*3+1]=r*Math.sin(ph)*Math.sin(ph)*0.35;
    cPos[i*3+2]=r*Math.cos(ph);
    const b=0.4+Math.random()*0.6;
    cCol[i*3]=b; cCol[i*3+1]=b*0.78; cCol[i*3+2]=b*0.38;
  }
  galaxyGroup.add(makePointCloud(cPos,cCol,1.5,0.95));

  // 6. Nucleus (5k)
  const nN=5000, nPos=new Float32Array(nN*3), nCol=new Float32Array(nN*3);
  for(let i=0;i<nN;i++){
    const r=Math.pow(Math.random(),4)*R*0.06;
    const th=Math.random()*Math.PI*2, ph=Math.acos(2*Math.random()-1);
    nPos[i*3]=r*Math.sin(ph)*Math.cos(th); nPos[i*3+1]=r*Math.sin(ph)*Math.sin(ph)*0.2; nPos[i*3+2]=r*Math.cos(ph);
    const b=0.7+Math.random()*0.3;
    nCol[i*3]=b; nCol[i*3+1]=b*0.88; nCol[i*3+2]=b*0.55;
  }
  galaxyGroup.add(makePointCloud(nPos,nCol,2.5,1.0));

  // 7. Halo (5k)
  const haN=5000, haPos=new Float32Array(haN*3), haCol=new Float32Array(haN*3);
  for(let i=0;i<haN;i++){
    const r=(0.3+Math.pow(Math.random(),1.2)*0.9)*R*1.4;
    const th=Math.random()*Math.PI*2, ph=Math.acos(2*Math.random()-1);
    haPos[i*3]=r*Math.sin(ph)*Math.cos(th); haPos[i*3+1]=r*Math.sin(ph)*Math.sin(th)*0.55; haPos[i*3+2]=r*Math.cos(ph);
    const b=0.05+Math.random()*0.15;
    haCol[i*3]=b*0.9; haCol[i*3+1]=b*0.8; haCol[i*3+2]=b*0.6;
  }
  galaxyGroup.add(makePointCloud(haPos,haCol,0.7,0.45));

  // 8. Core glows
  galaxyGroup.add(createGlow(0xFFCC88,R*0.8,0.5));
  galaxyGroup.add(createGlow(0xFF8833,R*0.35,0.7));
  galaxyGroup.add(createGlow(0xFFFFCC,R*0.12,0.9));

  // 9. Sgr A* black hole
  const sgrMesh=new THREE.Mesh(
    new THREE.SphereGeometry(8,16,16),
    new THREE.MeshPhongMaterial({color:0x110008,emissive:0x220011,emissiveIntensity:0.5,shininess:0})
  );
  sgrMesh.position.set(0,0,0);
  scene.add(sgrMesh); sceneObjects.push(sgrMesh);
  sgrMesh.add(createGlow(0xFF4400,80,0.4));
  sgrMesh.add(createGlow(0xFF8800,40,0.6));
  sgrMesh.add(createGlow(0xFFCC44,16,0.8));
  allClickable.push({mesh:sgrMesh,data:MW_STARS_DATA.find(s=>s.name==='Sagittarius A*')});

  // 10. Notable star markers
  MW_STARS_DATA.forEach(sd=>{
    const wx=sd.galX*R, wz=sd.galZ*R, wy=(Math.random()-0.5)*R*0.02;
    const marker=new THREE.Mesh(
      new THREE.SphereGeometry(sd.radius*0.8,16,16),
      new THREE.MeshPhongMaterial({color:sd.color,emissive:new THREE.Color(sd.color),emissiveIntensity:0.9,shininess:0})
    );
    marker.position.set(wx,wy,wz);
    scene.add(marker); sceneObjects.push(marker);
    marker.add(createGlow(sd.color,sd.radius*5,0.7));
    allClickable.push({mesh:marker,data:sd});
    const hex='#'+sd.color.toString(16).padStart(6,'0');
    labelEls.push({el:makeLabel(sd.name.toUpperCase(),hex),mesh:marker,maxDist:8000});
  });

  applySphericalToCamera();
}

// ═══════════════════════════════════════════════════════════════════════════════
// PART 11 — BUILD OTHER GALAXIES SCENE
// ═══════════════════════════════════════════════════════════════════════════════
function buildGalaxyParticles(cx, cy, cz, radius, color, armCount, tilt){
  const N=12000, pos=new Float32Array(N*3), col=new Float32Array(N*3);
  const baseColor=new THREE.Color(color);
  for(let i=0;i<N;i++){
    const arm=Math.floor(Math.random()*armCount);
    const t=Math.pow(Math.random(),0.6), dist=t*radius;
    const baseAngle=(arm/armCount)*Math.PI*2;
    const sa=baseAngle+dist*0.004+(Math.random()-0.5)*0.6;
    const sc=(0.04+t*0.1)*radius;
    let px=Math.cos(sa)*dist+(Math.random()-0.5)*sc;
    let py=(Math.random()-0.5)*sc*0.1;
    let pz=Math.sin(sa)*dist+(Math.random()-0.5)*sc;
    // Apply tilt
    const cosT=Math.cos(tilt), sinT=Math.sin(tilt);
    const ny=py*cosT-pz*sinT, nz=py*sinT+pz*cosT;
    pos[i*3]=cx+px; pos[i*3+1]=cy+ny; pos[i*3+2]=cz+nz;
    const b=0.2+Math.random()*0.8;
    col[i*3]=baseColor.r*b+(Math.random()-0.5)*0.2;
    col[i*3+1]=baseColor.g*b+(Math.random()-0.5)*0.2;
    col[i*3+2]=baseColor.b*b+(Math.random()-0.5)*0.2;
    col[i*3]=Math.max(0,Math.min(1,col[i*3]));
    col[i*3+1]=Math.max(0,Math.min(1,col[i*3+1]));
    col[i*3+2]=Math.max(0,Math.min(1,col[i*3+2]));
  }
  // Core
  const cN=2000, cPos=new Float32Array(cN*3), cCol=new Float32Array(cN*3);
  for(let i=0;i<cN;i++){
    const r=Math.pow(Math.random(),3)*radius*0.15;
    const th=Math.random()*Math.PI*2, ph=Math.acos(2*Math.random()-1);
    cPos[i*3]=cx+r*Math.sin(ph)*Math.cos(th);
    cPos[i*3+1]=cy+r*Math.sin(ph)*Math.sin(th)*0.3;
    cPos[i*3+2]=cz+r*Math.cos(ph);
    const b=0.6+Math.random()*0.4;
    cCol[i*3]=b; cCol[i*3+1]=b*0.85; cCol[i*3+2]=b*0.6;
  }
  const g1=makePointCloud(pos,col,1.0,0.8);
  const g2=makePointCloud(cPos,cCol,1.8,1.0);
  scene.add(g1); scene.add(g2);
  sceneObjects.push(g1); sceneObjects.push(g2);
  // Core glow sprite
  const glow=createGlow(color,radius*0.6,0.6);
  glow.position.set(cx,cy,cz);
  scene.add(glow); sceneObjects.push(glow);
}

function buildOtherGalaxies(){
  clearScene();
  buildBackgroundStars();
  currentMode='galaxies';
  spherical={theta:0.4,phi:1.0,radius:600};
  camLookTarget.set(0,0,0);
  scene.fog=new THREE.FogExp2(0x000003,0.000008);
  document.getElementById('hud-view').textContent='◈ OTHER GALAXIES VIEW';
  sunLight.intensity=0;
  gcLight.intensity=1.0; gcLight.position.set(0,0,0);

  const configs=[
    {d:GALAXIES_DATA[0], arms:4, tilt:0.2},      // Andromeda
    {d:GALAXIES_DATA[1], arms:3, tilt:0.5},       // Triangulum
    {d:GALAXIES_DATA[2], arms:2, tilt:0.8},       // LMC
    {d:GALAXIES_DATA[3], arms:2, tilt:1.0},       // SMC
    {d:GALAXIES_DATA[4], arms:4, tilt:0.1},       // Whirlpool
    {d:GALAXIES_DATA[5], arms:3, tilt:0.6},       // Sombrero
    {d:GALAXIES_DATA[6], arms:0, tilt:0.3},       // Centaurus A (elliptical)
    {d:GALAXIES_DATA[7], arms:5, tilt:0.05},      // Pinwheel
  ];

  configs.forEach(({d,arms,tilt})=>{
    const [cx,cy,cz]=d.pos;
    buildGalaxyParticles(cx,cy,cz,d.radius,d.color,Math.max(2,arms),tilt);
    // Clickable invisible sphere at center
    const hitMesh=new THREE.Mesh(
      new THREE.SphereGeometry(d.radius*0.3,12,12),
      new THREE.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false})
    );
    hitMesh.position.set(cx,cy,cz);
    scene.add(hitMesh); sceneObjects.push(hitMesh);
    allClickable.push({mesh:hitMesh,data:d});
    const hex='#'+d.color.toString(16).padStart(6,'0');
    labelEls.push({el:makeLabel(d.name.toUpperCase(),hex),mesh:hitMesh,maxDist:2000});
  });

  applySphericalToCamera();
}

// ═══════════════════════════════════════════════════════════════════════════════
// PART 12 — BUILD MOONS SCENE
// ═══════════════════════════════════════════════════════════════════════════════
let moonMeshes=[];

function buildMoons(){
  clearScene();
  buildBackgroundStars();
  moonMeshes=[];
  _centralPlanet=null;
  currentMode='moons';
  spherical={theta:0.6,phi:1.0,radius:500};
  camLookTarget.set(0,0,0);
  scene.fog=new THREE.FogExp2(0x000005,0.0004);
  document.getElementById('hud-view').textContent='◈ MOONS EXPLORER VIEW';
  sunLight.intensity=2.5;
  sunLight.position.set(-800,400,600);
  gcLight.intensity=0.3;

  // Central planet (generic gas giant as reference)
  const centralPlanet=new THREE.Mesh(
    new THREE.SphereGeometry(18,64,64),
    new THREE.MeshPhongMaterial({
      map:makePlanetTexture([0x334488,0x223366,0x112244],512,'gas'),
      emissive:new THREE.Color(0x050a20),emissiveIntensity:0.1,shininess:20
    })
  );
  centralPlanet.position.set(0,0,0);
  scene.add(centralPlanet); sceneObjects.push(centralPlanet);
  _centralPlanet=centralPlanet;
  centralPlanet.add(createGlow(0x334488,60,0.3));
  // Planet ring
  const pRing=createPlanetRing(0x6688AA,1.3,2.2);
  pRing.scale.setScalar(18); centralPlanet.add(pRing);

  MOONS_DATA.forEach((data,idx)=>{
    const pivot=new THREE.Object3D();
    scene.add(pivot); sceneObjects.push(pivot);

    // Orbit ring
    const orbitRing=createOrbitRing(data.orbitR,0.12,0x00ffcc);
    scene.add(orbitRing); sceneObjects.push(orbitRing);

    // Moon texture type
    let texType='rocky';
    if(data.name.includes('Europa')||data.name.includes('Enceladus')||data.name.includes('Triton')) texType='ice';
    else if(data.name.includes('Titan')) texType='gas';

    const mesh=new THREE.Mesh(
      new THREE.SphereGeometry(data.radius,48,48),
      new THREE.MeshPhongMaterial({
        map:makePlanetTexture(data.colors,512,texType),
        shininess:texType==='ice'?60:15,
        specular:new THREE.Color(texType==='ice'?0x334455:0x111111),
      })
    );
    mesh.position.x=data.orbitR;
    mesh.castShadow=true; mesh.receiveShadow=true;
    pivot.add(mesh); sceneObjects.push(mesh);

    // Atmosphere for Titan
    if(data.name.includes('Titan')) mesh.add(createAtmosphere(data.radius,0xDDAA55,0.25));
    if(data.name.includes('Europa')) mesh.add(createAtmosphere(data.radius,0xAABBCC,0.12));

    mesh.add(createGlow(data.colors[0],data.radius*2.5,0.3));

    moonMeshes.push({mesh,data,pivot,angle:(idx/MOONS_DATA.length)*Math.PI*2,speed:data.speed});
    allClickable.push({mesh,data});

    const hex='#'+data.colors[0].toString(16).padStart(6,'0');
    labelEls.push({el:makeLabel(data.name.toUpperCase(),hex),mesh,maxDist:800});
  });

  applySphericalToCamera();
}

// ═══════════════════════════════════════════════════════════════════════════════
// PART 13 — BUILD STARS SCENE
// ═══════════════════════════════════════════════════════════════════════════════
let starMeshes=[];

function buildStars(){
  clearScene();
  buildBackgroundStars();
  starMeshes=[];
  currentMode='stars';
  spherical={theta:0.5,phi:1.1,radius:450};
  camLookTarget.set(0,0,0);
  scene.fog=new THREE.FogExp2(0x000005,0.0003);
  document.getElementById('hud-view').textContent='◈ NOTABLE STARS VIEW';
  sunLight.intensity=0;
  gcLight.intensity=0.5;

  STARS_DATA.forEach((data,idx)=>{
    const [px,py,pz]=data.pos;

    // Star mesh
    const isSun=data.name==='The Sun';
    const isRed=data.color===0xFF3300||data.color===0xFF2200||data.color===0xFF6644;
    const isBlue=data.color===0x8899FF||data.color===0xCCEEFF;
    const isWhite=data.color===0xFFFFFF;
    const isNeutron=data.name.includes('Neutron');

    const mesh=new THREE.Mesh(
      new THREE.SphereGeometry(data.radius,48,48),
      new THREE.MeshPhongMaterial({
        map:makePlanetTexture(
          isNeutron?[0x44FFFF,0x00CCCC,0x008888]:
          isWhite?[0xFFFFFF,0xEEEEFF,0xDDDDFF]:
          isBlue?[0x8899FF,0x6677DD,0x4455BB]:
          isRed?[data.color,0xCC2200,0x881100]:
          [data.color,0xFFAA00,0xFF4400],
          256, isSun||isNeutron?'sun':'rocky'
        ),
        emissive:new THREE.Color(data.color),
        emissiveIntensity:isNeutron?1.5:isSun?1.2:0.8,
        shininess:isNeutron?200:isSun?0:30,
      })
    );
    mesh.position.set(px,py,pz);
    scene.add(mesh); sceneObjects.push(mesh);

    // Glow layers
    mesh.add(createGlow(data.color,data.radius*4,0.8));
    mesh.add(createGlow(data.color,data.radius*7,0.4));
    if(isSun||isNeutron) mesh.add(createGlow(data.color,data.radius*12,0.2));

    // Point light from each star
    const pLight=new THREE.PointLight(data.color,0.8,data.radius*30);
    pLight.position.set(px,py,pz);
    scene.add(pLight); sceneObjects.push(pLight);

    // Neutron star: spinning ring
    if(isNeutron){
      const ring=createOrbitRing(data.radius*3,0.6,0x44FFFF);
      ring.rotation.x=Math.PI/3;
      mesh.add(ring);
    }

    starMeshes.push({mesh,data,angle:Math.random()*Math.PI*2});
    allClickable.push({mesh,data});

    const hex='#'+data.color.toString(16).padStart(6,'0');
    labelEls.push({el:makeLabel(data.name.toUpperCase(),hex),mesh,maxDist:800});
  });

  applySphericalToCamera();
}

// ═══════════════════════════════════════════════════════════════════════════════
// PART 14 — BUILD ALIEN SHIPS SCENE
// ═══════════════════════════════════════════════════════════════════════════════
let alienMeshes=[];

function makeShipGeometry(type){
  const group=new THREE.Group();
  if(type==='saucer'){
    // Classic flying saucer
    const body=new THREE.Mesh(
      new THREE.SphereGeometry(1,32,16,[0,Math.PI*2,0,Math.PI*0.5]),
      new THREE.MeshPhongMaterial({color:0x88AACC,emissive:0x002244,shininess:120,metalness:0.8})
    );
    body.scale.set(1,0.35,1);
    group.add(body);
    const dome=new THREE.Mesh(
      new THREE.SphereGeometry(0.45,24,12,[0,Math.PI*2,0,Math.PI*0.5]),
      new THREE.MeshPhongMaterial({color:0x44FFCC,emissive:0x00FFCC,emissiveIntensity:0.6,transparent:true,opacity:0.85,shininess:200})
    );
    dome.position.y=0.12;
    group.add(dome);
    const rim=new THREE.Mesh(
      new THREE.TorusGeometry(1.0,0.06,8,48),
      new THREE.MeshPhongMaterial({color:0x00FFCC,emissive:0x00FFCC,emissiveIntensity:0.8,shininess:200})
    );
    rim.rotation.x=Math.PI/2; group.add(rim);
  } else if(type==='cruiser'){
    // Elongated cruiser
    const hull=new THREE.Mesh(
      new THREE.CylinderGeometry(0.3,0.8,3,12),
      new THREE.MeshPhongMaterial({color:0x334455,emissive:0x001122,shininess:80})
    );
    hull.rotation.z=Math.PI/2; group.add(hull);
    const nose=new THREE.Mesh(
      new THREE.ConeGeometry(0.3,1.2,12),
      new THREE.MeshPhongMaterial({color:0x445566,emissive:0x002233,shininess:100})
    );
    nose.rotation.z=-Math.PI/2; nose.position.x=2.1; group.add(nose);
    // Engine glow
    [-0.3,0.3].forEach(z=>{
      const eng=new THREE.Mesh(
        new THREE.CylinderGeometry(0.18,0.18,0.3,12),
        new THREE.MeshPhongMaterial({color:0xFF4400,emissive:0xFF4400,emissiveIntensity:1.5})
      );
      eng.rotation.z=Math.PI/2; eng.position.set(-1.8,0,z); group.add(eng);
    });
    // Wing fins
    [-1,1].forEach(s=>{
      const fin=new THREE.Mesh(
        new THREE.BoxGeometry(1.5,0.05,0.8),
        new THREE.MeshPhongMaterial({color:0x223344,emissive:0x001122,shininess:60})
      );
      fin.position.set(-0.2,0,s*0.7); group.add(fin);
    });
  } else if(type==='mothership'){
    // Massive mothership
    const core=new THREE.Mesh(
      new THREE.CylinderGeometry(1.5,1.5,0.5,32),
      new THREE.MeshPhongMaterial({color:0x223344,emissive:0x001122,shininess:60})
    );
    group.add(core);
    const ring1=new THREE.Mesh(
      new THREE.TorusGeometry(2.2,0.15,8,48),
      new THREE.MeshPhongMaterial({color:0x00FFCC,emissive:0x00FFCC,emissiveIntensity:0.7})
    );
    ring1.rotation.x=Math.PI/2; group.add(ring1);
    const ring2=new THREE.Mesh(
      new THREE.TorusGeometry(3.0,0.08,8,48),
      new THREE.MeshPhongMaterial({color:0xFF4400,emissive:0xFF4400,emissiveIntensity:0.5})
    );
    ring2.rotation.x=Math.PI/2; group.add(ring2);
    const dome=new THREE.Mesh(
      new THREE.SphereGeometry(0.8,24,12,[0,Math.PI*2,0,Math.PI*0.5]),
      new THREE.MeshPhongMaterial({color:0x44FFCC,emissive:0x00FFCC,emissiveIntensity:0.8,transparent:true,opacity:0.7})
    );
    dome.position.y=0.3; group.add(dome);
  } else if(type==='drone'){
    // Small angular drone
    const body=new THREE.Mesh(
      new THREE.OctahedronGeometry(0.6,0),
      new THREE.MeshPhongMaterial({color:0xFFFF44,emissive:0xAAAA00,emissiveIntensity:0.8,shininess:150})
    );
    group.add(body);
    [0,1,2,3].forEach(i=>{
      const a=(i/4)*Math.PI*2;
      const arm=new THREE.Mesh(
        new THREE.BoxGeometry(0.8,0.05,0.05),
        new THREE.MeshPhongMaterial({color:0x888800,emissive:0x444400})
      );
      arm.position.set(Math.cos(a)*0.5,0,Math.sin(a)*0.5);
      arm.rotation.y=a; group.add(arm);
    });
  } else if(type==='harvester'){
    // Giant harvester
    const body=new THREE.Mesh(
      new THREE.CylinderGeometry(2,3,4,16),
      new THREE.MeshPhongMaterial({color:0x441111,emissive:0x220000,shininess:40})
    );
    group.add(body);
    const collector=new THREE.Mesh(
      new THREE.ConeGeometry(3,2,16,1,true),
      new THREE.MeshPhongMaterial({color:0xFF2200,emissive:0xFF0000,emissiveIntensity:0.6,transparent:true,opacity:0.7,side:THREE.DoubleSide})
    );
    collector.position.y=-3; group.add(collector);
    for(let i=0;i<6;i++){
      const a=(i/6)*Math.PI*2;
      const spike=new THREE.Mesh(
        new THREE.ConeGeometry(0.15,1.5,6),
        new THREE.MeshPhongMaterial({color:0xFF4400,emissive:0xFF2200,emissiveIntensity:0.8})
      );
      spike.position.set(Math.cos(a)*2.5,1,Math.sin(a)*2.5);
      group.add(spike);
    }
  } else {
    // Dyson sphere fragment
    const sphere=new THREE.Mesh(
      new THREE.SphereGeometry(2,16,16,[0,Math.PI*1.5,0,Math.PI]),
      new THREE.MeshPhongMaterial({color:0x6633AA,emissive:0x330066,emissiveIntensity:0.5,transparent:true,opacity:0.6,side:THREE.DoubleSide,wireframe:false})
    );
    group.add(sphere);
    const wireframe=new THREE.Mesh(
      new THREE.SphereGeometry(2.05,12,12),
      new THREE.MeshBasicMaterial({color:0x8844FF,wireframe:true,transparent:true,opacity:0.3})
    );
    group.add(wireframe);
  }
  return group;
}

function buildAlienShips(){
  clearScene();
  buildBackgroundStars();
  alienMeshes=[];
  currentMode='alien';
  spherical={theta:0.5,phi:1.1,radius:500};
  camLookTarget.set(0,0,0);
  scene.fog=new THREE.FogExp2(0x000005,0.0004);
  document.getElementById('hud-view').textContent='◈ ALIEN SHIPS VIEW';
  sunLight.intensity=1.5;
  sunLight.position.set(-500,300,400);
  gcLight.intensity=0.3;

  const types=['saucer','cruiser','mothership','drone','harvester','sphere'];
  const scales=[8,12,20,5,25,30];

  ALIEN_DATA.forEach((data,idx)=>{
    const [px,py,pz]=data.pos;
    const shipGroup=makeShipGeometry(types[idx]);
    shipGroup.scale.setScalar(scales[idx]);
    shipGroup.position.set(px,py,pz);
    scene.add(shipGroup); sceneObjects.push(shipGroup);

    // Engine/energy glow
    shipGroup.add(createGlow(data.color,scales[idx]*3,0.5));
    shipGroup.add(createGlow(data.color,scales[idx]*6,0.2));

    // Point light
    const pLight=new THREE.PointLight(data.color,1.2,scales[idx]*20);
    pLight.position.set(px,py,pz);
    scene.add(pLight); sceneObjects.push(pLight);

    // Orbit if has orbitR
    if(data.orbitR>0){
      const orbitRing=createOrbitRing(data.orbitR,0.1,data.color);
      scene.add(orbitRing); sceneObjects.push(orbitRing);
    }

    // Invisible hit sphere
    const hitMesh=new THREE.Mesh(
      new THREE.SphereGeometry(scales[idx]*1.2,8,8),
      new THREE.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false})
    );
    hitMesh.position.set(px,py,pz);
    scene.add(hitMesh); sceneObjects.push(hitMesh);

    alienMeshes.push({group:shipGroup,hitMesh,data,orbitR:data.orbitR,speed:data.speed,angle:Math.random()*Math.PI*2});
    allClickable.push({mesh:hitMesh,data});

    const hex='#'+data.color.toString(16).padStart(6,'0');
    labelEls.push({el:makeLabel(data.name.toUpperCase(),hex),mesh:hitMesh,maxDist:1000});
  });

  applySphericalToCamera();
}

// ═══════════════════════════════════════════════════════════════════════════════
// PART 14B — BUILD EARTH 3D SCENE
// ═══════════════════════════════════════════════════════════════════════════════
let earthSceneMeshes = [];

function buildEarthScene(){
  clearScene();
  buildBackgroundStars();
  earthSceneMeshes = [];
  currentMode = 'earth';
  spherical = {theta:0.6, phi:1.1, radius:3.5};
  camLookTarget.set(0,0,0);
  scene.fog = new THREE.FogExp2(0x000005, 0.002);
  document.getElementById('hud-view').textContent = '◈ EARTH 3D VIEW';
  sunLight.intensity = 3.5;
  sunLight.position.set(10, 6, 10);
  gcLight.intensity = 0.15;

  // ── Surface ──
  function makeEarthTex3D(){
    const cv=document.createElement('canvas'); cv.width=cv.height=1024;
    const ctx=cv.getContext('2d');
    const g=ctx.createLinearGradient(0,0,1024,1024);
    g.addColorStop(0,'#0a2a6e'); g.addColorStop(0.5,'#1a4a9e'); g.addColorStop(1,'#0d3580');
    ctx.fillStyle=g; ctx.fillRect(0,0,1024,1024);
    const continents=[
      {x:520,y:360,rx:160,ry:110},
      {x:400,y:480,rx:70,ry:100},
      {x:200,y:400,rx:80,ry:110},
      {x:740,y:460,rx:60,ry:50},
      {x:510,y:640,rx:120,ry:36},
    ];
    continents.forEach(c=>{
      ctx.fillStyle='#2d6e2d';
      ctx.beginPath(); ctx.ellipse(c.x,c.y,c.rx,c.ry,Math.random()*.5,0,Math.PI*2); ctx.fill();
      for(let i=0;i<12;i++){
        ctx.beginPath();
        ctx.ellipse(c.x+(Math.random()-.5)*c.rx,c.y+(Math.random()-.5)*c.ry,
          c.rx*.35+Math.random()*c.rx*.3,c.ry*.35+Math.random()*c.ry*.3,Math.random(),0,Math.PI*2);
        ctx.fillStyle=`rgba(${30+Math.random()*40},${80+Math.random()*60},${20+Math.random()*30},0.75)`;
        ctx.fill();
      }
    });
    ctx.fillStyle='rgba(220,240,255,0.92)';
    ctx.beginPath(); ctx.ellipse(512,40,240,44,0,0,Math.PI*2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(512,984,280,50,0,0,Math.PI*2); ctx.fill();
    ctx.fillStyle='rgba(255,255,255,0.15)';
    for(let i=0;i<30;i++){
      ctx.beginPath();
      ctx.ellipse(Math.random()*1024,Math.random()*1024,60+Math.random()*120,10+Math.random()*22,Math.random()*Math.PI,0,Math.PI*2);
      ctx.fill();
    }
    return new THREE.CanvasTexture(cv);
  }

  const R = 1.0; // Earth radius in scene units

  const surfaceMesh = new THREE.Mesh(
    new THREE.SphereGeometry(R, 64, 64),
    new THREE.MeshPhongMaterial({
      map: makeEarthTex3D(),
      shininess: 35,
      specular: new THREE.Color(0x224488),
    })
  );
  scene.add(surfaceMesh); sceneObjects.push(surfaceMesh);

  // Atmosphere
  const atm = new THREE.Mesh(
    new THREE.SphereGeometry(R*1.08, 48, 48),
    new THREE.MeshPhongMaterial({color:0x4488ff,transparent:true,opacity:0.18,side:THREE.FrontSide,depthWrite:false,blending:THREE.AdditiveBlending})
  );
  surfaceMesh.add(atm);

  // Clouds
  const cloudMesh = new THREE.Mesh(
    new THREE.SphereGeometry(R*1.02, 48, 48),
    new THREE.MeshPhongMaterial({color:0xffffff,transparent:true,opacity:0.22,depthWrite:false})
  );
  surfaceMesh.add(cloudMesh);

  // Outer glow
  surfaceMesh.add(createGlow(0x4488ff, R*4.5, 0.4));
  surfaceMesh.add(createGlow(0x0044ff, R*7, 0.15));

  // Mantle (hidden by default)
  const mantleMesh = new THREE.Mesh(
    new THREE.SphereGeometry(R*0.72, 48, 48),
    new THREE.MeshPhongMaterial({
      color:0xcc3300, emissive:new THREE.Color(0x441100), emissiveIntensity:0.5, shininess:5
    })
  );
  mantleMesh.visible = false;
  scene.add(mantleMesh); sceneObjects.push(mantleMesh);

  // Outer core
  const outerCoreMesh = new THREE.Mesh(
    new THREE.SphereGeometry(R*0.45, 32, 32),
    new THREE.MeshPhongMaterial({
      color:0xFF6600, emissive:new THREE.Color(0xFF4400), emissiveIntensity:0.9, shininess:0, transparent:true, opacity:0.95
    })
  );
  outerCoreMesh.visible = false;
  scene.add(outerCoreMesh); sceneObjects.push(outerCoreMesh);

  // Inner core
  const innerCoreMesh = new THREE.Mesh(
    new THREE.SphereGeometry(R*0.22, 24, 24),
    new THREE.MeshPhongMaterial({
      color:0xFFFFCC, emissive:new THREE.Color(0xFFCC44), emissiveIntensity:2.0, shininess:200
    })
  );
  innerCoreMesh.visible = false;
  scene.add(innerCoreMesh); sceneObjects.push(innerCoreMesh);

  earthSceneMeshes = [
    {mesh:surfaceMesh, cloudMesh, mantleMesh, outerCoreMesh, innerCoreMesh}
  ];

  // Clickable layers
  ['surface','mantle','core'].forEach(layer=>{
    const hitR = layer==='surface'?R*1.08 : layer==='mantle'?R*0.72 : R*0.45;
    const hit = new THREE.Mesh(
      new THREE.SphereGeometry(hitR, 12, 12),
      new THREE.MeshBasicMaterial({transparent:true, opacity:0, depthWrite:false})
    );
    scene.add(hit); sceneObjects.push(hit);
    allClickable.push({mesh:hit, data:EARTH_LAYERS[layer].data});
  });

  // Sync layer panel buttons with scene
  if(window._earthSetLayer) window._earthSetLayer('surface');
  document.querySelectorAll('.layer-btn').forEach(b=>{
    b.onclick = ()=>{
      playButtonSound();
      const layer = b.dataset.layer;
      if(window._earthSetLayer) window._earthSetLayer(layer);
      // Show/hide scene meshes
      surfaceMesh.visible   = (layer==='surface');
      mantleMesh.visible    = (layer==='mantle'||layer==='core');
      outerCoreMesh.visible = (layer==='core');
      innerCoreMesh.visible = (layer==='core');
    };
  });

  applySphericalToCamera();
}

// ═══════════════════════════════════════════════════════════════════════════════
// PART 14C — EARTH SCENE ANIMATION TICK
// ═══════════════════════════════════════════════════════════════════════════════
function tickEarth(t){
  if(currentMode!=='earth') return;
  earthSceneMeshes.forEach(e=>{
    e.mesh.rotation.y += 0.003;
    if(e.cloudMesh) e.cloudMesh.rotation.y += 0.0032;
    if(e.mantleMesh) e.mantleMesh.rotation.y += 0.002;
    if(e.outerCoreMesh) e.outerCoreMesh.rotation.y += 0.0015;
    if(e.innerCoreMesh){
      e.innerCoreMesh.rotation.y -= 0.001;
      const pulse = 1 + Math.sin(t*.002)*.06;
      e.innerCoreMesh.scale.setScalar(pulse);
    }
  });
}


const tooltip   = document.getElementById('tooltip');
const overlay   = document.getElementById('overlay');
const dialog    = document.getElementById('dialog');
const dlgIcon   = document.getElementById('dialog-icon');
const dlgName   = document.getElementById('dialog-name');
const dlgType   = document.getElementById('dialog-type');
const dlgStats  = document.getElementById('dialog-stats');
const dlgDesc   = document.getElementById('dialog-desc');
const dlgClose  = document.getElementById('dialog-close');
const scanLabel = document.getElementById('scan-label');

window.addEventListener('mousemove',e=>{
  mouse.x=(e.clientX/W())*2-1;
  mouse.y=-(e.clientY/H())*2+1;
  tooltip.style.left=(e.clientX+16)+'px';
  tooltip.style.top=(e.clientY-8)+'px';
});

function openDialog(data){
  if(!data) return;
  dlgIcon.textContent=data.icon||'🔭';
  dlgName.textContent=(data.name||'').toUpperCase();
  dlgType.textContent='▸ '+(data.type||'CELESTIAL BODY');
  dlgStats.innerHTML=(data.stats||[]).map(s=>
    `<div class="stat-row"><span class="stat-label">${s.label}</span><span class="stat-value">${s.value}</span></div>`
  ).join('');
  dlgDesc.textContent=data.desc||'';
  scanLabel.textContent='SCANNING...';
  setTimeout(()=>{if(dialogOpen)scanLabel.textContent='SCAN COMPLETE';},1400);
  const fill=dialog.querySelector('.scan-fill');
  fill.style.animation='none'; fill.offsetHeight; fill.style.animation='';
  const sl=document.getElementById('dialog-scanline');
  sl.style.animation='none'; sl.offsetHeight; sl.style.animation='';
  overlay.classList.remove('hidden');
  dialog.classList.remove('hidden');
  requestAnimationFrame(()=>dialog.classList.add('visible'));
  dialogOpen=true;
}

function closeDialog(){
  dialog.classList.remove('visible');
  setTimeout(()=>{dialog.classList.add('hidden');overlay.classList.add('hidden');},380);
  dialogOpen=false;
}

dlgClose.addEventListener('click',()=>{closeDialog();playButtonSound();});
overlay.addEventListener('click',closeDialog);

function updateLabels(){
  if(!labelsVisible){labelEls.forEach(l=>l.el.style.display='none');return;}
  const v=new THREE.Vector3();
  labelEls.forEach(({el,mesh,maxDist})=>{
    if(!mesh) return;
    mesh.getWorldPosition(v);
    const dist=camera.position.distanceTo(v);
    v.project(camera);
    const x=(v.x*.5+.5)*W(), y=(-.5*v.y+.5)*H();
    if(v.z<1&&dist<(maxDist||1000)){
      el.style.display='block';
      el.style.left=x+'px';
      el.style.top=(y-20)+'px';
      el.style.opacity=Math.min(1,Math.max(0.1,1-dist/(maxDist||1000)*0.8)).toString();
    } else {
      el.style.display='none';
    }
  });
}

let hoveredMesh=null;
const origScales=new Map();
let lastHoverSound=0;

function tickHover(){
  raycaster.setFromCamera(mouse,camera);
  const hits=raycaster.intersectObjects(allClickable.map(a=>a.mesh),false);
  if(hits.length&&!dialogOpen){
    const entry=allClickable.find(a=>a.mesh===hits[0].object);
    if(entry){
      tooltip.style.display='block';
      const typeStr=(entry.data.type||'').split('—')[0].trim();
      tooltip.innerHTML=`${entry.data.icon||'🔭'} &nbsp;<b>${(entry.data.name||'').toUpperCase()}</b>&nbsp;<span style="opacity:.5;font-size:.5rem">${typeStr}</span>`;
      document.body.style.cursor='pointer';
      if(hoveredMesh!==entry.mesh){
        if(hoveredMesh){const o=origScales.get(hoveredMesh.uuid);if(o)hoveredMesh.scale.copy(o);}
        hoveredMesh=entry.mesh;
        if(!origScales.has(hoveredMesh.uuid)) origScales.set(hoveredMesh.uuid,hoveredMesh.scale.clone());
        const now=Date.now();if(now-lastHoverSound>150){playHoverSound();lastHoverSound=now;}
      }
      entry.mesh.scale.setScalar(1+Math.sin(Date.now()*.005)*.06);
      return;
    }
  }
  tooltip.style.display='none';
  document.body.style.cursor='default';
  if(hoveredMesh){const o=origScales.get(hoveredMesh.uuid);if(o)hoveredMesh.scale.copy(o);hoveredMesh=null;}
}

window.addEventListener('click',e=>{
  if(dialogOpen||clickBlocked) return;
  raycaster.setFromCamera(mouse,camera);
  const hits=raycaster.intersectObjects(allClickable.map(a=>a.mesh),false);
  if(!hits.length) return;
  const entry=allClickable.find(a=>a.mesh===hits[0].object);
  if(!entry||!entry.data) return;
  playClickSound();
  const wp=new THREE.Vector3(); entry.mesh.getWorldPosition(wp);
  const off=(entry.data.radius||10)*3+30;
  animateCameraTo(wp.clone().add(new THREE.Vector3(off,off*0.4,off)),wp,80);
  setTimeout(()=>{playScanSound();openDialog(entry.data);},500);
});

// ═══════════════════════════════════════════════════════════════════════════════
// PART 16 — CAMERA ANIMATION & ORBIT CONTROLS
// ═══════════════════════════════════════════════════════════════════════════════
function animateCameraTo(toPos, lookAt, frames, onComplete){
  camAnim={
    fromPos:camera.position.clone(),
    toPos:toPos.clone(),
    fromLook:camLookTarget.clone(),
    lookAt:lookAt.clone(),
    frame:0, frames,
    onComplete:onComplete||null,
  };
}

function tickCamAnim(){
  if(!camAnim) return;
  camAnim.frame++;
  const t=Math.min(camAnim.frame/camAnim.frames,1);
  const e=t<0.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;
  camera.position.lerpVectors(camAnim.fromPos,camAnim.toPos,e);
  camLookTarget.lerpVectors(camAnim.fromLook,camAnim.lookAt,e);
  camera.lookAt(camLookTarget);
  if(camAnim.frame>=camAnim.frames){
    if(camAnim.onComplete) camAnim.onComplete();
    camAnim=null;
  }
}

function applySphericalToCamera(){
  if(camAnim) return;
  camera.position.set(
    camLookTarget.x+spherical.radius*Math.sin(spherical.phi)*Math.sin(spherical.theta),
    camLookTarget.y+spherical.radius*Math.cos(spherical.phi),
    camLookTarget.z+spherical.radius*Math.sin(spherical.phi)*Math.cos(spherical.theta)
  );
  camera.lookAt(camLookTarget);
}

// Mouse drag
window.addEventListener('mousedown',e=>{
  if(e.button===0&&!dialogOpen){
    isDragging=true;
    prevMouse={x:e.clientX,y:e.clientY};
    velocity={theta:0,phi:0};
    clickBlocked=false;
  }
});
window.addEventListener('mouseup',()=>{isDragging=false;});
window.addEventListener('mousemove',e=>{
  if(!isDragging||dialogOpen||camAnim) return;
  const dx=e.clientX-prevMouse.x, dy=e.clientY-prevMouse.y;
  if(Math.abs(dx)>2||Math.abs(dy)>2) clickBlocked=true;
  velocity.theta=-dx*.004; velocity.phi=-dy*.004;
  spherical.theta+=velocity.theta;
  spherical.phi=Math.max(.08,Math.min(Math.PI-.08,spherical.phi+velocity.phi));
  prevMouse={x:e.clientX,y:e.clientY};
  applySphericalToCamera();
});

// Scroll zoom
window.addEventListener('wheel',e=>{
  if(dialogOpen||camAnim) return;
  const minR=currentMode==='milkyway'?200:currentMode==='galaxies'?100:currentMode==='earth'?1.5:15;
  const maxR=currentMode==='milkyway'?12000:currentMode==='galaxies'?2000:currentMode==='earth'?12:1500;
  const factor=currentMode==='milkyway'?0.35:0.1;
  spherical.radius=Math.max(minR,Math.min(maxR,spherical.radius+e.deltaY*factor));
  applySphericalToCamera();
},{passive:true});

// Touch controls
let lastTouch=null, lastPinch=null;
window.addEventListener('touchstart',e=>{
  if(e.touches.length===1){lastTouch={x:e.touches[0].clientX,y:e.touches[0].clientY};isDragging=true;}
  if(e.touches.length===2) lastPinch=Math.hypot(e.touches[0].clientX-e.touches[1].clientX,e.touches[0].clientY-e.touches[1].clientY);
},{passive:true});
window.addEventListener('touchmove',e=>{
  if(e.touches.length===1&&lastTouch&&!dialogOpen){
    const dx=e.touches[0].clientX-lastTouch.x, dy=e.touches[0].clientY-lastTouch.y;
    spherical.theta-=dx*.005;
    spherical.phi=Math.max(.08,Math.min(Math.PI-.08,spherical.phi-dy*.005));
    lastTouch={x:e.touches[0].clientX,y:e.touches[0].clientY};
    applySphericalToCamera();
  }
  if(e.touches.length===2&&lastPinch){
    const d=Math.hypot(e.touches[0].clientX-e.touches[1].clientX,e.touches[0].clientY-e.touches[1].clientY);
    spherical.radius=Math.max(15,Math.min(12000,spherical.radius-(d-lastPinch)*.5));
    lastPinch=d;
    applySphericalToCamera();
  }
},{passive:true});
window.addEventListener('touchend',()=>{isDragging=false;lastTouch=null;lastPinch=null;});

// Inertia
function tickInertia(){
  if(!isDragging&&!camAnim&&(Math.abs(velocity.theta)>.00008||Math.abs(velocity.phi)>.00008)){
    velocity.theta*=DAMPING; velocity.phi*=DAMPING;
    spherical.theta+=velocity.theta;
    spherical.phi=Math.max(.08,Math.min(Math.PI-.08,spherical.phi+velocity.phi));
    applySphericalToCamera();
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// PART 17 — AUDIO SYSTEM
// ═══════════════════════════════════════════════════════════════════════════════
let _audioCtx=null;
function getACtx(){
  if(!_audioCtx) _audioCtx=new(window.AudioContext||window.webkitAudioContext)();
  if(_audioCtx.state==='suspended') _audioCtx.resume();
  return _audioCtx;
}
function playTone(f1,f2,type,dur,vol){
  try{
    const ctx=getACtx(),osc=ctx.createOscillator(),gain=ctx.createGain();
    osc.connect(gain); gain.connect(ctx.destination);
    osc.type=type;
    osc.frequency.setValueAtTime(f1,ctx.currentTime);
    if(f2) osc.frequency.exponentialRampToValueAtTime(f2,ctx.currentTime+dur);
    gain.gain.setValueAtTime(vol,ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001,ctx.currentTime+dur);
    osc.start(ctx.currentTime); osc.stop(ctx.currentTime+dur);
  }catch(e){}
}
function playClickSound(){playTone(880,440,'sine',0.18,0.15);}
function playScanSound(){[0,0.07,0.14].forEach((d,i)=>setTimeout(()=>playTone(300+i*220,1200+i*100,'triangle',0.18,0.1),d*1000));}
function playButtonSound(){playTone(220,110,'square',0.1,0.07);}
function playHoverSound(){playTone(660,660,'sine',0.06,0.03);}
function playWarpSound(){
  playTone(80,800,'sawtooth',0.6,0.2);
  setTimeout(()=>playTone(800,80,'sawtooth',0.4,0.15),600);
}

// ═══════════════════════════════════════════════════════════════════════════════
// PART 17B — UI CONTROLS
// ═══════════════════════════════════════════════════════════════════════════════
const speedSlider=document.getElementById('speed-slider');
const btnPause=document.getElementById('btn-pause');
const btnReset=document.getElementById('btn-reset-cam');
const btnLabels=document.getElementById('btn-labels');
const btnMenu=document.getElementById('btn-menu');

speedSlider.addEventListener('input',()=>{orbitSpeed=parseFloat(speedSlider.value);});

btnPause.addEventListener('click',()=>{
  playButtonSound();
  paused=!paused;
  btnPause.textContent=paused?'▶ PLAY':'⏸ PAUSE';
  btnPause.classList.toggle('active',paused);
});

btnReset.addEventListener('click',()=>{
  playButtonSound();
  if(dialogOpen) closeDialog();
  // Reset camera to mode default
  if(currentMode==='solar'){spherical={theta:0.6,phi:1.1,radius:320};camLookTarget.set(0,0,0);}
  else if(currentMode==='milkyway'){spherical={theta:0.55,phi:0.52,radius:3200};camLookTarget.set(0,0,0);}
  else if(currentMode==='galaxies'){spherical={theta:0.4,phi:1.0,radius:600};camLookTarget.set(0,0,0);}
  else if(currentMode==='moons'){spherical={theta:0.6,phi:1.0,radius:500};camLookTarget.set(0,0,0);}
  else if(currentMode==='stars'){spherical={theta:0.5,phi:1.1,radius:450};camLookTarget.set(0,0,0);}
  else if(currentMode==='alien'){spherical={theta:0.5,phi:1.1,radius:500};camLookTarget.set(0,0,0);}
  else if(currentMode==='earth'){spherical={theta:0.6,phi:1.1,radius:3.5};camLookTarget.set(0,0,0);}
  applySphericalToCamera();
});

btnLabels.addEventListener('click',()=>{
  playButtonSound();
  labelsVisible=!labelsVisible;
  btnLabels.textContent=labelsVisible?'◉ ON':'◎ OFF';
  btnLabels.classList.toggle('active',labelsVisible);
});

btnMenu.addEventListener('click',()=>{
  playButtonSound();
  if(dialogOpen) closeDialog();
  showSplash();
});

// Keyboard shortcuts
window.addEventListener('keydown',e=>{
  if(currentMode==='astroplayer') return; // astroplayer.js handles all keys in this mode
  if(e.code==='Space'){e.preventDefault();paused=!paused;btnPause.textContent=paused?'▶ PLAY':'⏸ PAUSE';btnPause.classList.toggle('active',paused);playButtonSound();}
  if(e.code==='KeyR') btnReset.click();
  if(e.code==='Escape'){if(dialogOpen){closeDialog();playButtonSound();}else showSplash();}
  if(e.code==='KeyL'){labelsVisible=!labelsVisible;btnLabels.textContent=labelsVisible?'◉ ON':'◎ OFF';btnLabels.classList.toggle('active',labelsVisible);playButtonSound();}
  if(e.code==='Equal'||e.code==='NumpadAdd'){spherical.radius=Math.max(15,spherical.radius-spherical.radius*0.1);applySphericalToCamera();}
  if(e.code==='Minus'||e.code==='NumpadSubtract'){spherical.radius=Math.min(12000,spherical.radius+spherical.radius*0.1);applySphericalToCamera();}
});

// HUD title
document.getElementById('hud-title').textContent=`✦ ASTRONOMY WITH ${CREATOR}`;
document.title=`Astronomy with ${CREATOR}`;

// ═══════════════════════════════════════════════════════════════════════════════
// PART 18 — SPLASH SCREEN & MISSION SELECT
// ═══════════════════════════════════════════════════════════════════════════════
const splash = document.getElementById('splash');

function showSplash(){
  splash.classList.remove('gone');
}

function hideSplash(){
  splash.classList.add('gone');
}

// Mission button click handlers
document.querySelectorAll('.mission-btn').forEach(btn=>{
  btn.addEventListener('click',()=>{
    const mode=btn.dataset.mode;
    playWarpSound();
    hideSplash();
    // Short delay for warp sound effect
    setTimeout(()=>{
      document.getElementById('hud-view').textContent='◈ LOADING...';
      setTimeout(()=>{
        switch(mode){
          case 'solar':    buildSolarSystem(); break;
          case 'milkyway': buildMilkyWay();    break;
          case 'galaxies': buildOtherGalaxies(); break;
          case 'moons':    buildMoons();       break;
          case 'stars':    buildStars();       break;
          case 'alien':    buildAlienShips();  break;
          case 'earth':    buildEarthScene();  break;
          case 'astroplayer': window.location.href='astroplayer.html'; break;
        }
      },50);
    }, 400);
  });
});

// Splash starfield canvas animation
(function(){
  const sc=document.getElementById('splash-stars');
  if(!sc) return;
  const ctx=sc.getContext('2d');
  let sw, sh;
  function resize(){sw=sc.width=window.innerWidth; sh=sc.height=window.innerHeight;}
  resize();
  window.addEventListener('resize',resize);

  const stars=Array.from({length:1400},()=>({
    x:Math.random(), y:Math.random(),
    r:Math.random()*1.8+0.2,
    speed:Math.random()*0.0005+0.0002,
    phase:Math.random()*Math.PI*2,
    color:['#ffffff','#aaccff','#ffeebb','#ccddff','#ffccaa','#aaffee','#ffaacc'][Math.floor(Math.random()*7)]
  }));

  const shoots=[];
  function spawnShoot(){
    if(splash.classList.contains('gone')) return;
    shoots.push({
      x:Math.random()*sw, y:Math.random()*sh*0.5,
      vx:5+Math.random()*8, vy:2+Math.random()*4,
      life:1, decay:0.012+Math.random()*0.01,
      len:80+Math.random()*120
    });
    setTimeout(spawnShoot,1200+Math.random()*2000);
  }
  setTimeout(spawnShoot,500);

  function draw(ts){
    ctx.clearRect(0,0,sw,sh);
    stars.forEach(s=>{
      const a=0.2+0.8*Math.abs(Math.sin(ts*s.speed+s.phase));
      ctx.beginPath(); ctx.arc(s.x*sw,s.y*sh,s.r,0,Math.PI*2);
      ctx.fillStyle=s.color; ctx.globalAlpha=a; ctx.fill();
    });
    for(let i=shoots.length-1;i>=0;i--){
      const s=shoots[i];
      ctx.globalAlpha=s.life*0.9;
      const g=ctx.createLinearGradient(s.x,s.y,s.x-s.vx*(s.len/s.vx),s.y-s.vy*(s.len/s.vx));
      g.addColorStop(0,'#ffffff'); g.addColorStop(1,'transparent');
      ctx.strokeStyle=g; ctx.lineWidth=2;
      ctx.beginPath(); ctx.moveTo(s.x,s.y);
      ctx.lineTo(s.x-s.vx*(s.len/s.vx),s.y-s.vy*(s.len/s.vx));
      ctx.stroke();
      s.x+=s.vx; s.y+=s.vy; s.life-=s.decay;
      if(s.life<=0) shoots.splice(i,1);
    }
    ctx.globalAlpha=1;
    requestAnimationFrame(draw);
  }
  requestAnimationFrame(draw);
})();

// ═══════════════════════════════════════════════════════════════════════════════
// PART 19 — 3D COMPASS
// ═══════════════════════════════════════════════════════════════════════════════
(function(){
  const SIZE=140, cCanvas=document.getElementById('compass-canvas');
  if(!cCanvas) return;
  cCanvas.width=cCanvas.height=SIZE;
  const cR=new THREE.WebGLRenderer({canvas:cCanvas,antialias:true,alpha:true});
  cR.setPixelRatio(Math.min(window.devicePixelRatio,2));
  cR.setSize(SIZE,SIZE); cR.setClearColor(0x000000,0);

  const cS=new THREE.Scene();
  const cCam=new THREE.PerspectiveCamera(45,1,0.1,100);
  cCam.position.set(0,0,5); cCam.lookAt(0,0,0);

  cS.add(new THREE.AmbientLight(0xffffff,0.6));
  const dl=new THREE.DirectionalLight(0x00ffcc,1.2); dl.position.set(2,3,4); cS.add(dl);
  const dl2=new THREE.DirectionalLight(0xff4444,0.5); dl2.position.set(-2,-1,-2); cS.add(dl2);

  // Compass ring
  cS.add(new THREE.Mesh(new THREE.TorusGeometry(1.35,0.06,16,80),new THREE.MeshPhongMaterial({color:0x00ffcc,emissive:0x003322,shininess:120})));
  cS.add(new THREE.Mesh(new THREE.TorusGeometry(1.15,0.025,12,80),new THREE.MeshPhongMaterial({color:0x004433,emissive:0x001111,shininess:60})));
  cS.add(new THREE.Mesh(new THREE.CylinderGeometry(1.12,1.12,0.04,64),new THREE.MeshPhongMaterial({color:0x020d1a,emissive:0x001122,shininess:40,transparent:true,opacity:0.85})));

  // Cardinal tick marks
  const tM=new THREE.MeshPhongMaterial({color:0x00ffcc,emissive:0x00ffcc,emissiveIntensity:0.5});
  const tMN=new THREE.MeshPhongMaterial({color:0xff3333,emissive:0xff1111,emissiveIntensity:0.6});
  for(let i=0;i<4;i++){
    const a=(i/4)*Math.PI*2, isN=i===0;
    const t=new THREE.Mesh(new THREE.BoxGeometry(isN?0.06:0.04,0.06,isN?0.28:0.18),isN?tMN:tM);
    t.position.set(Math.sin(a)*1.0,0.04,Math.cos(a)*1.0);
    cS.add(t);
  }

  // Needle group
  const ng=new THREE.Group(); cS.add(ng);

  // North needle (red)
  const nSh=new THREE.CylinderGeometry(0.045,0.01,0.85,8); nSh.translate(0,0.425,0);
  const nG=new THREE.Group();
  nG.add(new THREE.Mesh(nSh,new THREE.MeshPhongMaterial({color:0xff2222,emissive:0x880000,shininess:80})));
  const nTip=new THREE.ConeGeometry(0.09,0.22,8); nTip.translate(0,0.11,0);
  const nTipM=new THREE.Mesh(nTip,new THREE.MeshPhongMaterial({color:0xff4444,emissive:0xff0000,emissiveIntensity:0.8,shininess:120}));
  nTipM.position.y=0.85; nG.add(nTipM);
  nG.rotation.x=Math.PI/2; ng.add(nG);

  // South needle (cyan)
  const sG=new THREE.Group();
  const sSh=new THREE.CylinderGeometry(0.035,0.01,0.75,8); sSh.translate(0,0.375,0);
  sG.add(new THREE.Mesh(sSh,new THREE.MeshPhongMaterial({color:0x00ccaa,emissive:0x004433,shininess:80})));
  const sTip=new THREE.ConeGeometry(0.07,0.18,8); sTip.translate(0,0.09,0);
  const sTipM=new THREE.Mesh(sTip,new THREE.MeshPhongMaterial({color:0x00ffcc,emissive:0x00ffcc,emissiveIntensity:0.5,shininess:100}));
  sTipM.position.y=0.75; sG.add(sTipM);
  sG.rotation.x=Math.PI/2; sG.rotation.z=Math.PI; ng.add(sG);

  // Center pivot
  ng.add(new THREE.Mesh(new THREE.SphereGeometry(0.1,16,16),new THREE.MeshPhongMaterial({color:0xffffff,emissive:0x00ffcc,emissiveIntensity:0.4,shininess:200})));

  window._cNeedle=ng; window._cR=cR; window._cS=cS; window._cCam=cCam;
})();

function tickCompass(){
  if(!window._cNeedle) return;
  window._cNeedle.rotation.y=-spherical.theta;
  window._cNeedle.rotation.x=Math.PI/2+(spherical.phi-Math.PI/2)*0.15;
  const deg=((spherical.theta*180/Math.PI)%360+360)%360;
  const el=document.getElementById('compass-angle');
  if(el) el.textContent=Math.round(deg).toString().padStart(3,'0')+'°';
  window._cR.render(window._cS,window._cCam);
}

// ═══════════════════════════════════════════════════════════════════════════════
// PART 20 — SOLAR SYSTEM ANIMATION TICK
// ═══════════════════════════════════════════════════════════════════════════════
const selfRot={Sun:.001,Mercury:.002,Venus:.0008,Earth:.005,Mars:.0048,Jupiter:.012,Saturn:.011,Uranus:.007,Neptune:.006};

function tickSolarSystem(t){
  if(currentMode!=='solar') return;
  bodyMeshes.forEach(b=>{
    if(b.data.orbitR===0){
      b.mesh.rotation.y+=selfRot.Sun*orbitSpeed;
      // Sun corona pulse
      b.mesh.children.forEach((c,i)=>{
        if(c instanceof THREE.Sprite){
          const f=1+Math.sin(t*.0011+i*1.4)*.09+Math.sin(t*.003+i*.7)*.04;
          c.scale.setScalar(c.scale.x*(0.97+f*0.03));
        }
      });
      return;
    }
    b.angle+=b.data.speed*orbitSpeed;
    b.pivot.rotation.y=b.angle;
    b.mesh.rotation.y+=(selfRot[b.data.name]||.004)*orbitSpeed;
    b.moonPivots.forEach(mp=>{
      mp.angle+=mp.speed*orbitSpeed;
      mp.pivot.rotation.y=mp.angle;
      mp.mesh.rotation.y+=.003*orbitSpeed;
    });
  });
  asteroidMeshes.forEach(a=>{
    a.angle+=a.data.speed*orbitSpeed;
    a.pivot.rotation.y=a.angle;
    a.mesh.rotation.y+=.008*orbitSpeed;
    a.mesh.rotation.x+=.003*orbitSpeed;
  });
  // Sun light flicker
  sunLight.intensity=4.2+Math.sin(t*.0009)*.4;
}

// ═══════════════════════════════════════════════════════════════════════════════
// PART 21 — MILKY WAY ANIMATION TICK
// ═══════════════════════════════════════════════════════════════════════════════
function tickMilkyWay(t){
  if(currentMode!=='milkyway') return;
  if(galaxyGroup) galaxyGroup.rotation.y+=0.000015*orbitSpeed;
  gcLight.intensity=2.5+Math.sin(t*.0007)*.8;
  gcLight.position.set(0,0,0);
  // Pulse star markers
  allClickable.forEach((entry,i)=>{
    if(entry.mesh&&entry.mesh.geometry instanceof THREE.SphereGeometry){
      const pulse=1+Math.sin(t*.002+i*0.7)*.06;
      entry.mesh.scale.setScalar(pulse);
    }
  });
}

// ═══════════════════════════════════════════════════════════════════════════════
// PART 22 — OTHER MODES ANIMATION TICKS
// ═══════════════════════════════════════════════════════════════════════════════
function tickGalaxies(t){
  if(currentMode!=='galaxies') return;
  // Slowly rotate each galaxy particle group
  sceneObjects.forEach(obj=>{
    if(obj instanceof THREE.Points){
      obj.rotation.y+=0.00008*orbitSpeed;
    }
  });
}

let _centralPlanet=null;
function tickMoons(t){
  if(currentMode!=='moons') return;
  moonMeshes.forEach(m=>{
    m.angle+=m.speed*orbitSpeed;
    m.pivot.rotation.y=m.angle;
    m.mesh.rotation.y+=.003*orbitSpeed;
  });
  if(_centralPlanet) _centralPlanet.rotation.y+=.001*orbitSpeed;
}

function tickStars(t){
  if(currentMode!=='stars') return;
  starMeshes.forEach((s,i)=>{
    s.mesh.rotation.y+=.002*orbitSpeed;
    // Pulse glow with fixed base scale stored on userData
    s.mesh.children.forEach((c,ci)=>{
      if(c instanceof THREE.Sprite){
        if(!c.userData.baseScale) c.userData.baseScale=c.scale.x;
        const f=1+Math.sin(t*.0015+i*0.9+ci*0.4)*.08;
        c.scale.setScalar(c.userData.baseScale*f);
      }
    });
  });
}

function tickAlien(t){
  if(currentMode!=='alien') return;
  alienMeshes.forEach((a,i)=>{
    // Orbit around center if has orbitR
    if(a.orbitR>0){
      a.angle+=a.speed*orbitSpeed;
      a.group.position.x=Math.cos(a.angle)*a.orbitR;
      a.group.position.z=Math.sin(a.angle)*a.orbitR;
      a.hitMesh.position.x=a.group.position.x;
      a.hitMesh.position.z=a.group.position.z;
      // Update label mesh position
      const lEntry=labelEls.find(l=>l.mesh===a.hitMesh);
      // hitMesh already updated above
    }
    // Self rotation
    a.group.rotation.y+=.008*orbitSpeed;
    // Hovering bob
    a.group.position.y+=Math.sin(t*.001+i*1.2)*.02;
  });
}

// ═══════════════════════════════════════════════════════════════════════════════
// PART 23 — MAIN ANIMATE LOOP
// ═══════════════════════════════════════════════════════════════════════════════
function animate(){
  requestAnimationFrame(animate);
  const t=Date.now();

  if(!paused){
    tickSolarSystem(t);
    tickMilkyWay(t);
    tickGalaxies(t);
    tickMoons(t);
    tickStars(t);
    tickAlien(t);
    tickEarth(t);
    if(typeof tickAstroPlayer==='function') tickAstroPlayer(t);
  }
  tickInertia();
  tickCamAnim();
  tickHover();
  updateLabels();
  renderer.render(scene,camera);
  tickCompass();
}

// ═══════════════════════════════════════════════════════════════════════════════
// PART 25 — DIRECTIONAL PAD CONTROLS
// ═══════════════════════════════════════════════════════════════════════════════
(function(){
  const STEP_ROT  = 0.06;  // radians per press for theta/phi
  const STEP_ZOOM = 0.12;  // fraction of radius per press

  const actions = {
    'dpad-left':     ()=>{ spherical.theta -= STEP_ROT; applySphericalToCamera(); },
    'dpad-right':    ()=>{ spherical.theta += STEP_ROT; applySphericalToCamera(); },
    'dpad-tiltup':   ()=>{ spherical.phi = Math.max(.08, spherical.phi - STEP_ROT); applySphericalToCamera(); },
    'dpad-tiltdown': ()=>{ spherical.phi = Math.min(Math.PI-.08, spherical.phi + STEP_ROT); applySphericalToCamera(); },
    'dpad-zoomin':   ()=>{ spherical.radius = Math.max(15, spherical.radius*(1-STEP_ZOOM)); applySphericalToCamera(); },
    'dpad-zoomout':  ()=>{ spherical.radius = Math.min(12000, spherical.radius*(1+STEP_ZOOM)); applySphericalToCamera(); },
    'dpad-center':   ()=>{ document.getElementById('btn-reset-cam').click(); },
  };

  // Hold-to-repeat
  let holdTimer = null, holdInterval = null;
  Object.entries(actions).forEach(([id, fn])=>{
    const btn = document.getElementById(id);
    if(!btn) return;
    const start = ()=>{
      fn();
      holdTimer = setTimeout(()=>{ holdInterval = setInterval(fn, 80); }, 300);
    };
    const stop = ()=>{
      clearTimeout(holdTimer);
      clearInterval(holdInterval);
    };
    btn.addEventListener('mousedown', start);
    btn.addEventListener('touchstart', e=>{ e.preventDefault(); start(); }, {passive:false});
    btn.addEventListener('mouseup', stop);
    btn.addEventListener('mouseleave', stop);
    btn.addEventListener('touchend', stop);
  });
})();

// ═══════════════════════════════════════════════════════════════════════════════
// PART 26 — 3D EARTH GLOBE WITH INTERNAL LAYERS
// ═══════════════════════════════════════════════════════════════════════════════
const EARTH_LAYERS = {
  surface:{
    label:'EARTH SURFACE',
    info:'Crust · Oceans · Atmosphere',
    data:{
      name:'Earth — Surface & Crust', type:'TERRESTRIAL PLANET — OUTER LAYER', icon:'🌍',
      stats:[
        {label:'Crust Thickness',value:'5–70 km'},
        {label:'Ocean Coverage',value:'71% of surface'},
        {label:'Atmosphere',value:'78% N₂, 21% O₂'},
        {label:'Surface Temp',value:'-88°C to +58°C'},
        {label:'Tectonic Plates',value:'7 major, 8 minor'},
        {label:'Highest Point',value:'Mt. Everest 8,849 m'},
      ],
      desc:'The Earth\'s crust is the outermost solid shell, ranging from 5 km under oceans to 70 km under mountains. It floats on the mantle and is broken into tectonic plates that drift, collide, and create earthquakes and volcanoes.',
    }
  },
  mantle:{
    label:'EARTH MANTLE',
    info:'Upper & Lower Mantle · Magma',
    data:{
      name:'Earth — Mantle', type:'TERRESTRIAL PLANET — MIDDLE LAYER', icon:'🔥',
      stats:[
        {label:'Depth',value:'35–2,890 km'},
        {label:'Thickness',value:'~2,855 km'},
        {label:'Temperature',value:'500°C – 4,000°C'},
        {label:'Composition',value:'Silicate rock (olivine)'},
        {label:'State',value:'Solid but flows slowly'},
        {label:'Convection',value:'Drives plate tectonics'},
      ],
      desc:'The mantle makes up 84% of Earth\'s volume. Although solid, it flows like a very thick fluid over millions of years. Convection currents in the mantle drive the movement of tectonic plates, causing earthquakes, volcanic eruptions, and continental drift.',
    }
  },
  core:{
    label:'EARTH CORE',
    info:'Outer Liquid + Inner Solid Iron',
    data:{
      name:'Earth — Inner & Outer Core', type:'TERRESTRIAL PLANET — INNER CORE', icon:'⚡',
      stats:[
        {label:'Outer Core Depth',value:'2,890–5,150 km'},
        {label:'Inner Core Depth',value:'5,150–6,371 km'},
        {label:'Core Temperature',value:'~5,200°C (inner)'},
        {label:'Composition',value:'Iron–Nickel alloy'},
        {label:'Outer Core State',value:'Liquid — generates magnetic field'},
        {label:'Inner Core State',value:'Solid — under immense pressure'},
      ],
      desc:'The Earth\'s core has two parts: a liquid outer core of iron and nickel whose motion generates Earth\'s magnetic field (protecting us from solar wind), and a solid inner core under such extreme pressure that iron remains solid despite temperatures hotter than the Sun\'s surface.',
    }
  },
};

(function buildEarthGlobe(){
  const SIZE = 150;
  const eCanvas = document.getElementById('earth-canvas');
  if(!eCanvas) return;
  eCanvas.width = eCanvas.height = SIZE;

  const eR = new THREE.WebGLRenderer({canvas:eCanvas, antialias:true, alpha:true});
  eR.setPixelRatio(Math.min(window.devicePixelRatio,2));
  eR.setSize(SIZE,SIZE);
  eR.setClearColor(0x000000,0);

  const eScene = new THREE.Scene();
  const eCam = new THREE.PerspectiveCamera(45,1,0.1,100);
  eCam.position.set(0,0,3.2);
  eCam.lookAt(0,0,0);

  // Lights
  eScene.add(new THREE.AmbientLight(0x223344,1.2));
  const eSun = new THREE.DirectionalLight(0xFFEECC,2.0);
  eSun.position.set(3,2,3); eScene.add(eSun);
  const eRim = new THREE.DirectionalLight(0x0033ff,0.3);
  eRim.position.set(-3,-1,-2); eScene.add(eRim);

  // ── Earth surface sphere ──
  function makeEarthTex(){
    const cv=document.createElement('canvas'); cv.width=cv.height=512;
    const ctx=cv.getContext('2d');
    // Ocean base
    const g=ctx.createLinearGradient(0,0,512,512);
    g.addColorStop(0,'#0a2a6e'); g.addColorStop(0.5,'#1a4a9e'); g.addColorStop(1,'#0d3580');
    ctx.fillStyle=g; ctx.fillRect(0,0,512,512);
    // Continents
    const continents=[
      {x:260,y:180,rx:80,ry:55},  // Eurasia
      {x:200,y:240,rx:35,ry:50},  // Africa
      {x:100,y:200,rx:40,ry:55},  // Americas
      {x:370,y:230,rx:30,ry:25},  // Australia
      {x:255,y:320,rx:60,ry:18},  // Antarctica
    ];
    ctx.fillStyle='#2d6e2d';
    continents.forEach(c=>{
      ctx.beginPath(); ctx.ellipse(c.x,c.y,c.rx,c.ry,Math.random()*.5,0,Math.PI*2); ctx.fill();
      // Add some terrain variation
      for(let i=0;i<8;i++){
        ctx.beginPath();
        ctx.ellipse(c.x+(Math.random()-.5)*c.rx,c.y+(Math.random()-.5)*c.ry,
          c.rx*.3+Math.random()*c.rx*.3,c.ry*.3+Math.random()*c.ry*.3,Math.random(),0,Math.PI*2);
        ctx.fillStyle=`rgba(${30+Math.random()*40},${80+Math.random()*60},${20+Math.random()*30},0.7)`;
        ctx.fill();
      }
    });
    // Ice caps
    ctx.fillStyle='rgba(220,240,255,0.9)';
    ctx.beginPath(); ctx.ellipse(256,20,120,22,0,0,Math.PI*2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(256,492,140,25,0,0,Math.PI*2); ctx.fill();
    // Cloud wisps
    ctx.fillStyle='rgba(255,255,255,0.18)';
    for(let i=0;i<18;i++){
      ctx.beginPath();
      ctx.ellipse(Math.random()*512,Math.random()*512,40+Math.random()*80,8+Math.random()*15,Math.random()*Math.PI,0,Math.PI*2);
      ctx.fill();
    }
    return new THREE.CanvasTexture(cv);
  }

  function makeMantleTex(){
    const cv=document.createElement('canvas'); cv.width=cv.height=256;
    const ctx=cv.getContext('2d');
    const g=ctx.createRadialGradient(128,128,0,128,128,128);
    g.addColorStop(0,'#ff6600'); g.addColorStop(0.4,'#cc3300'); g.addColorStop(0.8,'#882200'); g.addColorStop(1,'#441100');
    ctx.fillStyle=g; ctx.fillRect(0,0,256,256);
    for(let i=0;i<200;i++){
      ctx.beginPath(); ctx.arc(Math.random()*256,Math.random()*256,Math.random()*6+1,0,Math.PI*2);
      ctx.fillStyle=`rgba(255,${Math.floor(Math.random()*100+80)},0,${Math.random()*0.4})`; ctx.fill();
    }
    return new THREE.CanvasTexture(cv);
  }

  function makeCoreTex(){
    const cv=document.createElement('canvas'); cv.width=cv.height=256;
    const ctx=cv.getContext('2d');
    const g=ctx.createRadialGradient(128,128,0,128,128,128);
    g.addColorStop(0,'#ffffff'); g.addColorStop(0.2,'#ffee88'); g.addColorStop(0.5,'#ff8800'); g.addColorStop(0.8,'#cc4400'); g.addColorStop(1,'#882200');
    ctx.fillStyle=g; ctx.fillRect(0,0,256,256);
    for(let i=0;i<100;i++){
      ctx.beginPath(); ctx.arc(Math.random()*256,Math.random()*256,Math.random()*4+1,0,Math.PI*2);
      ctx.fillStyle=`rgba(255,255,${Math.floor(Math.random()*100)},${Math.random()*0.5})`; ctx.fill();
    }
    return new THREE.CanvasTexture(cv);
  }

  // Layer spheres
  const surfaceMesh = new THREE.Mesh(
    new THREE.SphereGeometry(1.0,64,64),
    new THREE.MeshPhongMaterial({map:makeEarthTex(),shininess:30,specular:new THREE.Color(0x224488)})
  );
  const mantleMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.72,48,48),
    new THREE.MeshPhongMaterial({map:makeMantleTex(),emissive:new THREE.Color(0x441100),emissiveIntensity:0.4,shininess:5})
  );
  const outerCoreMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.45,32,32),
    new THREE.MeshPhongMaterial({map:makeCoreTex(),emissive:new THREE.Color(0xFF4400),emissiveIntensity:0.8,shininess:0,transparent:true,opacity:0.95})
  );
  const innerCoreMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.22,24,24),
    new THREE.MeshPhongMaterial({color:0xFFFFCC,emissive:new THREE.Color(0xFFCC44),emissiveIntensity:1.5,shininess:200})
  );

  // Atmosphere glow
  const atmMesh = new THREE.Mesh(
    new THREE.SphereGeometry(1.08,32,32),
    new THREE.MeshPhongMaterial({color:0x4488ff,transparent:true,opacity:0.12,side:THREE.FrontSide,depthWrite:false,blending:THREE.AdditiveBlending})
  );

  // Cloud layer
  const cloudMesh = new THREE.Mesh(
    new THREE.SphereGeometry(1.02,48,48),
    new THREE.MeshPhongMaterial({color:0xffffff,transparent:true,opacity:0.18,depthWrite:false})
  );

  eScene.add(surfaceMesh);
  eScene.add(mantleMesh);
  eScene.add(outerCoreMesh);
  eScene.add(innerCoreMesh);
  surfaceMesh.add(atmMesh);
  surfaceMesh.add(cloudMesh);

  // Layer visibility state
  let activeLayer = 'surface';
  mantleMesh.visible = false;
  outerCoreMesh.visible = false;
  innerCoreMesh.visible = false;

  function setLayer(layer){
    activeLayer = layer;
    surfaceMesh.visible   = (layer==='surface');
    atmMesh.visible       = (layer==='surface');
    cloudMesh.visible     = (layer==='surface');
    mantleMesh.visible    = (layer==='mantle'||layer==='core');
    outerCoreMesh.visible = (layer==='core');
    innerCoreMesh.visible = (layer==='core');
    document.getElementById('earth-info').textContent = EARTH_LAYERS[layer].info;
    document.querySelectorAll('.layer-btn').forEach(b=>b.classList.toggle('active',b.dataset.layer===layer));
  }

  // Layer buttons
  document.querySelectorAll('.layer-btn').forEach(btn=>{
    btn.addEventListener('click',()=>{
      playButtonSound();
      setLayer(btn.dataset.layer);
    });
  });

  // Click on earth canvas → open dialog
  eCanvas.addEventListener('click',()=>{
    playClickSound();
    playScanSound();
    openDialog(EARTH_LAYERS[activeLayer].data);
  });

  // Animate earth globe
  let eAngle=0;
  function animateEarth(){
    requestAnimationFrame(animateEarth);
    eAngle+=0.004;
    surfaceMesh.rotation.y=eAngle;
    cloudMesh.rotation.y=eAngle*1.05;
    mantleMesh.rotation.y=eAngle*0.7;
    outerCoreMesh.rotation.y=eAngle*0.5;
    innerCoreMesh.rotation.y=-eAngle*0.3;
    // Inner core pulse
    const pulse=1+Math.sin(Date.now()*.002)*.06;
    innerCoreMesh.scale.setScalar(pulse);
    eR.render(eScene,eCam);
  }
  animateEarth();

  window._earthSetLayer = setLayer;
})();

// ═══════════════════════════════════════════════════════════════════════════════
// PART 27 — MISSION GRID: add Earth mode button
// ═══════════════════════════════════════════════════════════════════════════════
// Earth mode is handled by the right panel — no scene switch needed
// The earth panel is always visible as a persistent widget
(function init(){
  // Build a simple idle starfield while splash is showing
  buildBackgroundStars();
  applySphericalToCamera();
  animate();
})();
