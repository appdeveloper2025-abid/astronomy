// ═══════════════════════════════════════════════════════════════════════════════
// ASTROPLAYER.JS — complete rewrite, r128 compatible
// ═══════════════════════════════════════════════════════════════════════════════

// ── PART 1: STATE + SURFACE DATA ──────────────────────────────────────────────
const AP = {
  active:false, fuel:100, o2:100, shield:100, temp:22,
  traveling:false, onSurface:false,
  currentPlanet:null, spacecraft:null,
  heading:0, moveSpeed:1.2, flySpeed:0.8,
  flyMode:false, keys:{}, scanAngle:0, vitalsTimer:0,
  _ctrlBound:false,
  cockpitMode:false,   // true = first-person cockpit view
  thrusterFlame:0,     // animated thruster glow
  // surface
  sScene:null, sRenderer:null, sCamera:null,
  player:null, playerHeading:0,
};

const AP_SURFACE = {
  Mercury:{ skyTop:'#0a0400', skyBot:'#2a1200', groundC:0x554433, rockC:0x887766, fogC:0x221100, fogD:0.016, sunC:0xffddaa, temp:'430°C / -180°C', grav:'3.7 m/s²',  atm:'None'          },
  Venus:  { skyTop:'#2a0e00', skyBot:'#bb5500', groundC:0x996622, rockC:0xbb8833, fogC:0xaa4400, fogD:0.022, sunC:0xff8800, temp:'465°C',           grav:'8.87 m/s²', atm:'96.5% CO₂'     },
  Earth:  { skyTop:'#001440', skyBot:'#1155bb', groundC:0x2d6622, rockC:0x557744, fogC:0x3377aa, fogD:0.010, sunC:0xffffff, temp:'-88 to 58°C',     grav:'9.81 m/s²', atm:'78% N₂ 21% O₂' },
  Mars:   { skyTop:'#2a0e00', skyBot:'#bb4411', groundC:0x882211, rockC:0xaa3322, fogC:0xaa4411, fogD:0.018, sunC:0xffcc88, temp:'-125 to 20°C',    grav:'3.72 m/s²', atm:'95% CO₂'        },
  Jupiter:{ skyTop:'#1a0a00', skyBot:'#bb7722', groundC:0xaa6622, rockC:0xcc9944, fogC:0xaa7722, fogD:0.026, sunC:0xffaa44, temp:'-108°C',          grav:'24.79 m/s²',atm:'H₂ + He'        },
  Saturn: { skyTop:'#221800', skyBot:'#ccbb66', groundC:0xbbaa55, rockC:0xddcc77, fogC:0xbbaa55, fogD:0.018, sunC:0xffee88, temp:'-139°C',          grav:'10.44 m/s²',atm:'H₂ + He'        },
  Uranus: { skyTop:'#002222', skyBot:'#22aaaa', groundC:0x119988, rockC:0x33bbaa, fogC:0x22aaaa, fogD:0.016, sunC:0x88ffee, temp:'-224°C',          grav:'8.69 m/s²', atm:'H₂ He CH₄'      },
  Neptune:{ skyTop:'#000820', skyBot:'#1122bb', groundC:0x112277, rockC:0x2233aa, fogC:0x1122bb, fogD:0.018, sunC:0x8899ff, temp:'-214°C',          grav:'11.15 m/s²',atm:'H₂ He CH₄'      },
};

// ── PART 2: SPACECRAFT + PLAYER MESHES (r128 safe) ────────────────────────────
function buildSpacecraft() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.6,1.0,3.5,12),
    new THREE.MeshPhongMaterial({color:0x8899aa,emissive:0x112233,shininess:120}));
  g.add(body);
  const nose = new THREE.Mesh(
    new THREE.ConeGeometry(0.6,1.8,12),
    new THREE.MeshPhongMaterial({color:0xaabbcc,emissive:0x001122,shininess:150}));
  nose.position.y=2.65; g.add(nose);
  [-1,1].forEach(s=>{
    const w=new THREE.Mesh(new THREE.BoxGeometry(3.5,0.12,1.2),
      new THREE.MeshPhongMaterial({color:0x667788,emissive:0x001122,shininess:80}));
    w.position.set(s*2.0,-0.5,0); g.add(w);
  });
  // Engine glow mesh — stored so we can animate it
  const eng=new THREE.Mesh(new THREE.CylinderGeometry(0.5,0.5,0.3,12),
    new THREE.MeshPhongMaterial({color:0x00ffcc,emissive:0x00ffcc,emissiveIntensity:2.0}));
  eng.position.y=-2.0; eng.name='engine'; g.add(eng);
  g.add(createGlow(0x00ffcc,6,0.6));
  return g;
}

// Build cockpit interior scene (separate Three.js scene rendered on #ap-cockpit-canvas)
function apBuildCockpit() {
  const cv = document.getElementById('ap-cockpit-canvas');
  if (!cv) return;
  cv.width  = window.innerWidth;
  cv.height = window.innerHeight;

  AP.cRenderer = new THREE.WebGLRenderer({ canvas:cv, antialias:true, alpha:true });
  AP.cRenderer.setPixelRatio(Math.min(window.devicePixelRatio,2));
  AP.cRenderer.setSize(window.innerWidth, window.innerHeight);

  AP.cScene  = new THREE.Scene();
  AP.cCamera = new THREE.PerspectiveCamera(80, window.innerWidth/window.innerHeight, 0.01, 2000);
  AP.cCamera.position.set(0, 0.6, 0); // pilot eye position

  // Ambient + instrument glow
  AP.cScene.add(new THREE.AmbientLight(0x001122, 1.2));
  const dashLight = new THREE.PointLight(0x00ffcc, 1.8, 6);
  dashLight.position.set(0, -0.3, -1.2);
  AP.cScene.add(dashLight);
  AP.cDashLight = dashLight;

  // ── Cockpit frame (interior walls) ──
  // Floor
  const floor = new THREE.Mesh(new THREE.BoxGeometry(3.2,0.08,3.0),
    new THREE.MeshPhongMaterial({color:0x111820,shininess:20}));
  floor.position.set(0,-0.55,0); AP.cScene.add(floor);

  // Left wall
  const wallMat = new THREE.MeshPhongMaterial({color:0x0d1520,shininess:10});
  const wallL = new THREE.Mesh(new THREE.BoxGeometry(0.08,1.8,3.0), wallMat);
  wallL.position.set(-1.6,0.35,0); AP.cScene.add(wallL);
  const wallR = new THREE.Mesh(new THREE.BoxGeometry(0.08,1.8,3.0), wallMat);
  wallR.position.set(1.6,0.35,0); AP.cScene.add(wallR);

  // Ceiling
  const ceil = new THREE.Mesh(new THREE.BoxGeometry(3.2,0.08,3.0),
    new THREE.MeshPhongMaterial({color:0x0a1018,shininess:5}));
  ceil.position.set(0,1.25,0); AP.cScene.add(ceil);

  // ── Front windshield frame ──
  const frameMat = new THREE.MeshPhongMaterial({color:0x1a2a3a,shininess:60});
  // Top bar
  const fTop = new THREE.Mesh(new THREE.BoxGeometry(3.2,0.18,0.08), frameMat);
  fTop.position.set(0,1.1,-1.45); AP.cScene.add(fTop);
  // Bottom bar
  const fBot = new THREE.Mesh(new THREE.BoxGeometry(3.2,0.18,0.08), frameMat);
  fBot.position.set(0,-0.1,-1.45); AP.cScene.add(fBot);
  // Side pillars
  [-1.55,1.55].forEach(x=>{
    const p=new THREE.Mesh(new THREE.BoxGeometry(0.12,1.4,0.08),frameMat);
    p.position.set(x,0.5,-1.45); AP.cScene.add(p);
  });
  // Center divider
  const cDiv=new THREE.Mesh(new THREE.BoxGeometry(0.1,1.4,0.08),frameMat);
  cDiv.position.set(0,0.5,-1.45); AP.cScene.add(cDiv);

  // ── Dashboard ──
  const dashMat = new THREE.MeshPhongMaterial({color:0x0d1a28,shininess:40});
  const dash = new THREE.Mesh(new THREE.BoxGeometry(3.0,0.55,0.7), dashMat);
  dash.position.set(0,-0.28,-1.1); AP.cScene.add(dash);

  // Dashboard bevel top
  const dashTop = new THREE.Mesh(new THREE.BoxGeometry(3.0,0.08,0.5),
    new THREE.MeshPhongMaterial({color:0x1a2d40,shininess:80}));
  dashTop.position.set(0,0.0,-0.88); AP.cScene.add(dashTop);

  // ── Instrument screens on dashboard ──
  const screenMat = (col) => new THREE.MeshPhongMaterial({
    color:col, emissive:col, emissiveIntensity:0.7, shininess:200
  });
  // Left screen — nav
  const scrL = new THREE.Mesh(new THREE.BoxGeometry(0.7,0.32,0.02), screenMat(0x002244));
  scrL.position.set(-0.9,-0.12,-1.44); AP.cScene.add(scrL);
  AP.cScrL = scrL;
  // Center screen — main
  const scrC = new THREE.Mesh(new THREE.BoxGeometry(0.9,0.38,0.02), screenMat(0x001a22));
  scrC.position.set(0,-0.10,-1.44); AP.cScene.add(scrC);
  AP.cScrC = scrC;
  // Right screen — vitals
  const scrR = new THREE.Mesh(new THREE.BoxGeometry(0.7,0.32,0.02), screenMat(0x220022));
  scrR.position.set(0.9,-0.12,-1.44); AP.cScene.add(scrR);
  AP.cScrR = scrR;

  // ── Buttons row on dashboard ──
  const btnColors = [0x00ffcc,0xff4444,0xffaa00,0x4488ff,0xff44aa,0x44ff88];
  const btnLabels = ['THRUST','SHIELD','SCAN','NAV','WARP','LAND'];
  btnColors.forEach((col,i)=>{
    const bx = -1.1 + i*0.44;
    const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.07,0.07,0.04,10),
      new THREE.MeshPhongMaterial({color:col,emissive:col,emissiveIntensity:0.6,shininess:120}));
    btn.rotation.x = Math.PI/2;
    btn.position.set(bx,-0.42,-1.1);
    btn.name = 'btn_'+btnLabels[i];
    AP.cScene.add(btn);
  });

  // ── Throttle lever (left side) ──
  const throtBase = new THREE.Mesh(new THREE.BoxGeometry(0.18,0.06,0.5),
    new THREE.MeshPhongMaterial({color:0x1a2a3a,shininess:30}));
  throtBase.position.set(-1.3,-0.38,-0.7); AP.cScene.add(throtBase);
  const throtLever = new THREE.Mesh(new THREE.CylinderGeometry(0.04,0.04,0.4,8),
    new THREE.MeshPhongMaterial({color:0x334455,shininess:80}));
  throtLever.position.set(-1.3,-0.18,-0.7);
  throtLever.name = 'throttle';
  AP.cScene.add(throtLever);
  AP.cThrottle = throtLever;
  const throtKnob = new THREE.Mesh(new THREE.SphereGeometry(0.07,8,6),
    new THREE.MeshPhongMaterial({color:0x00ffcc,emissive:0x00ffcc,emissiveIntensity:0.8}));
  throtKnob.position.set(-1.3,0.02,-0.7); AP.cScene.add(throtKnob);
  AP.cThrotKnob = throtKnob;

  // ── Joystick (right side) ──
  const stickBase = new THREE.Mesh(new THREE.CylinderGeometry(0.12,0.14,0.06,10),
    new THREE.MeshPhongMaterial({color:0x1a2a3a,shininess:30}));
  stickBase.position.set(1.1,-0.48,-0.65); AP.cScene.add(stickBase);
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.035,0.05,0.38,8),
    new THREE.MeshPhongMaterial({color:0x223344,shininess:80}));
  stick.position.set(1.1,-0.28,-0.65);
  stick.name = 'joystick';
  AP.cScene.add(stick);
  AP.cStick = stick;
  const stickTop = new THREE.Mesh(new THREE.SphereGeometry(0.065,8,6),
    new THREE.MeshPhongMaterial({color:0xff4444,emissive:0xff2200,emissiveIntensity:0.7}));
  stickTop.position.set(1.1,-0.08,-0.65); AP.cScene.add(stickTop);

  // ── Pilot seat (behind camera) ──
  const seatMat = new THREE.MeshPhongMaterial({color:0x0d1a28,shininess:20});
  const seatBase = new THREE.Mesh(new THREE.BoxGeometry(0.9,0.12,0.7), seatMat);
  seatBase.position.set(0,-0.5,0.6); AP.cScene.add(seatBase);
  const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.9,0.9,0.1), seatMat);
  seatBack.position.set(0,0.0,0.95); AP.cScene.add(seatBack);
  // Seat harness straps
  const strapMat = new THREE.MeshPhongMaterial({color:0xff8800,emissive:0x441100,shininess:10});
  [-0.2,0.2].forEach(x=>{
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.06,0.7,0.02), strapMat);
    strap.position.set(x,-0.1,0.9); AP.cScene.add(strap);
  });

  // ── Astronaut hands on controls ──
  const handMat = new THREE.MeshPhongMaterial({color:0xddeeff,shininess:60});
  // Left hand on throttle
  const handL = new THREE.Mesh(new THREE.SphereGeometry(0.07,8,6), handMat);
  handL.position.set(-1.3,0.04,-0.7); AP.cScene.add(handL);
  AP.cHandL = handL;
  // Right hand on joystick
  const handR = new THREE.Mesh(new THREE.SphereGeometry(0.07,8,6), handMat);
  handR.position.set(1.1,-0.06,-0.65); AP.cScene.add(handR);
  AP.cHandR = handR;

  // ── Helmet visor reflection (semi-transparent sphere in front of camera) ──
  const visorMesh = new THREE.Mesh(new THREE.SphereGeometry(0.22,14,10,0,Math.PI*2,0,Math.PI*0.55),
    new THREE.MeshPhongMaterial({
      color:0x88ccff,emissive:0x001133,emissiveIntensity:0.3,
      shininess:300,transparent:true,opacity:0.18,side:THREE.FrontSide
    }));
  visorMesh.position.set(0,0.55,0.18); AP.cScene.add(visorMesh);

  // ── Cockpit edge vignette (dark curved frame around windshield) ──
  const vigMat = new THREE.MeshPhongMaterial({color:0x050d14,shininess:5});
  // Top-left corner
  const vigTL = new THREE.Mesh(new THREE.BoxGeometry(0.5,0.5,0.08), vigMat);
  vigTL.position.set(-1.4,0.9,-1.44); AP.cScene.add(vigTL);
  const vigTR = new THREE.Mesh(new THREE.BoxGeometry(0.5,0.5,0.08), vigMat);
  vigTR.position.set(1.4,0.9,-1.44); AP.cScene.add(vigTR);

  cv.style.display = 'block';
  apCockpitLoop();
}

