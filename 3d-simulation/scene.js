// Golden Hour Booth NY — 3D booth setup viewer (lazy-loaded module).
let sizesReady = false; // set once the Show sizes overlay code is initialised
// Everything is built from low-poly primitives here: no downloaded 3D models or textures.
import * as THREE from './vendor/three-min.mjs';

const stage = document.getElementById('sim-stage');
const canvas = document.getElementById('sim-canvas');
const poster = document.getElementById('sim-poster');
const live = document.getElementById('sim-live');
const params = new URLSearchParams(location.search);

// ---------------------------------------------------------------------------
// Backdrop catalogue. To add a backdrop later, add ONE entry here.
// color = fabric colour, sheen = subtle sparkle strength (0 = matte).
// ---------------------------------------------------------------------------
const BACKDROPS = [
  { id: 'pure-black', label: 'Pure Black', color: '#0b0d0f', sheen: 0.0, swatch: '#0b0d0f' },
  { id: 'champagne',  label: 'Champagne',  color: '#ffffff', sheen: 0.0, gradient: true, swatch: 'radial-gradient(circle at 62% 32%,#ead6ae,#cfa96f 55%,#b8925a)' },
];

const GOLD = '#e8a33d';
const isPhone = matchMedia('(max-width: 760px), (pointer: coarse)').matches;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- renderer ----------
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !isPhone, alpha: false, powerPreference: 'low-power' });
const dprCap = isPhone ? 1.5 : 2;
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = false; // baked contact shadows only

const scene = new THREE.Scene();
scene.background = new THREE.Color('#26272d');
const camera = new THREE.PerspectiveCamera(38, 1, 0.05, 60);

scene.add(new THREE.HemisphereLight(0xffffff, 0x55565c, 1.3)); // ambient fill
const sun = new THREE.DirectionalLight(0xfff4e0, 2.2);
sun.position.set(-3.5, 6, 4.5);
scene.add(sun);

// ---------- shared materials ----------
const M = {
  charcoal: new THREE.MeshStandardMaterial({ color: '#1c1d22', roughness: 0.55, metalness: 0.05 }),
  shellBlack: new THREE.MeshStandardMaterial({ color: '#14151a', roughness: 0.42, metalness: 0.0 }),
  pole: new THREE.MeshStandardMaterial({ color: '#23242a', roughness: 0.38, metalness: 0.65 }),
  steel: new THREE.MeshStandardMaterial({ color: '#1a1b1f', roughness: 0.5, metalness: 0.7 }),
  gold: new THREE.MeshStandardMaterial({ color: GOLD, roughness: 0.32, metalness: 0.85 }),
  screen: new THREE.MeshStandardMaterial({ color: '#0a0c12', roughness: 0.15, metalness: 0.1, emissive: '#16233d', emissiveIntensity: 0.6 }),
  ring: new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: 1.6, roughness: 0.4 }),
  floor: new THREE.MeshStandardMaterial({ color: '#6d6f76', roughness: 0.95, metalness: 0 }),
  tableTop: new THREE.MeshStandardMaterial({ color: '#151518', roughness: 0.8 }),
  cloth: new THREE.MeshStandardMaterial({ color: '#101013', roughness: 1.0 }),
  rope: new THREE.MeshStandardMaterial({ color: '#8e1420', roughness: 0.85 }), // velvet red, same tone as the red carpet
  printerBody: new THREE.MeshStandardMaterial({ color: '#d9dadd', roughness: 0.5 }),
  printerDark: new THREE.MeshStandardMaterial({ color: '#3a3c42', roughness: 0.55 }),
  printerSlot: new THREE.MeshStandardMaterial({ color: '#0c0c0e', roughness: 0.8 }),
  paper: new THREE.MeshStandardMaterial({ color: '#fbfaf7', roughness: 0.6 }),
  umbrella: new THREE.MeshStandardMaterial({ color: '#f1f1ee', roughness: 0.8, side: THREE.DoubleSide }),
  led: new THREE.MeshStandardMaterial({ color: '#e8a33d', emissive: '#e8a33d', emissiveIntensity: 0.9 }),
  carpet: new THREE.MeshStandardMaterial({ color: '#8e1420', roughness: 0.95 }),
  stanchionGold: new THREE.MeshStandardMaterial({ color: GOLD, roughness: 0.25, metalness: 0.9 }), // polished brand gold VIP posts
  feet: new THREE.MeshStandardMaterial({ color: '#e9e9e6', roughness: 0.6 }),
};
const backdropMat = new THREE.MeshStandardMaterial({ color: BACKDROPS[0].color, roughness: 0.92, metalness: 0 });

// ---------- helpers ----------
function roundedRectShape(w, h, r) {
  const s = new THREE.Shape();
  const x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}
// Rounded box via extruded rounded-rect with bevel (puffy edges). Centred on origin.
function roundedBox(w, h, d, r, bevel = 0.01, curveSeg = 4) {
  const b = Math.min(bevel, d / 2 - 0.001);
  const geo = new THREE.ExtrudeGeometry(roundedRectShape(w - 2 * b, h - 2 * b, Math.max(r - b, 0.002)), {
    depth: d - 2 * b, bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelSegments: 2, curveSegments: curveSeg,
  });
  geo.translate(0, 0, -(d - 2 * b) / 2);
  return geo;
}
function mesh(geo, mat, x = 0, y = 0, z = 0, parent = scene) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}
// Baked contact shadow: radial-gradient blob on a plane.
// procedural fabric: subtle woven noise, plus sparse sparkle for Champagne. Generated once in-browser (no download).
let fabricTex, sparkleTex;
function makeFabricTextures() {
  const N = 256;
  const c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d');
  const img = g.createImageData(N, N);
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const weave = ((x % 4 < 2) !== (y % 4 < 2)) ? 10 : -6;
    const v = 232 + weave + (rnd() - 0.5) * 14;
    const i = (y * N + x) * 4;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  fabricTex = new THREE.CanvasTexture(c);
  fabricTex.wrapS = fabricTex.wrapT = THREE.RepeatWrapping;
  fabricTex.repeat.set(6, 6);

  const s2 = document.createElement('canvas'); s2.width = s2.height = N;
  const g2 = s2.getContext('2d');
  g2.fillStyle = '#000'; g2.fillRect(0, 0, N, N);
  for (let k = 0; k < 900; k++) {
    const a2 = 0.25 + rnd() * 0.75;
    g2.fillStyle = 'rgba(255,240,225,' + a2.toFixed(2) + ')';
    g2.fillRect(rnd() * N, rnd() * N, 1 + rnd() * 1.5, 1 + rnd() * 1.5);
  }
  sparkleTex = new THREE.CanvasTexture(s2);
  sparkleTex.wrapS = sparkleTex.wrapT = THREE.RepeatWrapping;
  sparkleTex.repeat.set(4, 4);
}
makeFabricTextures();
backdropMat.map = fabricTex;

// "Set Sail Champagne": warm metallic gold/champagne satin gradient, generated in-browser (no photo, no download).
// Deeper tan-gold (#b8925a) at the left and bottom edges, pale cream highlight (#ead6ae) upper-centre right.
let champagneTex;
function makeChampagneTexture() {
  const N = 256;
  const c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d');
  const deep = [0xb8, 0x92, 0x5a], cream = [0xea, 0xd6, 0xae];
  const img = g.createImageData(N, N);
  const hx = 0.62 * N, hy = 0.32 * N; // highlight, upper-centre right (canvas y grows downward)
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = (x - hx) / N, dy = (y - hy) / N;
    let t = 1 - Math.min(1, Math.sqrt(dx * dx * 1.1 + dy * dy * 1.3) / 0.85);
    t = t * t * (3 - 2 * t);
    // push left and bottom edges toward the deeper tone
    const edge = Math.min(x / N, 1 - y / N);
    t *= Math.min(1, 0.35 + edge * 1.6);
    const i = (y * N + x) * 4;
    for (let k = 0; k < 3; k++) img.data[i + k] = deep[k] + (cream[k] - deep[k]) * t;
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  champagneTex = new THREE.CanvasTexture(c);
  champagneTex.colorSpace = THREE.SRGBColorSpace;
}

let blobTex;
function contactShadow(w, d, x, z, opacity = 0.45, rotY = 0) {
  if (!blobTex) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d');
    const rg = g.createRadialGradient(32, 32, 4, 32, 32, 32);
    rg.addColorStop(0, 'rgba(0,0,0,1)'); rg.addColorStop(0.6, 'rgba(0,0,0,.55)'); rg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = rg; g.fillRect(0, 0, 64, 64);
    blobTex = new THREE.CanvasTexture(c);
  }
  const mat = new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, opacity, depthWrite: false });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
  m.rotation.x = -Math.PI / 2; m.rotation.z = rotY;
  m.position.set(x, 0.004, z);
  m.userData.shadow = true;
  scene.add(m);
  return m;
}

// ---------- round floor ----------
const FLOOR_R = 3.6;
{
  const f = mesh(new THREE.CircleGeometry(FLOOR_R, 64), M.floor);
  f.rotation.x = -Math.PI / 2;
}