let _cockpitRAF = null;
function apCockpitLoop() {
  if (!AP.cockpitMode || !AP.cRenderer) return;
  _cockpitRAF = requestAnimationFrame(apCockpitLoop);

  const t = Date.now() * 0.001;
  const k = AP.keys;
  const moving = k['ArrowUp']||k['ArrowDown']||k['ArrowLeft']||k['ArrowRight'];

  // Animate joystick tilt based on keys
  if (AP.cStick) {
    const tx = (k['ArrowLeft']?0.22:k['ArrowRight']?-0.22:0);
    const tz = (k['ArrowUp']?0.18:k['ArrowDown']?-0.18:0);
    AP.cStick.rotation.x += (tz - AP.cStick.rotation.x)*0.18;
    AP.cStick.rotation.z += (tx - AP.cStick.rotation.z)*0.18;
    if (AP.cHandR) {
      AP.cHandR.position.x = 1.1 + AP.cStick.rotation.z*0.12;
      AP.cHandR.position.z = -0.65 + AP.cStick.rotation.x*0.12;
    }
  }

  // Throttle lever moves when thrusting
  if (AP.cThrottle) {
    const thrust = (k['ArrowUp']||k['ArrowDown']) ? 1 : 0;
    AP.thrusterFlame += (thrust - AP.thrusterFlame)*0.12;
    AP.cThrottle.position.y = -0.18 + AP.thrusterFlame*0.14;
    if (AP.cThrotKnob) AP.cThrotKnob.position.y = 0.02 + AP.thrusterFlame*0.14;
    if (AP.cHandL) AP.cHandL.position.y = 0.04 + AP.thrusterFlame*0.14;
  }

  // Screen flicker / pulse
  if (AP.cScrC) {
    AP.cScrC.material.emissiveIntensity = 0.5 + Math.sin(t*2.1)*0.15 + AP.thrusterFlame*0.3;
  }
  if (AP.cScrL) AP.cScrL.material.emissiveIntensity = 0.4 + Math.sin(t*1.7+1)*0.1;
  if (AP.cScrR) AP.cScrR.material.emissiveIntensity = 0.4 + Math.sin(t*2.3+2)*0.1;

  // Dashboard light pulse
  if (AP.cDashLight) {
    AP.cDashLight.intensity = 1.4 + Math.sin(t*3)*0.3 + AP.thrusterFlame*0.8;
  }

  // Camera shake when moving
  if (moving) {
    AP.cCamera.position.x = Math.sin(t*14)*0.004;
    AP.cCamera.position.y = 0.6 + Math.sin(t*11)*0.003;
  } else {
    AP.cCamera.position.x *= 0.9;
    AP.cCamera.position.y += (0.6 - AP.cCamera.position.y)*0.05;
  }

  // Camera looks slightly in heading direction
  const lookX = Math.sin(AP.heading)*0.3;
  AP.cCamera.lookAt(lookX, 0.55, -10);

  AP.cRenderer.render(AP.cScene, AP.cCamera);
}

function apToggleCockpit() {
  AP.cockpitMode = !AP.cockpitMode;
  const cv = document.getElementById('ap-cockpit-canvas');
  const btn = document.getElementById('ap-cockpit-btn');
  if (AP.cockpitMode) {
    if (!AP.cRenderer) apBuildCockpit();
    else { if(cv) cv.style.display='block'; apCockpitLoop(); }
    if (btn) { btn.textContent='🌌 ORBIT VIEW'; btn.style.borderColor='#ffaa0055'; btn.style.color='#ffaa00'; }
    apSetStatus('🚀 COCKPIT VIEW — ARROW KEYS: FLY  SHIFT: TOGGLE MODE');
    apStartCockpitHUD();
  } else {
    if (_cockpitRAF) { cancelAnimationFrame(_cockpitRAF); _cockpitRAF=null; }
    if (_cpHudRAF)   { cancelAnimationFrame(_cpHudRAF);   _cpHudRAF=null; }
    if (cv) cv.style.display='none';
    const cpHud = document.getElementById('ap-cphud-canvas');
    if (cpHud) cpHud.style.display='none';
    if (btn) { btn.textContent='🚀 COCKPIT VIEW'; btn.style.borderColor='#00ffcc55'; btn.style.color='#00ffcc'; }
    apSetStatus('ORBITAL VIEW — SELECT A PLANET TO FLY TO');
  }
}

function buildPlayer() {
  const g = new THREE.Group();
  // torso — use cylinder (r128 has no CapsuleGeometry)
  const torso=new THREE.Mesh(new THREE.CylinderGeometry(0.28,0.32,0.9,10),
    new THREE.MeshPhongMaterial({color:0xddeeff,emissive:0x112233,shininess:80}));
  torso.position.y=0.85; g.add(torso);
  // helmet
  const helm=new THREE.Mesh(new THREE.SphereGeometry(0.34,14,10),
    new THREE.MeshPhongMaterial({color:0x88ccff,emissive:0x002244,shininess:200,transparent:true,opacity:0.88}));
  helm.position.y=1.55; g.add(helm);
  // visor strip
  const visor=new THREE.Mesh(new THREE.SphereGeometry(0.26,10,6,[0,Math.PI*2,Math.PI*0.3,Math.PI*0.4]),
    new THREE.MeshPhongMaterial({color:0xffcc44,emissive:0xffaa00,emissiveIntensity:0.8,shininess:300}));
  visor.position.y=1.55; g.add(visor);
  // backpack
  const pack=new THREE.Mesh(new THREE.BoxGeometry(0.26,0.42,0.16),
    new THREE.MeshPhongMaterial({color:0x8899aa,shininess:40}));
  pack.position.set(0,0.85,-0.36); g.add(pack);
  // legs
  [-0.16,0.16].forEach(x=>{
    const leg=new THREE.Mesh(new THREE.CylinderGeometry(0.11,0.10,0.7,8),
      new THREE.MeshPhongMaterial({color:0xccddee,shininess:40}));
    leg.position.set(x,0.25,0); g.add(leg);
    const boot=new THREE.Mesh(new THREE.BoxGeometry(0.18,0.12,0.28),
      new THREE.MeshPhongMaterial({color:0x445566,shininess:60}));
    boot.position.set(x,-0.08,0.04); g.add(boot);
  });
  // arms
  [-0.42,0.42].forEach(x=>{
    const arm=new THREE.Mesh(new THREE.CylinderGeometry(0.09,0.09,0.6,8),
      new THREE.MeshPhongMaterial({color:0xddeeff,shininess:60}));
    arm.rotation.z=x>0?-0.4:0.4;
    arm.position.set(x,0.82,0); g.add(arm);
  });
  g.add(createGlow(0x00ffcc,1.0,0.25));
  return g;
}

// ── PART 3: INPUT LISTENERS ────────────────────────────────────────────────────
function apInitControls() {
  if (AP._ctrlBound) return;
  AP._ctrlBound = true;
  window.addEventListener('keydown', e => {
    if (currentMode !== 'astroplayer') return;
    AP.keys[e.code] = true;
    if (e.code==='ShiftLeft'||e.code==='ShiftRight') {
      AP.flyMode = !AP.flyMode;
      apSetStatus(AP.flyMode ? '✈ FLY MODE — UP/DOWN TO RISE/DESCEND' : '🚶 WALK MODE — ARROW KEYS TO MOVE');
      document.getElementById('ap-mode-label').textContent = AP.flyMode ? 'FLY MODE' : 'WALK MODE';
    }
    if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)) e.preventDefault();
  });
  window.addEventListener('keyup', e => { AP.keys[e.code] = false; });
}

// ── PART 4: BUILD ORBITAL SCENE ────────────────────────────────────────────────
function buildAstroPlayer() {
  clearScene();
  buildBackgroundStars();
  currentMode = 'astroplayer';
  spherical = {theta:0.6, phi:1.1, radius:280};
  camLookTarget.set(0,0,0);
  scene.fog = new THREE.FogExp2(0x000005, 0.0005);
  document.getElementById('hud-view').textContent = '◈ ASTRO PLAYER MODE';
  sunLight.intensity = 4.0; sunLight.position.set(0,0,0);
  gcLight.intensity = 0;

  // Build planets — NO moons (satellites removed per request)
  SOLAR_DATA.forEach(data => {
    if (data.isSun) {
      const sun = new THREE.Mesh(new THREE.SphereGeometry(data.radius,48,48),
        new THREE.MeshPhongMaterial({map:makePlanetTexture(data.colors,512,'sun'),
          emissive:new THREE.Color(data.emissive),emissiveIntensity:data.emissiveI,shininess:0}));
      sun.add(createGlow(0xFFAA00,data.radius*6,0.9));
      sun.add(createGlow(0xFF4400,data.radius*9,0.4));
      scene.add(sun); sceneObjects.push(sun); return;
    }
    const pivot = new THREE.Object3D();
    scene.add(pivot); sceneObjects.push(pivot);
    scene.add(createOrbitRing(data.orbitR, 0.12));
    const isGas = ['Jupiter','Saturn','Uranus','Neptune'].includes(data.name);
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(data.radius,48,48),
      new THREE.MeshPhongMaterial({
        map:makePlanetTexture(data.colors,512,isGas?'gas':'rocky'),
        emissive:new THREE.Color(data.emissive),emissiveIntensity:data.emissiveI,shininess:25}));
    mesh.position.x = data.orbitR;
    mesh.rotation.z = THREE.MathUtils.degToRad(data.tilt);
    if (data.ringColor) { const r=createPlanetRing(data.ringColor); r.scale.setScalar(data.radius); mesh.add(r); }
    mesh.add(createGlow(data.colors[0], data.radius*3, 0.35));
    pivot.add(mesh); sceneObjects.push(mesh);
    pivot.userData.angle = Math.random()*Math.PI*2;
    pivot.userData.speed = data.speed;
    pivot.userData.name  = data.name;
    pivot.rotation.y = pivot.userData.angle;
    // NO moons added here — satellites removed
  });

  AP.spacecraft = buildSpacecraft();
  AP.spacecraft.position.set(50,5,0);
  AP.spacecraft.scale.setScalar(2.5);
  scene.add(AP.spacecraft); sceneObjects.push(AP.spacecraft);

  AP.active=true; AP.fuel=100; AP.o2=100; AP.shield=100; AP.temp=22;
  AP.traveling=false; AP.onSurface=false; AP.currentPlanet=null;
  AP.flyMode=false; AP.heading=0;

  document.getElementById('ap-hud').classList.remove('hidden');
  apSetStatus('SELECT A PLANET TO FLY TO');
  apBuildPlanetButtons();
  apStartVisor();
  apUpdateVitals();
  document.getElementById('ap-exit').onclick = ()=>{ playButtonSound(); apExit(); };

  // Cockpit toggle button
  let cpBtn = document.getElementById('ap-cockpit-btn');
  if (!cpBtn) {
    cpBtn = document.createElement('button');
    cpBtn.id = 'ap-cockpit-btn';
    cpBtn.style.cssText = [
      'position:fixed','top:52px','right:16px','z-index:66',
      'font-family:Orbitron,sans-serif','font-size:.65rem','font-weight:700',
      'letter-spacing:.14em','padding:7px 16px',
      'background:rgba(0,0,0,.7)','border:1px solid #00ffcc55',
      'color:#00ffcc','cursor:pointer','transition:all .2s',
      'clip-path:polygon(4px 0,100% 0,calc(100% - 4px) 100%,0 100%)',
      'pointer-events:auto',
    ].join(';');
    document.body.appendChild(cpBtn);
  }
  cpBtn.textContent = '🚀 COCKPIT VIEW';
  cpBtn.style.display = 'block';
  cpBtn.onclick = () => { playButtonSound(); apToggleCockpit(); };

  // Cockpit canvas
  let cpCv = document.getElementById('ap-cockpit-canvas');
  if (!cpCv) {
    cpCv = document.createElement('canvas');
    cpCv.id = 'ap-cockpit-canvas';
    cpCv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:60;display:none;pointer-events:none;';
    document.body.appendChild(cpCv);
  }
  cpCv.style.display = 'none';
  AP.cockpitMode = false;
  AP.cRenderer = null;

  // On-screen game controller
  apBuildGamepad();
  const pad = document.getElementById('ap-gamepad');
  if (pad) pad.style.display = 'flex';

  // Start radar + speed gauge
  apStartRadar();
  apStartSpeedGauge();
  apBuildMissionLog();
  apInitParticles();
  apStartAudioWave();
  apBuildAsteroids();
  apBuildShieldBubble();
  apBuildHolograms();
  apBuildNebula();
  apBuildEngineRing();
  apBuildScorePanel();
  AP_SCORE.points = 0;
  AP_SCORE.planetsVisited.clear();
  AP_SCORE.achievements = [];
  apRefreshScore();
  apLog('ORBITAL SCAN COMPLETE');
  apLog('READY FOR DEPARTURE');
  const logEl = document.getElementById('ap-log');
  if (logEl) logEl.style.display='block';
  const sp = document.getElementById('ap-score-panel');
  if (sp) sp.style.display='block';

  apInitControls();
  applySphericalToCamera();
}