// ---------- pillow-cover tension-fabric backdrop ----------
// PB Backdrops pillow-cover panel: roughly square, rounded TOP corners, square BOTTOM corners,
// fabric wrapped over the frame (soft puffy edges), standing on two small white oval feet.
const backdrop = new THREE.Group();
let backdropPanel;
{
  const W = 2.438, H = 2.438, D = 0.16, R = 0.24, B = 0.05; // exactly 8 x 8 ft
  const shape = new THREE.Shape();
  const w = W - 2 * B, h = H - 2 * B, r = R - B;
  const x = -w / 2, y = -h / 2;
  shape.moveTo(x, y);                               // square bottom-left
  shape.lineTo(x + w, y);                           // square bottom-right
  shape.lineTo(x + w, y + h - r);
  shape.quadraticCurveTo(x + w, y + h, x + w - r, y + h); // rounded top-right
  shape.lineTo(x + r, y + h);
  shape.quadraticCurveTo(x, y + h, x, y + h - r);   // rounded top-left
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: D - 2 * B, bevelEnabled: true, bevelThickness: B, bevelSize: B, bevelSegments: 3, curveSegments: 8,
  });
  geo.translate(0, 0, -(D - 2 * B) / 2);
  { // normalise UVs to 0..1 across the panel so the Champagne gradient spans the whole backdrop
    const uv = geo.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) / W + 0.5, uv.getY(k) / H + 0.5);
    uv.needsUpdate = true;
  }
  backdropPanel = new THREE.Mesh(geo, backdropMat);
  backdropPanel.position.y = H / 2; // panel rests on the floor (was floating 2 cm)
  backdrop.add(backdropPanel);
  // Backdrop stand, two versions (both kept). Switchable in edit mode (?edit=1) via "Backdrop stand".
  // (A) slim: two slim white oval feet (~0.22 x 0.08 x 0.012 m) with a thin aluminium stub (~0.02 m dia.).
  // (B) pb: modelled on PB Backdrops' Pillow Cover Backdrop Frame (pbbackdrops.com/pillow-cover-backdrop-frame-only-...):
  //     flat plate bases with one rounded end and one squared end, running front-to-back across the panel,
  //     the upright tube set toward the squared end, standard 32 mm aluminium tubing; plus the lower
  //     crossbar tube running between the two feet along the bottom edge (visible just under the fabric).
  const alumMat = new THREE.MeshStandardMaterial({ color: '#c9ccd1', roughness: 0.35, metalness: 0.7 });
  const standSlim = new THREE.Group(), standPB = new THREE.Group();
  standSlim.name = 'stand-slim'; standPB.name = 'stand-pb';
  for (const sx of [-1, 1]) {
    const fx = sx * (W / 2 - 0.12);
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.012, 20), M.feet);
    foot.scale.set(0.18, 1, 0.066);
    foot.position.set(fx, 0.006, 0.0);
    standSlim.add(foot);
    const stub = new THREE.Mesh(new THREE.CylinderGeometry(0.0085, 0.0085, 0.12, 10), alumMat);
    stub.position.set(fx, 0.012 + 0.06, 0.0);
    standSlim.add(stub);
  }
  {
    // PB Backdrops "New Improved Oversized Bases ... with Welded base pins in WHITE":
    // stadium plate with BOTH ends fully rounded, ~4x longer than wide, ~1/4 in thick, front-to-back;
    // short 32 mm round socket welded upright at the plate centre, ~6 in tall, with a weld ring at its
    // base and a small side locking pin. Satin white powder coat.
    // PB's page lists no plate dimensions; the proportions follow Lester's description and PB's photos.
    const L = 0.56, BW = 0.14, TH = 0.0064, r = BW / 2;
    const sh = new THREE.Shape();
    sh.moveTo(-BW / 2, -L / 2 + r);
    sh.lineTo(-BW / 2, L / 2 - r);
    sh.absarc(0, L / 2 - r, r, Math.PI, 0, true);     // rounded front end
    sh.lineTo(BW / 2, -L / 2 + r);
    sh.absarc(0, -L / 2 + r, r, 0, Math.PI, true);    // rounded back end
    sh.closePath();
    const plateGeo = new THREE.ExtrudeGeometry(sh, { depth: TH, bevelEnabled: true, bevelThickness: 0.0012, bevelSize: 0.0012, bevelSegments: 1, curveSegments: 12 });
    plateGeo.rotateX(-Math.PI / 2);
    const whiteSatin = new THREE.MeshStandardMaterial({ color: '#ececea', roughness: 0.48, metalness: 0.08 });
    const SOCK_H = 0.152, SOCK_R = 0.016;             // ~6 in tall, 32 mm socket
    for (const sx of [-1, 1]) {
      const fx = sx * (W / 2 - 0.07);
      const plate = new THREE.Mesh(plateGeo, whiteSatin);
      plate.position.set(fx, TH, 0.0);
      standPB.add(plate);
      const socket = new THREE.Mesh(new THREE.CylinderGeometry(SOCK_R, SOCK_R, SOCK_H, 16), whiteSatin);
      socket.position.set(fx, TH + SOCK_H / 2, 0.0);
      standPB.add(socket);
      const weld = new THREE.Mesh(new THREE.TorusGeometry(SOCK_R + 0.003, 0.004, 6, 18), whiteSatin);
      weld.rotation.x = Math.PI / 2;
      weld.position.set(fx, TH + 0.003, 0.0);
      standPB.add(weld);
      // small side locking pin, partway up the socket, pointing outward
      const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.014, 8), alumMat);
      pin.rotation.z = Math.PI / 2;
      pin.position.set(fx + sx * (SOCK_R + 0.006), TH + SOCK_H * 0.55, 0.0);
      standPB.add(pin);
    }
  }
  backdrop.add(standSlim, standPB);
  let standStyle = 'pb'; // public default: PB Backdrops version
  standSlim.visible = false;
  function setStandStyle(v) {
    standStyle = v === 'slim' ? 'slim' : 'pb';
    standSlim.visible = standStyle === 'slim';
    standPB.visible = standStyle === 'pb';
    requestRender();
  }
  backdrop.userData.setStandStyle = setStandStyle;
  backdrop.position.set(1.35, 0, -1.35); // centred left-to-right on the Salsa 1 (x 1.35)
  scene.add(backdrop);
  const bdShadow = contactShadow(3.0, 1.0, -0.75, -1.25, 0.35);
  bdShadow.position.set(0, 0.004, 0.10);
  backdrop.add(bdShadow);
}

// ---------- black skirted prop table with DNP DS620A printer ----------
const tableGroup = new THREE.Group();
const TABLE = { x: 0.37, z: 1.15, w: 1.2, d: 0.6, h: 0.76 }; // beside the booth; turned so its print faces the backdrop // snug against the Salsa 1 base plate (was x: -1.35)
{
  const t = tableGroup;
  // PB Backdrops "Grab a Prop / Strike a Pose" spandex table cover, ALL-BLACK version with white lettering:
  // fitted top, slightly tapered stretch sides. Front print drawn on a canvas (system fonts, no downloads).
  const TW = TABLE.w + 0.04, TD = TABLE.d + 0.04;   // fitted cover, just over the table footprint
  const taper = 0.035;                               // sides taper in slightly toward the floor
  const spandex = new THREE.MeshStandardMaterial({ color: '#0d0d0f', roughness: 0.82, metalness: 0 });
  const coverTop = new THREE.Mesh(new THREE.BoxGeometry(TW, 0.012, TD), spandex);
  coverTop.position.y = TABLE.h - 0.006;
  t.add(coverTop);
  {
    const hw = TW / 2, hd = TD / 2, bw = hw - taper, bd = hd - taper, y0 = 0.004, y1 = TABLE.h - 0.012;
    const pos = [], idx = [];
    const quad = (a, b, c, d) => { const k = pos.length / 3; pos.push(...a, ...b, ...c, ...d); idx.push(k, k + 1, k + 2, k, k + 2, k + 3); };
    // front (+z), back (-z), right (+x), left (-x)
    quad([-bw, y0, bd], [bw, y0, bd], [hw, y1, hd], [-hw, y1, hd]);
    quad([bw, y0, -bd], [-bw, y0, -bd], [-hw, y1, -hd], [hw, y1, -hd]);
    quad([bw, y0, bd], [bw, y0, -bd], [hw, y1, -hd], [hw, y1, hd]);
    quad([-bw, y0, -bd], [-bw, y0, bd], [-hw, y1, hd], [-hw, y1, -hd]);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx); g.computeVertexNormals();
    t.add(new THREE.Mesh(g, spandex));
  }
  // printed front panel, following the taper of the front side
  {
    const cw = 1024, ch = 640;
    const c = document.createElement('canvas'); c.width = cw; c.height = ch;
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    const draw = () => {
      const g = c.getContext('2d');
      g.fillStyle = '#0d0d0f'; g.fillRect(0, 0, cw, ch);
      // large faint grey ampersand-style flourish behind the text
      g.save();
      g.translate(cw / 2 + 10, ch / 2 + 10);
      g.rotate(-0.08);
      g.font = 'italic 520px "Great Vibes", "Allura", cursive';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = 'rgba(150,150,155,0.28)';
      g.fillText('&', 0, 20);
      g.restore();
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = '#f4f4f2';
      g.font = '400 118px "Liberation Serif", "Times New Roman", Georgia, serif';
      try { g.letterSpacing = '6px'; } catch (e) {}
      g.fillText('GRAB A PROP', cw / 2, ch * 0.40);
      try { g.letterSpacing = '0px'; } catch (e) {}
      g.font = '150px "Great Vibes", "Allura", "Dancing Script", cursive';
      g.fillText('Strike a pose', cw / 2 + 10, ch * 0.68);
      tex.needsUpdate = true;
      if (window.__sim) window.__sim.requestRender();
    };
    draw();
    if (document.fonts && document.fonts.ready) {
      Promise.all([document.fonts.load('150px "Great Vibes"'), document.fonts.load('118px "Liberation Serif"')]).then(draw).catch(() => {});
    }
    const hw = TW / 2, hd = TD / 2, y0 = 0.004, y1 = TABLE.h - 0.012;
    const pw = TW * 0.96, ph = y1 - y0 - 0.01;
    const geo = new THREE.PlaneGeometry(pw, ph);
    const panel = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.82, metalness: 0 }));
    // tilt with the tapered front side
    const ang = Math.atan2(taper, y1 - y0);
    panel.rotation.x = -ang;
    panel.position.set(0, (y0 + y1) / 2, hd - taper / 2 + 0.012);
    t.add(panel);
  }
  // prop: one black satin top hat with a gold band (fedora, party glasses and cream sign removed at Lester's request)
  // subtle procedural felt / satin roughness-ish texture (grey noise multiplied by colour), tiny canvas, no download
  const clothTex = (contrast, seed0) => {
    const N = 64, c = document.createElement('canvas'); c.width = c.height = N;
    const g = c.getContext('2d'); const img = g.createImageData(N, N);
    let seed = seed0;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const v = 255 - contrast * rnd() * 255;
      const k = (y * N + x) * 4;
      img.data[k] = img.data[k + 1] = img.data[k + 2] = v; img.data[k + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    const tx = new THREE.CanvasTexture(c);
    tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.repeat.set(3, 2);
    return tx;
  };
  const satinMat = new THREE.MeshStandardMaterial({ color: '#121215', map: clothTex(0.06, 11), roughness: 0.32, metalness: 0.15, side: THREE.DoubleSide });
  const hatBandGold = new THREE.MeshStandardMaterial({ color: GOLD, roughness: 0.35, metalness: 0.6 });
  const V2 = (r, y) => new THREE.Vector2(r, y);
  // black satin top hat: tall cylindrical crown, slightly curled brim, gold band
  const tophat = new THREE.Group();
  {
    const prof = [
      V2(0.0, 0.003), V2(0.140, 0.003), V2(0.148, 0.010), V2(0.144, 0.016),   // slightly curled brim
      V2(0.100, 0.008), V2(0.088, 0.012),
      V2(0.087, 0.040), V2(0.089, 0.150), V2(0.092, 0.160),                    // tall crown, slight flare
      V2(0.070, 0.164), V2(0.0, 0.164),                                        // flat top
    ];
    tophat.add(new THREE.Mesh(new THREE.LatheGeometry(prof, 20), satinMat));
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.0895, 0.0895, 0.03, 20, 1, true), hatBandGold);
    band.position.y = 0.03;
    tophat.add(band);
  }
  // standing upright, neatly, on the open end of the table away from the printer
  tophat.position.set(-0.32, TABLE.h + 0.001, 0.0);
  tophat.rotation.set(0, 0, 0);
  t.add(tophat);
  t.position.set(TABLE.x, 0, TABLE.z);
  t.rotation.y = Math.PI; // 'GRAB A PROP' print and printer exit face the guest area / backdrop
  scene.add(t);
  const tableShadow = contactShadow(1.7, 1.1, TABLE.x, TABLE.z, 0.4);
  tableShadow.position.set(0, 0.004, 0);
  tableGroup.add(tableShadow);
}

// DNP DS620A, modelled on DNP's official product photos (dnpphoto.com DS620A product sheet, saved in
// /workspace/3d-booth-preview/printer-ref/). Published size 10.8" W x 14.4" D x 6.7" H = 275 x 366 x 170 mm.
// The real unit is off-white / light grey with a black front paper door (not a black body).
// Front (paper door + print exit) is local +z; the table is turned 180 degrees so this faces the guest area.
const printer = new THREE.Group();
{
  const W = 0.275, D = 0.366, H = 0.170;
  const shell = new THREE.MeshStandardMaterial({ color: '#e4e4e0', roughness: 0.42, metalness: 0.02 });
  const shellShade = new THREE.MeshStandardMaterial({ color: '#d2d3d0', roughness: 0.45, metalness: 0.02 });
  const doorBlack = new THREE.MeshStandardMaterial({ color: '#111214', roughness: 0.38, metalness: 0.05 });
  const seam = new THREE.MeshStandardMaterial({ color: '#8d8f92', roughness: 0.6 });
  const dark = new THREE.MeshStandardMaterial({ color: '#1a1b1e', roughness: 0.6 });
  const fz = D / 2;
  const box = (w, h, d, mat, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); printer.add(m); return m; };

  // main body: boxy, with a gently rounded top front edge (as in the official 3/4 photo)
  const body = new THREE.Mesh(roundedBox(W, H - 0.006, D, 0.008, 0.003, 3), shell);
  body.position.y = (H - 0.006) / 2 + 0.006;
  printer.add(body);
  // small feet
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(0.03, 0.006, 0.03, dark, sx * (W / 2 - 0.03), 0.003, sz * (D / 2 - 0.03));

  // front fascia pieces (light grey), with the black paper door in the middle-lower part
  const doorW = 0.19, doorH = 0.088, doorX = 0.012;
  const door = box(doorW, doorH, 0.004, doorBlack, doorX, 0.062, fz + 0.001);
  // door seams
  box(doorW + 0.004, 0.002, 0.002, seam, doorX, 0.062 + doorH / 2 + 0.001, fz + 0.002);
  box(doorW + 0.004, 0.002, 0.002, seam, doorX, 0.062 - doorH / 2 - 0.001, fz + 0.002);
  // door handle: recessed horizontal grip near the bottom edge of the door
  box(0.07, 0.009, 0.003, shellShade, doorX, 0.024, fz + 0.0025);
  box(0.06, 0.004, 0.003, dark, doorX, 0.024, fz + 0.0035);
  // small black latch at the bottom right corner
  box(0.012, 0.008, 0.003, dark, W / 2 - 0.018, 0.012, fz + 0.002);

  // print exit slot: wide horizontal dark slot above the door, with light side guides
  const slotY = 0.128;
  box(0.205, 0.011, 0.004, dark, 0.006, slotY, fz + 0.0015);
  box(0.19, 0.004, 0.003, M.paper, 0.006, slotY - 0.001, fz + 0.003); // pale lip of the exit
  for (const sx of [-1, 1]) box(0.012, 0.016, 0.004, shellShade, 0.006 + sx * 0.106, slotY, fz + 0.002);

  // left control strip: buttons and small indicator lights
  const stripX = -W / 2 + 0.02;
  box(0.026, 0.07, 0.003, shellShade, stripX, 0.066, fz + 0.0015);
  for (let i = 0; i < 4; i++) box(0.014, 0.003, 0.002, seam, stripX, 0.045 + i * 0.012, fz + 0.003);
  const ledG = new THREE.MeshStandardMaterial({ color: '#3fbf5a', emissive: '#2f9f48', emissiveIntensity: 0.6, roughness: 0.4 });
  const ledA = new THREE.MeshStandardMaterial({ color: '#d9a23a', emissive: '#b07f20', emissiveIntensity: 0.4, roughness: 0.4 });
  box(0.005, 0.003, 0.002, ledG, stripX - 0.004, 0.092, fz + 0.003);
  box(0.005, 0.003, 0.002, ledA, stripX + 0.005, 0.092, fz + 0.003);

  // DNP logo: white-background decal with dark blue "DNP" text above the print slot
  {
    const c = document.createElement('canvas'); c.width = 128; c.height = 48;
    const g = c.getContext('2d');
    g.fillStyle = '#e4e4e0'; g.fillRect(0, 0, 128, 48);
    g.fillStyle = '#1f3f8f'; g.font = 'italic 700 38px Arial, Helvetica, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('DNP', 64, 26);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const logo = new THREE.Mesh(new THREE.PlaneGeometry(0.034, 0.0128), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5 }));
    logo.position.set(0.004, 0.15, fz + 0.0012);
    printer.add(logo);
  }

  // 2x6 photo strip coming out of the exit, resting on the catcher tray
  const strip = new THREE.Mesh(new THREE.BoxGeometry(0.0508, 0.0015, 0.12), M.paper);
  strip.position.set(0.006, slotY - 0.004, fz + 0.055);
  strip.rotation.x = 0.06;
  printer.add(strip);
  for (let i = 0; i < 2; i++) {
    const ph = new THREE.Mesh(new THREE.PlaneGeometry(0.044, 0.04), new THREE.MeshStandardMaterial({ color: ['#c9a27a', '#8b6b55'][i], roughness: 0.7 }));
    ph.rotation.x = -Math.PI / 2 + 0.06;
    ph.position.set(0.006, slotY - 0.0025, fz + 0.03 + i * 0.048);
    printer.add(ph);
  }
  // print catcher tray (included accessory)
  const tray = box(0.15, 0.003, 0.11, shellShade, 0.006, slotY - 0.012, fz + 0.05);
  tray.rotation.x = 0.05;

  printer.position.set(0.26, TABLE.h, -0.02);
  tableGroup.add(printer);
}