// ── PART 5: PLANET BUTTONS + FLY-TO ───────────────────────────────────────────
// On-screen game controller (D-pad + action buttons)
function apBuildGamepad() {
  let pad = document.getElementById('ap-gamepad');
  if (pad) { pad.style.display='flex'; return; }
  pad = document.createElement('div');
  pad.id = 'ap-gamepad';
  pad.style.cssText = [
    'position:fixed','bottom:20px','right:20px','z-index:67',
    'display:flex','flex-direction:column','align-items:center','gap:4px',
    'pointer-events:auto','user-select:none',
  ].join(';');

  // Helper: make a button that fires keydown/keyup events
  function makeBtn(label, code, style) {
    const b = document.createElement('button');
    b.innerHTML = label;
    b.style.cssText = [
      'width:46px','height:46px','border:none','cursor:pointer',
      'font-size:1.1rem','display:flex','align-items:center','justify-content:center',
      'border-radius:6px','transition:all .12s','touch-action:none',
      'background:linear-gradient(145deg,#0a1a2e,#050d18)',
      'border:1px solid #00ffcc33','color:#00ffcc',
      'box-shadow:0 0 8px #00ffcc22',
    ].join(';') + (style||'');
    const press = (e) => {
      e.preventDefault();
      AP.keys[code] = true;
      b.style.background='linear-gradient(145deg,#00ffcc22,#00ffcc11)';
      b.style.boxShadow='0 0 16px #00ffcc66';
    };
    const release = (e) => {
      e.preventDefault();
      AP.keys[code] = false;
      b.style.background='linear-gradient(145deg,#0a1a2e,#050d18)';
      b.style.boxShadow='0 0 8px #00ffcc22';
    };
    b.addEventListener('mousedown', press);
    b.addEventListener('mouseup', release);
    b.addEventListener('mouseleave', release);
    b.addEventListener('touchstart', press, {passive:false});
    b.addEventListener('touchend', release, {passive:false});
    return b;
  }

  // D-pad layout
  const dRow1 = document.createElement('div');
  dRow1.style.cssText = 'display:flex;gap:4px;';
  const dRow2 = document.createElement('div');
  dRow2.style.cssText = 'display:flex;gap:4px;';
  const dRow3 = document.createElement('div');
  dRow3.style.cssText = 'display:flex;gap:4px;';

  const btnUp    = makeBtn('▲','ArrowUp');
  const btnLeft  = makeBtn('◀','ArrowLeft');
  const btnRight = makeBtn('▶','ArrowRight');
  const btnDown  = makeBtn('▼','ArrowDown');

  // Center button = SHIFT (toggle fly mode)
  const btnShift = makeBtn('✈','ShiftLeft',';background:linear-gradient(145deg,#1a0a2e,#0d0518);border-color:#ff44aa33;color:#ff44aa;');
  btnShift.title = 'Toggle Fly Mode';
  btnShift.addEventListener('mousedown', (e)=>{ e.preventDefault(); AP.flyMode=!AP.flyMode; apSetStatus(AP.flyMode?'✈ FLY MODE':'🚶 WALK MODE'); const ml=document.getElementById('ap-mode-label'); if(ml) ml.textContent=AP.flyMode?'FLY MODE':'WALK MODE'; });
  btnShift.addEventListener('touchstart', (e)=>{ e.preventDefault(); AP.flyMode=!AP.flyMode; apSetStatus(AP.flyMode?'✈ FLY MODE':'🚶 WALK MODE'); }, {passive:false});

  // Rise / Descend (W/S) for fly mode
  const btnRise = makeBtn('⬆','KeyW',';background:linear-gradient(145deg,#001a0a,#000d05);border-color:#44ff8833;color:#44ff88;');
  const btnDesc = makeBtn('⬇','KeyS',';background:linear-gradient(145deg,#1a0000,#0d0000);border-color:#ff444433;color:#ff4444;');
  btnRise.title='Rise (Fly Mode)';
  btnDesc.title='Descend (Fly Mode)';

  // Cockpit toggle button in gamepad
  const btnCockpit = document.createElement('button');
  btnCockpit.innerHTML = '🚀';
  btnCockpit.title = 'Toggle Cockpit View';
  btnCockpit.style.cssText = [
    'width:46px','height:46px','border:none','cursor:pointer',
    'font-size:1.1rem','display:flex','align-items:center','justify-content:center',
    'border-radius:6px','transition:all .12s',
    'background:linear-gradient(145deg,#1a0a00,#0d0500)',
    'border:1px solid #ffaa0033','color:#ffaa00',
    'box-shadow:0 0 8px #ffaa0022',
  ].join(';');
  btnCockpit.addEventListener('click', ()=>{ playButtonSound(); apToggleCockpit(); });

  // Assemble rows
  const spacer = () => { const s=document.createElement('div'); s.style.cssText='width:46px;height:46px;'; return s; };
  dRow1.append(spacer(), btnUp, spacer());
  dRow2.append(btnLeft, btnShift, btnRight);
  dRow3.append(spacer(), btnDown, spacer());

  const riseRow = document.createElement('div');
  riseRow.style.cssText = 'display:flex;gap:4px;margin-top:4px;';
  riseRow.append(btnRise, btnCockpit, btnDesc);

  // Label
  const lbl = document.createElement('div');
  lbl.style.cssText = 'font-size:.5rem;letter-spacing:.14em;color:#00ffcc44;text-align:center;margin-top:2px;font-family:"Share Tech Mono",monospace;';
  lbl.textContent = '✦ FLIGHT CONTROLS';

  pad.append(dRow1, dRow2, dRow3, riseRow, lbl);
  document.body.appendChild(pad);
}

function apBuildPlanetButtons() {
  const bar = document.getElementById('ap-planet-btns');
  bar.innerHTML = '';
  // Only the 8 main planets — no moons/satellites
  SOLAR_DATA.filter(d => !d.isSun).forEach(data => {
    const btn = document.createElement('button');
    btn.className = 'ap-pbt';
    btn.innerHTML = `${data.icon}<br><span>${data.name}</span>`;
    btn.onclick = () => { playButtonSound(); apFlyTo(data); };
    bar.appendChild(btn);
  });
}

function apFlyTo(data) {
  if (AP.traveling || AP.onSurface) return;
  if (AP.fuel <= 0) { apSetStatus('⚠ OUT OF FUEL — LAND TO REFUEL'); return; }
  AP.traveling = true;
  AP.currentPlanet = data;
  playWarpSound();
  apSetStatus(`WARPING TO ${data.name.toUpperCase()}...`);
  apUpdateTarget(data);
  apShowWarpTunnel();
  apLog(`WARP INITIATED → ${data.name.toUpperCase()}`);
  apHideApproachCard();

  // Find planet world position from pivot child
  let targetPos = new THREE.Vector3(data.orbitR, 0, 0);
  sceneObjects.forEach(obj => {
    if (obj.userData && obj.userData.name === data.name && obj.children[0])
      obj.children[0].getWorldPosition(targetPos);
  });

  const startPos = AP.spacecraft.position.clone();
  const endPos   = targetPos.clone().add(new THREE.Vector3(data.radius*3+8, data.radius*1.5, 0));
  const camEnd   = endPos.clone().add(new THREE.Vector3(20,10,20));
  let frame = 0; const frames = 120;
  const fuelCost = 8 + Math.random()*12;

  (function flyStep() {
    if (currentMode !== 'astroplayer') return;
    frame++;
    const t = Math.min(frame/frames, 1);
    const e = t<0.5 ? 4*t*t*t : 1-Math.pow(-2*t+2,3)/2;
    AP.spacecraft.position.lerpVectors(startPos, endPos, e);
    AP.spacecraft.rotation.y += 0.04;
    camera.position.lerpVectors(camera.position, camEnd, 0.04);
    camLookTarget.lerp(endPos, 0.04);
    camera.lookAt(camLookTarget);
    AP.fuel = Math.max(0, AP.fuel - fuelCost/frames);
    apUpdateVitals();
    if (frame < frames) { requestAnimationFrame(flyStep); }
    else {
      AP.traveling = false;
      apSetStatus(`ARRIVED AT ${data.name.toUpperCase()} — LANDING...`);
      apLog(`ARRIVED AT ${data.name.toUpperCase()}`);
      apAnimateLanding(data, () => apBeginLanding(data));
    }
  })();
}

// ── PART 6: TERRAIN HEIGHT SAMPLER ────────────────────────────────────────────
// Must match the formula used when building terrain vertices
function apTerrainY(x, z) {
  return Math.sin(x*0.08)*1.8 + Math.cos(z*0.07)*1.4
       + Math.sin(x*0.22 + z*0.18)*0.7 + Math.cos(x*0.35)*0.4;
}

// ── PART 7: BUILD 3D SURFACE SCENE ────────────────────────────────────────────
function apBeginLanding(data) {
  AP.onSurface = true;
  AP.currentPlanet = data;
  const refuelAmt = Math.min(100, AP.fuel + 40) - AP.fuel;
  AP.fuel = Math.min(100, AP.fuel + 40);
  AP.playerHeading = 0;
  apUpdateVitals();
  apUpdateTarget(data);
  apAnimateRefuel(refuelAmt);
  apLog(`LANDED ON ${data.name.toUpperCase()}`);
  apLog(`REFUELING... +${Math.round(refuelAmt)}%`);
  apCheckAchievements(data.name);
  apAddScore(200, `SAFE LANDING: ${data.name.toUpperCase()}`);

  const cfg = AP_SURFACE[data.name] || AP_SURFACE.Mars;

  // Create surface canvas on top of everything
  let cv = document.getElementById('ap-surface-canvas');
  if (!cv) {
    cv = document.createElement('canvas');
    cv.id = 'ap-surface-canvas';
    cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:60;display:none;';
    document.body.appendChild(cv);
  }
  cv.width  = window.innerWidth;
  cv.height = window.innerHeight;
  cv.style.display = 'block';

  // Dedicated renderer on that canvas
  AP.sRenderer = new THREE.WebGLRenderer({ canvas:cv, antialias:true });
  AP.sRenderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  AP.sRenderer.setSize(window.innerWidth, window.innerHeight);
  AP.sRenderer.shadowMap.enabled = true;
  AP.sRenderer.shadowMap.type = THREE.PCFSoftShadowMap;

  // Scene + camera
  AP.sScene  = new THREE.Scene();
  AP.sScene.background = new THREE.Color(cfg.skyBot);
  AP.sScene.fog = new THREE.FogExp2(new THREE.Color(cfg.fogC).getHex(), cfg.fogD);
  AP.sCamera = new THREE.PerspectiveCamera(72, window.innerWidth/window.innerHeight, 0.05, 600);

  // Lights
  AP.sScene.add(new THREE.AmbientLight(0x334455, 1.4));
  const dLight = new THREE.DirectionalLight(cfg.sunC, 2.8);
  dLight.position.set(80, 120, 60);
  dLight.castShadow = true;
  dLight.shadow.mapSize.width = dLight.shadow.mapSize.height = 1024;
  dLight.shadow.camera.near = 1; dLight.shadow.camera.far = 400;
  dLight.shadow.camera.left = dLight.shadow.camera.bottom = -150;
  dLight.shadow.camera.right = dLight.shadow.camera.top = 150;
  AP.sScene.add(dLight);

  // Sky dome
  const skyCv = document.createElement('canvas');
  skyCv.width = 4; skyCv.height = 256;
  const skyCtx = skyCv.getContext('2d');
  const sg = skyCtx.createLinearGradient(0,0,0,256);
  sg.addColorStop(0, cfg.skyTop);
  sg.addColorStop(1, cfg.skyBot);
  skyCtx.fillStyle = sg; skyCtx.fillRect(0,0,4,256);
  AP.sScene.add(new THREE.Mesh(
    new THREE.SphereGeometry(400,24,14),
    new THREE.MeshBasicMaterial({ map:new THREE.CanvasTexture(skyCv), side:THREE.BackSide })
  ));

  // Terrain plane
  const tGeo = new THREE.PlaneGeometry(300, 300, 80, 80);
  tGeo.rotateX(-Math.PI/2);
  const tPos = tGeo.attributes.position;
  for (let i = 0; i < tPos.count; i++) {
    const x = tPos.getX(i), z = tPos.getZ(i);
    tPos.setY(i, apTerrainY(x, z));
  }
  tPos.needsUpdate = true;
  tGeo.computeVertexNormals();

  // Terrain texture
  const tCv = document.createElement('canvas'); tCv.width = tCv.height = 512;
  const tCtx = tCv.getContext('2d');
  const groundCol = new THREE.Color(cfg.groundC), rockCol = new THREE.Color(cfg.rockC);
  const tg = tCtx.createLinearGradient(0,0,512,512);
  tg.addColorStop(0,   '#'+groundCol.getHexString());
  tg.addColorStop(0.5, '#'+rockCol.getHexString());
  tg.addColorStop(1,   '#'+groundCol.getHexString());
  tCtx.fillStyle = tg; tCtx.fillRect(0,0,512,512);
  for (let i=0; i<2500; i++) {
    tCtx.beginPath();
    tCtx.arc(Math.random()*512, Math.random()*512, Math.random()*3+0.5, 0, Math.PI*2);
    tCtx.fillStyle = `rgba(0,0,0,${Math.random()*0.12})`; tCtx.fill();
  }
  const terrain = new THREE.Mesh(tGeo,
    new THREE.MeshPhongMaterial({ map:new THREE.CanvasTexture(tCv), shininess:4 }));
  terrain.receiveShadow = true;
  AP.sScene.add(terrain);

  // Rocks — use IcosahedronGeometry (r128 safe, no DodecahedronGeometry issues)
  const rockMat = new THREE.MeshPhongMaterial({ color:new THREE.Color(cfg.rockC), shininess:3 });
  for (let i=0; i<55; i++) {
    const rx = (Math.random()-0.5)*260;
    const rz = (Math.random()-0.5)*260;
    const rs = 0.3 + Math.random()*2.2;
    const rock = new THREE.Mesh(new THREE.IcosahedronGeometry(rs, 0), rockMat);
    rock.position.set(rx, apTerrainY(rx,rz) + rs*0.35, rz);
    rock.rotation.set(Math.random()*Math.PI, Math.random()*Math.PI, Math.random()*Math.PI);
    rock.castShadow = true;
    AP.sScene.add(rock);
  }

  // Player
  AP.player = buildPlayer();
  AP.player.position.set(0, apTerrainY(0,0) + 1.0, 0);
  AP.sScene.add(AP.player);

  // Surface info overlay
  apShowSurfaceOverlay(data, cfg);

  // Hide orbital gamepad + cockpit btn while on surface
  const pad = document.getElementById('ap-gamepad');
  if (pad) pad.style.display='none';
  const cpBtn = document.getElementById('ap-cockpit-btn');
  if (cpBtn) cpBtn.style.display='none';
  // Hide radar + gauge on surface
  const radarCv = document.getElementById('ap-radar-canvas');
  if (radarCv) radarCv.style.display='none';
  const gaugeCv = document.getElementById('ap-gauge-canvas');
  if (gaugeCv) gaugeCv.style.display='none';
  // Also exit cockpit view if active
  if (AP.cockpitMode) {
    AP.cockpitMode=false;
    if (_cockpitRAF) { cancelAnimationFrame(_cockpitRAF); _cockpitRAF=null; }
    const cpCv=document.getElementById('ap-cockpit-canvas');
    if (cpCv) cpCv.style.display='none';
  }

  // Start surface render loop
  apSurfaceLoop();
  apStartMinimap();
  apSetStatus(`SURFACE OF ${data.name.toUpperCase()} — ARROW KEYS: WALK  SHIFT: FLY`);
}