// ---------- Salsa 1 booth (Photobooth Supply Co.) — rebuilt from specs ----------
// Published Salsa specs (Photobooth Supply Co.): total height 64 in (1.626 m), 43 in with one pole;
// head 13 in wide (0.330 m) x 21 in tall (0.533 m); pole width 5.5 in (0.140 m);
// base plate: cold-rolled steel (rounded-end plate); poles: aluminum (two stacked sections);
// shell: scratch-resistant plastic; faceplate for a 12.9-inch iPad Pro (262 x 197 mm landscape screen).
// Look matched to Lester's own Salsa 1 photos: charcoal shell, ring light in the upper half,
// iPad screen in the lower half, LED strips on the head sides, black pole, flat steel base.
const booth = new THREE.Group();
const SALSA = {};
{
  const IN = 0.0254;
  const TOTAL_H = 64 * IN;          // 1.6256 m
  const HEAD_W = 13 * IN;           // 0.3302 m
  const HEAD_H = 21 * IN;           // 0.5334 m
  const HEAD_D = 0.115;             // shell depth incl. rounded back
  const POLE_W = 8 * IN;            // 0.2032 m, 8 x 8 in pole per Lester (was 5.5 in x 0.085 m)
  const POLE_D = 8 * IN;            // 0.2032 m
  const BASE_T = 0.0127;            // cold-rolled steel plate, ~0.5 in (sturdy, per official base plate photo)
  const FOOT_H = 0.0095;            // small rubber feet lift the plate ~3/8 in
  const headBottom = TOTAL_H - HEAD_H;

  const aluminum = new THREE.MeshStandardMaterial({ color: '#e9e9e6', roughness: 0.42, metalness: 0.12 });   // satin white powder coat
  const steelPlate = new THREE.MeshStandardMaterial({ color: '#e6e6e3', roughness: 0.45, metalness: 0.15 });  // white powder-coated base plate
  const plasticShell = new THREE.MeshStandardMaterial({ color: '#f1f1ee', roughness: 0.32, metalness: 0.0 }); // glossy white plastic shell
  const fascia = new THREE.MeshStandardMaterial({ color: '#3a3c42', roughness: 0.5, metalness: 0.0 });        // dark grey faceplate frame
  const bezel = new THREE.MeshStandardMaterial({ color: '#050507', roughness: 0.3, metalness: 0.1 });
  const knobMat = new THREE.MeshStandardMaterial({ color: '#c9cacd', roughness: 0.45, metalness: 0.2 });      // light grey joint band / knobs, readable on white
  const lensGlass = new THREE.MeshStandardMaterial({ color: '#0b1220', roughness: 0.05, metalness: 0.3 });
  const ringDiffuser = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#fff8ec', emissiveIntensity: 1.4, roughness: 0.35 });
  const ledSide = new THREE.MeshStandardMaterial({ color: '#e8a33d', emissive: '#e8a33d', emissiveIntensity: 0.8, roughness: 0.4 });

  // 1) cold-rolled steel base plate: rounded ends, longer half toward the guests (front)
  const BASE_W = 0.38, BASE_L = 0.66;   // wider than the 8 in pole on all sides for a stable footprint
  const base = new THREE.Mesh(roundedBox(BASE_W, BASE_L, BASE_T, BASE_W / 2, 0.0025, 10), steelPlate); // slight edge bevel
  base.rotation.x = -Math.PI / 2;
  base.position.set(0, FOOT_H + BASE_T / 2, 0.09);
  booth.add(base);
  // small rubber feet under the plate
  const rubber = new THREE.MeshStandardMaterial({ color: '#0a0a0b', roughness: 0.95 });
  for (const [fx, fz] of [[-0.11, -0.15], [0.11, -0.15], [-0.11, 0.33], [0.11, 0.33]]) {
    const f = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, FOOT_H, 10), rubber);
    f.position.set(fx, FOOT_H / 2, fz);
    booth.add(f);
  }

  // 2) two aluminum pole sections with a joint band and the fastening knobs
  const poleBottom = FOOT_H + BASE_T;
  const poleTop = headBottom - 0.035;           // leave room for the neck/tilt bracket
  const jointY = poleBottom + (poleTop - poleBottom) / 2;
  for (const [y0, y1] of [[poleBottom, jointY], [jointY, poleTop]]) {
    const seg = new THREE.Mesh(roundedBox(POLE_W, y1 - y0, POLE_D, 0.012, 0.003, 3), aluminum);
    seg.position.set(0, (y0 + y1) / 2, 0);
    booth.add(seg);
  }
  const joint = new THREE.Mesh(roundedBox(POLE_W + 0.006, 0.018, POLE_D + 0.006, 0.012, 0.002, 3), knobMat);
  joint.position.set(0, jointY, 0);
  booth.add(joint);
  // knob pairs: at the joint and just under the head
  for (const ky of [jointY + 0.035, poleTop - 0.03]) {
    for (const sx of [-1, 1]) {
      const k = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.012, 12), knobMat);
      k.rotation.z = Math.PI / 2;
      k.position.set(sx * (POLE_W / 2 + 0.006), ky, 0);
      booth.add(k);
    }
  }

  // ---- Classic booth head (v4, flatter white) kept as a variant ----
  let classicNeck;
  // 3) neck + tilt bracket under the head
  const neck = new THREE.Mesh(roundedBox(POLE_W * 0.8, 0.04, POLE_D * 0.8, 0.01, 0.002, 3), aluminum);
  neck.position.set(0, poleTop + 0.017, -0.005);
  classicNeck = neck; booth.add(neck);

  // 4) head unit: scratch-resistant plastic shell, rounded corners, softly rounded back
  const classicHead = new THREE.Group();
  const shell = new THREE.Mesh(roundedBox(HEAD_W, HEAD_H, HEAD_D, 0.05, 0.018, 6), plasticShell);
  classicHead.add(shell);
  // front faceplate (slightly proud, darker) with the LED accent frame — brand gold
  const face = new THREE.Mesh(roundedBox(HEAD_W - 0.014, HEAD_H - 0.014, 0.008, 0.044, 0.002, 6), fascia);
  face.position.z = HEAD_D / 2 - 0.002;
  classicHead.add(face);
  const frameOuter = roundedRectShape(HEAD_W - 0.012, HEAD_H - 0.012, 0.046);
  frameOuter.holes.push(roundedRectShape(HEAD_W - 0.024, HEAD_H - 0.024, 0.041));
  const frame = new THREE.Mesh(new THREE.ExtrudeGeometry(frameOuter, { depth: 0.004, bevelEnabled: false, curveSegments: 6 }), ledSide);
  frame.position.z = HEAD_D / 2 + 0.001;
  classicHead.add(frame);
  // ring light in the upper half + camera lens in its centre
  const ringY = HEAD_H * 0.19;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.083, 0.016, 10, 40), ringDiffuser);
  ring.position.set(0, ringY, HEAD_D / 2 + 0.006);
  classicHead.add(ring);
  const lensRing = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.008, 20), bezel);
  lensRing.rotation.x = Math.PI / 2;
  lensRing.position.set(0, ringY, HEAD_D / 2 + 0.004);
  classicHead.add(lensRing);
  const lens = new THREE.Mesh(new THREE.SphereGeometry(0.016, 16, 10), lensGlass);
  lens.scale.z = 0.35;
  lens.position.set(0, ringY, HEAD_D / 2 + 0.008);
  classicHead.add(lens);
  // 12.9-inch iPad Pro screen (landscape, 262 x 197 mm) in the lower half, facing guests
  const scrY = -HEAD_H * 0.2;
  const scrBezel = new THREE.Mesh(roundedBox(0.262 + 0.018, 0.197 + 0.018, 0.004, 0.012, 0.001, 3), bezel);
  scrBezel.position.set(0, scrY, HEAD_D / 2 + 0.003);
  classicHead.add(scrBezel);
  const scr = new THREE.Mesh(roundedBox(0.262, 0.197, 0.003, 0.006, 0.0008, 2), M.screen);
  scr.position.set(0, scrY, HEAD_D / 2 + 0.005);
  classicHead.add(scr);
  // faceplate screws (4 small dots, as on the real faceplate)
  for (const [sx, sy] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
    const dot = new THREE.Mesh(new THREE.CylinderGeometry(0.0035, 0.0035, 0.002, 8), knobMat);
    dot.rotation.x = Math.PI / 2;
    dot.position.set(sx * (HEAD_W / 2 - 0.03), sy * (HEAD_H / 2 - 0.03), HEAD_D / 2 + 0.003);
    classicHead.add(dot);
  }
  // side LED strips
  for (const sx of [-1, 1]) {
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.006, HEAD_H * 0.78, 0.018), ledSide);
    led.position.set(sx * (HEAD_W / 2 + 0.001), 0, 0.015);
    classicHead.add(led);
  }
  // back: tilt lever
  const lever = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.07, 8), knobMat);
  lever.rotation.x = Math.PI / 2 - 0.5;
  lever.position.set(0.05, -0.02, -HEAD_D / 2 - 0.03);
  classicHead.add(lever);


  // ---- New pill-shaped booth head (default) ----
  const newNeckParts = [];
  // 3) small dark tilt bracket / neck between the pole and the head (as in the official photo)
  const neckDark = new THREE.MeshStandardMaterial({ color: '#2a2b30', roughness: 0.45, metalness: 0.3 });
  {
    const neck = new THREE.Mesh(roundedBox(0.09, 0.05, 0.09, 0.015, 0.004, 3), neckDark);
    neck.position.set(0, poleTop + 0.02, -0.03);
    booth.add(neck); newNeckParts.push(neck);
    const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.1, 12), neckDark);
    hinge.rotation.z = Math.PI / 2;
    hinge.position.set(0, headBottom - 0.005, -0.035);
    booth.add(hinge); newNeckParts.push(hinge);
  }

  // 4) head unit remodelled after the official Salsa launch photo (slr-salsa-collage.jpg):
  //    tall capsule outline, thick raised glowing white ring-light bezel with a thin grey outer rim,
  //    recessed dark-grey capsule faceplate with a portrait iPad, curved teardrop back shell.
  const newHead = new THREE.Group();
  const capsule = (w, h) => roundedRectShape(w, h, w / 2);   // stadium / pill outline
  const ringShape = (ow, oh, iw, ih) => { const o = capsule(ow, oh); o.holes.push(new THREE.Path(capsule(iw, ih).getPoints(48).reverse())); return o; };
  const greyRim = new THREE.MeshStandardMaterial({ color: '#9a9da3', roughness: 0.45, metalness: 0.2 });
  const bezelGlow = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: 0.85, roughness: 0.35 });
  const faceDark = new THREE.MeshStandardMaterial({ color: '#34363b', roughness: 0.55, metalness: 0.0 });

  // back shell: glossy white, thin at the top, swelling toward the lower back (teardrop / wedge)
  {
    const geo = new THREE.ExtrudeGeometry(capsule(HEAD_W - 0.012, HEAD_H - 0.012), {
      depth: 0.03, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.006, bevelSegments: 3, curveSegments: 20,
    });
    // loft the back: scale depth by height. z from about -0.012 (back bevel) .. 0.03 (front)
    const pos = geo.attributes.position;
    const zFront = 0.03;
    for (let k = 0; k < pos.count; k++) {
      const z = pos.getZ(k);
      if (z < zFront - 0.004) {
        const yn = Math.min(1, Math.max(0, (pos.getY(k) + HEAD_H / 2) / HEAD_H));  // 0 bottom .. 1 top (clamped: bevel goes slightly past the outline)
        const swell = 0.035 + 0.15 * Math.pow(1 - yn, 1.35);     // ~0.035 m at top, ~0.185 m at bottom
        const back = (zFront - 0.004) - z;                         // distance behind the front part
        const maxBack = (zFront - 0.004) + 0.012;
        pos.setZ(k, (zFront - 0.004) - (back / maxBack) * swell);
      }
    }
    geo.computeVertexNormals();
    const shellMesh = new THREE.Mesh(geo, plasticShell);
    shellMesh.position.z = -0.040;   // keep the shell's front behind the recessed faceplate
    newHead.add(shellMesh);
  }
  // thin grey outer rim around the front edge
  {
    const rim = new THREE.Mesh(new THREE.ExtrudeGeometry(ringShape(HEAD_W, HEAD_H, HEAD_W - 0.012, HEAD_H - 0.012), { depth: 0.03, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 2, curveSegments: 20 }), greyRim);
    rim.position.z = 0.0;
    newHead.add(rim);
  }
  // thick raised glowing white ring-light bezel, ~1.25 in proud of the recessed face
  const BEZEL_FRONT = 0.064;
  {
    const bz = new THREE.Mesh(new THREE.ExtrudeGeometry(ringShape(HEAD_W - 0.012, HEAD_H - 0.012, HEAD_W - 0.092, HEAD_H - 0.092), {
      depth: 0.034, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 3, curveSegments: 20,
    }), bezelGlow);
    bz.position.z = BEZEL_FRONT - 0.04;
    newHead.add(bz);
    // inner wall of the bezel down to the recessed face
    const wall = new THREE.Mesh(new THREE.ExtrudeGeometry(ringShape(HEAD_W - 0.086, HEAD_H - 0.086, HEAD_W - 0.098, HEAD_H - 0.098), { depth: 0.04, bevelEnabled: false, curveSegments: 20 }), greyRim);
    wall.position.z = 0.024;
    newHead.add(wall);
  }
  // recessed dark-grey capsule faceplate
  const FACE_Z = 0.030;
  {
    const fp = new THREE.Mesh(new THREE.ExtrudeGeometry(capsule(HEAD_W - 0.094, HEAD_H - 0.094), { depth: 0.006, bevelEnabled: false, curveSegments: 20 }), faceDark);
    fp.position.z = FACE_Z - 0.006;
    newHead.add(fp);
  }
  // 12.9-inch iPad Pro, PORTRAIT (197 x 262 mm) as in the official photo, centred slightly low
  {
    const ipW = 0.197, ipH = 0.262, ipY = -0.012;
    const scrBezel = new THREE.Mesh(roundedBox(ipW + 0.016, ipH + 0.016, 0.003, 0.012, 0.0008, 2), bezel);
    scrBezel.position.set(0, ipY, FACE_Z + 0.0015);
    newHead.add(scrBezel);
    const scr = new THREE.Mesh(roundedBox(ipW, ipH, 0.002, 0.006, 0.0006, 2), M.screen);
    scr.position.set(0, ipY, FACE_Z + 0.003);
    newHead.add(scr);
    // small screw dots on the faceplate, above and below the iPad
    for (const [sx, sy] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
      const dot = new THREE.Mesh(new THREE.CylinderGeometry(0.0032, 0.0032, 0.002, 8), knobMat);
      dot.rotation.x = Math.PI / 2;
      const y = sy > 0 ? ipY + ipH / 2 + 0.04 : ipY - ipH / 2 - 0.035;
      dot.position.set(sx * 0.05, y, FACE_Z + 0.001);
      newHead.add(dot);
    }
  }
  // soft bloom-like halo around the glowing bezel: additive-looking translucent glow ring (no postprocessing)
  {
    const N = 128, c = document.createElement('canvas'); c.width = c.height = N;
    const g = c.getContext('2d');
    // transparent over the face, glow peaks just outside the bezel edge and fades outward
    const rg = g.createRadialGradient(N / 2, N / 2, 0, N / 2, N / 2, N / 2);
    rg.addColorStop(0.0, 'rgba(255,255,255,0)');
    rg.addColorStop(0.56, 'rgba(255,255,255,0)');
    rg.addColorStop(0.64, 'rgba(255,255,255,0.42)');
    rg.addColorStop(0.78, 'rgba(255,255,255,0.14)');
    rg.addColorStop(1.0, 'rgba(255,255,255,0)');
    g.fillStyle = rg; g.fillRect(0, 0, N, N);
    const haloTex = new THREE.CanvasTexture(c);
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(HEAD_W * 1.7, HEAD_H * 1.45),
      new THREE.MeshBasicMaterial({ map: haloTex, transparent: true, depthWrite: false, opacity: 0.8 }));
    halo.position.set(0, 0, BEZEL_FRONT + 0.004);
    halo.userData.shadow = true; // glow only: not part of the booth's physical size (size measurements skip it)
    halo.renderOrder = 2;
    newHead.add(halo);
  }
  // back: tilt lever
  {
    const lever = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.07, 8), neckDark);
    lever.rotation.x = Math.PI / 2 - 0.5;
    lever.position.set(0.04, -0.12, -0.17);
    newHead.add(lever);
  }

  const head = new THREE.Group(); // container holding both head variants; only one visible at a time
  head.add(classicHead, newHead);
  classicHead.position.set(0, headBottom + HEAD_H / 2, 0);
  newHead.position.set(0, headBottom + HEAD_H / 2, 0);
  booth.add(head);
  let boothStyle = 'new';
  function setBoothStyle(v) {
    boothStyle = v === 'classic' ? 'classic' : 'new';
    classicHead.visible = boothStyle === 'classic';
    if (classicNeck) classicNeck.visible = boothStyle === 'classic';
    newHead.visible = boothStyle === 'new';
    newNeckParts.forEach((m) => { m.visible = boothStyle === 'new'; });
    if (window.__sim) window.__sim.requestRender();
  }
  setBoothStyle('new');
  booth.userData.setBoothStyle = setBoothStyle;
  booth.userData.boothStyle = () => boothStyle;

  booth.position.set(1.35, 0, 1.15);
  booth.rotation.y = Math.PI; // screen faces the backdrop; guests stand in the gap (about 2.5 m centre-to-centre, ~7 ft)
  scene.add(booth);
  const boothShadow = contactShadow(0.9, 1.1, 1.35, 0.3, 0.45);
  boothShadow.position.set(0, 0.004, 0.05);
  booth.add(boothShadow);
  Object.assign(SALSA, { TOTAL_H, HEAD_W, HEAD_H, POLE_W, BASE_W, BASE_L });
}