// ── PART 8: SURFACE OVERLAY + GAME LOOP ───────────────────────────────────────
function apShowSurfaceOverlay(data, cfg) {
  // Show a small transparent info card — NOT a full-screen div
  let card = document.getElementById('ap-surf-card');
  if (!card) {
    card = document.createElement('div');
    card.id = 'ap-surf-card';
    card.style.cssText = [
      'position:fixed','top:70px','left:50%','transform:translateX(-50%)',
      'z-index:62','pointer-events:none','text-align:center',
      'font-family:"Share Tech Mono",monospace','color:#00ffcc',
      'background:rgba(0,0,0,0.55)','border:1px solid #00ffcc33',
      'padding:8px 22px','letter-spacing:.12em','font-size:.72rem',
    ].join(';');
    document.body.appendChild(card);
  }
  card.innerHTML =
    `<div style="font-family:Orbitron,sans-serif;font-size:1.1rem;font-weight:900;
      color:#fff;text-shadow:0 0 12px #00ffcc;margin-bottom:4px">
      ◈ ${data.name.toUpperCase()}</div>
    <div style="opacity:.7">🌡 ${cfg.temp} &nbsp;|&nbsp; ⬇ ${cfg.grav} &nbsp;|&nbsp; 💨 ${cfg.atm}</div>`;
  card.style.display = 'block';

  // Launch button
  let launchBtn = document.getElementById('ap-surf-launch');
  if (!launchBtn) {
    launchBtn = document.createElement('button');
    launchBtn.id = 'ap-surf-launch';
    launchBtn.style.cssText = [
      'position:fixed','bottom:40px','left:50%','transform:translateX(-50%)',
      'z-index:62','font-family:Orbitron,sans-serif','font-size:.75rem',
      'font-weight:700','letter-spacing:.18em','padding:11px 28px',
      'background:linear-gradient(135deg,#001a3a,#000d1e)',
      'border:1px solid #00ffcc55','color:#00ffcc','cursor:pointer',
      'clip-path:polygon(8px 0,100% 0,calc(100% - 8px) 100%,0 100%)',
    ].join(';');
    document.body.appendChild(launchBtn);
  }
  launchBtn.textContent = '🚀 LAUNCH BACK TO ORBIT';
  launchBtn.style.display = 'block';
  launchBtn.onclick = () => { playButtonSound(); apLaunchFromSurface(); };
}

let _surfRAF = null;

function apSurfaceLoop() {
  if (!AP.onSurface || !AP.sRenderer) return;
  _surfRAF = requestAnimationFrame(apSurfaceLoop);
  apTickPlayer();

  // Third-person camera behind + above player
  const ph = AP.playerHeading;
  const camDist = AP.flyMode ? 9 : 7;
  const camH    = AP.flyMode ? 5 : 3.2;
  const desired = new THREE.Vector3(
    AP.player.position.x - Math.sin(ph)*camDist,
    AP.player.position.y + camH,
    AP.player.position.z - Math.cos(ph)*camDist
  );
  AP.sCamera.position.lerp(desired, 0.1);
  AP.sCamera.lookAt(
    AP.player.position.x,
    AP.player.position.y + 1.1,
    AP.player.position.z
  );
  AP.sRenderer.render(AP.sScene, AP.sCamera);
}

function apTickPlayer() {
  if (!AP.player) return;
  const k   = AP.keys;
  const spd = AP.flyMode ? 0.26 : 0.17;

  // Turn
  if (k['ArrowLeft'])  AP.playerHeading -= 0.038;
  if (k['ArrowRight']) AP.playerHeading += 0.038;

  const fwd = k['ArrowUp'], bwd = k['ArrowDown'];

  if (!AP.flyMode) {
    // Walk forward / backward on terrain
    if (fwd || bwd) {
      const dir = fwd ? 1 : -1;
      AP.player.position.x += Math.sin(AP.playerHeading) * spd * dir;
      AP.player.position.z += Math.cos(AP.playerHeading) * spd * dir;
      // Walking bob
      AP.player.position.y += Math.sin(Date.now()*0.014) * 0.025;
      AP.fuel = Math.max(0, AP.fuel - 0.006);
      apUpdateVitals();
    }
    // Snap to terrain
    const gy = apTerrainY(AP.player.position.x, AP.player.position.z);
    AP.player.position.y += (gy + 1.0 - AP.player.position.y) * 0.25;
  } else {
    // Fly: forward moves in heading direction, up/down with Shift already toggled
    if (fwd) {
      AP.player.position.x += Math.sin(AP.playerHeading) * spd;
      AP.player.position.z += Math.cos(AP.playerHeading) * spd;
    }
    if (bwd) {
      AP.player.position.x -= Math.sin(AP.playerHeading) * spd;
      AP.player.position.z -= Math.cos(AP.playerHeading) * spd;
    }
    // W = rise, S = descend while in fly mode via separate keys
    if (k['KeyW']) AP.player.position.y += 0.18;
    if (k['KeyS']) AP.player.position.y -= 0.18;
    // Floor clamp
    const minY = apTerrainY(AP.player.position.x, AP.player.position.z) + 1.0;
    if (AP.player.position.y < minY) AP.player.position.y = minY;
    AP.fuel = Math.max(0, AP.fuel - 0.01);
    apUpdateVitals();
  }

  // Clamp to terrain bounds
  AP.player.position.x = Math.max(-140, Math.min(140, AP.player.position.x));
  AP.player.position.z = Math.max(-140, Math.min(140, AP.player.position.z));

  // Face direction of travel
  AP.player.rotation.y = AP.playerHeading + Math.PI;

  // Forward tilt
  const tilt = fwd ? -0.10 : bwd ? 0.10 : 0;
  AP.player.rotation.x += (tilt - AP.player.rotation.x) * 0.18;

  // HUD position
  const el = document.getElementById('ap-pos');
  if (el) el.textContent =
    `${AP.player.position.x.toFixed(0)}, ${AP.player.position.y.toFixed(0)}, ${AP.player.position.z.toFixed(0)}`;
}

// ── PART 8b: WARP TUNNEL + RADAR + SPEED GAUGE + ALERT + COCKPIT HUD OVERLAY ──