// ---------- Yongnuo YN360 III LED light wand on a light stand (replaces the umbrella flash) ----------
// Placement from Lester's silver-sparkle event photo: the wand stands upright on its tripod just left of
// the Salsa 1 booth (guest view), in front of the backdrop, with its LED face toward the posing area.
const LIGHT = { x: -0.30, z: 0.55 }; // just left of the booth, on the booth side of the guest area
// YN360 III specs: 583 x 48 x 24 mm (23.0 x 1.9 x 0.9 in), 805 g / 1.77 lb; LED panel about 40 cm long
// on the front face; handle/controls at the lower end; 1/4"-20 mount. Same spot as the old flash.
const fl = new THREE.Group();
{
  // simple light stand: three legs + centre column
  for (let k = 0; k < 3; k++) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.55, 6), M.pole);
    const a = (k / 3) * Math.PI * 2;
    leg.position.set(Math.sin(a) * 0.16, 0.25, Math.cos(a) * 0.16);
    // legs splay OUTWARD and DOWN from the collar: the top of each leg stays near the column,
    // the bottom (foot) lands on the floor further out
    leg.rotation.x = -Math.cos(a) * 0.55;
    leg.rotation.z = Math.sin(a) * 0.55;
    fl.add(leg);
  }
  const legCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.05, 8), M.printerDark);
  legCollar.position.y = 0.47;   // collar where the three legs join the centre column
  fl.add(legCollar);
  const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 1.62, 8), M.pole);
  stand.position.y = 0.81;
  fl.add(stand);
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.05, 8), M.printerDark);
  collar.position.y = 1.2;
  fl.add(collar);

  // wand, built upright: length along +y, LED face toward +z
  const L = 0.583, W = 0.048, D = 0.024;
  const wandBody = new THREE.MeshStandardMaterial({ color: '#1b1c20', roughness: 0.55, metalness: 0.1 });
  const wandGrip = new THREE.MeshStandardMaterial({ color: '#101114', roughness: 0.9, metalness: 0.0 });
  const ledFace = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#fff6e6', emissiveIntensity: 1.1, roughness: 0.3 });
  const wand = new THREE.Group();
  const body = new THREE.Mesh(roundedBox(W, L, D, 0.011, 0.003, 4), wandBody);
  wand.add(body);
  // LED panel: ~40 cm long, upper part of the front face
  const panel = new THREE.Mesh(roundedBox(W - 0.012, 0.40, 0.003, 0.006, 0.0008, 3), ledFace);
  panel.position.set(0, L / 2 - 0.215, D / 2 + 0.0005);
  wand.add(panel);
  // handle grip + control area at the lower end
  const grip = new THREE.Mesh(roundedBox(W + 0.002, 0.15, D + 0.003, 0.011, 0.002, 4), wandGrip);
  grip.position.set(0, -L / 2 + 0.078, 0);
  wand.add(grip);
  const display = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.014, 0.002), M.screen);
  display.position.set(0, -L / 2 + 0.10, D / 2 + 0.0025);
  wand.add(display);
  const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.003, 10), M.gold);
  btn.rotation.x = Math.PI / 2;
  btn.position.set(0, -L / 2 + 0.06, D / 2 + 0.0025);
  wand.add(btn);
  // end caps
  for (const sy of [-1, 1]) {
    const cap = new THREE.Mesh(roundedBox(W - 0.004, 0.012, D - 0.002, 0.008, 0.002, 3), wandGrip);
    cap.position.set(0, sy * (L / 2 - 0.004), 0);
    wand.add(cap);
  }

  // bracket on top of the stand, tilt the wand so its LED face aims at the booth / posing area
  const bracket = new THREE.Group();
  bracket.position.set(0, 1.64, 0);
  const mountPos = new THREE.Vector3(LIGHT.x, 1.64 + L / 2, LIGHT.z);
  const aimAt = new THREE.Vector3(1.25, 1.0, -0.1); // guest area between the Salsa 1 and the backdrop
  const dir = aimAt.clone().sub(mountPos).normalize();
  bracket.rotation.order = 'YXZ';
  bracket.rotation.y = Math.atan2(dir.x, dir.z); // turn the LED face toward the posing area
  bracket.rotation.x = 0.12;                     // slight downward tilt, wand stays upright
  const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.03), M.printerDark);
  shoe.position.set(0, 0, -0.03);
  bracket.add(shoe);
  bracket.add(wand);
  fl.add(bracket);

  fl.position.set(LIGHT.x, 0, LIGHT.z);
  scene.add(fl);
  const flShadow = contactShadow(0.8, 0.8, LIGHT.x, LIGHT.z, 0.3);
  flShadow.position.set(0, 0.004, 0);
  fl.add(flShadow);
}