// ── Warp tunnel effect ──
let _warpRAF = null;
function apShowWarpTunnel(onDone) {
  let cv = document.getElementById('ap-warp-canvas');
  if (!cv) {
    cv = document.createElement('canvas');
    cv.id = 'ap-warp-canvas';
    cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:68;pointer-events:none;display:none;';
    document.body.appendChild(cv);
  }
  cv.width = window.innerWidth; cv.height = window.innerHeight;
  cv.style.display = 'block';
  const ctx = cv.getContext('2d');
  const W = cv.width, H = cv.height, cx = W/2, cy = H/2;
  let frame = 0; const total = 90;
  const lines = Array.from({length:180}, ()=>({
    a: Math.random()*Math.PI*2,
    r: 20 + Math.random()*80,
    spd: 8 + Math.random()*18,
    col: `hsl(${160+Math.random()*60},100%,${60+Math.random()*30}%)`
  }));
  if (_warpRAF) cancelAnimationFrame(_warpRAF);
  function draw() {
    frame++;
    const prog = frame/total;
    ctx.fillStyle = `rgba(0,0,5,${0.18 + prog*0.25})`;
    ctx.fillRect(0,0,W,H);
    // Radial speed lines
    lines.forEach(l => {
      const len = l.spd * (1 + prog*6);
      const r1 = l.r + frame*l.spd*0.7;
      const r2 = r1 + len;
      const x1 = cx + Math.cos(l.a)*r1, y1 = cy + Math.sin(l.a)*r1;
      const x2 = cx + Math.cos(l.a)*r2, y2 = cy + Math.sin(l.a)*r2;
      ctx.strokeStyle = l.col;
      ctx.lineWidth = 0.8 + prog*1.5;
      ctx.globalAlpha = 0.6 + prog*0.4;
      ctx.beginPath(); ctx.moveTo(x1,y1); ctx.lineTo(x2,y2); ctx.stroke();
    });
    ctx.globalAlpha = 1;
    // Central glow
    const grd = ctx.createRadialGradient(cx,cy,0,cx,cy,120+prog*200);
    grd.addColorStop(0, `rgba(0,255,204,${0.15+prog*0.2})`);
    grd.addColorStop(0.4, `rgba(0,100,255,${0.08+prog*0.1})`);
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grd; ctx.fillRect(0,0,W,H);
    // WARP text
    if (prog > 0.3) {
      ctx.save();
      ctx.font = `bold ${Math.floor(18+prog*28)}px Orbitron,sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = `rgba(0,255,204,${(prog-0.3)*1.4})`;
      ctx.shadowColor = '#00ffcc'; ctx.shadowBlur = 30;
      ctx.fillText('⚡ WARP DRIVE', cx, cy);
      ctx.restore();
    }
    if (frame < total) { _warpRAF = requestAnimationFrame(draw); }
    else {
      // Fade out
      let fo = 0;
      (function fadeOut() {
        fo += 0.08;
        ctx.fillStyle = `rgba(0,0,5,${fo})`;
        ctx.fillRect(0,0,W,H);
        if (fo < 1) requestAnimationFrame(fadeOut);
        else { cv.style.display='none'; if(onDone) onDone(); }
      })();
    }
  }
  _warpRAF = requestAnimationFrame(draw);
}

// ── Mini radar ──
let _radarRAF = null, _radarAngle = 0;
function apStartRadar() {
  let cv = document.getElementById('ap-radar-canvas');
  if (!cv) {
    cv = document.createElement('canvas');
    cv.id = 'ap-radar-canvas';
    cv.width = cv.height = 160;
    cv.style.cssText = [
      'position:fixed','bottom:20px','left:20px','z-index:67',
      'width:160px','height:160px','pointer-events:none',
      'border-radius:50%','display:none',
    ].join(';');
    document.body.appendChild(cv);
  }
  cv.style.display = 'block';
  const ctx = cv.getContext('2d');
  const R = 80, cx = 80, cy = 80;
  if (_radarRAF) cancelAnimationFrame(_radarRAF);
  function draw() {
    if (currentMode !== 'astroplayer' || AP.onSurface) { cv.style.display='none'; return; }
    _radarRAF = requestAnimationFrame(draw);
    ctx.clearRect(0,0,160,160);
    // Background
    const bg = ctx.createRadialGradient(cx,cy,0,cx,cy,R);
    bg.addColorStop(0,'rgba(0,30,20,.92)'); bg.addColorStop(1,'rgba(0,8,5,.97)');
    ctx.fillStyle=bg; ctx.beginPath(); ctx.arc(cx,cy,R,0,Math.PI*2); ctx.fill();
    // Grid rings
    [0.33,0.66,1].forEach(f=>{
      ctx.strokeStyle=`rgba(0,255,204,${0.12+f*0.08})`; ctx.lineWidth=0.8;
      ctx.beginPath(); ctx.arc(cx,cy,R*f,0,Math.PI*2); ctx.stroke();
    });
    // Cross hairs
    ctx.strokeStyle='rgba(0,255,204,0.1)'; ctx.lineWidth=0.6;
    ctx.beginPath(); ctx.moveTo(cx-R,cy); ctx.lineTo(cx+R,cy); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx,cy-R); ctx.lineTo(cx,cy+R); ctx.stroke();
    // Sweep
    _radarAngle += 0.04;
    const sweepGrd = ctx.createConicalGradient ? null : null;
    ctx.save(); ctx.translate(cx,cy); ctx.rotate(_radarAngle);
    const sg = ctx.createLinearGradient(0,0,R,0);
    sg.addColorStop(0,'rgba(0,255,204,0.55)'); sg.addColorStop(1,'rgba(0,255,204,0)');
    ctx.fillStyle=sg;
    ctx.beginPath(); ctx.moveTo(0,0); ctx.arc(0,0,R,-0.45,0); ctx.closePath(); ctx.fill();
    ctx.restore();
    // Planet blips
    const sc = AP.spacecraft ? AP.spacecraft.position : new THREE.Vector3();
    sceneObjects.forEach(obj=>{
      if (!obj.userData || !obj.userData.name) return;
      const wp = new THREE.Vector3();
      if (obj.children[0]) obj.children[0].getWorldPosition(wp);
      else obj.getWorldPosition(wp);
      const dx = wp.x-sc.x, dz = wp.z-sc.z;
      const dist = Math.sqrt(dx*dx+dz*dz);
      const scale = R*0.85/300;
      const bx = cx + dx*scale, by = cy + dz*scale;
      if (bx<4||bx>156||by<4||by>156) return;
      // Blip glow
      const blipR = dist < 60 ? 4 : 2.5;
      ctx.beginPath(); ctx.arc(bx,by,blipR+2,0,Math.PI*2);
      ctx.fillStyle='rgba(0,255,204,0.12)'; ctx.fill();
      ctx.beginPath(); ctx.arc(bx,by,blipR,0,Math.PI*2);
      ctx.fillStyle='#00ffcc'; ctx.fill();
      // Name
      ctx.fillStyle='rgba(0,255,204,0.55)'; ctx.font='6px monospace';
      ctx.fillText(obj.userData.name.slice(0,3).toUpperCase(), bx+4, by-3);
    });
    // Center dot (spacecraft)
    ctx.beginPath(); ctx.arc(cx,cy,3,0,Math.PI*2);
    ctx.fillStyle='#fff'; ctx.fill();
    ctx.beginPath(); ctx.arc(cx,cy,6,0,Math.PI*2);
    ctx.strokeStyle='rgba(255,255,255,0.4)'; ctx.lineWidth=1; ctx.stroke();
    // Border
    ctx.strokeStyle='rgba(0,255,204,0.35)'; ctx.lineWidth=1.5;
    ctx.beginPath(); ctx.arc(cx,cy,R-1,0,Math.PI*2); ctx.stroke();
    // Label
    ctx.fillStyle='rgba(0,255,204,0.4)'; ctx.font='bold 7px Orbitron,sans-serif';
    ctx.textAlign='center'; ctx.fillText('RADAR',cx,cy+R-8);
  }
  _radarRAF = requestAnimationFrame(draw);
}

// ── Speed / velocity gauge ──
let _gaugeRAF = null;
function apStartSpeedGauge() {
  let cv = document.getElementById('ap-gauge-canvas');
  if (!cv) {
    cv = document.createElement('canvas');
    cv.id = 'ap-gauge-canvas';
    cv.width = cv.height = 130;
    cv.style.cssText = [
      'position:fixed','bottom:20px','left:50%','transform:translateX(-50%)',
      'z-index:67','width:130px','height:130px','pointer-events:none','display:none',
    ].join(';');
    document.body.appendChild(cv);
  }
  cv.style.display = 'block';
  const ctx = cv.getContext('2d');
  const cx=65, cy=65, R=56;
  let smoothSpd = 0;
  if (_gaugeRAF) cancelAnimationFrame(_gaugeRAF);
  function draw() {
    if (currentMode !== 'astroplayer' || AP.onSurface) { cv.style.display='none'; return; }
    _gaugeRAF = requestAnimationFrame(draw);
    // Compute speed from keys
    const moving = AP.keys['ArrowUp']||AP.keys['ArrowDown']||AP.keys['ArrowLeft']||AP.keys['ArrowRight'];
    const target = AP.traveling ? 1.0 : (moving ? (AP.flyMode?0.65:0.38) : 0);
    smoothSpd += (target - smoothSpd)*0.06;
    ctx.clearRect(0,0,130,130);
    // BG circle
    ctx.beginPath(); ctx.arc(cx,cy,R,0,Math.PI*2);
    ctx.fillStyle='rgba(0,10,18,.92)'; ctx.fill();
    ctx.strokeStyle='rgba(0,255,204,0.15)'; ctx.lineWidth=1.5; ctx.stroke();
    // Arc track
    const startA = Math.PI*0.75, endA = Math.PI*2.25;
    ctx.beginPath(); ctx.arc(cx,cy,R-6,startA,endA);
    ctx.strokeStyle='rgba(0,255,204,0.1)'; ctx.lineWidth=8; ctx.lineCap='round'; ctx.stroke();
    // Filled arc
    const fillA = startA + (endA-startA)*smoothSpd;
    const col = smoothSpd > 0.8 ? '#ff4444' : smoothSpd > 0.5 ? '#ffaa00' : '#00ffcc';
    ctx.beginPath(); ctx.arc(cx,cy,R-6,startA,fillA);
    ctx.strokeStyle=col; ctx.lineWidth=8; ctx.lineCap='round';
    ctx.shadowColor=col; ctx.shadowBlur=12; ctx.stroke();
    ctx.shadowBlur=0;
    // Tick marks
    for(let i=0;i<=10;i++) {
      const a = startA + (endA-startA)*(i/10);
      const r1=R-14, r2=R-18;
      ctx.beginPath();
      ctx.moveTo(cx+Math.cos(a)*r1, cy+Math.sin(a)*r1);
      ctx.lineTo(cx+Math.cos(a)*r2, cy+Math.sin(a)*r2);
      ctx.strokeStyle='rgba(0,255,204,0.3)'; ctx.lineWidth=1; ctx.stroke();
    }
    // Speed number
    const spd = Math.round(smoothSpd*100);
    ctx.fillStyle='#fff'; ctx.font='bold 22px Orbitron,sans-serif';
    ctx.textAlign='center'; ctx.textBaseline='middle';
    ctx.shadowColor=col; ctx.shadowBlur=8;
    ctx.fillText(spd, cx, cy-4);
    ctx.shadowBlur=0;
    ctx.fillStyle='rgba(0,255,204,0.5)'; ctx.font='7px monospace';
    ctx.fillText('VELOCITY', cx, cy+14);
    ctx.fillStyle='rgba(0,255,204,0.3)'; ctx.font='6px monospace';
    ctx.fillText(AP.traveling?'WARP':AP.flyMode?'FLY':'CRUISE', cx, cy+24);
  }
  _gaugeRAF = requestAnimationFrame(draw);
}

// ── Alert flash ──
let _alertDiv = null;
function apAlert(msg, color) {
  if (!_alertDiv) {
    _alertDiv = document.createElement('div');
    _alertDiv.id = 'ap-alert';
    _alertDiv.style.cssText = [
      'position:fixed','inset:0','z-index:69','pointer-events:none',
      'display:none','align-items:center','justify-content:center',
      'font-family:Orbitron,sans-serif','font-size:1.6rem','font-weight:900',
      'letter-spacing:.22em','text-align:center',
    ].join(';');
    document.body.appendChild(_alertDiv);
  }
  const c = color||'#ff4444';
  _alertDiv.style.display='flex';
  _alertDiv.style.color=c;
  _alertDiv.style.textShadow=`0 0 30px ${c},0 0 60px ${c}`;
  _alertDiv.style.background=`radial-gradient(ellipse at center,${c}18 0%,transparent 70%)`;
  _alertDiv.innerHTML = `<div style="border:2px solid ${c}44;padding:18px 40px;background:rgba(0,0,0,.7);clip-path:polygon(10px 0,100% 0,calc(100% - 10px) 100%,0 100%)">${msg}</div>`;
  let flashes=0;
  (function flash() {
    flashes++;
    _alertDiv.style.opacity = flashes%2===0?'0':'1';
    if(flashes<6) setTimeout(flash,180);
    else _alertDiv.style.display='none';
  })();
}

// ── Cockpit HUD overlay (drawn on a 2D canvas on top of cockpit 3D) ──
let _cpHudRAF = null;
function apStartCockpitHUD() {
  let cv = document.getElementById('ap-cphud-canvas');
  if (!cv) {
    cv = document.createElement('canvas');
    cv.id = 'ap-cphud-canvas';
    cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:61;pointer-events:none;display:none;';
    document.body.appendChild(cv);
  }
  cv.style.display = 'block';
  const ctx = cv.getContext('2d');
  if (_cpHudRAF) cancelAnimationFrame(_cpHudRAF);
  function draw() {
    if (!AP.cockpitMode) { cv.style.display='none'; return; }
    _cpHudRAF = requestAnimationFrame(draw);
    cv.width = window.innerWidth; cv.height = window.innerHeight;
    const W=cv.width, H=cv.height;
    ctx.clearRect(0,0,W,H);
    const t = Date.now()*0.001;
    const moving = AP.keys['ArrowUp']||AP.keys['ArrowDown']||AP.keys['ArrowLeft']||AP.keys['ArrowRight'];

    // Speed lines when moving
    if (moving || AP.traveling) {
      const intensity = AP.traveling ? 1 : 0.5;
      ctx.save();
      for(let i=0;i<30;i++) {
        const a = (i/30)*Math.PI*2;
        const r1 = 180+Math.random()*120;
        const r2 = r1 + (40+Math.random()*80)*intensity;
        ctx.strokeStyle=`rgba(0,255,204,${(0.1+Math.random()*0.25)*intensity})`;
        ctx.lineWidth=0.8;
        ctx.beginPath();
        ctx.moveTo(W/2+Math.cos(a)*r1, H/2+Math.sin(a)*r1);
        ctx.lineTo(W/2+Math.cos(a)*r2, H/2+Math.sin(a)*r2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Heading arc at top
    const hdg = Math.round(((AP.heading%(Math.PI*2))/(Math.PI*2))*360+360)%360;
    ctx.save();
    ctx.strokeStyle='rgba(0,255,204,0.5)'; ctx.lineWidth=1.5;
    ctx.beginPath(); ctx.moveTo(W/2-120,38); ctx.lineTo(W/2+120,38); ctx.stroke();
    // Tick marks
    for(let d=-6;d<=6;d++) {
      const deg = (hdg+d*5+360)%360;
      const x = W/2 + d*(240/12);
      const h = d===0?18:d%2===0?10:6;
      ctx.strokeStyle=d===0?'#00ffcc':'rgba(0,255,204,0.4)';
      ctx.lineWidth=d===0?2:0.8;
      ctx.beginPath(); ctx.moveTo(x,28); ctx.lineTo(x,28+h); ctx.stroke();
      if(d%2===0) {
        ctx.fillStyle=d===0?'#00ffcc':'rgba(0,255,204,0.5)';
        ctx.font=d===0?'bold 11px Orbitron,sans-serif':'8px monospace';
        ctx.textAlign='center';
        ctx.fillText(deg+'°',x,22);
      }
    }
    // Center triangle
    ctx.fillStyle='#00ffcc'; ctx.beginPath();
    ctx.moveTo(W/2,40); ctx.lineTo(W/2-5,30); ctx.lineTo(W/2+5,30); ctx.closePath(); ctx.fill();
    ctx.restore();

    // Altitude bar (left side)
    const alt = AP.spacecraft ? Math.round(AP.spacecraft.position.y) : 0;
    ctx.save();
    ctx.strokeStyle='rgba(0,255,204,0.3)'; ctx.lineWidth=1;
    ctx.strokeRect(22,H/2-80,18,160);
    const altPct = Math.max(0,Math.min(1,(alt+20)/120));
    const fillH = 160*altPct;
    const altGrd = ctx.createLinearGradient(0,H/2+80,0,H/2-80);
    altGrd.addColorStop(0,'rgba(0,255,100,0.6)'); altGrd.addColorStop(1,'rgba(0,200,255,0.6)');
    ctx.fillStyle=altGrd;
    ctx.fillRect(23,H/2+80-fillH,16,fillH);
    ctx.fillStyle='rgba(0,255,204,0.7)'; ctx.font='7px monospace'; ctx.textAlign='center';
    ctx.fillText('ALT',31,H/2+96);
    ctx.fillStyle='#fff'; ctx.font='bold 9px Orbitron,sans-serif';
    ctx.fillText(alt,31,H/2-88);
    ctx.restore();

    // Pitch ladder (center)
    ctx.save();
    ctx.strokeStyle='rgba(0,255,204,0.2)'; ctx.lineWidth=0.8;
    for(let p=-2;p<=2;p++) {
      if(p===0) continue;
      const py = H/2 + p*28;
      ctx.beginPath(); ctx.moveTo(W/2-40,py); ctx.lineTo(W/2-15,py); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(W/2+15,py); ctx.lineTo(W/2+40,py); ctx.stroke();
      ctx.fillStyle='rgba(0,255,204,0.3)'; ctx.font='7px monospace'; ctx.textAlign='right';
      ctx.fillText((p*5)+'°',W/2-44,py+3);
    }
    // Center crosshair
    ctx.strokeStyle='rgba(0,255,204,0.7)'; ctx.lineWidth=1.5;
    ctx.beginPath(); ctx.moveTo(W/2-50,H/2); ctx.lineTo(W/2-12,H/2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(W/2+12,H/2); ctx.lineTo(W/2+50,H/2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(W/2,H/2-12); ctx.lineTo(W/2,H/2-50); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(W/2,H/2+12); ctx.lineTo(W/2,H/2+50); ctx.stroke();
    ctx.strokeStyle='rgba(0,255,204,0.5)'; ctx.lineWidth=1;
    ctx.beginPath(); ctx.arc(W/2,H/2,10,0,Math.PI*2); ctx.stroke();
    ctx.restore();

    // Fuel warning glow
    if(AP.fuel < 25) {
      ctx.save();
      const alpha = 0.08+Math.sin(t*6)*0.06;
      ctx.fillStyle=`rgba(255,60,0,${alpha})`;
      ctx.fillRect(0,0,W,H);
      ctx.fillStyle=`rgba(255,80,0,${0.6+Math.sin(t*6)*0.3})`;
      ctx.font='bold 13px Orbitron,sans-serif'; ctx.textAlign='left';
      ctx.fillText('⚠ LOW FUEL',24,H-30);
      ctx.restore();
    }
    // Shield warning
    if(AP.shield < 30) {
      ctx.save();
      ctx.fillStyle=`rgba(255,0,100,${0.05+Math.sin(t*4)*0.04})`;
      ctx.fillRect(0,0,W,H);
      ctx.fillStyle=`rgba(255,50,150,${0.6+Math.sin(t*4)*0.3})`;
      ctx.font='bold 13px Orbitron,sans-serif'; ctx.textAlign='right';
      ctx.fillText('⚠ SHIELD CRITICAL',W-24,H-30);
      ctx.restore();
    }

    // Bottom data strip
    ctx.save();
    ctx.fillStyle='rgba(0,0,10,.6)';
    ctx.fillRect(W/2-200,H-44,400,34);
    ctx.strokeStyle='rgba(0,255,204,0.2)'; ctx.lineWidth=1;
    ctx.strokeRect(W/2-200,H-44,400,34);
    const strips = [
      `HDG ${hdg}°`, `FUEL ${Math.round(AP.fuel)}%`,
      `O₂ ${Math.round(AP.o2)}%`, `SHLD ${Math.round(AP.shield)}%`,
      `TEMP ${Math.round(AP.temp)}°C`
    ];
    strips.forEach((s,i)=>{
      const x = W/2-180+i*90;
      ctx.fillStyle='rgba(0,255,204,0.55)'; ctx.font='7px monospace'; ctx.textAlign='left';
      ctx.fillText(s,x,H-24);
    });
    ctx.restore();
  }
  _cpHudRAF = requestAnimationFrame(draw);
}

// ── PART 8c: MISSION LOG + APPROACH CARD + PARTICLES + SURFACE MINIMAP ──────

// ── Mission Log ──
const AP_LOG = [];
function apLog(msg) {
  const now = new Date();
  const ts = `${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}:${String(now.getSeconds()).padStart(2,'0')}`;
  AP_LOG.unshift({ ts, msg });
  if (AP_LOG.length > 30) AP_LOG.pop();
  apRefreshLog();
}
function apRefreshLog() {
  const el = document.getElementById('ap-log-list');
  if (!el) return;
  el.innerHTML = AP_LOG.slice(0,12).map((e,i)=>
    `<div style="opacity:${1-i*0.07};border-bottom:1px solid #00ffcc08;padding:3px 0;display:flex;gap:8px;">
      <span style="color:#00ffcc44;flex-shrink:0;font-size:.55rem">${e.ts}</span>
      <span style="font-size:.6rem;color:${i===0?'#00ffcc':'#88ccaa'};letter-spacing:.06em">${e.msg}</span>
    </div>`
  ).join('');
}
function apBuildMissionLog() {
  if (document.getElementById('ap-log')) return;
  const panel = document.createElement('div');
  panel.id = 'ap-log';
  panel.innerHTML = `
    <div style="font-family:Orbitron,sans-serif;font-size:.58rem;letter-spacing:.2em;color:#00ffcc66;margin-bottom:6px;border-bottom:1px solid #00ffcc18;padding-bottom:4px">◈ MISSION LOG</div>
    <div id="ap-log-list"></div>`;
  document.body.appendChild(panel);
  apLog('ASTRO PLAYER INITIALIZED');
  apLog('SYSTEMS ONLINE — ALL GREEN');
}

// ── Planet approach notification ──
let _approachTimer = 0;
function apCheckApproach() {
  if (!AP.spacecraft || AP.onSurface || AP.traveling) return;
  _approachTimer++;
  if (_approachTimer % 40 !== 0) return;
  let closest = null, closestDist = Infinity;
  sceneObjects.forEach(obj => {
    if (!obj.userData || !obj.userData.name) return;
    const wp = new THREE.Vector3();
    if (obj.children[0]) obj.children[0].getWorldPosition(wp);
    else obj.getWorldPosition(wp);
    const d = AP.spacecraft.position.distanceTo(wp);
    if (d < closestDist) { closestDist = d; closest = obj.userData.name; }
  });
  if (closest && closestDist < 80) apShowApproachCard(closest, closestDist);
  else apHideApproachCard();
}
function apShowApproachCard(name, dist) {
  let card = document.getElementById('ap-approach-card');
  if (!card) {
    card = document.createElement('div');
    card.id = 'ap-approach-card';
    document.body.appendChild(card);
  }
  const pct = Math.max(0, Math.min(100, Math.round((1 - dist/80)*100)));
  card.innerHTML = `
    <div style="font-size:.55rem;letter-spacing:.2em;color:#ffaa00;margin-bottom:4px">⚠ PROXIMITY ALERT</div>
    <div style="font-family:Orbitron,sans-serif;font-size:1rem;font-weight:900;color:#fff;text-shadow:0 0 12px #ffaa00">${name.toUpperCase()}</div>
    <div style="font-size:.6rem;color:#ffaa0088;margin:4px 0">${Math.round(dist)} UNITS AWAY</div>
    <div style="height:3px;background:#ffaa0022;border-radius:2px;overflow:hidden;margin-top:6px">
      <div style="height:100%;width:${pct}%;background:linear-gradient(90deg,#ffaa00,#ff4400);box-shadow:0 0 8px #ffaa00;transition:width .4s"></div>
    </div>`;
  card.style.opacity = '1';
  card.style.transform = 'translateX(0)';
}
function apHideApproachCard() {
  const card = document.getElementById('ap-approach-card');
  if (card) { card.style.opacity='0'; card.style.transform='translateX(20px)'; }
}

// ── Thruster particle trail ──
const AP_PARTICLES = [];
let _particleScene = null, _particleObjs = [];
function apInitParticles() {
  // Reuse main scene — add particle meshes directly
  _particleObjs = [];
  for (let i = 0; i < 28; i++) {
    const p = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 4, 4),
      new THREE.MeshPhongMaterial({ color:0x00ffcc, emissive:0x00ffcc, emissiveIntensity:2, transparent:true, opacity:0 })
    );
    p.userData.life = 0;
    scene.add(p);
    sceneObjects.push(p);
    _particleObjs.push(p);
  }
}
function apTickParticles() {
  if (!AP.spacecraft || AP.onSurface) return;
  const moving = AP.keys['ArrowUp'] || AP.traveling;
  _particleObjs.forEach((p, i) => {
    if (p.userData.life <= 0) {
      if (moving && Math.random() < 0.35) {
        // Spawn at engine position
        const wp = new THREE.Vector3();
        AP.spacecraft.getWorldPosition(wp);
        p.position.copy(wp);
        p.position.y -= 5;
        p.position.x += (Math.random()-0.5)*2;
        p.position.z += (Math.random()-0.5)*2;
        p.userData.life = 1.0;
        p.userData.vx = (Math.random()-0.5)*0.4;
        p.userData.vy = -0.3 - Math.random()*0.5;
        p.userData.vz = (Math.random()-0.5)*0.4;
        const cols = [0x00ffcc, 0x00aaff, 0xffffff, 0x44ffaa];
        p.material.color.setHex(cols[Math.floor(Math.random()*cols.length)]);
        p.material.emissive.setHex(cols[Math.floor(Math.random()*cols.length)]);
      }
    } else {
      p.userData.life -= 0.045;
      p.position.x += p.userData.vx;
      p.position.y += p.userData.vy;
      p.position.z += p.userData.vz;
      p.userData.vy *= 0.92;
      const s = p.userData.life * 1.4;
      p.scale.setScalar(s);
      p.material.opacity = p.userData.life * 0.85;
      p.material.emissiveIntensity = p.userData.life * 3;
      if (p.userData.life <= 0) { p.material.opacity = 0; p.userData.life = 0; }
    }
  });
}

// ── Surface minimap ──
let _minimapRAF = null;
function apStartMinimap() {
  let cv = document.getElementById('ap-minimap-canvas');
  if (!cv) {
    cv = document.createElement('canvas');
    cv.id = 'ap-minimap-canvas';
    cv.width = cv.height = 140;
    cv.style.cssText = [
      'position:fixed','top:70px','right:16px','z-index:67',
      'width:140px','height:140px','pointer-events:none','display:none',
      'border-radius:4px',
      'box-shadow:0 0 16px #00ffcc18,0 0 0 1px #00ffcc22',
    ].join(';');
    document.body.appendChild(cv);
  }
  cv.style.display = 'block';
  const ctx = cv.getContext('2d');
  if (_minimapRAF) cancelAnimationFrame(_minimapRAF);
  function draw() {
    if (!AP.onSurface || !AP.player) { cv.style.display='none'; return; }
    _minimapRAF = requestAnimationFrame(draw);
    ctx.clearRect(0,0,140,140);
    // BG
    ctx.fillStyle='rgba(0,8,14,.92)'; ctx.fillRect(0,0,140,140);
    ctx.strokeStyle='rgba(0,255,204,0.2)'; ctx.lineWidth=1; ctx.strokeRect(0,0,140,140);
    // Grid
    ctx.strokeStyle='rgba(0,255,204,0.06)'; ctx.lineWidth=0.5;
    for(let g=0;g<140;g+=14){
      ctx.beginPath(); ctx.moveTo(g,0); ctx.lineTo(g,140); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0,g); ctx.lineTo(140,g); ctx.stroke();
    }
    // Scale: 140px = 280 world units → 0.5px per unit
    const scale = 0.5;
    const ox = 70 - AP.player.position.x * scale;
    const oz = 70 - AP.player.position.z * scale;
    // Rocks as dots
    if (AP.sScene) {
      AP.sScene.children.forEach(obj => {
        if (obj.geometry && obj.geometry.type === 'IcosahedronGeometry') {
          const rx = ox + obj.position.x * scale;
          const rz = oz + obj.position.z * scale;
          if (rx<2||rx>138||rz<2||rz>138) return;
          ctx.beginPath(); ctx.arc(rx,rz,1.5,0,Math.PI*2);
          ctx.fillStyle='rgba(150,120,80,0.5)'; ctx.fill();
        }
      });
    }
    // Terrain contour lines (simplified)
    ctx.strokeStyle='rgba(0,255,204,0.06)'; ctx.lineWidth=0.5;
    for(let cx2=0;cx2<140;cx2+=10){
      for(let cz=0;cz<140;cz+=10){
        const wx=(cx2-ox)/scale, wz=(cz-oz)/scale;
        const h=apTerrainY(wx,wz);
        if(h>1.5){
          ctx.beginPath(); ctx.arc(cx2,cz,1,0,Math.PI*2);
          ctx.fillStyle=`rgba(0,255,204,${Math.min(0.25,h*0.06)})`; ctx.fill();
        }
      }
    }
    // Player dot + heading arrow
    ctx.beginPath(); ctx.arc(70,70,5,0,Math.PI*2);
    ctx.fillStyle='#00ffcc'; ctx.fill();
    ctx.shadowColor='#00ffcc'; ctx.shadowBlur=8;
    ctx.beginPath(); ctx.arc(70,70,5,0,Math.PI*2);
    ctx.strokeStyle='#fff'; ctx.lineWidth=1.5; ctx.stroke();
    ctx.shadowBlur=0;
    // Heading arrow
    const ha = AP.playerHeading;
    ctx.strokeStyle='#00ffcc'; ctx.lineWidth=1.5;
    ctx.beginPath();
    ctx.moveTo(70,70);
    ctx.lineTo(70+Math.sin(ha)*12, 70+Math.cos(ha)*12);
    ctx.stroke();
    // Label
    ctx.fillStyle='rgba(0,255,204,0.4)'; ctx.font='bold 6px Orbitron,sans-serif';
    ctx.textAlign='center'; ctx.fillText('SURFACE MAP',70,134);
    // Coords
    ctx.fillStyle='rgba(0,255,204,0.3)'; ctx.font='5px monospace'; ctx.textAlign='left';
    ctx.fillText(`${Math.round(AP.player.position.x)},${Math.round(AP.player.position.z)}`,4,10);
  }
  _minimapRAF = requestAnimationFrame(draw);
}

// ── Animated landing sequence ──
function apAnimateLanding(data, onDone) {
  apLog(`ENTERING ATMOSPHERE: ${data.name.toUpperCase()}`);
  let cv = document.getElementById('ap-landing-canvas');
  if (!cv) {
    cv = document.createElement('canvas');
    cv.id = 'ap-landing-canvas';
    cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:70;pointer-events:none;display:none;';
    document.body.appendChild(cv);
  }
  cv.width = window.innerWidth; cv.height = window.innerHeight;
  cv.style.display = 'block';
  const ctx = cv.getContext('2d');
  const W = cv.width, H = cv.height;
  const cfg = AP_SURFACE[data.name] || AP_SURFACE.Mars;
  let frame = 0; const total = 80;
  (function step() {
    frame++;
    const p = frame / total;
    ctx.clearRect(0,0,W,H);
    // Atmosphere glow from top
    const atmGrd = ctx.createLinearGradient(0,0,0,H);
    atmGrd.addColorStop(0, cfg.skyBot + Math.round(p*200).toString(16).padStart(2,'0'));
    atmGrd.addColorStop(0.6, 'rgba(0,0,0,0)');
    ctx.fillStyle = atmGrd; ctx.fillRect(0,0,W,H);
    // Heat shimmer lines
    if (p > 0.2) {
      ctx.save();
      for(let i=0;i<12;i++){
        const lx = Math.random()*W;
        ctx.strokeStyle=`rgba(255,${100+Math.random()*100},0,${(p-0.2)*0.4})`;
        ctx.lineWidth=0.5+Math.random();
        ctx.beginPath(); ctx.moveTo(lx,0); ctx.lineTo(lx+Math.random()*40-20,H*0.4); ctx.stroke();
      }
      ctx.restore();
    }
    // Landing text
    ctx.save();
    ctx.font=`bold ${Math.floor(14+p*10)}px Orbitron,sans-serif`;
    ctx.textAlign='center'; ctx.textBaseline='middle';
    ctx.fillStyle=`rgba(255,255,255,${Math.min(1,p*2)})`;
    ctx.shadowColor=cfg.skyBot; ctx.shadowBlur=20;
    ctx.fillText(`ENTERING ${data.name.toUpperCase()} ATMOSPHERE`, W/2, H*0.3);
    ctx.font=`${Math.floor(10+p*4)}px monospace`;
    ctx.fillStyle=`rgba(0,255,204,${p*0.8})`;
    ctx.shadowBlur=0;
    ctx.fillText(`ALTITUDE: ${Math.round((1-p)*8000)} km  |  VELOCITY: ${Math.round(p*28000)} km/h`, W/2, H*0.3+30);
    ctx.restore();
    // Fade to planet color at end
    if (p > 0.7) {
      ctx.fillStyle = `rgba(0,0,0,${(p-0.7)*3.3})`;
      ctx.fillRect(0,0,W,H);
    }
    if (frame < total) requestAnimationFrame(step);
    else { cv.style.display='none'; if(onDone) onDone(); }
  })();
}

// ── Fuel refill animation ──
function apAnimateRefuel(amount) {
  apLog(`REFUELED +${Math.round(amount)}% ON LANDING`);
  const bar = document.getElementById('ap-fuel-bar');
  const val = document.getElementById('ap-fuel-val');
  if (!bar) return;
  bar.style.transition = 'width 1.8s cubic-bezier(.22,1,.36,1), background .5s';
  bar.style.background = 'linear-gradient(90deg,#00ffcc,#44ffaa,#00ffcc)';
  bar.style.boxShadow = '0 0 12px #00ffcc';
  setTimeout(()=>{
    bar.style.background = '#00ffcc';
    bar.style.boxShadow = 'none';
    bar.style.transition = 'width .4s, background .4s';
  }, 2000);
  // Animate number counting up
  const start = AP.fuel - amount;
  const end = AP.fuel;
  let f = 0;
  (function count() {
    f += 0.04;
    const v = Math.round(start + (end-start)*Math.min(1,f));
    if (val) val.textContent = v + '%';
    if (f < 1) requestAnimationFrame(count);
  })();
}

// ── Audio wave bars (visual only) ──
let _audioWaveRAF = null;
function apStartAudioWave() {
  let cv = document.getElementById('ap-audiowave-canvas');
  if (!cv) {
    cv = document.createElement('canvas');
    cv.id = 'ap-audiowave-canvas';
    cv.width = 80; cv.height = 28;
    cv.style.cssText = [
      'position:fixed','bottom:8px','left:50%','transform:translateX(-50%)',
      'z-index:67','width:80px','height:28px','pointer-events:none','display:none',
    ].join(';');
    document.body.appendChild(cv);
  }
  cv.style.display = 'block';
  const ctx = cv.getContext('2d');
  const bars = Array.from({length:12}, ()=>({ h:4, target:4, spd:0.08+Math.random()*0.12 }));
  if (_audioWaveRAF) cancelAnimationFrame(_audioWaveRAF);
  function draw() {
    if (currentMode !== 'astroplayer') { cv.style.display='none'; return; }
    _audioWaveRAF = requestAnimationFrame(draw);
    ctx.clearRect(0,0,80,28);
    const moving = AP.keys['ArrowUp']||AP.keys['ArrowDown']||AP.keys['ArrowLeft']||AP.keys['ArrowRight']||AP.traveling;
    bars.forEach((b,i)=>{
      if (Math.random()<0.08) b.target = moving ? 4+Math.random()*18 : 2+Math.random()*5;
      b.h += (b.target-b.h)*b.spd;
      const x = 2 + i*6.5;
      const col = moving ? `hsl(${160+i*8},100%,${55+b.h}%)` : `rgba(0,255,204,0.3)`;
      ctx.fillStyle = col;
      if (moving) { ctx.shadowColor=col; ctx.shadowBlur=4; }
      ctx.fillRect(x, 28-b.h, 4.5, b.h);
      ctx.shadowBlur=0;
    });
  }
  _audioWaveRAF = requestAnimationFrame(draw);
}

// ── PART 9: LAUNCH + ORBITAL CONTROLS + VISOR + HUD ──────────────────────────
function apLaunchFromSurface() {
  if (_surfRAF) { cancelAnimationFrame(_surfRAF); _surfRAF = null; }
  if (AP.sRenderer) { AP.sRenderer.dispose(); AP.sRenderer = null; }
  AP.sScene = null; AP.sCamera = null; AP.player = null;

  const cv = document.getElementById('ap-surface-canvas');
  if (cv) cv.style.display = 'none';
  const card = document.getElementById('ap-surf-card');
  if (card) card.style.display = 'none';
  const lb = document.getElementById('ap-surf-launch');
  if (lb) lb.style.display = 'none';

  AP.onSurface = false;
  playWarpSound();
  apLog('LAUNCHED FROM SURFACE — RETURNING TO ORBIT');
  apSetStatus('LAUNCHING TO ORBIT — SELECT NEXT DESTINATION');
  const orbitPos = AP.spacecraft.position.clone().add(new THREE.Vector3(30,20,30));
  animateCameraTo(orbitPos, AP.spacecraft.position.clone(), 80);

  // Show gamepad and cockpit button again
  const pad = document.getElementById('ap-gamepad');
  if (pad) pad.style.display='flex';
  const cpBtn = document.getElementById('ap-cockpit-btn');
  if (cpBtn) cpBtn.style.display='block';
  // Restart radar + gauge
  apStartRadar();
  apStartSpeedGauge();
  // Hide minimap
  const mm = document.getElementById('ap-minimap-canvas');
  if (mm) mm.style.display='none';
  if (_minimapRAF) { cancelAnimationFrame(_minimapRAF); _minimapRAF=null; }
}

function apTickOrbitalControls() {
  if (!AP.spacecraft || AP.traveling || AP.onSurface) return;
  if (AP.fuel <= 0) return;
  const k = AP.keys;
  const moving = k['ArrowUp']||k['ArrowDown']||k['ArrowLeft']||k['ArrowRight'];
  if (!moving) {
    AP.spacecraft.rotation.x *= 0.85;
    AP.spacecraft.rotation.z *= 0.85;
    return;
  }
  const spd = AP.flyMode ? AP.flySpeed : AP.moveSpeed;
  if (!AP.flyMode) {
    if (k['ArrowLeft'])  AP.heading -= 0.035;
    if (k['ArrowRight']) AP.heading += 0.035;
    if (k['ArrowUp'] || k['ArrowDown']) {
      const dir = k['ArrowUp'] ? 1 : -1;
      AP.spacecraft.position.x += Math.sin(AP.heading)*spd*dir;
      AP.spacecraft.position.z += Math.cos(AP.heading)*spd*dir;
      AP.spacecraft.rotation.x += (dir*0.08 - AP.spacecraft.rotation.x)*0.2;
    } else { AP.spacecraft.rotation.x *= 0.85; }
    AP.spacecraft.rotation.y = AP.heading;
    AP.spacecraft.rotation.z *= 0.85;
  } else {
    if (k['ArrowUp'])    AP.spacecraft.position.y += spd;
    if (k['ArrowDown'])  AP.spacecraft.position.y -= spd;
    if (k['ArrowLeft'])  AP.spacecraft.position.x -= spd;
    if (k['ArrowRight']) AP.spacecraft.position.x += spd;
    AP.spacecraft.rotation.z += ((k['ArrowLeft']?0.35:k['ArrowRight']?-0.35:0) - AP.spacecraft.rotation.z)*0.15;
    AP.spacecraft.rotation.x += ((k['ArrowUp']?-0.25:k['ArrowDown']?0.25:0)    - AP.spacecraft.rotation.x)*0.15;
  }
  AP.fuel = Math.max(0, AP.fuel - 0.04);
  apUpdateVitals();
  const off = new THREE.Vector3(-Math.sin(AP.heading)*40, 15, -Math.cos(AP.heading)*40);
  camera.position.lerp(AP.spacecraft.position.clone().add(off), 0.06);
  camLookTarget.lerp(AP.spacecraft.position, 0.08);
  camera.lookAt(camLookTarget);
}

// Visor canvas
let _visorRAF = null;
function apStartVisor() {
  const cv = document.getElementById('ap-visor');
  if (!cv) return;
  const ctx = cv.getContext('2d');
  function draw() {
    if (currentMode !== 'astroplayer') return;
    cv.width = window.innerWidth; cv.height = window.innerHeight;
    const W = cv.width, H = cv.height;
    ctx.clearRect(0,0,W,H);
    // Scanlines
    ctx.strokeStyle='rgba(0,255,204,0.03)'; ctx.lineWidth=1;
    for (let y=0;y<H;y+=4){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(W,y);ctx.stroke();}
    // Corner brackets
    ctx.strokeStyle='rgba(0,255,204,0.7)'; ctx.lineWidth=3;
    [[0,0,1,1],[W,0,-1,1],[0,H,1,-1],[W,H,-1,-1]].forEach(([x,y,sx,sy])=>{
      ctx.beginPath();ctx.moveTo(x+sx*60,y);ctx.lineTo(x,y);ctx.lineTo(x,y+sy*60);ctx.stroke();
    });
    // Scan ring
    AP.scanAngle += 0.03;
    ctx.save(); ctx.translate(W/2,H/2); ctx.rotate(AP.scanAngle);
    ctx.strokeStyle='rgba(0,255,204,0.5)'; ctx.lineWidth=2;
    ctx.beginPath(); ctx.arc(0,0,80,0,Math.PI*1.2); ctx.stroke();
    ctx.strokeStyle='rgba(255,100,200,0.4)';
    ctx.beginPath(); ctx.arc(0,0,52,0,Math.PI*0.8); ctx.stroke();
    ctx.restore();
    // Hex grid
    ctx.strokeStyle='rgba(0,255,204,0.04)'; ctx.lineWidth=0.5;
    const hs=28;
    for(let row=0;row*hs*1.5<H+hs;row++){
      for(let col=0;col*hs*1.73<W+hs;col++){
        const hx=col*hs*1.73+(row%2)*hs*0.865, hy=row*hs*1.5;
        ctx.beginPath();
        for(let i=0;i<6;i++){
          const a=(i/6)*Math.PI*2-Math.PI/6;
          i===0?ctx.moveTo(hx+Math.cos(a)*hs*0.5,hy+Math.sin(a)*hs*0.5)
               :ctx.lineTo(hx+Math.cos(a)*hs*0.5,hy+Math.sin(a)*hs*0.5);
        }
        ctx.closePath(); ctx.stroke();
      }
    }
    // Data readout
    ctx.fillStyle='rgba(0,255,204,0.28)'; ctx.font='10px monospace';
    const modeStr = AP.onSurface?'SURFACE':AP.flyMode?'FLY':'ORBITAL';
    [`SYS: ONLINE`,`MODE: ${modeStr}`,`FUEL: ${Math.round(AP.fuel)}%`,
     `O2: ${Math.round(AP.o2)}%`,`SHIELD: ${Math.round(AP.shield)}%`,
     `TEMP: ${Math.round(AP.temp)}°C`
    ].forEach((l,i)=>ctx.fillText(l,20,H-160+i*16));
    _visorRAF = requestAnimationFrame(draw);
  }
  if (_visorRAF) cancelAnimationFrame(_visorRAF);
  _visorRAF = requestAnimationFrame(draw);
}

function apSetStatus(msg) { const e=document.getElementById('ap-status'); if(e) e.textContent=msg; }

function apUpdateVitals() {
  const set=(id,bid,v)=>{
    const e=document.getElementById(id), b=document.getElementById(bid);
    if(e) e.textContent=Math.round(v)+(id.includes('temp')?'°C':'%');
    if(b) b.style.width=Math.max(0,Math.min(100,v))+'%';
  };
  set('ap-fuel-val','ap-fuel-bar',AP.fuel);
  set('ap-o2-val','ap-o2-bar',AP.o2);
  set('ap-shield-val','ap-shield-bar',AP.shield);
  const tp=Math.abs(AP.temp-(-224))/(465-(-224))*100;
  const tb=document.getElementById('ap-temp-bar'); if(tb) tb.style.width=Math.max(0,Math.min(100,tp))+'%';
  const tv=document.getElementById('ap-temp-val'); if(tv) tv.textContent=Math.round(AP.temp)+'°C';
  // Alert thresholds
  if(AP.fuel < 15 && Math.round(AP.fuel)%10===0) apAlert('⚠ CRITICAL FUEL','#ff6600');
  if(AP.shield < 20 && Math.round(AP.shield)%10===0) apAlert('⚠ SHIELD FAILURE','#ff0066');
  if(AP.o2 < 20 && Math.round(AP.o2)%10===0) apAlert('⚠ O₂ CRITICAL','#00aaff');
}

function apUpdateTarget(data) {
  document.getElementById('ap-target-icon').textContent = data.icon||'🌍';
  document.getElementById('ap-target-name').textContent = data.name.toUpperCase();
  document.getElementById('ap-target-type').textContent = data.type||'';
  const d=(data.stats||[]).find(s=>s.label==='Distance');
  document.getElementById('ap-target-dist').textContent='DIST: '+(d?d.value:'— AU');
  document.getElementById('ap-target-stats').innerHTML=(data.stats||[]).slice(0,3)
    .map(s=>`<div style="font-size:.55rem;opacity:.7">${s.label}: ${s.value}</div>`).join('');
  document.getElementById('ap-ret-label').textContent=data.name.toUpperCase();
}

// ── PART 10: MAIN TICK + EXIT ──────────────────────────────────────────────────
// ── PART 10: MAIN TICK + EXIT ──────────────────────────────────────────────────

// ── FEATURE A: ASTEROID FIELD ──────────────────────────────────────────────────
const AP_ASTEROIDS = [];
function apBuildAsteroids() {
  const mat = new THREE.MeshPhongMaterial({color:0x887766,emissive:0x221100,shininess:8});
  for (let i = 0; i < 60; i++) {
    const r = 0.4 + Math.random()*1.8;
    const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(r,0), mat.clone());
    // Random orbit ring between Mars and Jupiter
    const orbitR = 120 + Math.random()*80;
    const angle  = Math.random()*Math.PI*2;
    const yOff   = (Math.random()-0.5)*20;
    mesh.position.set(Math.cos(angle)*orbitR, yOff, Math.sin(angle)*orbitR);
    mesh.rotation.set(Math.random()*Math.PI, Math.random()*Math.PI, Math.random()*Math.PI);
    mesh.userData.orbitR   = orbitR;
    mesh.userData.angle    = angle;
    mesh.userData.speed    = 0.0008 + Math.random()*0.0012;
    mesh.userData.rotSpd   = (Math.random()-0.5)*0.04;
    mesh.userData.yOff     = yOff;
    mesh.userData.isAsteroid = true;
    scene.add(mesh);
    sceneObjects.push(mesh);
    AP_ASTEROIDS.push(mesh);
  }
  // Asteroid belt label
  apLog('ASTEROID BELT DETECTED — NAVIGATE WITH CARE');
}
function apTickAsteroids() {
  AP_ASTEROIDS.forEach(a => {
    a.userData.angle += a.userData.speed;
    a.position.x = Math.cos(a.userData.angle) * a.userData.orbitR;
    a.position.z = Math.sin(a.userData.angle) * a.userData.orbitR;
    a.rotation.x += a.userData.rotSpd;
    a.rotation.y += a.userData.rotSpd * 0.7;
    // Collision check with spacecraft
    if (AP.spacecraft && !AP.onSurface && !AP.traveling) {
      const d = AP.spacecraft.position.distanceTo(a.position);
      if (d < 6) {
        AP.shield = Math.max(0, AP.shield - 8);
        apUpdateVitals();
        apAlert('💥 ASTEROID IMPACT!', '#ff6600');
        apLog('ASTEROID IMPACT — SHIELD DAMAGED');
        // Bounce spacecraft away
        const dir = AP.spacecraft.position.clone().sub(a.position).normalize();
        AP.spacecraft.position.addScaledVector(dir, 8);
      }
    }
  });
}

// ── FEATURE B: SHIELD BUBBLE ────────────────────────────────────────────────────
let AP_shieldBubble = null, AP_shieldInner = null;
function apBuildShieldBubble() {
  // Outer shell
  AP_shieldBubble = new THREE.Mesh(
    new THREE.SphereGeometry(7, 32, 24),
    new THREE.MeshPhongMaterial({
      color:0x00aaff, emissive:0x0044ff, emissiveIntensity:0.6,
      transparent:true, opacity:0.0, side:THREE.FrontSide,
      shininess:200, wireframe:false
    })
  );
  // Inner hex wireframe
  AP_shieldInner = new THREE.Mesh(
    new THREE.IcosahedronGeometry(6.2, 1),
    new THREE.MeshBasicMaterial({
      color:0x44ccff, transparent:true, opacity:0.0, wireframe:true
    })
  );
  scene.add(AP_shieldBubble);
  scene.add(AP_shieldInner);
  sceneObjects.push(AP_shieldBubble);
  sceneObjects.push(AP_shieldInner);
}
function apTickShieldBubble(t) {
  if (!AP_shieldBubble || !AP.spacecraft || AP.onSurface) return;
  AP_shieldBubble.position.copy(AP.spacecraft.position);
  AP_shieldInner.position.copy(AP.spacecraft.position);
  AP_shieldInner.rotation.y = t * 0.0008;
  AP_shieldInner.rotation.x = t * 0.0005;
  const shieldPct = AP.shield / 100;
  const targetOpacity = shieldPct > 0.6 ? 0 : (1 - shieldPct) * 0.45;
  AP_shieldBubble.material.opacity += (targetOpacity - AP_shieldBubble.material.opacity) * 0.08;
  AP_shieldInner.material.opacity  += (targetOpacity * 0.7 - AP_shieldInner.material.opacity) * 0.08;
  // Color shifts red when critical
  if (AP.shield < 30) {
    AP_shieldBubble.material.color.setHex(0xff2200);
    AP_shieldBubble.material.emissive.setHex(0xff0000);
  } else {
    AP_shieldBubble.material.color.setHex(0x00aaff);
    AP_shieldBubble.material.emissive.setHex(0x0044ff);
  }
  AP_shieldBubble.material.emissiveIntensity = 0.4 + Math.sin(t*0.003)*0.2;
}

// ── FEATURE C: PLANET HOLOGRAM RINGS ───────────────────────────────────────────
const AP_HOLOGRAMS = [];
function apBuildHolograms() {
  SOLAR_DATA.filter(d=>!d.isSun).forEach(data => {
    const group = new THREE.Group();
    // Outer ring
    const ringGeo = new THREE.TorusGeometry(data.radius*1.8, 0.18, 8, 48);
    const ringMat = new THREE.MeshBasicMaterial({color:0x00ffcc, transparent:true, opacity:0.55});
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = Math.PI/2;
    group.add(ring);
    // Inner spinning ring
    const ring2 = new THREE.Mesh(
      new THREE.TorusGeometry(data.radius*1.3, 0.08, 6, 32),
      new THREE.MeshBasicMaterial({color:0xff44aa, transparent:true, opacity:0.4})
    );
    ring2.rotation.x = Math.PI/3;
    group.add(ring2);
    // Vertical axis ring
    const ring3 = new THREE.Mesh(
      new THREE.TorusGeometry(data.radius*1.5, 0.06, 6, 32),
      new THREE.MeshBasicMaterial({color:0x44aaff, transparent:true, opacity:0.35})
    );
    group.add(ring3);
    // Data pillars (4 vertical lines)
    for (let i=0;i<4;i++) {
      const a = (i/4)*Math.PI*2;
      const pillar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.04,0.04,data.radius*2.5,4),
        new THREE.MeshBasicMaterial({color:0x00ffcc,transparent:true,opacity:0.2})
      );
      pillar.position.set(Math.cos(a)*data.radius*1.8, data.radius*1.2, Math.sin(a)*data.radius*1.8);
      group.add(pillar);
    }
    group.userData.planetName = data.name;
    group.userData.ring2 = ring2;
    group.userData.ring3 = ring3;
    group.userData.ringMat = ringMat;
    group.visible = false;
    scene.add(group);
    sceneObjects.push(group);
    AP_HOLOGRAMS.push(group);
  });
}
function apTickHolograms(t) {
  AP_HOLOGRAMS.forEach(holo => {
    // Find matching planet pivot
    let planetPos = null;
    sceneObjects.forEach(obj => {
      if (obj.userData && obj.userData.name === holo.userData.planetName && obj.children[0]) {
        const wp = new THREE.Vector3();
        obj.children[0].getWorldPosition(wp);
        planetPos = wp;
      }
    });
    if (!planetPos) return;
    holo.position.copy(planetPos);
    // Show only when spacecraft is close
    const dist = AP.spacecraft ? AP.spacecraft.position.distanceTo(planetPos) : 999;
    const shouldShow = dist < 100 && !AP.onSurface;
    holo.visible = shouldShow;
    if (shouldShow) {
      holo.rotation.y = t * 0.0006;
      if (holo.userData.ring2) holo.userData.ring2.rotation.z = t * 0.0012;
      if (holo.userData.ring3) holo.userData.ring3.rotation.x = t * 0.0009;
      // Pulse opacity
      const pulse = 0.4 + Math.sin(t*0.004)*0.2;
      if (holo.userData.ringMat) holo.userData.ringMat.opacity = pulse;
    }
  });
}

// ── FEATURE D: SCORE / ACHIEVEMENT SYSTEM ──────────────────────────────────────
const AP_SCORE = { points:0, planetsVisited:new Set(), achievements:[] };
function apAddScore(pts, reason) {
  AP_SCORE.points += pts;
  apLog(`+${pts} pts — ${reason}`);
  apRefreshScore();
  apShowScorePopup(`+${pts}`, reason);
}
function apCheckAchievements(planetName) {
  if (!AP_SCORE.planetsVisited.has(planetName)) {
    AP_SCORE.planetsVisited.add(planetName);
    apAddScore(500, `FIRST VISIT: ${planetName.toUpperCase()}`);
    if (AP_SCORE.planetsVisited.size === 8) {
      apAddScore(5000, 'ALL PLANETS EXPLORED!');
      apAlert('🏆 ACHIEVEMENT: SOLAR EXPLORER!', '#ffcc00');
    }
  } else {
    apAddScore(100, `REVISIT: ${planetName.toUpperCase()}`);
  }
}
function apRefreshScore() {
  const el = document.getElementById('ap-score-val');
  if (el) el.textContent = AP_SCORE.points.toLocaleString();
  const pv = document.getElementById('ap-planets-visited');
  if (pv) pv.textContent = `${AP_SCORE.planetsVisited.size}/8`;
}
function apShowScorePopup(pts, reason) {
  let pop = document.getElementById('ap-score-popup');
  if (!pop) {
    pop = document.createElement('div');
    pop.id = 'ap-score-popup';
    document.body.appendChild(pop);
  }
  pop.innerHTML = `<div style="font-size:1.4rem;font-weight:900;color:#ffcc00;text-shadow:0 0 20px #ffcc00">${pts}</div><div style="font-size:.6rem;color:#fff;opacity:.8;margin-top:2px">${reason}</div>`;
  pop.style.opacity='1';
  pop.style.transform='translateY(0)';
  clearTimeout(pop._t);
  pop._t = setTimeout(()=>{
    pop.style.opacity='0';
    pop.style.transform='translateY(-30px)';
  }, 2200);
}
function apBuildScorePanel() {
  if (document.getElementById('ap-score-panel')) return;
  const panel = document.createElement('div');
  panel.id = 'ap-score-panel';
  panel.innerHTML = `
    <div class="ap-score-title">✦ MISSION SCORE</div>
    <div class="ap-score-num" id="ap-score-val">0</div>
    <div class="ap-score-row"><span>PLANETS</span><span id="ap-planets-visited">0/8</span></div>
    <div class="ap-score-row" id="ap-score-bar-wrap">
      <div id="ap-score-bar"></div>
    </div>`;
  document.body.appendChild(panel);
}

// ── FEATURE E: NEBULA CLOUDS ────────────────────────────────────────────────────
const AP_NEBULA = [];
function apBuildNebula() {
  const nebulaConfigs = [
    {pos:[180,30,-60],  col:0xff44aa, count:120},
    {pos:[-200,20,80],  col:0x4488ff, count:100},
    {pos:[60,50,220],   col:0x44ffaa, count:90},
    {pos:[-80,-40,-180],col:0xffaa44, count:80},
  ];
  nebulaConfigs.forEach(cfg => {
    for (let i=0;i<cfg.count;i++) {
      const s = 1.5 + Math.random()*5;
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(s,5,4),
        new THREE.MeshBasicMaterial({
          color: cfg.col,
          transparent:true,
          opacity: 0.02 + Math.random()*0.06
        })
      );
      mesh.position.set(
        cfg.pos[0] + (Math.random()-0.5)*80,
        cfg.pos[1] + (Math.random()-0.5)*40,
        cfg.pos[2] + (Math.random()-0.5)*80
      );
      mesh.userData.driftX = (Math.random()-0.5)*0.008;
      mesh.userData.driftY = (Math.random()-0.5)*0.004;
      mesh.userData.baseOpacity = mesh.material.opacity;
      scene.add(mesh);
      sceneObjects.push(mesh);
      AP_NEBULA.push(mesh);
    }
  });
  apLog('NEBULA CLOUDS DETECTED IN SECTOR');
}
function apTickNebula(t) {
  AP_NEBULA.forEach(n => {
    n.position.x += n.userData.driftX;
    n.position.y += n.userData.driftY;
    n.material.opacity = n.userData.baseOpacity * (0.7 + Math.sin(t*0.001 + n.position.x)*0.3);
  });
}

// ── FEATURE F: ENGINE TRAIL GLOW RING ──────────────────────────────────────────
let AP_engineRing = null, AP_engineRing2 = null, AP_engineLight = null;
function apBuildEngineRing() {
  // Outer glow ring
  AP_engineRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.4, 0.22, 8, 32),
    new THREE.MeshBasicMaterial({color:0x00ffcc, transparent:true, opacity:0.9})
  );
  // Inner ring
  AP_engineRing2 = new THREE.Mesh(
    new THREE.TorusGeometry(0.8, 0.12, 6, 24),
    new THREE.MeshBasicMaterial({color:0xffffff, transparent:true, opacity:0.7})
  );
  // Point light at engine
  AP_engineLight = new THREE.PointLight(0x00ffcc, 0, 20);
  scene.add(AP_engineRing);
  scene.add(AP_engineRing2);
  scene.add(AP_engineLight);
  sceneObjects.push(AP_engineRing);
  sceneObjects.push(AP_engineRing2);
}
function apTickEngineRing(t) {
  if (!AP.spacecraft || AP.onSurface) {
    if (AP_engineRing) AP_engineRing.visible = false;
    if (AP_engineRing2) AP_engineRing2.visible = false;
    return;
  }
  const thrusting = AP.keys['ArrowUp'] || AP.traveling;
  const targetIntensity = thrusting ? 1.0 : 0.3;
  AP.thrusterFlame += (targetIntensity - AP.thrusterFlame) * 0.1;
  // Position at engine (below spacecraft)
  const engPos = AP.spacecraft.position.clone();
  engPos.y -= 5;
  AP_engineRing.position.copy(engPos);
  AP_engineRing2.position.copy(engPos);
  if (AP_engineLight) AP_engineLight.position.copy(engPos);
  // Align with spacecraft
  AP_engineRing.rotation.copy(AP.spacecraft.rotation);
  AP_engineRing2.rotation.copy(AP.spacecraft.rotation);
  // Pulse scale
  const pulse = 1 + Math.sin(t*0.012)*0.15 * AP.thrusterFlame;
  AP_engineRing.scale.setScalar(AP.spacecraft.scale.x * pulse);
  AP_engineRing2.scale.setScalar(AP.spacecraft.scale.x * (pulse * 0.85));
  // Opacity
  AP_engineRing.material.opacity  = 0.4 + AP.thrusterFlame * 0.6;
  AP_engineRing2.material.opacity = 0.3 + AP.thrusterFlame * 0.5;
  // Color shift: cyan → white → orange at max thrust
  const heat = AP.thrusterFlame;
  const r = Math.round(heat * 255);
  const g = Math.round(200 + heat * 55);
  AP_engineRing.material.color.setRGB(r/255, g/255, 1);
  // Light intensity
  if (AP_engineLight) AP_engineLight.intensity = AP.thrusterFlame * 3;
  AP_engineRing.visible  = true;
  AP_engineRing2.visible = true;
}

function tickAstroPlayer(t) {
  if (currentMode !== 'astroplayer' || !AP.active) return;

  // Orbit planets in main scene
  sceneObjects.forEach(obj => {
    if (obj.userData && obj.userData.speed) {
      obj.userData.angle = (obj.userData.angle||0) + obj.userData.speed;
      obj.rotation.y = obj.userData.angle;
    }
  });

  // Orbital spacecraft controls (only when not on surface)
  if (!AP.onSurface) apTickOrbitalControls();
  if (!AP.onSurface) apCheckApproach();
  apTickParticles();
  apTickAsteroids();
  apTickShieldBubble(t);
  apTickHolograms(t);
  apTickNebula(t);
  apTickEngineRing(t);

  // Idle bob when no keys held in orbit
  if (!AP.onSurface && !AP.traveling && AP.spacecraft) {
    const anyKey = AP.keys['ArrowUp']||AP.keys['ArrowDown']||AP.keys['ArrowLeft']||AP.keys['ArrowRight'];
    if (!anyKey) {
      AP.spacecraft.position.y += (5 - AP.spacecraft.position.y)*0.02 + Math.sin(t*0.001)*0.05;
    }
  }

  // Cosmetic vitals drift
  AP.vitalsTimer++;
  if (AP.vitalsTimer % 90 === 0) {
    AP.o2     = Math.max(60,  Math.min(100, AP.o2     + (Math.random()-0.5)*3));
    AP.shield = Math.max(50,  Math.min(100, AP.shield + (Math.random()-0.5)*2));
    AP.temp   = Math.max(-10, Math.min(80,  AP.temp   + (Math.random()-0.5)*4));
    apUpdateVitals();
  }

  // Orbital position readout
  if (!AP.onSurface && AP.spacecraft) {
    const p = AP.spacecraft.position;
    const el = document.getElementById('ap-pos');
    if (el) el.textContent = `${p.x.toFixed(0)}, ${p.y.toFixed(0)}, ${p.z.toFixed(0)}`;
  }
}

function apExit() {
  AP.active    = false;
  AP.traveling = false;
  AP.onSurface = false;
  AP.cockpitMode = false;

  if (_visorRAF)     { cancelAnimationFrame(_visorRAF);     _visorRAF     = null; }
  if (_surfRAF)      { cancelAnimationFrame(_surfRAF);      _surfRAF      = null; }
  if (_cockpitRAF)   { cancelAnimationFrame(_cockpitRAF);   _cockpitRAF   = null; }
  if (_cpHudRAF)     { cancelAnimationFrame(_cpHudRAF);     _cpHudRAF     = null; }
  if (_radarRAF)     { cancelAnimationFrame(_radarRAF);     _radarRAF     = null; }
  if (_gaugeRAF)     { cancelAnimationFrame(_gaugeRAF);     _gaugeRAF     = null; }
  if (_warpRAF)      { cancelAnimationFrame(_warpRAF);      _warpRAF      = null; }
  if (_minimapRAF)   { cancelAnimationFrame(_minimapRAF);   _minimapRAF   = null; }
  if (_audioWaveRAF) { cancelAnimationFrame(_audioWaveRAF); _audioWaveRAF = null; }
  if (AP.sRenderer) { AP.sRenderer.dispose(); AP.sRenderer = null; }
  if (AP.cRenderer) { AP.cRenderer.dispose(); AP.cRenderer = null; }
  AP.cScene = null; AP.cCamera = null;
  // Remove particle meshes from scene
  _particleObjs.forEach(p=>{ scene.remove(p); });
  _particleObjs = [];
  // Remove asteroids
  AP_ASTEROIDS.forEach(a=>{ scene.remove(a); });
  AP_ASTEROIDS.length = 0;
  // Remove shield bubble
  if (AP_shieldBubble) { scene.remove(AP_shieldBubble); AP_shieldBubble=null; }
  if (AP_shieldInner)  { scene.remove(AP_shieldInner);  AP_shieldInner=null; }
  // Remove holograms
  AP_HOLOGRAMS.forEach(h=>{ scene.remove(h); });
  AP_HOLOGRAMS.length = 0;
  // Remove nebula
  AP_NEBULA.forEach(n=>{ scene.remove(n); });
  AP_NEBULA.length = 0;
  // Remove engine ring
  if (AP_engineRing)  { scene.remove(AP_engineRing);  AP_engineRing=null; }
  if (AP_engineRing2) { scene.remove(AP_engineRing2); AP_engineRing2=null; }
  if (AP_engineLight) { scene.remove(AP_engineLight); AP_engineLight=null; }

  // Hide all canvases
  ['ap-surface-canvas','ap-cockpit-canvas','ap-cphud-canvas',
   'ap-radar-canvas','ap-gauge-canvas','ap-warp-canvas',
   'ap-minimap-canvas','ap-audiowave-canvas','ap-landing-canvas'].forEach(id=>{
    const el=document.getElementById(id); if(el) el.style.display='none';
  });
  if(_alertDiv) _alertDiv.style.display='none';
  apHideApproachCard();
  const logEl = document.getElementById('ap-log');
  if (logEl) logEl.style.display='none';
  const sp = document.getElementById('ap-score-panel');
  if (sp) sp.style.display='none';
  const pop = document.getElementById('ap-score-popup');
  if (pop) pop.style.display='none';

  // Hide surface overlay elements
  const card = document.getElementById('ap-surf-card');
  if (card) card.style.display = 'none';
  const lb = document.getElementById('ap-surf-launch');
  if (lb) lb.style.display = 'none';

  // Hide cockpit + gamepad + radar + gauge
  ['ap-cockpit-btn','ap-gamepad'].forEach(id=>{
    const el=document.getElementById(id); if(el) el.style.display='none';
  });

  // Hide main HUD
  document.getElementById('ap-hud').classList.add('hidden');

  // Clear keys so nothing bleeds into next mode
  AP.keys = {};

  showSplash();
}