// ---------- stanchions + swagged velvet ropes ----------
// 4 posts: front-left pair roping off the left, back-right pair roping behind the booth.
// The opening between the two pairs is the guest entry; the red carpet runs through it.
// Each post is its own group so it can be moved individually; the ropes are rebuilt to follow.
const POSTS = [
  { x: -2.30, z: 1.05 },  // 0 left
  { x: -0.88, z: 1.94 },  // 1 front-left (rope to post 0 about 5.5 ft)
  { x: -1.05, z: -1.10 }, // 2 left of the backdrop, on the guest side
  { x:  0.31, z: -0.12 }, // 3 left edge of the guest area (rope to post 2 about 5.5 ft)
];
const stanchions = [];
const ropes = [];
{
  const baseGeo = new THREE.CylinderGeometry(0.16, 0.17, 0.025, 16);
  const poleGeo = new THREE.CylinderGeometry(0.0318, 0.0318, 0.92, 12); // ~2.5 in diameter post
  const topGeo = new THREE.SphereGeometry(0.045, 12, 8);
  POSTS.forEach((p) => {
    const g = new THREE.Group();
    const base = new THREE.Mesh(baseGeo, M.stanchionGold); base.position.y = 0.0125; g.add(base);
    const pole = new THREE.Mesh(poleGeo, M.stanchionGold); pole.position.y = 0.025 + 0.46; g.add(pole);
    const top = new THREE.Mesh(topGeo, M.stanchionGold); top.position.y = 0.935; g.add(top); // ball top ~0.98 m (38.6 in)
    const sh = contactShadow(0.5, 0.5, 0, 0, 0.3); sh.position.set(0.05, 0.004, 0.05); g.add(sh);
    g.position.set(p.x, 0, p.z);
    scene.add(g);
    stanchions.push(g);
  });
  [[0, 1], [2, 3]].forEach(([a, b]) => {
    const rope = new THREE.Mesh(new THREE.BufferGeometry(), M.rope);
    rope.userData.pair = [a, b];
    scene.add(rope);
    ropes.push(rope);
  });
}
function updateRopes() {
  if (sizesReady && sizesGroup.visible) buildSizes();
  ropes.forEach((rope) => {
    const [a, b] = rope.userData.pair;
    const A = stanchions[a].position, B = stanchions[b].position;
    const y = 0.9;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(A.x, y, A.z),
      new THREE.Vector3((A.x + B.x) / 2, y - 0.22, (A.z + B.z) / 2),
      new THREE.Vector3(B.x, y, B.z),
    ]);
    rope.geometry.dispose();
    rope.geometry = new THREE.TubeGeometry(curve, 16, 0.018, 6, false);
  });
}
updateRopes();

// ---------- red carpet runner: from entry gap to the front of the booth ----------
const carpetGroup = new THREE.Group();
{
  const start = new THREE.Vector3(-0.55, 0, 2.85);  // at the entry gap, front edge of floor
  const end = new THREE.Vector3(-0.50, 0, -0.70);   // into the guest area beside the backdrop
  const dir = new THREE.Vector3().subVectors(end, start);
  const len = dir.length();
  const ang = Math.atan2(dir.x, dir.z);
  const mid = new THREE.Vector3().addVectors(start, end).multiplyScalar(0.5);
  const W = 0.9;
  const carpet = new THREE.Mesh(new THREE.BoxGeometry(W, 0.006, len), M.carpet);
  carpet.position.set(0, 0.003, 0);
  carpetGroup.add(carpet);
  for (const s of [-1, 1]) {
    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.007, len), M.gold);
    const off = new THREE.Vector3(Math.cos(ang), 0, -Math.sin(ang)).multiplyScalar(s * (W / 2 - 0.015));
    edge.position.set(off.x, 0.0035, off.z);
    carpetGroup.add(edge);
  }
  carpetGroup.position.set(mid.x, 0, mid.z);
  carpetGroup.rotation.y = ang;
  scene.add(carpetGroup);
}

// ---------- scale figure: plain grey mannequin, 5'9" (1.75 m), in the guest spot between booth and backdrop ----------
// (the minimal three bundle has no CapsuleGeometry, so a capsule = cylinder + two sphere caps, merged)
function capsuleGeo(r, len, seg) {
  const parts = [];
  const cyl = new THREE.CylinderGeometry(r, r, len, seg, 1); parts.push(cyl);
  const top = new THREE.SphereGeometry(r, seg, 6, 0, Math.PI * 2, 0, Math.PI / 2); top.translate(0, len / 2, 0); parts.push(top);
  const bot = new THREE.SphereGeometry(r, seg, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2); bot.translate(0, -len / 2, 0); parts.push(bot);
  const pos = [], nor = [];
  parts.forEach((g) => { const n = g.index ? g.toNonIndexed() : g; pos.push(...n.attributes.position.array); nor.push(...n.attributes.normal.array); });
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return out;
}
const figure = new THREE.Group();
{
  const grey = new THREE.MeshStandardMaterial({ color: '#8d8f95', roughness: 0.95, metalness: 0 });
  const add = (geo, x, y, z) => { const m = new THREE.Mesh(geo, grey); m.position.set(x, y, z); m.castShadow = false; figure.add(m); return m; };
  // legs
  for (const sx of [-1, 1]) add(capsuleGeo(0.068, 0.70, 3, 8), sx * 0.095, 0.42, 0);
  // hips + torso (capsule body)
  add(capsuleGeo(0.165, 0.50, 4, 12), 0, 1.12, 0);
  // neck
  add(new THREE.CylinderGeometry(0.045, 0.05, 0.07, 8), 0, 1.50, 0);
  // head
  add(new THREE.SphereGeometry(0.105, 12, 10), 0, 1.645, 0);
  // arms, slightly out from the body
  for (const sx of [-1, 1]) {
    const arm = add(capsuleGeo(0.05, 0.56, 3, 8), sx * 0.225, 1.06, 0);
    arm.rotation.z = sx * 0.07;
  }
  // total height: top of head 1.645 + 0.105 = 1.75 m
  figure.position.set(1.35, 0, -0.10); // guest spot, midway between the backdrop (-1.35) and the booth (1.15)
  figure.rotation.y = 0;              // faces the booth (+z)
  const fsh = contactShadow(0.7, 0.6, 0, 0, 0.35); fsh.position.set(0, 0.004, 0); figure.add(fsh);
  scene.add(figure);
}

// ---------- controls & render-on-demand ----------
const controls = new THREE.OrbitControls(camera, canvas);
controls.enableDamping = !reduceMotion;
controls.dampingFactor = 0.12;
controls.enablePan = false;
controls.minDistance = 5.6;   // Full setup: closest zoom still keeps the whole booth in view (Booth front allows closer, see setView)
controls.maxDistance = 11;    // phones start at distance 9 (portrait pull-back), so leave a little room to zoom out
controls.minPolarAngle = 0.05;
controls.maxPolarAngle = Math.PI / 2 - 0.04;
controls.autoRotate = false;

// Phones: let a vertical swipe that starts on the 3D view scroll the page (pan-y) instead of trapping it.
// Sideways drags still rotate, pinch still zooms. OrbitControls sets touch-action:none, so override it here.
if (isPhone || matchMedia('(pointer: coarse)').matches) { canvas.style.touchAction = 'pan-y'; stage.style.touchAction = 'pan-y'; }

const VIEWS = {
  full:   { pos: [-8.0, 5.0, -0.7], target: [0.0, 0.9, 0.1] },   // from the left, on the guest side, so the backdrop face, booth screen and table print all show
  front:  { pos: [-7.2, 1.8, 0.2],  target: [0.2, 0.9, -0.1] },
  left:   { pos: [-4.6, 2.8, -5.0], target: [0.1, 0.8, -0.1] },
  right:  { pos: [-4.6, 2.8, 5.2],  target: [0.2, 0.8, -0.1] },
  top:    { pos: [0.1, 8.6, 0.6],  target: [0.1, 0, -0.2] },
  booth:  { pos: [0.30, 1.35, -0.95], target: [1.20, 1.00, 1.15] }, // behind the guests, in front of the backdrop, looking at the booth screen
  printer:{ pos: [0.55, 1.50, -0.35], target: [0.37, 0.85, 1.15] },
};
function setView(name) {
  const v = VIEWS[name] || VIEWS.full;
  // fit for portrait phones: pull camera back
  const aspect = camera.aspect || 1;
  const k = aspect < 1 ? Math.min(1 / aspect, 1.8) : 1;
  const t = new THREE.Vector3(...v.target);
  const p = new THREE.Vector3(...v.pos);
  p.sub(t).multiplyScalar(k).add(t);
  camera.position.copy(p);
  controls.target.copy(t);
  // Booth front is framed on the booth itself, so it may zoom closer than the full-setup view
  controls.minDistance = name === 'booth' ? 2.4 : 5.6;
  controls.update();
  requestRender();
}

let needsRender = true, raf = 0, frames = 0, fpsStart = 0;
function renderLoop() {
  raf = 0;
  const moving = controls.update();
  if (needsRender || moving) {
    faceSizeLabels();
    renderer.render(scene, camera);
    needsRender = false;
    frames++;
  }
  if (moving) raf = requestAnimationFrame(renderLoop);
}
function requestRender() {
  needsRender = true;
  if (!raf) raf = requestAnimationFrame(renderLoop);
}
controls.addEventListener('change', requestRender);
controls.addEventListener('start', () => { frames = 0; fpsStart = performance.now(); stage.classList.add('is-touched'); });
controls.addEventListener('end', () => {
  const dt = (performance.now() - fpsStart) / 1000;
  if (dt > 0.3) window.__simFps = Math.round(frames / dt);
});

function resize() {
  const w = stage.clientWidth, h = stage.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  requestRender();
}
new ResizeObserver(resize).observe(stage);

// adaptive pixel ratio: if rotation is slow on a phone, drop to 1.25
if (isPhone) {
  setTimeout(() => {
    if (window.__simFps && window.__simFps < 30) { renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25)); resize(); }
  }, 8000);
}

// ---------- backdrop switching (material change only) ----------
const select = document.getElementById('backdrop-select');
const swatchWrap = document.getElementById('backdrop-swatches');
BACKDROPS.forEach((b) => {
  // options and swatches are in the HTML so the layout doesn't jump when 3D loads; add any missing ones here
  if (![...select.options].some((o) => o.value === b.id)) {
    const o = document.createElement('option'); o.value = b.id; o.textContent = b.label; select.appendChild(o);
  }
  let btn = swatchWrap.querySelector('.sim-swatch[data-id="' + b.id + '"]');
  if (!btn) {
    btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'sim-swatch'; btn.dataset.id = b.id;
    btn.setAttribute('aria-pressed', 'false');
    btn.innerHTML = '<span class="sim-swatch-chip" style="background:' + b.swatch + '" aria-hidden="true"></span><span>' + b.label + '</span>';
    swatchWrap.appendChild(btn);
  }
  btn.addEventListener('click', () => setBackdrop(b.id, true));
});
select.addEventListener('change', () => setBackdrop(select.value, true));

function setBackdrop(id, announce) {
  const b = BACKDROPS.find((x) => x.id === id) || BACKDROPS[0];
  backdropMat.color.set(b.color);
  if (b.gradient && !champagneTex) makeChampagneTexture();
  backdropMat.map = b.gradient ? champagneTex : fabricTex;
  backdropMat.roughness = b.gradient ? 0.55 : 0.95;   // soft satin sheen on Champagne, matte on Pure Black
  backdropMat.metalness = b.gradient ? 0.18 : 0.0;
  backdropMat.emissiveMap = null;
  backdropMat.emissive.set(b.sheen > 0 ? '#fff1e6' : '#000000');
  backdropMat.emissiveIntensity = b.sheen * 1.6;
  backdropMat.needsUpdate = true;
  select.value = b.id;
  swatchWrap.querySelectorAll('.sim-swatch').forEach((el) => {
    const on = el.dataset.id === b.id;
    el.setAttribute('aria-pressed', on ? 'true' : 'false');
    el.classList.toggle('is-active', on);
  });
  if (announce && live) live.textContent = 'Backdrop: ' + b.label;
  requestRender();
}

// zoom buttons
document.querySelectorAll('[data-zoom]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const dir = new THREE.Vector3().subVectors(camera.position, controls.target);
    const f = btn.dataset.zoom === 'in' ? 0.8 : 1.25;
    const len = Math.min(Math.max(dir.length() * f, controls.minDistance), controls.maxDistance);
    dir.setLength(len);
    camera.position.copy(controls.target).add(dir);
    controls.update();
    requestRender();
  });
});

// view buttons
document.querySelectorAll('[data-view]').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('[data-view]').forEach((b) => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
    setView(btn.dataset.view);
  });
});

resize();
setBackdrop(params.get('backdrop') || BACKDROPS[0].id, false);
setView(params.get('view') || 'full');

// show canvas, hide poster once first frame is drawn
requestAnimationFrame(() => {
  faceSizeLabels();
  renderer.render(scene, camera);
  stage.classList.add('is-ready');
  window.__simReady = true;
});

// ---------- layout registry (used by edit mode, which only loads with ?edit=1) ----------
const LAYOUT_KEY = 'gh3d-layout-v2'; // v2: booth/light/table turned to face the backdrop
const sloganEl = document.getElementById('sim-slogan');
const layoutItems = [
  { id: 'booth', label: 'Salsa 1 booth', obj: booth, turn: true },
  { id: 'table', label: 'Table + DNP printer', obj: tableGroup, turn: true },
  { id: 'stanchion1', label: 'Stanchion 1', obj: stanchions[0], turn: false },
  { id: 'stanchion2', label: 'Stanchion 2', obj: stanchions[1], turn: false },
  { id: 'stanchion3', label: 'Stanchion 3', obj: stanchions[2], turn: false },
  { id: 'stanchion4', label: 'Stanchion 4', obj: stanchions[3], turn: false },
  { id: 'carpet', label: 'Red carpet', obj: carpetGroup, turn: true },
  { id: 'backdrop', label: 'Backdrop', obj: backdrop, turn: true },
  { id: 'light', label: 'YN360 III light', obj: fl, turn: true },
  { id: 'figure', label: 'Scale figure (5\'9")', obj: figure, turn: true },
];
layoutItems.forEach((it) => it.obj.traverse((o) => { o.userData.layoutId = it.id; }));
function sloganState() {
  return { dx: parseFloat(sloganEl.dataset.dx || '0'), dy: parseFloat(sloganEl.dataset.dy || '0') };
}
function setSlogan(dx, dy) {
  sloganEl.dataset.dx = dx; sloganEl.dataset.dy = dy;
  sloganEl.style.transform = (dx || dy) ? 'translate(' + dx + 'px,' + dy + 'px)' : '';
}
function getLayout() {
  const out = { version: 1, items: {}, slogan: sloganState(), stand: backdrop.userData.standStyle ? backdrop.userData.standStyle() : 'pb', booth: booth.userData.boothStyle() };
  layoutItems.forEach((it) => {
    out.items[it.id] = { x: +it.obj.position.x.toFixed(3), z: +it.obj.position.z.toFixed(3), rotY: +it.obj.rotation.y.toFixed(4) };
  });
  return out;
}
function applyLayout(data) {
  if (!data || !data.items) return;
  layoutItems.forEach((it) => {
    const d = data.items[it.id];
    if (!d) return;
    if (typeof d.x === 'number') it.obj.position.x = d.x;
    if (typeof d.z === 'number') it.obj.position.z = d.z;
    if (typeof d.rotY === 'number' && it.turn) it.obj.rotation.y = d.rotY;
  });
  if (data.slogan) setSlogan(+data.slogan.dx || 0, +data.slogan.dy || 0);
  if (data.stand) backdrop.userData.setStandStyle(data.stand);
  if (data.booth) booth.userData.setBoothStyle(data.booth);
  updateRopes();
  requestRender();
}
const DEFAULT_LAYOUT = getLayout();
try {
  const saved = JSON.parse(localStorage.getItem(LAYOUT_KEY) || 'null');
  if (saved) applyLayout(saved);
} catch (e) { /* ignore bad saved data */ }

window.__sim = {
  setView, setBackdrop, renderer, controls, camera, BACKDROPS, scene, stage, canvas,
  layoutItems, getLayout, applyLayout, updateRopes, requestRender, sloganEl, setSlogan, sloganState,
  DEFAULT_LAYOUT, LAYOUT_KEY, THREE,
  setStandStyle: (v) => backdrop.userData.setStandStyle(v),
  getStandStyle: () => backdrop.userData.standStyle(),
  setBoothStyle: (v) => booth.userData.setBoothStyle(v),
  getBoothStyle: () => booth.userData.boothStyle(),
};
backdrop.userData.standStyle = () => backdrop.getObjectByName('stand-slim').visible ? 'slim' : 'pb';

// ---------- "Show sizes" overlay (public On/Off, default Off) ----------
// Brand-gold measurement lines + canvas-texture label planes (billboarded to the camera).
// Rebuilt only when switched on or when the layout changes; drawn in the normal on-demand render.
const sizesGroup = new THREE.Group();
sizesGroup.visible = false;
scene.add(sizesGroup);
const SIZE_CLEARANCE = 0.3048; // 1 ft clearance added on every side of the outermost objects
const sizeLineMat = new THREE.MeshBasicMaterial({ color: GOLD, depthTest: false, transparent: true, opacity: 0.95 });
const sizeLabels = [];
function ftIn(m) {
  let inches = Math.round(m / 0.0254);
  const ft = Math.floor(inches / 12); inches -= ft * 12;
  return inches ? ft + ' ft ' + inches + ' in' : ft + ' ft';
}
function sizeBar(a, b, t = 0.014) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const m = new THREE.Mesh(new THREE.BoxGeometry(t, t, len), sizeLineMat);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir.normalize());
  m.renderOrder = 20;
  sizesGroup.add(m);
  return m;
}
function sizeTicks(p, axis, len = 0.12) {
  const d = axis.clone().multiplyScalar(len / 2);
  sizeBar(p.clone().sub(d), p.clone().add(d), 0.012);
}
function sizeLabel(text, pos, h = 0.30) {
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d');
  const fs = 64;
  ctx.font = '700 ' + fs + 'px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  const w = Math.ceil(ctx.measureText(text).width) + 48;
  c.width = w; c.height = fs + 36;
  const g = c.getContext('2d');
  g.font = '700 ' + fs + 'px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  g.fillStyle = 'rgba(22,23,28,0.88)';
  g.beginPath(); g.roundRect ? g.roundRect(2, 2, w - 4, c.height - 4, 18) : g.rect(2, 2, w - 4, c.height - 4); g.fill();
  g.lineWidth = 4; g.strokeStyle = GOLD; g.stroke();
  g.fillStyle = '#f4bf68'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, w / 2, c.height / 2 + 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(h * w / c.height, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false }));
  m.position.copy(pos);
  m.renderOrder = 30;
  sizesGroup.add(m);
  sizeLabels.push(m);
  return m;
}
function clearSizes() {
  sizeLabels.length = 0;
  while (sizesGroup.children.length) {
    const o = sizesGroup.children.pop();
    if (o.geometry) o.geometry.dispose();
    if (o.material && o.material.map) o.material.map.dispose();
    if (o.material && o.material !== sizeLineMat) o.material.dispose();
  }
}
// world-space axis-aligned bounds of an object's visible meshes (contact shadows skipped)
function worldBounds(obj, box) {
  obj.updateWorldMatrix(true, true);
  const v = new THREE.Vector3();
  obj.traverse((o) => {
    if (!o.isMesh || o.userData.shadow) return;
    let vis = o.visible; for (let p = o.parent; p && vis; p = p.parent) vis = p.visible;
    if (!vis) return;
    const pos = o.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
      box.min.min(v); box.max.max(v);
    }
  });
  return box;
}
const emptyBox = () => ({ min: new THREE.Vector3(Infinity, Infinity, Infinity), max: new THREE.Vector3(-Infinity, -Infinity, -Infinity) });
function buildSizes() {
  clearSizes();
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  // backdrop: 8 ft wide x 8 ft tall, measured on the guest-facing (+z) side
  const bb = worldBounds(backdropPanel, emptyBox()); // the 8 x 8 ft fabric panel (stand feet excluded)
  const bz = bb.max.z + 0.06;
  const topY = bb.max.y + 0.22;
  sizeBar(V(bb.min.x, topY, bz), V(bb.max.x, topY, bz));
  sizeTicks(V(bb.min.x, topY, bz), V(0, 1, 0)); sizeTicks(V(bb.max.x, topY, bz), V(0, 1, 0));
  sizeLabel('Backdrop ' + ftIn(bb.max.x - bb.min.x) + ' wide', V((bb.min.x + bb.max.x) / 2, topY + 0.24, bz), 0.26);
  const hx = bb.min.x - 0.22;
  sizeBar(V(hx, bb.min.y, bz), V(hx, bb.max.y, bz));
  sizeTicks(V(hx, bb.min.y, bz), V(1, 0, 0)); sizeTicks(V(hx, bb.max.y, bz), V(1, 0, 0));
  sizeLabel(ftIn(bb.max.y - bb.min.y) + ' tall', V(hx - 0.55, (bb.min.y + bb.max.y) / 2, bz), 0.24);
  // booth height
  const kb = worldBounds(booth, emptyBox());
  const kx = kb.max.x + 0.18, kz = (kb.min.z + kb.max.z) / 2;
  sizeBar(V(kx, 0, kz), V(kx, kb.max.y, kz));
  sizeTicks(V(kx, 0, kz), V(1, 0, 0)); sizeTicks(V(kx, kb.max.y, kz), V(1, 0, 0));
  sizeLabel('Booth ' + ftIn(kb.max.y) + ' tall', V(kx + 0.62, kb.max.y * 0.55, kz), 0.24);
  // floor space: outermost objects (the scale figure is a reference, not equipment) + 1 ft clearance each side
  const fb = emptyBox();
  [backdrop, booth, tableGroup, fl, carpetGroup, ...stanchions].forEach((o) => { if (o.visible) worldBounds(o, fb); });
  const c = SIZE_CLEARANCE;
  const x0 = fb.min.x - c, x1 = fb.max.x + c, z0 = fb.min.z - c, z1 = fb.max.z + c;
  const y = 0.012, dash = 0.22, gap = 0.13;
  const dashed = (a, b) => {
    const len = a.distanceTo(b), d = b.clone().sub(a).normalize();
    for (let s = 0; s < len; s += dash + gap) sizeBar(a.clone().addScaledVector(d, s), a.clone().addScaledVector(d, Math.min(len, s + dash)), 0.018);
  };
  dashed(V(x0, y, z0), V(x1, y, z0)); dashed(V(x1, y, z0), V(x1, y, z1));
  dashed(V(x1, y, z1), V(x0, y, z1)); dashed(V(x0, y, z1), V(x0, y, z0));
  // dimension lines with end ticks just outside two edges
  sizeBar(V(x0, y, z1 + 0.18), V(x1, y, z1 + 0.18)); sizeTicks(V(x0, y, z1 + 0.18), V(0, 0, 1)); sizeTicks(V(x1, y, z1 + 0.18), V(0, 0, 1));
  sizeBar(V(x1 + 0.18, y, z0), V(x1 + 0.18, y, z1)); sizeTicks(V(x1 + 0.18, y, z0), V(1, 0, 0)); sizeTicks(V(x1 + 0.18, y, z1), V(1, 0, 0));
  sizeLabel('Floor space ' + ftIn(x1 - x0) + ' \u00d7 ' + ftIn(z1 - z0), V(x0 + 1.9, 0.75, z1 - 1.3), 0.24); // on the near (camera) side so it stays in frame on phones
  window.__simSizes = { floor: [ftIn(x1 - x0), ftIn(z1 - z0)], bounds: [fb.min.toArray(), fb.max.toArray()], rect: [x0, x1, z0, z1], booth: ftIn(kb.max.y), backdrop: [ftIn(bb.max.x - bb.min.x), ftIn(bb.max.y - bb.min.y)] };
}
sizesReady = true;
function faceSizeLabels() {
  if (!sizesGroup.visible) return;
  sizeLabels.forEach((m) => m.quaternion.copy(camera.quaternion));
}

// edit mode: load the editing tools only when the URL has ?edit=1
if (params.get('edit') === '1') {
  import('/3d-simulation/edit.js?v=3').then((m) => m.initEdit(window.__sim)).catch((e) => console.error('edit mode failed', e));
}

// ---------- red carpet on/off (public control, visibility only, one render) ----------
{
  const btns = Array.from(document.querySelectorAll('#carpet-swatches [data-carpet]'));
  const setCarpet = (on) => {
    carpetGroup.visible = on;
    btns.forEach((b) => {
      const active = (b.dataset.carpet === 'on') === on;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-pressed', String(active));
    });
    requestRender();
  };
  btns.forEach((b) => b.addEventListener('click', () => setCarpet(b.dataset.carpet === 'on')));
  window.__sim.setCarpet = setCarpet;

// ---------- show sizes on/off (public control, default Off) ----------
{
  const btns = Array.from(document.querySelectorAll('#sizes-swatches [data-sizes]'));
  const setSizes = (on) => {
    if (on) buildSizes();
    sizesGroup.visible = on;
    if (on && (camera.aspect || 1) < 1) { // portrait phones: Full setup, pulled back so every label fits
      setView('full');
      const t = controls.target, d = camera.position.clone().sub(t);
      camera.position.copy(t).add(d.multiplyScalar(1.4));
      controls.update();
    }
    btns.forEach((b) => {
      const active = (b.dataset.sizes === 'on') === on;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-pressed', String(active));
    });
    requestRender();
  };
  btns.forEach((b) => b.addEventListener('click', () => setSizes(b.dataset.sizes === 'on')));
  window.__sim.setSizes = setSizes;
  window.__sim.sizesGroup = sizesGroup;
  window.__sim.buildSizes = buildSizes;
}
}
