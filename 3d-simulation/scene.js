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
  stanchionGold: new THREE.MeshStandardMaterial({ color: GOLD, roughness: 0.25, metalness: 0.9 }), // polished brand gold VIP posts (bases and poles)
  stanchionTopBlack: new THREE.MeshStandardMaterial({ color: '#232429', roughness: 0.34, metalness: 0.78, emissive: '#0b0c0f', emissiveIntensity: 0.35 }), // satin black round ball finial on top of each VIP post (Lester, Dec 22); slight sheen + soft lift so it reads against the dark background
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
  fabricTex.wrapS = fabricTex.wrapT = 1000 /* RepeatWrapping */;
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
  sparkleTex.wrapS = sparkleTex.wrapT = 1000 /* RepeatWrapping */;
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
  backdrop.position.set(0.45, 0, -1.30); // layout v3 (Booth Blvd arrangement): centred on the booth axis, 2.35 m behind the booth
  scene.add(backdrop);
  const bdShadow = contactShadow(3.0, 1.0, -0.75, -1.25, 0.35);
  bdShadow.position.set(0, 0.004, 0.10);
  backdrop.add(bdShadow);
}

// ---------- black skirted prop table with DNP DS620A printer ----------
const tableGroup = new THREE.Group();
const TABLE = { x: -1.25, z: -0.15, w: 1.2, d: 0.6, h: 0.76 }; // layout v3: where Booth Blvd's prop table stands, inside the left rope; turned so its print faces the backdrop (was beside the booth at x 0.37, z 1.15)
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
    // Lester (Dec 11): the printed panel faces the visitors / start-camera side (+z world), not the backdrop.
    // The table is turned 180 deg (rotation.y = PI), so that side is the table's local -z side.
    panel.rotation.order = 'YXZ';
    panel.rotation.y = Math.PI;   // turn the panel round so its printed face points out of the local -z side (text not mirrored)
    panel.rotation.x = ang;       // follow the taper of the local -z side (top leans outward)
    panel.position.set(0, (y0 + y1) / 2, -(hd - taper / 2 + 0.012));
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
    tx.wrapS = tx.wrapT = 1000 /* RepeatWrapping */; tx.repeat.set(3, 2);
    return tx;
  };
  const satinMat = new THREE.MeshStandardMaterial({ color: '#121215', map: clothTex(0.06, 11), roughness: 0.32, metalness: 0.15, side: THREE.DoubleSide });
  const hatBandGold = new THREE.MeshStandardMaterial({ color: GOLD, roughness: 0.35, metalness: 0.6 });
  const V2 = (r, y) => new THREE.Vector2(r, y);
  // black satin top hat: tall cylindrical crown, slightly curled brim, gold band
  var tophat = new THREE.Group();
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
const PRINT = {};
function STRIP_LEN_LOCAL() { return 0.1524; }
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

  // 2x6 photo strip coming out of the exit onto the catcher tray. Hidden until the booth screen is tapped
  // (Push to Start sequence); the designed strip texture is applied by the interactive code below.
  const strip = new THREE.Mesh(new THREE.BoxGeometry(0.0508, 0.0008, 0.1524), M.paper);
  strip.position.set(0.006, slotY - 0.0035, fz + 0.07);
  strip.rotation.x = 0.28; // drooping slightly as it slides out of the slot
  strip.visible = false;
  strip.name = 'print-strip';
  printer.add(strip);
  PRINT.strip = strip; PRINT.printer = printer; PRINT.slotY = slotY; PRINT.fz = fz;

  // Small output catch tray (Lester, Dec 22): compact dark-charcoal tray hooked onto the front face just below the
  // print slot, sitting over the top of the black paper door. Angled floor, low side rails and a front lip so the
  // 2x6 strip drops in and rests there, leaning slightly, instead of hanging in the air.
  const trayMat = new THREE.MeshStandardMaterial({ color: '#3b3e46', roughness: 0.38, metalness: 0.3 });
  const trayIn = new THREE.MeshStandardMaterial({ color: '#34373f', roughness: 0.55, metalness: 0.2 });
  const tray = new THREE.Group(); tray.name = 'print-tray';
  const TRAY = { w: 0.124, len: 0.132, backY: 0.110, tilt: 0.62 };  // tilt ~35 deg so the resting strip faces the viewer  // tilt: floor slopes down toward the front lip (~17 deg)
  {
    const tw = TRAY.w, tl = TRAY.len, th = 0.003;
    const floor = new THREE.Mesh(new THREE.BoxGeometry(tw, th, tl), trayIn);
    floor.position.set(0, 0, tl / 2);
    tray.add(floor);
    for (const sx of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.022, tl), trayMat);
      rail.position.set(sx * (tw / 2 - 0.002), 0.011, tl / 2);
      tray.add(rail);
    }
    const lip = new THREE.Mesh(new THREE.BoxGeometry(tw, 0.024, 0.004), trayMat);
    lip.position.set(0, 0.012, tl - 0.002);
    tray.add(lip);
    // short mounting tab up to the slot lip
    const tab = new THREE.Mesh(new THREE.BoxGeometry(tw * 0.8, 0.014, 0.004), trayMat);
    tab.position.set(0, 0.004, 0.001);
    tray.add(tab);
    tray.rotation.x = TRAY.tilt;
    tray.position.set(0.006, TRAY.backY, fz + 0.0025);
    printer.add(tray);
    // resting pose of the strip in the tray (printer-local): lying on the tray floor, leaning with it, front end against the lip
    const restZ = tl - 0.004 - STRIP_LEN_LOCAL() / 2;          // along the tray floor from its back edge
    const c = Math.cos(TRAY.tilt), sn = Math.sin(TRAY.tilt);
    PRINT.rest = {
      pos: new THREE.Vector3(0.006, TRAY.backY - restZ * sn + 0.0022 * c, fz + 0.0025 + restZ * c + 0.0022 * sn),
      rot: TRAY.tilt,
    };
    PRINT.tray = tray;
  }

  printer.position.set(0.26, TABLE.h, -0.02);
  printer.rotation.y = Math.PI; // turn the printer so its front (paper door + print slot) faces the visitors, same way as the Grab a Prop panel (was facing the backdrop)
  tableGroup.add(printer);
}


// ---------- booth screen: branded welcome screen with "PUSH TO START" (canvas texture, static = render-on-demand friendly) ----------
const ctaSeal = new Image();
const ctaTextures = [];
const SERIF = 'Cinzel, Georgia, "Times New Roman", serif';
const SANS = '"Liberation Sans", Arial, sans-serif';
function rr(g, x, y, w, h, r) { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); }
function spaced(g, text, cx, y, sp) { // letter-spaced centred text
  const ws = [...text].map((ch) => g.measureText(ch).width);
  const total = ws.reduce((a, b) => a + b, 0) + sp * (text.length - 1);
  let x = cx - total / 2; const old = g.textAlign; g.textAlign = 'left';
  [...text].forEach((ch, i) => { g.fillText(ch, x, y); x += ws[i] + sp; });
  g.textAlign = old;
}
function drawCTA(c, portrait) {
  const g = c.getContext('2d');
  const W = c.width, H = c.height, cx = W / 2;
  const u = W / 1024; // scale unit
  // charcoal background with soft warm glow behind the button area
  g.fillStyle = '#16171c'; g.fillRect(0, 0, W, H);
  const gy = portrait ? H * 0.60 : H * 0.64;
  const rg = g.createRadialGradient(cx, gy, 20 * u, cx, gy, W * 0.62);
  rg.addColorStop(0, 'rgba(232,163,61,0.22)'); rg.addColorStop(0.55, 'rgba(232,163,61,0.06)'); rg.addColorStop(1, 'rgba(232,163,61,0)');
  g.fillStyle = rg; g.fillRect(0, 0, W, H);
  // subtle sunburst behind the button
  g.save(); g.translate(cx, gy);
  g.fillStyle = 'rgba(232,163,61,0.055)';
  const rays = 24, R = W * 0.9;
  for (let i = 0; i < rays; i++) {
    const a0 = (i / rays) * Math.PI * 2, a1 = a0 + Math.PI / rays;
    g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, R, a0, a1); g.closePath(); g.fill();
  }
  g.restore();
  // vignette
  const vg = g.createRadialGradient(cx, H / 2, Math.min(W, H) * 0.35, cx, H / 2, Math.max(W, H) * 0.75);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.55)');
  g.fillStyle = vg; g.fillRect(0, 0, W, H);
  // thin double gold frame
  g.strokeStyle = 'rgba(232,163,61,0.85)'; g.lineWidth = 5 * u; g.strokeRect(26 * u, 26 * u, W - 52 * u, H - 52 * u);
  g.strokeStyle = 'rgba(232,163,61,0.35)'; g.lineWidth = 2 * u; g.strokeRect(42 * u, 42 * u, W - 84 * u, H - 84 * u);
  g.textAlign = 'center'; g.textBaseline = 'middle';

  // ---- top: GH seal + wordmark ----
  const sealS = (portrait ? 190 : 150) * u;
  const sealY = (portrait ? 150 : 100) * u;
  if (ctaSeal.complete && ctaSeal.naturalWidth) g.drawImage(ctaSeal, cx - sealS / 2, sealY - sealS / 2, sealS, sealS);
  const wmY = sealY + sealS / 2 + (portrait ? 78 : 56) * u;
  g.font = '700 ' + Math.round((portrait ? 74 : 58) * u) + 'px ' + SERIF;
  // "Golden Hour" with Hour in gold, "Booth NY" after, matching the site header wordmark
  const parts = [['Golden ', '#f1ead9'], ['Hour', '#e8a33d'], [' Booth NY', '#f1ead9']];
  const tot = parts.reduce((a, [t]) => a + g.measureText(t).width, 0);
  let x = cx - tot / 2; g.textAlign = 'left';
  parts.forEach(([t, col]) => { g.fillStyle = col; g.fillText(t, x, wmY); x += g.measureText(t).width; });
  g.textAlign = 'center';
  // divider with a small diamond
  const dvY = wmY + (portrait ? 70 : 50) * u, dvW = W * 0.30;
  g.strokeStyle = 'rgba(232,163,61,0.7)'; g.lineWidth = 2.5 * u;
  g.beginPath(); g.moveTo(cx - dvW, dvY); g.lineTo(cx - 18 * u, dvY); g.moveTo(cx + 18 * u, dvY); g.lineTo(cx + dvW, dvY); g.stroke();
  g.fillStyle = '#e8a33d'; g.save(); g.translate(cx, dvY); g.rotate(Math.PI / 4); g.fillRect(-7 * u, -7 * u, 14 * u, 14 * u); g.restore();
  if (portrait) {
    g.fillStyle = '#f4bf68'; g.font = '600 ' + Math.round(40 * u) + 'px ' + SERIF;
    spaced(g, 'WELCOME', cx, dvY + 80 * u, 12 * u);
  }

  // ---- hero: glowing ring + gold pill "PUSH TO START" ----
  const btnW = (portrait ? 760 : 760) * u, btnH = (portrait ? 190 : 160) * u;
  const btnY = portrait ? H * 0.665 : H * 0.665;
  // soft glow rings behind the pill
  for (const [grow, alpha, lw] of [[70, 0.10, 10], [40, 0.20, 8], [16, 0.40, 5]]) {
    g.strokeStyle = 'rgba(232,163,61,' + alpha + ')'; g.lineWidth = lw * u;
    rr(g, cx - btnW / 2 - grow * u, btnY - btnH / 2 - grow * u, btnW + 2 * grow * u, btnH + 2 * grow * u, (btnH + 2 * grow * u) / 2); g.stroke();
  }
  const grad = g.createLinearGradient(0, btnY - btnH / 2, 0, btnY + btnH / 2);
  grad.addColorStop(0, '#f4bf68'); grad.addColorStop(0.5, '#e8a33d'); grad.addColorStop(1, '#c9852a');
  g.fillStyle = grad;
  rr(g, cx - btnW / 2, btnY - btnH / 2, btnW, btnH, btnH / 2); g.fill();
  g.strokeStyle = 'rgba(255,236,200,0.8)'; g.lineWidth = 4 * u; rr(g, cx - btnW / 2 + 8 * u, btnY - btnH / 2 + 8 * u, btnW - 16 * u, btnH - 16 * u, (btnH - 16 * u) / 2); g.stroke();
  // hand / tap icon: left of the text on landscape; above the pill on portrait (keeps the portrait text large and clear)
  const ix = portrait ? cx : cx - btnW / 2 + btnH * 0.62;
  const iy = portrait ? btnY - btnH / 2 - 92 * u : btnY;
  const is = (portrait ? 0.8 : 1) * btnH / 190;
  const iconCol = portrait ? '#e8a33d' : '#1a1200';
  g.strokeStyle = iconCol; g.fillStyle = iconCol; g.lineWidth = 9 * is; g.lineCap = 'round'; g.lineJoin = 'round';
  g.beginPath(); g.arc(ix, iy - 52 * is, 26 * is, Math.PI * 1.15, Math.PI * 1.85); g.stroke(); // tap arc
  rr(g, ix - 13 * is, iy - 50 * is, 26 * is, 86 * is, 13 * is); g.fill();                   // finger
  g.beginPath(); g.moveTo(ix - 40 * is, iy + 10 * is); g.lineTo(ix - 40 * is, iy + 44 * is);
  g.quadraticCurveTo(ix - 40 * is, iy + 78 * is, ix, iy + 78 * is); g.lineTo(ix + 18 * is, iy + 78 * is);
  g.quadraticCurveTo(ix + 44 * is, iy + 78 * is, ix + 44 * is, iy + 40 * is); g.lineTo(ix + 44 * is, iy + 18 * is);
  g.quadraticCurveTo(ix + 44 * is, iy + 4 * is, ix + 26 * is, iy + 6 * is); g.lineTo(ix + 13 * is, iy + 10 * is);
  g.stroke();                                                                              // palm outline
  // button text
  g.fillStyle = '#1a1200';
  g.font = '700 ' + Math.round((portrait ? 80 : 66) * u) + 'px ' + SERIF;
  spaced(g, 'PUSH TO START', portrait ? cx : cx + btnH * 0.42, btnY + 4 * u, (portrait ? 5 : 5) * u);

  // ---- bottom line: only what the business offers (instant prints) ----
  g.fillStyle = '#e8a33d';
  g.font = '600 ' + Math.round((portrait ? 40 : 36) * u) + 'px ' + SANS;
  spaced(g, 'PHOTOS  &  PRINTS', cx, H - (portrait ? 120 : 92) * u, 8 * u);
}
function screenCTATexture(portrait) {
  const c = document.createElement('canvas');
  c.width = portrait ? 1024 : 1360; c.height = portrait ? 1360 : 1024;
  drawCTA(c, portrait);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  ctaTextures.push({ tex, c, portrait });
  return tex;
}
ctaSeal.onload = () => { ctaTextures.forEach(({ tex, c, portrait }) => { drawCTA(c, portrait); tex.needsUpdate = true; }); if (window.__sim) { if (window.__sim.repaintScreen) window.__sim.repaintScreen(); window.__sim.requestRender(); } };
ctaSeal.src = '/3d-simulation/logo-seal-icon.webp?v=1'; // lossless WebP copy of /assets/logo-seal-icon.png (12 KB instead of 19 KB)
const ctaMatPortrait = new THREE.MeshBasicMaterial({ map: screenCTATexture(true), toneMapped: false });
const ctaMatLandscape = new THREE.MeshBasicMaterial({ map: screenCTATexture(false), toneMapped: false });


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
  // Official Salsa 1 spec (PBS launch specs, via slrlounge.com 2019): pole width 5.5 in, total height 64 in.
  // Pole depth is not published: estimated ~2.85 in from the base-plate mounting plate proportions
  // (the raised plate around the cable hole is ~1.93x longer than wide), see salsa-ref/notes.md.
  const POLE_W = 5.5 * IN;          // 0.1397 m (was 8 in)
  const POLE_D = 2.85 * IN;         // 0.0724 m (was 8 in), estimate
  const POLE_R = 0.008;             // slightly softened vertical edges (photo: small corner radius)
  const BASE_T = 0.0127;            // cold-rolled steel plate, ~0.5 in (sturdy, per official base plate photo)
  const FOOT_H = 0.0095;            // small rubber feet lift the plate ~3/8 in
  const headBottom = TOTAL_H - HEAD_H;

  const aluminum = new THREE.MeshStandardMaterial({ color: '#e9e9e6', roughness: 0.42, metalness: 0.12 });   // satin white powder coat
  const steelPlate = new THREE.MeshStandardMaterial({ color: '#e6e6e3', roughness: 0.45, metalness: 0.15 });  // white powder-coated base plate
  const plasticShell = new THREE.MeshStandardMaterial({ color: '#f1f1ee', roughness: 0.32, metalness: 0.0 }); // glossy white plastic shell
  const fascia = new THREE.MeshStandardMaterial({ color: '#16171a', roughness: 0.55, metalness: 0.0 });        // charcoal-black faceplate frame (official Salsa 1 fascia)
  const bezel = new THREE.MeshStandardMaterial({ color: '#050507', roughness: 0.3, metalness: 0.1 });
  const knobMat = new THREE.MeshStandardMaterial({ color: '#c9cacd', roughness: 0.45, metalness: 0.2 });      // light grey joint band / knobs, readable on white
  const lensGlass = new THREE.MeshStandardMaterial({ color: '#0b1220', roughness: 0.05, metalness: 0.3 });
  const ringDiffuser = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#fff8ec', emissiveIntensity: 1.4, roughness: 0.35 });
  const ledSide = new THREE.MeshStandardMaterial({ color: '#e8a33d', emissive: '#e8a33d', emissiveIntensity: 0.8, roughness: 0.4 });

  // 1) cold-rolled steel base plate: rounded ends, longer half toward the guests (front)
  // Base plate: pill / stadium outline (official photo). Size not published: estimated from the official
  // top-view photo, scaled by the mounting plate (assumed ~= pole width 5.5 in): ~14.2 in wide x ~23.2 in long.
  // The pole sits off-centre: the longer half faces the guests (PBS assembly instructions).
  const BASE_W = 14.2 * IN, BASE_L = 23.2 * IN;
  const BASE_OFF = 0.141 * BASE_L;   // pole is ~14% of the plate length away from the plate centre (photo)
  const base = new THREE.Mesh(roundedBox(BASE_W, BASE_L, BASE_T, BASE_W / 2, 0.0025, 10), steelPlate); // slight edge bevel
  base.rotation.x = -Math.PI / 2;
  base.position.set(0, FOOT_H + BASE_T / 2, -BASE_OFF);
  booth.add(base);
  // small rubber feet under the plate
  const rubber = new THREE.MeshStandardMaterial({ color: '#0a0a0b', roughness: 0.95 });
  for (const [fx, fz] of [[-0.10, -BASE_OFF - 0.17], [0.10, -BASE_OFF - 0.17], [-0.10, -BASE_OFF + 0.17], [0.10, -BASE_OFF + 0.17]]) {
    const f = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, FOOT_H, 10), rubber);
    f.position.set(fx, FOOT_H / 2, fz);
    booth.add(f);
  }

  // 2) two aluminum pole sections with a joint band and the fastening knobs
  const poleBottom = FOOT_H + BASE_T;
  const poleTop = headBottom - 0.035;           // leave room for the neck/tilt bracket
  const jointY = poleBottom + (poleTop - poleBottom) / 2;
  for (const [y0, y1] of [[poleBottom, jointY], [jointY, poleTop]]) {
    const seg = new THREE.Mesh(roundedBox(POLE_W, y1 - y0, POLE_D, POLE_R, 0.002, 3), aluminum);
    seg.position.set(0, (y0 + y1) / 2, 0);
    booth.add(seg);
  }
  const joint = new THREE.Mesh(roundedBox(POLE_W + 0.004, 0.012, POLE_D + 0.004, POLE_R, 0.002, 3), knobMat);
  joint.position.set(0, jointY, 0);
  booth.add(joint);
  // (side knob discs removed: Lester says the real Salsa 1 sides are clean)

  // ---- Classic booth head (v4, flatter white) kept as a variant ----
  let classicNeck;
  // 3) neck + tilt bracket under the head
  const neck = new THREE.Mesh(roundedBox(POLE_W * 0.8, 0.04, POLE_D * 0.9, POLE_R, 0.002, 3), aluminum);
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
  // CTA screen content (landscape iPad), just in front of the screen face
  const ctaClassic = new THREE.Mesh(new THREE.PlaneGeometry(0.262 - 0.006, 0.197 - 0.006), ctaMatLandscape);
  ctaClassic.position.set(0, scrY, HEAD_D / 2 + 0.005 + 0.0015 + 0.0006);
  classicHead.add(ctaClassic);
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


  // ---- New pill-shaped booth head (default) ----
  const newNeckParts = [];
  // 3) small dark tilt bracket / neck between the pole and the head (as in the official photo)
  const neckDark = new THREE.MeshStandardMaterial({ color: '#2a2b30', roughness: 0.45, metalness: 0.3 });
  {
    const neck = new THREE.Mesh(roundedBox(POLE_W * 0.62, 0.05, POLE_D * 0.95, 0.012, 0.003, 3), neckDark);
    neck.position.set(0, poleTop + 0.02, -0.03);
    booth.add(neck); newNeckParts.push(neck);
    const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, POLE_W * 0.7, 12), neckDark);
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
  const greyRim = new THREE.MeshStandardMaterial({ color: '#3a3c42', roughness: 0.4, metalness: 0.25 });   // dark rim with a subtle edge highlight
  const bezelGlow = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: 0.85, roughness: 0.35 });
  const faceDark = new THREE.MeshStandardMaterial({ color: '#141518', roughness: 0.6, metalness: 0.0 });   // charcoal-black pill fascia (official Salsa 1 fascia)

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
    // CTA screen content (portrait iPad), just in front of the screen face
    const ctaNew = new THREE.Mesh(new THREE.PlaneGeometry(ipW - 0.005, ipH - 0.005), ctaMatPortrait);
    ctaNew.position.set(0, ipY, FACE_Z + 0.003 + 0.001 + 0.0006);
    newHead.add(ctaNew);
    SALSA.ctaNew = ctaNew;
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
  Object.assign(SALSA, { classicHead, newHead, head, ring, ringDiffuser, bezelGlow, ctaClassic, base, ledSide });

  booth.position.set(0.45, 0, 1.05); // layout v3: booth at (0.45, 1.05), screen toward the backdrop (was 1.35, 1.15)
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
const LIGHT = { x: 1.10, z: 0.90 }; // layout v3: tripod light 0.65 m to the right of the booth axis and 0.15 m in front of it, facing the guests (was just left of the booth)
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
  const aimAt = new THREE.Vector3(0.45, 1.0, -0.125); // guest area between the Salsa 1 and the backdrop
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
// layout v3 (Booth Blvd arrangement): 4 posts in two parallel rope lines, 3.5 m apart, running from the backdrop toward the booth
// (x -1.95 and x 1.55, z -0.85 to 0.8). The booth, backdrop, table and light sit inside / around that corridor; the red carpet runs along it.
// Each post is its own group so it can be moved individually; the ropes are rebuilt to follow.
const POSTS = [
  { x: -1.95, z:  0.80 }, // 0 left rope, booth end
  { x: -1.95, z: -0.85 }, // 1 left rope, backdrop end (rope to post 0, 1.65 m)
  { x:  1.55, z: -0.85 }, // 2 right rope, backdrop end
  { x:  1.55, z:  0.80 }, // 3 right rope, booth end (rope to post 2, 1.65 m)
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
    const top = new THREE.Mesh(topGeo, M.stanchionTopBlack); top.position.y = 0.935; g.add(top); // ball top ~0.98 m (38.6 in)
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
  const start = new THREE.Vector3(-0.25, 0, 2.90);  // layout v3: aisle along the corridor, left of the booth, front edge of floor
  const end = new THREE.Vector3(-0.25, 0, -0.70);   // into the guest area in front of the backdrop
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
  figure.position.set(0.45, 0, -0.125); // guest spot, on the booth axis midway between the backdrop (-1.30) and the booth (1.05)
  figure.rotation.y = 0;              // faces the booth (+z)
  const fsh = contactShadow(0.7, 0.6, 0, 0, 0.35); fsh.position.set(0, 0.004, 0); figure.add(fsh);
  scene.add(figure);
}

// ---------- controls & render-on-demand ----------
const controls = new THREE.OrbitControls(camera, canvas);
controls.enableDamping = !reduceMotion;
controls.dampingFactor = 0.12;
controls.enablePan = false;
controls.minDistance = 0.85;  // closest zoom allowed, near enough to inspect the prop table and printer (was 5.6)
controls.maxDistance = 11;    // phones start at distance 9 (portrait pull-back), so leave a little room to zoom out
controls.minPolarAngle = 0.05;
controls.maxPolarAngle = Math.PI / 2 - 0.04;
controls.autoRotate = false;
controls.zoomToCursor = true;   // scroll / pinch zooms toward the spot under the pointer, so visitors can zoom straight into the table & printer

// Phones: let a vertical swipe that starts on the 3D view scroll the page (pan-y) instead of trapping it.
// Sideways drags still rotate, pinch still zooms. OrbitControls sets touch-action:none, so override it here.
if (isPhone || matchMedia('(pointer: coarse)').matches) { canvas.style.touchAction = 'pan-y'; stage.style.touchAction = 'pan-y'; }

const VIEWS = {
  full:   { pos: [-8.0, 5.0, -0.7], target: [0.0, 0.9, 0.1] },   // from the left, on the guest side, so the backdrop face, booth screen and table print all show
  front:  { pos: [-7.2, 1.8, 0.2],  target: [-0.15, 0.9, 0.0] },
  left:   { pos: [-4.4, 3.2, -4.6], target: [-0.15, 1.0, 0.0] },
  right:  { pos: [-4.4, 3.2, 3.5],  target: [-0.15, 1.05, 0.0] },   // same angle as Booth Blvd's full-setup camera (from behind the booth, left)
  top:    { pos: [-0.15, 8.6, 0.35], target: [-0.15, 0, 0.05] },
  booth:  { pos: [-0.45, 1.35, -0.95], target: [0.30, 1.00, 1.05] }, // behind the guests, in front of the backdrop, looking at the booth screen
  printer:{ pos: [-0.55, 1.45, -1.05], target: [-1.30, 0.85, -0.15] }, // the table's printer slot faces the backdrop side
};
// Close-up of the prop table: printer (DNP DS620A), glasses and top hat on top, "Grab a Prop" skirt below.
// Guest side (+z), slightly above, looking a little down at the table top.
VIEWS.table = { pos: [-1.25, 1.75, 2.1], target: [-1.25, 0.62, 0.0] };
const CLOSE_MIN_DISTANCE = 0.85;   // visitors may dolly in close to the table / printer without clipping into them
let currentView = 'full';
let viewAnim = 0;
function cancelViewAnim() { if (viewAnim) { cancelAnimationFrame(viewAnim); viewAnim = 0; } }
controls.addEventListener('start', cancelViewAnim);   // a drag / pinch takes over from any running camera move

function viewPose(name) {
  const aspect0 = camera.aspect || 1;
  const v = (name === 'full' && aspect0 < 1 && VIEWS.fullPortrait) || VIEWS[name] || VIEWS.full;
  const aspect = camera.aspect || 1;
  let k = (aspect < 1 && name !== 'full') ? Math.min(1 / aspect, 1.8) : 1; // the corner start view is already framed for portrait phones
  if (name === 'table' && aspect < 1) k = Math.min(Math.max(1 / aspect, 1) * 0.98, 1.6);   // narrow phone frame: pull back so the whole table fits
  const t = new THREE.Vector3(...v.target);
  const p = new THREE.Vector3(...v.pos);
  p.sub(t).multiplyScalar(k).add(t);
  return { p, t };
}

function setView(name, animate = false) {
  cancelViewAnim();
  if (!VIEWS[name]) name = 'full';
  currentView = name;
  updateBackPill();
  const { p, t } = viewPose(name);
  controls.minDistance = CLOSE_MIN_DISTANCE;
  if (!animate || reduceMotion) {
    camera.position.copy(p);
    controls.target.copy(t);
    controls.update();
    requestRender();
    return;
  }
  // Smooth move: ease the camera position and the orbit target together (straight blend, slightly lifted midpoint)
  const p0 = camera.position.clone(), t0 = controls.target.clone();
  const dur = 950, start = performance.now();
  const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
  const step = () => {
    const x = Math.min(1, (performance.now() - start) / dur), e = ease(x);
    camera.position.lerpVectors(p0, p, e);
    controls.target.lerpVectors(t0, t, e);
    camera.lookAt(controls.target);
    requestRender();
    if (x < 1) { viewAnim = requestAnimationFrame(step); }
    else { viewAnim = 0; camera.position.copy(p); controls.target.copy(t); controls.update(); requestRender(); }
  };
  viewAnim = requestAnimationFrame(step);
}
function updateBackPill() {
  const pill = document.getElementById('sim-back-pill');
  if (pill) pill.hidden = !(currentView === 'table' || currentView === 'booth');
}
function markViewButtons(name) {
  updateBackPill();
  document.querySelectorAll('.sim-view-btn[data-view]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.view === name ? 'true' : 'false'));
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
let dprLowered = false;
controls.addEventListener('end', () => {
  const dt = (performance.now() - fpsStart) / 1000;
  if (dt > 0.3) window.__simFps = Math.round(frames / dt);
  // slow device: lower the render resolution once (phones to 1.25, desktops to 1.5); the look stays the same, just a touch softer
  if (!dprLowered && dt > 1 && window.__simFps < 30) {
    const lowered = Math.min(window.devicePixelRatio || 1, isPhone ? 1.25 : 1.5);
    if (lowered < renderer.getPixelRatio()) { dprLowered = true; renderer.setPixelRatio(lowered); resize(); }
  }
});

function resize() {
  const w = stage.clientWidth, h = stage.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  requestRender();
}
new ResizeObserver(resize).observe(stage);

// adaptive pixel ratio: see the 'end' handler above (checks after each drag instead of once, 8 s after load)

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
    const name = btn.dataset.view;
    const animate = name === 'table' || currentView === 'table' || btn.classList.contains('sim-view-btn');
    markViewButtons(name);
    setView(name, animate);
  });
});

resize();
setBackdrop(params.get('backdrop') || BACKDROPS[0].id, false);
setView(params.get('view') || 'full');

// show canvas, hide poster once first frame is drawn
// Compile the shaders without freezing the page (KHR_parallel_shader_compile where available), then draw the first frame.
const firstFrame = () => requestAnimationFrame(() => {
  faceSizeLabels();
  renderer.render(scene, camera);
  stage.classList.add('is-ready');
  window.__simReady = true;
});
Promise.race([(renderer.compileAsync && renderer.getContext().getExtension('KHR_parallel_shader_compile')) ? renderer.compileAsync(scene, camera) : Promise.resolve(), new Promise((r) => setTimeout(r, 4000))]).catch(() => {}).then(firstFrame); // 4 s safety net

// ---------- layout registry (used by edit mode, which only loads with ?edit=1) ----------
const LAYOUT_KEY = 'gh3d-layout-v3'; // v3: Booth Blvd arrangement (v2 saved layouts are ignored)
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

// =====================================================================================================
// Added round: corner start view is set in VIEWS above; below: functional lights, rainbow LED accents,
// interactive Push to Start (countdown, flash, print), and pick-up inspect of the printed strip.
// =====================================================================================================
const EDIT_MODE = params.get('edit') === '1';
const isCoarse = matchMedia('(pointer: coarse)').matches;

// ---------- corner start view: behind + beside + slightly above the booth, screen facing the visitor ----------
// (VIEWS.full is replaced here so Reset and "Full setup" return to the same corner view)
VIEWS.full = { pos: [-0.2, 2.8, 6.6], target: [-0.2, 1.0, 0.0] }; // desktop / landscape opening view: straight on down the red carpet from the entrance side, slightly above eye level, whole setup in frame
VIEWS.fullPortrait = { pos: [-0.2, 2.8, 8.6], target: [-0.2, 1.0, 0.0] }; // portrait phones: same straight-on opening view, pulled back so the whole setup fits the narrow frame
setView(params.get('view') || 'full');

// ---------- functional lights: booth ring light + YN360 III wand ----------
const hemi = scene.children.find((o) => o.isHemisphereLight);
if (hemi) hemi.intensity = 1.0;           // slightly lower fill so the added lights read clearly
sun.intensity = 1.8;
const boothSpot = new THREE.SpotLight(0xfff1dc, 26, 8, 0.7, 0.7, 1.4);
const boothSpotTarget = new THREE.Object3D();
scene.add(boothSpot, boothSpotTarget);
boothSpot.target = boothSpotTarget;
const wandSpot = new THREE.SpotLight(0xfff3e0, 30, 9, 0.8, 0.75, 1.4);
const wandSpotTarget = new THREE.Object3D();
scene.add(wandSpot, wandSpotTarget);
wandSpot.target = wandSpotTarget;
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3();
function placeLights() {
  // booth light: at the head, shining out of the screen side (local +z of the head) toward the guests / backdrop
  scene.updateMatrixWorld(true);
  const scrMesh = (SALSA.newHead.visible ? SALSA.ctaNew : SALSA.ctaClassic) || SALSA.ctaNew;
  scrMesh.getWorldPosition(_v);
  const fwd = new THREE.Vector3(0, 0, 1).transformDirection(scrMesh.matrixWorld); // out of the screen, toward the guests
  boothSpot.position.copy(_v).addScaledVector(fwd, 0.06);
  boothSpot.position.y += 0.10;                   // ring light sits just above the screen
  boothSpotTarget.position.copy(_v).addScaledVector(fwd, 2.4);
  boothSpotTarget.position.y = 0.75;              // aimed slightly down at the guest spot
  // YN360 wand: from the LED panel, along the wand's LED face normal (bracket local +z)
  const wandPanel = fl.children.find((o) => o.isGroup) || fl;
  wandPanel.updateWorldMatrix(true, false);
  _v.set(0, 0.08, 0.02).applyMatrix4(wandPanel.matrixWorld);
  wandSpot.position.copy(_v);
  _v2.set(0, 0.08, 1).applyMatrix4(wandPanel.matrixWorld);
  wandSpotTarget.position.copy(_v2);
}
const BOOTH_SPOT_BASE = 26;
placeLights();

// ---------- rainbow colour-cycling LED accent strips ----------
const ledUniforms = { uTime: { value: 0 }, uSat: { value: 0.85 }, uChase: { value: 1.0 } };
const ledMat = new THREE.ShaderMaterial({
  uniforms: ledUniforms,
  vertexShader: `attribute float aT; varying float vT;
    void main(){ vT = aT; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `uniform float uTime; uniform float uSat; uniform float uChase; varying float vT;
    vec3 hsv(float h){ vec3 k = mod(vec3(5.0, 3.0, 1.0) + h * 6.0, 6.0); return 1.0 - clamp(min(k, 4.0 - k), 0.0, 1.0); }
    void main(){
      float hue = fract(vT * 1.0 - uTime * 0.08);
      vec3 col = mix(vec3(1.0), hsv(hue), uSat);
      // soft chase: bright band travelling around the strip
      float ph = fract(vT * 3.0 - uTime * 0.35);
      float band = 0.62 + 0.38 * smoothstep(0.0, 0.5, ph) * smoothstep(1.0, 0.5, ph);
      col *= mix(1.0, band, uChase);
      gl_FragColor = vec4(col, 1.0);
      #include <colorspace_fragment>
    }`,
  toneMapped: false,
});
// LED off = brand gold static strip
const ledOffMat = new THREE.MeshBasicMaterial({ color: GOLD, toneMapped: false });
const ledMeshes = [];
function ledRing(outerShapePts, innerShapePts, depth) {
  const shape = new THREE.Shape(outerShapePts);
  shape.holes.push(new THREE.Path(innerShapePts.slice().reverse()));
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 24 });
  // parametric position around the outline for the colour cycle: angle around the centre
  const pos = geo.attributes.position, t = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) t[i] = (Math.atan2(pos.getY(i), pos.getX(i)) / (Math.PI * 2) + 1) % 1;
  geo.setAttribute('aT', new THREE.BufferAttribute(t, 1));
  const m = new THREE.Mesh(geo, ledMat);
  m.userData.shadow = true;
  ledMeshes.push(m);
  return m;
}
const ledGlow = new THREE.PointLight(0xffffff, 0.0, 2.2, 2); // faint coloured tint on nearby surfaces
{
  const capsulePts = (w, h) => roundedRectShape(w, h, w / 2).getPoints(24);
  const rrPts = (w, h, r) => roundedRectShape(w, h, r).getPoints(8);
  // New head: thin LED strip around the outer rim of the glowing ring-light bezel
  const nLed = ledRing(capsulePts(SALSA.HEAD_W + 0.004, SALSA.HEAD_H + 0.004), capsulePts(SALSA.HEAD_W - 0.012, SALSA.HEAD_H - 0.012), 0.012);
  nLed.position.z = 0.064 - 0.012;
  SALSA.newHead.add(nLed);
  // Classic head: the existing gold LED accent frame becomes the colour-cycling strip
  const cLed = ledRing(rrPts(SALSA.HEAD_W - 0.010, SALSA.HEAD_H - 0.010, 0.047), rrPts(SALSA.HEAD_W - 0.026, SALSA.HEAD_H - 0.026, 0.040), 0.0045);
  SALSA.classicHead.children.forEach((m) => { if (m.material === SALSA.ledSide) m.visible = false; }); // replaced by the colour-cycling strip
  cLed.position.z = 0.115 / 2 + 0.0015;
  SALSA.classicHead.add(cLed);
  // (base plate LED ring removed at Lester's request: LEDs are only around the head frame)
  ledGlow.position.set(0, 0.25, -0.25);
  booth.add(ledGlow);
}
let ledOn = true;
function setLed(on) {
  ledOn = on;
  ledMeshes.forEach((m) => { m.material = on ? ledMat : ledOffMat; });
  ledGlow.intensity = on ? 0.35 : 0;
  document.querySelectorAll('#led-swatches [data-led]').forEach((b) => {
    const active = (b.dataset.led === 'on') === on;
    b.classList.toggle('is-active', active);
    b.setAttribute('aria-pressed', String(active));
  });
  updateLedLoop();
  requestRender();
}

// ---------- LED animation loop: ~30 fps on phones, paused off-screen / hidden tab, reduced motion = slow ----------
let ledRaf = 0, ledVisible = true, ledLast = 0, ledClock = 0;
const LED_FRAME_MS = isPhone ? 1000 / 30 : 1000 / 45;
const ledSpeed = reduceMotion ? 0.25 : 1;
ledUniforms.uChase.value = reduceMotion ? 0 : 1;
function ledTick(now) {
  ledRaf = 0;
  if (!ledOn || !ledVisible || document.hidden) return;
  if (now - ledLast >= LED_FRAME_MS - 1) {
    ledClock += Math.min(0.1, (now - ledLast) / 1000) * ledSpeed;
    ledLast = now;
    ledUniforms.uTime.value = ledClock;
    const c = new THREE.Color(); c.setHSL(((-ledClock * 0.08) % 1 + 1) % 1, 0.8, 0.6);
    ledGlow.color.copy(c);
    if (!raf) { faceSizeLabels(); renderer.render(scene, camera); } // while orbiting, renderLoop already draws this frame with the updated LED uniforms
  }
  ledRaf = requestAnimationFrame(ledTick);
}
function updateLedLoop() {
  if (ledOn && ledVisible && !document.hidden) {
    if (!ledRaf) { ledLast = performance.now(); ledRaf = requestAnimationFrame(ledTick); }
  } else if (ledRaf) { cancelAnimationFrame(ledRaf); ledRaf = 0; }
}
if ('IntersectionObserver' in window) {
  new IntersectionObserver((es) => { ledVisible = es[0].isIntersecting; updateLedLoop(); }, { threshold: 0.01 }).observe(stage);
}
document.addEventListener('visibilitychange', updateLedLoop);

// ---------- booth screen states (welcome / countdown / flash / printing / preview) ----------
const stripImg = new Image();
let stripImgReady = false;
stripImg.onload = () => { stripImgReady = true; if (screenState.mode === 'preview') paintScreen(); };
stripImg.fetchPriority = 'low'; // not needed for the first frame
stripImg.src = '/3d-simulation/strip-2x6.webp?v=1'; // lossless WebP, pixel-identical to strip-2x6.png (158 KB instead of 267 KB)
const screenState = { mode: 'welcome', n: 3, flash: 0 };
function screenBase(g, W, H) {
  const u = W / 1024, cx = W / 2;
  g.fillStyle = '#16171c'; g.fillRect(0, 0, W, H);
  const rg = g.createRadialGradient(cx, H * 0.55, 20 * u, cx, H * 0.55, W * 0.62);
  rg.addColorStop(0, 'rgba(232,163,61,0.20)'); rg.addColorStop(1, 'rgba(232,163,61,0)');
  g.fillStyle = rg; g.fillRect(0, 0, W, H);
  g.strokeStyle = 'rgba(232,163,61,0.85)'; g.lineWidth = 5 * u; g.strokeRect(26 * u, 26 * u, W - 52 * u, H - 52 * u);
  g.strokeStyle = 'rgba(232,163,61,0.35)'; g.lineWidth = 2 * u; g.strokeRect(42 * u, 42 * u, W - 84 * u, H - 84 * u);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  return { u, cx };
}
function drawCount(c, portrait, n) {
  const g = c.getContext('2d'); const W = c.width, H = c.height;
  const { u, cx } = screenBase(g, W, H);
  g.fillStyle = '#f4bf68'; g.font = '600 ' + Math.round((portrait ? 52 : 44) * u) + 'px ' + SERIF;
  spaced(g, 'GET READY', cx, H * (portrait ? 0.17 : 0.16), 12 * u);
  const cy = H * 0.54, R = (portrait ? 300 : 250) * u;
  for (const [grow, alpha, lw] of [[46, 0.10, 12], [24, 0.22, 8], [8, 0.45, 5]]) {
    g.strokeStyle = 'rgba(232,163,61,' + alpha + ')'; g.lineWidth = lw * u;
    g.beginPath(); g.arc(cx, cy, R + grow * u, 0, Math.PI * 2); g.stroke();
  }
  g.strokeStyle = '#e8a33d'; g.lineWidth = 8 * u;
  g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.stroke();
  g.fillStyle = '#f4bf68'; g.font = '700 ' + Math.round(R * 1.25) + 'px ' + SERIF;
  g.fillText(String(n), cx, cy + R * 0.06);
  g.fillStyle = '#e8a33d'; g.font = '600 ' + Math.round((portrait ? 40 : 34) * u) + 'px ' + SANS;
  spaced(g, 'SMILE!', cx, H * (portrait ? 0.89 : 0.9), 8 * u);
}
function drawPrinting(c, portrait, progress) {
  const g = c.getContext('2d'); const W = c.width, H = c.height;
  const { u, cx } = screenBase(g, W, H);
  if (stripDesignReady) {
    // small preview of the strip, centred
    const sh = H * (portrait ? 0.58 : 0.62), sw = sh / 3;
    const sy = H * (portrait ? 0.09 : 0.07);
    g.save(); g.shadowColor = 'rgba(0,0,0,0.6)'; g.shadowBlur = 30 * u;
    g.drawImage(stripCanvas, cx - sw / 2, sy, sw, sh); g.restore();
  }
  g.fillStyle = '#f4bf68'; g.font = '700 ' + Math.round((portrait ? 72 : 60) * u) + 'px ' + SERIF;
  spaced(g, progress >= 1 ? 'YOUR PRINT IS READY' : 'PRINTING\u2026', cx, H * (portrait ? 0.76 : 0.78), 4 * u);
  // progress bar
  const bw = W * 0.56, bh = 18 * u, by = H * (portrait ? 0.84 : 0.87);
  g.fillStyle = 'rgba(244,191,104,0.18)'; rr(g, cx - bw / 2, by, bw, bh, bh / 2); g.fill();
  const grad = g.createLinearGradient(cx - bw / 2, 0, cx + bw / 2, 0);
  grad.addColorStop(0, '#c9852a'); grad.addColorStop(1, '#f4bf68');
  g.fillStyle = grad; rr(g, cx - bw / 2, by, Math.max(bh, bw * progress), bh, bh / 2); g.fill();
  g.fillStyle = '#e8a33d'; g.font = '600 ' + Math.round((portrait ? 34 : 30) * u) + 'px ' + SANS;
  spaced(g, progress >= 1 ? 'TAP THE PRINT TO TAKE A CLOSER LOOK' : 'PLEASE TAKE YOUR PRINT', cx, H * (portrait ? 0.91 : 0.945), 4 * u);
}
function drawFlashWhite(c) {
  const g = c.getContext('2d'); g.fillStyle = '#fffaf0'; g.fillRect(0, 0, c.width, c.height);
}
function paintScreen(progress) {
  ctaTextures.forEach(({ tex, c, portrait }) => {
    if (screenState.mode === 'welcome') drawCTA(c, portrait);
    else if (screenState.mode === 'count') drawCount(c, portrait, screenState.n);
    else if (screenState.mode === 'flash') drawFlashWhite(c);
    else drawPrinting(c, portrait, progress == null ? 1 : progress);
    tex.needsUpdate = true;
  });
  requestRender();
}
ctaSeal.addEventListener('load', () => { if (screenState.mode !== 'welcome') paintScreen(); });

// ---------- sequence ----------
const strip = PRINT.strip;
const STRIP_LEN = 0.1524;
const stripOut = { y: PRINT.slotY - 0.0035, z: PRINT.fz + 0.07 };
const stripIn = { y: PRINT.slotY - 0.0035, z: PRINT.fz - 0.085 };
let seqRunning = false, seqTimers = [], seqRaf = 0, seqDoneAt = 0, printed = false;
const stripMats = (() => {
  const tex = new THREE.Texture(stripImg);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const face = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.9 }); // slight self-glow so the print reads when held up
  const back = new THREE.MeshStandardMaterial({ color: '#f4f1ea', roughness: 0.6 });
  const edge = new THREE.MeshStandardMaterial({ color: '#e8e4da', roughness: 0.6 });
  stripImg.addEventListener('load', () => { tex.needsUpdate = true; requestRender(); });
  // BoxGeometry groups: +x, -x, +y (top), -y, +z, -z
  return [edge, edge, face, back, edge, edge];
})();
strip.material = stripMats;
// the strip's top face texture: canvas v axis follows -z? Plane/box uv: +y face u along +x, v along -z.
// Rotate so the strip's top (header) is at the printer end? We'll check visually.

function later(ms, fn) { seqTimers.push(setTimeout(fn, ms)); }
function clearSeq() { seqTimers.forEach(clearTimeout); seqTimers = []; if (seqRaf) cancelAnimationFrame(seqRaf); seqRaf = 0; }
function say(t) { if (live) live.textContent = t; }
function setBoothFlash(k) { // k 0..1
  boothSpot.intensity = BOOTH_SPOT_BASE * (1 + 5 * k);
  SALSA.ringDiffuser.emissiveIntensity = 1.4 + 3 * k;
  SALSA.bezelGlow.emissiveIntensity = 0.85 + 2.5 * k;
}
function animateStrip(dur, from, to, done) {
  const t0 = performance.now();
  const step = (now) => {
    const t = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - t, 2);
    strip.position.z = from + (to - from) * e;
    if (screenState.mode === 'printing') paintScreen(Math.min(1, t * 1.05) * 0.999);
    else requestRender();
    if (t < 1) seqRaf = requestAnimationFrame(step); else { seqRaf = 0; if (done) done(); }
  };
  seqRaf = requestAnimationFrame(step);
}
const STRIP_OUT_TILT = 0.28;
function placeStripInTray() {
  strip.position.copy(PRINT.rest.pos);
  strip.rotation.set(PRINT.rest.rot, 0, 0);
}
// After the strip has slid out of the slot, it tips forward, drops into the catch tray and settles with a small bounce.
function dropStripIntoTray(done) {
  if (reduceMotion) { placeStripInTray(); requestRender(); if (done) done(); return; }
  const p0 = strip.position.clone(), r0 = strip.rotation.x;
  const rest = PRINT.rest;
  const dur = 1100, t0 = performance.now();
  const step = (now) => {
    const t = Math.min(1, (now - t0) / dur);
    const tip = Math.min(1, t / 0.35);
    const fall = Math.min(1, Math.max(0, (t - 0.3) / 0.5));
    const g = fall * fall;                         // accelerating fall
    const midY = p0.y - 0.004 * tip, midZ = p0.z + 0.012 * tip;
    let y = midY + (rest.pos.y - midY) * g;
    const z = midZ + (rest.pos.z - midZ) * (fall < 1 ? fall * 0.85 + 0.15 * g : 1);
    if (t > 0.8) { const b = (t - 0.8) / 0.2; y = rest.pos.y + 0.006 * Math.sin(b * Math.PI) * (1 - b); }
    strip.position.set(rest.pos.x, y, z);
    const rotTip = r0 + 0.25 * tip;
    strip.rotation.x = fall < 1 ? rotTip + (rest.rot - rotTip) * g : rest.rot;
    requestRender();
    if (t < 1) seqRaf = requestAnimationFrame(step);
    else { seqRaf = 0; placeStripInTray(); requestRender(); if (done) done(); }
  };
  seqRaf = requestAnimationFrame(step);
}
function startSequence() {
  if (seqRunning) return false;
  if (inspectOpen) return false;
  seqRunning = true; printed = false;
  clearSeq();
  say('Starting photo: countdown');
  const C = reduceMotion ? 600 : 850;
  [3, 2, 1].forEach((n, i) => later(i * C, () => { screenState.mode = 'count'; screenState.n = n; paintScreen(); }));
  later(3 * C, () => {
    screenState.mode = 'flash'; paintScreen(); setBoothFlash(1); requestRender();
    try { captureBoothShots(); } catch (e) { console.error('capture failed', e); }
    later(reduceMotion ? 120 : 180, () => { setBoothFlash(0.25); requestRender(); });
    later(reduceMotion ? 200 : 380, () => { setBoothFlash(0); requestRender(); });
  });
  later(3 * C + 420, () => {
    screenState.mode = 'printing'; paintScreen(0);
    strip.visible = true; strip.position.z = stripIn.z;
    say('Printing your photo strip');
    strip.position.y = stripOut.y; strip.rotation.x = STRIP_OUT_TILT;
    animateStrip(reduceMotion ? 900 : 2400, stripIn.z, stripOut.z, () => dropStripIntoTray(() => {
      printed = true; paintScreen(1); say('Your print is ready. Tap the print to take a closer look.');
      seqDoneAt = performance.now();
      later(20000, resetSequence);
    }));
  });
  return true;
}
function resetSequence() {
  clearSeq();
  seqRunning = false; printed = false;
  setBoothFlash(0);
  strip.visible = false;
  strip.position.set(0.006, stripOut.y, stripOut.z); strip.rotation.set(STRIP_OUT_TILT, 0, 0);
  screenState.mode = 'welcome'; paintScreen();
  say('Booth screen reset to Push to Start');
}
const seqCanResetByTap = () => seqRunning && printed;

// ---------- picking ----------
const pickRay = new THREE.Raycaster();
const pickNdc = new THREE.Vector2();
function setPickNdc(e) {
  const r = canvas.getBoundingClientRect();
  pickNdc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  pickRay.setFromCamera(pickNdc, camera);
}
function visibleChain(o) { while (o) { if (!o.visible) return false; o = o.parent; } return true; }
function hitScreen(e) {
  setPickNdc(e);
  const targets = [SALSA.ctaNew, SALSA.ctaClassic].filter(visibleChain);
  return pickRay.intersectObjects(targets, false).length > 0;
}
const _hp = new THREE.Vector3();
function hitStrip(e) {
  // generous hit area: the strip's on-screen box, grown to at least 48 x 48 px (fingers are bigger than a strip)
  if (!strip.visible || inspectingStrip) return false;
  const r = canvas.getBoundingClientRect();
  strip.updateWorldMatrix(true, false);
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    _hp.set(sx * 0.0254, 0, sz * STRIP_LEN / 2).applyMatrix4(strip.matrixWorld).project(camera);
    const px = r.left + (_hp.x + 1) / 2 * r.width, py = r.top + (1 - _hp.y) / 2 * r.height;
    x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py);
  }
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, hw = Math.max((x1 - x0) / 2, 24) + 4, hh = Math.max((y1 - y0) / 2, 24) + 4;
  return Math.abs(e.clientX - cx) <= hw && Math.abs(e.clientY - cy) <= hh;
}
function editBlocks() { return EDIT_MODE && !!window.__simEditSelected; }

// pointer tracking: distinguish taps from drags/orbits/pinches
const pointers = new Map();
let gesture = null;
canvas.addEventListener('pointerdown', (e) => {
  pointers.set(e.pointerId, true);
  if (pointers.size > 1) { if (gesture) gesture.multi = true; return; }
  gesture = { x: e.clientX, y: e.clientY, t: performance.now(), moved: false, multi: false };
}, true);
canvas.addEventListener('pointermove', (e) => {
  if (gesture && Math.hypot(e.clientX - gesture.x, e.clientY - gesture.y) > 8) gesture.moved = true;
  if (e.pointerType === 'mouse' && !inspectOpen) {
    const over = (!seqRunning && hitScreen(e)) || hitStrip(e);
    canvas.style.cursor = over ? 'pointer' : '';
  }
}, { passive: true });
canvas.addEventListener('pointercancel', (e) => { pointers.delete(e.pointerId); gesture = null; }, true);
let ignoreTapUntil = 0;
let hatTapHandled = false;
canvas.addEventListener('pointerdown', () => { hatTapHandled = false; }, true);   // fresh press: clear a flag left by a prop tap that never reached the bubble handler
canvas.addEventListener('pointerup', (e) => {
  pointers.delete(e.pointerId);
  if (performance.now() < ignoreTapUntil) { pointers.delete(e.pointerId); gesture = null; return; }
  const gst = gesture;
  if (pointers.size > 0) return;
  gesture = null;
  if (!gst || gst.moved || gst.multi) return;
  if (performance.now() - gst.t > 700) return; // long press is not a tap
  if (inspectOpen) return;
  if (hatTapHandled) { hatTapHandled = false; return; }   // this tap toggled a prop on the table / figure
  if (hitStrip(e)) { openInspect(); return; }
  if (!hitScreen(e)) {
    if (seqCanResetByTap()) resetSequence(); // tap elsewhere after the print is out resets
    return;
  }
  if (editBlocks()) return;
  if (seqRunning) { if (seqCanResetByTap()) resetSequence(); return; }
  startSequence();
});
// keyboard fallback on the canvas
canvas.setAttribute('tabindex', '0');
canvas.setAttribute('aria-label', 'Interactive 3D model of the photo booth setup. Drag to rotate, pinch or scroll to zoom. Press Enter to tap Push to Start on the booth screen and print a sample strip.');
canvas.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  if (inspectOpen) return;
  e.preventDefault();
  if (seqRunning) { if (seqCanResetByTap()) resetSequence(); return; }
  startSequence();
});

// ---------- captured booth photos: render the scene from the booth camera into the strip frames ----------
const stripDesignImg = new Image();
let stripDesignReady = false;
const stripCanvas = document.createElement('canvas'); stripCanvas.width = 600; stripCanvas.height = 1800;
const stripCanvasTex = new THREE.CanvasTexture(stripCanvas);
stripCanvasTex.colorSpace = THREE.SRGBColorSpace; stripCanvasTex.anisotropy = 8;
// BoxGeometry +y face: u runs along +x, v along -z. The strip's header should be at the printer end (-z... see check).
const stripFaceMat = stripMats[2];
stripFaceMat.map = stripCanvasTex; stripFaceMat.emissiveMap = stripCanvasTex;
const FRAMES = [0, 1, 2].map((i) => ({ x: 92, y: 405 + i * 374, w: 416, h: 340 }));
const SHOT_W = 400, SHOT_H = 300;
const shotRT = new THREE.WebGLRenderTarget(SHOT_W, SHOT_H);
shotRT.texture.colorSpace = THREE.SRGBColorSpace;
const SHOT_LOOK_Y = 1.49;   // raised from 1.40 so a top hat worn by the guest stays fully inside the strip photos (backdrop still fills the frame)
const shotCam = new THREE.PerspectiveCamera(40, SHOT_W / SHOT_H, 0.05, 40);
const shotBuf = new Uint8Array(SHOT_W * SHOT_H * 4);
const shotCanvas = document.createElement('canvas'); shotCanvas.width = SHOT_W; shotCanvas.height = SHOT_H;
shotCanvas.getContext('2d', { willReadFrequently: true });
let capturedShots = [];
function captureBoothShots() {
  capturedShots = [];
  const hidden = [];
  const hide = (o) => { if (o && o.visible) { o.visible = false; hidden.push(o); } };
  hide(booth);                       // booth is never in its own shot
  ropes.forEach(hide);               // stanchion ropes could cross the frame
  stanchions.forEach(hide);
  hide(inspect);
  backdrop.children.forEach((o) => { if (o !== backdropPanel) hide(o); }); // stand feet never appear in the booth photo
  const prevRT = renderer.getRenderTarget();
  const flashI = boothSpot.intensity, wandI = wandSpot.intensity;
  boothSpot.intensity = BOOTH_SPOT_BASE * 0.55;   // booth flash: moderate, keeps the backdrop colour true
  // three slightly different shots: small sideways offset / zoom / height per frame.
  // FOV is tight so only the backdrop cloth shows behind the figure, edge to edge (no floor, stand feet or room).
  const variants = [
    { dx: 0.00, dy: 0.00, fov: 41, look: 0.00 },
    { dx: -0.025, dy: 0.01, fov: 40, look: 0.01 },
    { dx: 0.025, dy: -0.01, fov: 42, look: -0.01 },
  ];
  scene.updateMatrixWorld(true);
  const lens = new THREE.Vector3();
  (SALSA.ctaNew || SALSA.ctaClassic).getWorldPosition(lens); // booth camera ~ screen / lens height
  lens.y += 0.08;
  const fwd = new THREE.Vector3(0, 0, 1).transformDirection(SALSA.head.matrixWorld);
  try {
    variants.forEach((v) => {
      shotCam.fov = v.fov; shotCam.aspect = SHOT_W / SHOT_H; shotCam.updateProjectionMatrix();
      shotCam.position.copy(lens).add(new THREE.Vector3(v.dx, v.dy, 0));
      const tgt = figure.position.clone().add(new THREE.Vector3(v.look, SHOT_LOOK_Y, 0));
      // keep looking along the booth's facing direction but centred on the guest figure
      shotCam.lookAt(tgt.x, tgt.y, tgt.z);
      shotCam.updateMatrixWorld();
      renderer.setRenderTarget(shotRT);
      renderer.render(scene, shotCam);
      renderer.readRenderTargetPixels(shotRT, 0, 0, SHOT_W, SHOT_H, shotBuf);
      const img = shotCanvas.getContext('2d').createImageData(SHOT_W, SHOT_H);
      // flip vertically (readback origin is bottom-left)
      for (let y = 0; y < SHOT_H; y++) {
        const src = (SHOT_H - 1 - y) * SHOT_W * 4, dst = y * SHOT_W * 4;
        img.data.set(shotBuf.subarray(src, src + SHOT_W * 4), dst);
      }
      capturedShots.push(img);
    });
  } finally {
    renderer.setRenderTarget(prevRT);
    boothSpot.intensity = flashI; wandSpot.intensity = wandI;
    hidden.forEach((o) => { o.visible = true; });
  }
  composeStrip();
}
function gradeShot(img) { // tone-map + sRGB (render targets skip it), then a slight warm tone + soft vignette, like a booth photo
  const d = img.data;
  const LUT = gradeShot.lut || (gradeShot.lut = (() => {
    const t = new Uint8ClampedArray(256);
    for (let i = 0; i < 256; i++) {
      const v = (i / 255) * 0.16;                                                  // linear value (exposure trim)
      const f = (v * (2.51 * v + 0.03)) / (v * (2.43 * v + 0.59) + 0.14);         // filmic curve
      t[i] = Math.pow(Math.min(1, Math.max(0, f)), 1 / 2.0) * 255;
    }
    return t;
  })());
  for (let y = 0; y < SHOT_H; y++) for (let x = 0; x < SHOT_W; x++) {
    const i = (y * SHOT_W + x) * 4;
    let r = LUT[d[i]], g = LUT[d[i + 1]], b = LUT[d[i + 2]];
    r = r * 1.03 + 1; g = g * 1.005; b = b * 0.95;
    const nx = (x / SHOT_W - 0.5) * 2, ny = (y / SHOT_H - 0.5) * 2;
    const vig = 1 - 0.26 * Math.min(1, Math.max(0, (nx * nx + ny * ny - 0.35) / 1.2));
    d[i] = Math.min(255, r * vig); d[i + 1] = Math.min(255, g * vig); d[i + 2] = Math.min(255, b * vig);
  }
  return img;
}
function composeStrip() {
  const g = stripCanvas.getContext('2d');
  if (stripDesignReady) g.drawImage(stripDesignImg, 0, 0, 600, 1800);
  else { g.fillStyle = '#16171c'; g.fillRect(0, 0, 600, 1800); }
  if (capturedShots.length) {
    FRAMES.forEach((f, i) => {
      const img = capturedShots[i % capturedShots.length];
      const tmp = document.createElement('canvas'); tmp.width = SHOT_W; tmp.height = SHOT_H;
      tmp.getContext('2d').putImageData(gradeShot(new ImageData(new Uint8ClampedArray(img.data), SHOT_W, SHOT_H)), 0, 0);
      // cover-fit the 4:3 shot into the frame, inset inside the gold border
      const inset = 4, fw = f.w - 2 * inset, fh = f.h - 2 * inset;
      const sc = Math.max(fw / SHOT_W, fh / SHOT_H);
      const cw = fw / sc, ch = fh / sc;
      g.save();
      g.beginPath(); g.roundRect ? g.roundRect(f.x + inset, f.y + inset, fw, fh, 11) : g.rect(f.x + inset, f.y + inset, fw, fh); g.clip();
      g.drawImage(tmp, (SHOT_W - cw) / 2, (SHOT_H - ch) / 2, cw, ch, f.x + inset, f.y + inset, fw, fh);
      g.restore();
    });
  }
  stripCanvasTex.needsUpdate = true;
  requestRender();
}
stripDesignImg.onload = () => { stripDesignReady = true; composeStrip(); };
stripDesignImg.fetchPriority = 'low';
stripDesignImg.src = '/3d-simulation/strip-2x6.webp?v=1';
composeStrip();

// ---------- pick up the printed strip and inspect it ----------
let inspectOpen = false, inspectingStrip = false;
const inspect = new THREE.Group();
inspect.visible = false;
scene.add(inspect);
const inspStrip = new THREE.Group();
inspect.add(inspStrip);
{
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.0508, 0.0008, STRIP_LEN), stripMats);
  inspStrip.add(body);
}
const inspectUi = document.createElement('div');
inspectUi.className = 'sim-inspect';
inspectUi.hidden = true;
inspectUi.innerHTML = '<p class="sim-inspect-hint">Drag to turn &middot; Pinch or scroll to zoom</p><button type="button" class="sim-inspect-close" aria-label="Put the print back">&#10005;</button>';
stage.appendChild(inspectUi);
const insp = { rx: 0, ry: 0, zoom: 1, baseDist: 0.36 };
const savedTouch = canvas.style.touchAction;
function placeInspect() {
  // float in front of the camera, facing it
  camera.updateMatrixWorld();
  inspect.position.set(0, 0, -insp.baseDist / insp.zoom).applyMatrix4(camera.matrixWorld);
  inspect.quaternion.copy(camera.quaternion);
  // fit: strip height should be ~70% of view height
  const vh = 2 * insp.baseDist * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const fit = Math.min((vh * 0.72) / STRIP_LEN, (vh * camera.aspect * 0.8) / 0.0508);
  inspStrip.scale.setScalar(fit);
  inspStrip.rotation.set(insp.rx, insp.ry, 0);
  // stand the strip upright: long axis vertical on screen -> rotate so local z maps to screen y
  inspStrip.rotateX(Math.PI / 2);
}
function openInspect() {
  if (!printed || inspectOpen) return;
  inspectOpen = true; inspectingStrip = true;
  clearSeq();                         // cancel the auto-reset timer while the print is in hand
  insp.rx = 0; insp.ry = 0; insp.zoom = 1;
  strip.visible = false;
  inspect.visible = true;
  controls.enabled = false;
  canvas.style.touchAction = 'none';
  inspectUi.hidden = false;
  placeInspect();
  requestRender();
  say('Print picked up. Drag to turn it, pinch or scroll to zoom, press the X or Escape to put it back.');
  inspectUi.querySelector('button').focus({ preventScroll: true });
}
function closeInspect() {
  if (!inspectOpen) return;
  inspectOpen = false; inspectingStrip = false;
  inspect.visible = false;
  strip.visible = printed;
  controls.enabled = true;
  canvas.style.touchAction = savedTouch;
  inspectUi.hidden = true;
  requestRender();
  say('Print put back.');
  if (seqCanResetByTap()) { clearSeq(); later(12000, resetSequence); }
}
inspectUi.querySelector('button').addEventListener('click', closeInspect);
window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && inspectOpen) closeInspect(); });

// inspect gestures: one finger/mouse drag rotates, two fingers pinch zoom, wheel zooms, tap outside returns
const ip = new Map();
let iDrag = null, iPinch = 0, iTap = null;
canvas.addEventListener('pointerdown', (e) => {
  if (!inspectOpen) return;
  ip.set(e.pointerId, { x: e.clientX, y: e.clientY });
  try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
  if (ip.size === 1) { iDrag = { x: e.clientX, y: e.clientY }; iTap = { x: e.clientX, y: e.clientY, moved: false }; }
  if (ip.size === 2) { const [a, b] = [...ip.values()]; iPinch = Math.hypot(a.x - b.x, a.y - b.y); if (iTap) iTap.moved = true; }
  e.stopImmediatePropagation();
}, true);
canvas.addEventListener('pointermove', (e) => {
  if (!inspectOpen || !ip.has(e.pointerId)) return;
  ip.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (ip.size === 2) {
    const [a, b] = [...ip.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y);
    if (iPinch > 0) insp.zoom = Math.min(3, Math.max(0.6, insp.zoom * d / iPinch));
    iPinch = d;
  } else if (iDrag) {
    const dx = e.clientX - iDrag.x, dy = e.clientY - iDrag.y;
    if (iTap && Math.hypot(e.clientX - iTap.x, e.clientY - iTap.y) > 7) iTap.moved = true;
    insp.ry += dx * 0.012;
    insp.rx = Math.max(-1.4, Math.min(1.4, insp.rx + dy * 0.012));
    iDrag = { x: e.clientX, y: e.clientY };
  }
  placeInspect(); requestRender();
  e.preventDefault();
}, true);
const inspUp = (e) => {
  // When inspecting, this handler swallows the event (stopImmediatePropagation), so the tap tracker
  // never sees the pointerup. Touch pointerIds are unique per touch, so the stale id used to stay in
  // `pointers` and every later tap was treated as a multi-touch and ignored (strip ungrabbable after
  // closing the print by tapping outside).
  if (inspectOpen && ip.has(e.pointerId)) { pointers.delete(e.pointerId); if (pointers.size === 0) gesture = null; }
  if (!inspectOpen || !ip.has(e.pointerId)) return;
  e.stopImmediatePropagation();
  ip.delete(e.pointerId);
  if (ip.size === 0) {
    iDrag = null;
    if (iTap && !iTap.moved && e.type === 'pointerup') {
      // tap: on the strip keeps it, outside puts it back
      setPickNdc(e);
      if (pickRay.intersectObject(inspStrip, true).length === 0) { ignoreTapUntil = performance.now() + 450; closeInspect(); }
    }
    iTap = null;
  } else { const [a] = [...ip.values()]; iDrag = { x: a.x, y: a.y }; }
};
canvas.addEventListener('pointerup', inspUp, true);
canvas.addEventListener('pointercancel', inspUp, true);
canvas.addEventListener('wheel', (e) => {
  if (!inspectOpen) return;
  e.preventDefault();
  insp.zoom = Math.min(3, Math.max(0.6, insp.zoom * (e.deltaY < 0 ? 1.1 : 0.9)));
  placeInspect(); requestRender();
}, { passive: false, capture: true });
controls.addEventListener('change', () => { if (inspectOpen) { placeInspect(); } });

// re-place lights when objects are moved in edit mode
const _applyLayoutOrig = applyLayout;
applyLayout = function (...a) { const r = _applyLayoutOrig.apply(this, a); placeLights(); requestRender(); return r; };

document.querySelectorAll('#led-swatches [data-led]').forEach((b) => b.addEventListener('click', () => setLed(b.dataset.led === 'on')));
setLed(true);
const startBtn = document.getElementById('sim-start-btn');
if (startBtn) startBtn.addEventListener('click', () => {
  if (inspectOpen) { closeInspect(); return; }
  if (seqRunning) { if (seqCanResetByTap()) resetSequence(); return; }
  startSequence();
});
window.__sim.repaintScreen = () => paintScreen();
window.__sim.features = {
  startSequence, resetSequence, openInspect, closeInspect, setLed,
  state: () => ({ seqRunning, printed, inspectOpen, ledOn, screen: screenState.mode, n: screenState.n }),
  screenMeshes: () => [SALSA.ctaNew, SALSA.ctaClassic], strip, captureBoothShots, stripCanvas, shotCount: () => capturedShots.length, shotCam, lights: { boothSpot, wandSpot, ledGlow },
};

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

// ---------- hat toggle: tap the top hat on the props table -> it goes onto the figure's head; tap it there -> back on the table ----------
// No grab/held step. The hat is re-parented (table <-> figure) keeping its world transform, then animated along a small arc.

// Phone close-ups: the hat / glasses finger-sized hit boxes (min 24 px) can cover the printer when the table is small on screen.
// If the tap lands on the printer itself and not on the prop's own outline, leave it for the table/printer zoom.
const _propRay = new THREE.Raycaster(); const _propNdc = new THREE.Vector2();
function tapOnPrinterNotProp(e, obj, hx, hy, hz) {
  const r = canvas.getBoundingClientRect();
  _propNdc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  _propRay.setFromCamera(_propNdc, camera);
  const hits = _propRay.intersectObject(tableGroup, true).filter((h) => visibleChain(h.object));
  if (!hits.length) return false;
  let o = hits[0].object, onPrinter = false;
  while (o) { if (o === printer) { onPrinter = true; break; } o = o.parent; }
  if (!onPrinter) return false;
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; const v = new THREE.Vector3();
  obj.updateWorldMatrix(true, true);
  for (const sx of [-1, 1]) for (const sy of (hy.length === 2 ? hy : [-1, 1])) for (const sz of [-1, 1]) {
    v.set(sx * hx, sy * hy, sz * hz).applyMatrix4(obj.matrixWorld).project(camera);
    const px = r.left + (v.x + 1) / 2 * r.width, py = r.top + (1 - v.y) / 2 * r.height;
    x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py);
  }
  const pad = 6;
  const inside = e.clientX >= x0 - pad && e.clientX <= x1 + pad && e.clientY >= y0 - pad && e.clientY <= y1 + pad;
  return !inside;   // on the printer and outside the prop's own outline
}
{
  const HAT_TABLE_POS = tophat.position.clone();
  const HAT_TABLE_QUAT = tophat.quaternion.clone();
  const HAT_HEAD_Y = 1.69;            // figure head top is 1.75 m; brim rests just below the crown so the hat sits naturally
  let hatOnHead = false, hatAnim = 0;
  const _hv = new THREE.Vector3(), _hq = new THREE.Quaternion(), _hs = new THREE.Vector3(), _hm = new THREE.Matrix4();
  tophat.traverse((o) => { o.userData.layoutId = 'tophat'; });
  function hatReparent(parent) {
    tophat.updateWorldMatrix(true, false);
    _hm.copy(tophat.matrixWorld);
    parent.add(tophat);
    parent.updateWorldMatrix(true, false);
    _hm.premultiply(new THREE.Matrix4().copy(parent.matrixWorld).invert());
    _hm.decompose(tophat.position, tophat.quaternion, tophat.scale);
  }
  function hatTargetWorld(onHead) {
    const m = new THREE.Matrix4();
    if (onHead) {
      figure.updateWorldMatrix(true, false);
      m.compose(new THREE.Vector3(0, HAT_HEAD_Y, 0), new THREE.Quaternion(), new THREE.Vector3(1, 1, 1)).premultiply(figure.matrixWorld);
    } else {
      tableGroup.updateWorldMatrix(true, false);
      m.compose(HAT_TABLE_POS, HAT_TABLE_QUAT, new THREE.Vector3(1, 1, 1)).premultiply(tableGroup.matrixWorld);
    }
    return m;
  }
  function setHat(onHead, animate = true) {
    if (hatAnim) { cancelAnimationFrame(hatAnim); hatAnim = 0; }
    hatOnHead = onHead;
    scene.updateMatrixWorld(true);
    tophat.updateWorldMatrix(true, false);
    const from = tophat.matrixWorld.clone();
    const to = hatTargetWorld(onHead);
    const parent = onHead ? figure : tableGroup;
    const finish = () => {
      hatAnim = 0;
      parent.add(tophat);
      if (onHead) { tophat.position.set(0, HAT_HEAD_Y, 0); tophat.quaternion.identity(); }
      else { tophat.position.copy(HAT_TABLE_POS); tophat.quaternion.copy(HAT_TABLE_QUAT); }
      tophat.scale.set(1, 1, 1);
      requestRender();
    };
    if (!animate || reduceMotion) { finish(); say(onHead ? 'Hat placed on the guest.' : 'Hat put back on the table.'); return; }
    // animate in scene space
    scene.add(tophat);
    const p0 = new THREE.Vector3(), p1 = new THREE.Vector3(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion();
    from.decompose(p0, q0, _hs); to.decompose(p1, q1, _hs);
    const lift = Math.max(p0.y, p1.y) + 0.45;
    const t0 = performance.now(), dur = 850;
    const step = (now) => {
      const t = Math.min(1, (now - t0) / dur), e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      _hv.lerpVectors(p0, p1, e);
      _hv.y = (1 - e) * (1 - e) * p0.y + 2 * (1 - e) * e * lift + e * e * p1.y;   // arc over the top
      _hq.slerpQuaternions(q0, q1, e);
      tophat.position.copy(_hv); tophat.quaternion.copy(_hq);
      requestRender();
      if (t < 1) hatAnim = requestAnimationFrame(step); else finish();
    };
    hatAnim = requestAnimationFrame(step);
    say(onHead ? 'Hat placed on the guest.' : 'Hat put back on the table.');
  }
  const _hbp = new THREE.Vector3();
  function hitHat(e) {
    const r = canvas.getBoundingClientRect();
    camera.updateMatrixWorld(true);
    tophat.updateWorldMatrix(true, true);
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const sx of [-1, 1]) for (const sy of [0, 1]) for (const sz of [-1, 1]) {
      _hbp.set(sx * 0.148, sy * 0.164, sz * 0.148).applyMatrix4(tophat.matrixWorld).project(camera);
      if (_hbp.z > 1) return false;
      const px = r.left + (_hbp.x + 1) / 2 * r.width, py = r.top + (1 - _hbp.y) / 2 * r.height;
      x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py);
    }
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, hw = Math.max((x1 - x0) / 2, 24) + 4, hh = Math.max((y1 - y0) / 2, 24) + 4;
    if (!(Math.abs(e.clientX - cx) <= hw && Math.abs(e.clientY - cy) <= hh)) return Infinity;
    return Math.hypot(e.clientX - cx, e.clientY - cy) / Math.hypot(hw, hh);   // normalised distance, so overlapping props pick the nearer one
  }
  window.__propHitHat = hitHat;
  // capture phase, so it runs before the booth/strip tap handler; a tap on the hat toggles it and is not passed on
  canvas.addEventListener('pointerup', (e) => {
    if (EDIT_MODE || inspectOpen || performance.now() < ignoreTapUntil) return;
    const gst = gesture;
    if (pointers.size > 1 || !gst || gst.moved || gst.multi) return;   // capture phase: this pointer is still listed
    if (performance.now() - gst.t > 700) return;
    if (strip.visible && hitStrip(e)) return;          // the printed strip keeps priority
    const dh = hitHat(e);
    if (dh === Infinity) return;
    if (tapOnPrinterNotProp(e, tophat, 0.148, [0, 1], 0.148)) return;
    if (window.__propHitGlasses && window.__propHitGlasses(e) < dh) return;   // tap is closer to the glasses
    hatTapHandled = true;   // let the event continue so OrbitControls and the tap tracker see the release
    setHat(!hatOnHead);
  }, true);
  // expose for tests
  window.__simHat = { setHat, state: () => ({ hatOnHead, animating: !!hatAnim, parent: tophat.parent === figure ? 'figure' : tophat.parent === tableGroup ? 'table' : 'scene' }), hat: tophat };
}

// ---------- novelty party glasses: second prop on the Grab a Prop table ----------
// Charcoal/black frame with gold (#e8a33d) accents. Tap once: onto the figure's face at eye level. Tap again: back to its table spot.
// Built like the hat toggle and independent of it, so both props can be worn at the same time.
var glasses = new THREE.Group();
{
  const frameMat = new THREE.MeshStandardMaterial({ color: '#14151a', roughness: 0.38, metalness: 0.25 });
  const goldAcc = new THREE.MeshStandardMaterial({ color: GOLD, roughness: 0.32, metalness: 0.8 });
  const lensMat = new THREE.MeshStandardMaterial({ color: '#2a2c33', roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.55 });
  // local frame: lenses in the XY plane, facing +z (the figure faces +z)
  for (const sx of [-1, 1]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.0055, 8, 24), frameMat);
    rim.position.set(sx * 0.044, 0, 0); glasses.add(rim);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.033, 24), lensMat);
    lens.position.set(sx * 0.044, 0, 0); glasses.add(lens);
    const star = new THREE.Mesh(new THREE.TorusGeometry(0.009, 0.0028, 6, 5), goldAcc);   // small gold ring accent at the outer corner
    star.position.set(sx * 0.083, 0.02, 0.004); glasses.add(star);
    // temple arm going back (-z), with a gold tip
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.005, 0.12), frameMat);
    arm.position.set(sx * 0.081, 0.012, -0.062); glasses.add(arm);
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.006, 0.022), goldAcc);
    tip.position.set(sx * 0.081, 0.012, -0.128); glasses.add(tip);
  }
  const bridge = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.004, 6, 12, Math.PI), goldAcc);
  bridge.position.set(0, 0.004, 0); glasses.add(bridge);
  // lying flat on the table, lenses facing up, between the printer and the hat
  glasses.rotation.x = -Math.PI / 2;
  glasses.position.set(-0.04, TABLE.h + 0.007, 0.17);
  tableGroup.add(glasses);
}
{
  const G_TABLE_POS = glasses.position.clone();
  const G_TABLE_QUAT = glasses.quaternion.clone();
  const G_FACE = new THREE.Vector3(0, 1.655, 0.118);   // eye level on the figure's head (head centre 1.645, radius 0.105), just in front of the face
  let glassesOnFace = false, gAnim = 0;
  const _gv = new THREE.Vector3(), _gq = new THREE.Quaternion(), _gs = new THREE.Vector3();
  glasses.traverse((o) => { o.userData.layoutId = 'glasses'; });
  function gTargetWorld(onFace) {
    const m = new THREE.Matrix4();
    if (onFace) {
      figure.updateWorldMatrix(true, false);
      m.compose(G_FACE, new THREE.Quaternion(), new THREE.Vector3(1, 1, 1)).premultiply(figure.matrixWorld);
    } else {
      tableGroup.updateWorldMatrix(true, false);
      m.compose(G_TABLE_POS, G_TABLE_QUAT, new THREE.Vector3(1, 1, 1)).premultiply(tableGroup.matrixWorld);
    }
    return m;
  }
  function setGlasses(onFace, animate = true) {
    if (gAnim) { cancelAnimationFrame(gAnim); gAnim = 0; }
    glassesOnFace = onFace;
    scene.updateMatrixWorld(true);
    glasses.updateWorldMatrix(true, false);
    const from = glasses.matrixWorld.clone();
    const to = gTargetWorld(onFace);
    const parent = onFace ? figure : tableGroup;
    const finish = () => {
      gAnim = 0;
      parent.add(glasses);
      if (onFace) { glasses.position.copy(G_FACE); glasses.quaternion.identity(); }
      else { glasses.position.copy(G_TABLE_POS); glasses.quaternion.copy(G_TABLE_QUAT); }
      glasses.scale.set(1, 1, 1);
      requestRender();
    };
    say(onFace ? 'Glasses placed on the guest.' : 'Glasses put back on the table.');
    if (!animate || reduceMotion) { finish(); return; }
    scene.add(glasses);
    const p0 = new THREE.Vector3(), p1 = new THREE.Vector3(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion();
    from.decompose(p0, q0, _gs); to.decompose(p1, q1, _gs);
    const lift = Math.max(p0.y, p1.y) + 0.35;
    const t0 = performance.now(), dur = 850;
    const step = (now) => {
      const t = Math.min(1, (now - t0) / dur), e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      _gv.lerpVectors(p0, p1, e);
      _gv.y = (1 - e) * (1 - e) * p0.y + 2 * (1 - e) * e * lift + e * e * p1.y;
      _gq.slerpQuaternions(q0, q1, e);
      glasses.position.copy(_gv); glasses.quaternion.copy(_gq);
      requestRender();
      if (t < 1) gAnim = requestAnimationFrame(step); else finish();
    };
    gAnim = requestAnimationFrame(step);
  }
  const _gbp = new THREE.Vector3();
  function hitGlasses(e) {
    const r = canvas.getBoundingClientRect();
    camera.updateMatrixWorld(true);
    glasses.updateWorldMatrix(true, true);
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
      _gbp.set(sx * 0.09, sy * 0.045, sz * 0.14).applyMatrix4(glasses.matrixWorld).project(camera);
      if (_gbp.z > 1) return false;
      const px = r.left + (_gbp.x + 1) / 2 * r.width, py = r.top + (1 - _gbp.y) / 2 * r.height;
      x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py);
    }
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, hw = Math.max((x1 - x0) / 2, 24) + 4, hh = Math.max((y1 - y0) / 2, 24) + 4;
    if (!(Math.abs(e.clientX - cx) <= hw && Math.abs(e.clientY - cy) <= hh)) return Infinity;
    return Math.hypot(e.clientX - cx, e.clientY - cy) / Math.hypot(hw, hh);
  }
  window.__propHitGlasses = hitGlasses;
  canvas.addEventListener('pointerup', (e) => {
    if (EDIT_MODE || inspectOpen || hatTapHandled || performance.now() < ignoreTapUntil) return;
    const gst = gesture;
    if (pointers.size > 1 || !gst || gst.moved || gst.multi) return;
    if (performance.now() - gst.t > 700) return;
    if (strip.visible && hitStrip(e)) return;
    const dg = hitGlasses(e);
    if (dg === Infinity) return;
    if (tapOnPrinterNotProp(e, glasses, 0.09, 0.045, 0.14)) return;
    if (window.__propHitHat && window.__propHitHat(e) < dg) return;   // tap is closer to the hat
    hatTapHandled = true;   // same flag: the booth/strip tap handler skips this tap
    setGlasses(!glassesOnFace);
  }, true);
  window.__simGlasses = { setGlasses, state: () => ({ glassesOnFace, animating: !!gAnim, parent: glasses.parent === figure ? 'figure' : glasses.parent === tableGroup ? 'table' : 'scene' }), glasses };
}


// ---------- Table & Printer close-up: tap / click the prop table or the DNP DS620A printer to zoom in ----------
{
  const tableRay = new THREE.Raycaster();
  const tableNdc = new THREE.Vector2();
  function hitTable(e) {
    const r = canvas.getBoundingClientRect();
    tableNdc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    tableRay.setFromCamera(tableNdc, camera);
    const hits = tableRay.intersectObject(tableGroup, true).filter((h) => visibleChain(h.object) && h.object.material && h.object.material.opacity !== 0 && !(h.object.material.transparent && h.object.material.depthWrite === false));
    if (!hits.length) return false;
    // something else (booth, figure, backdrop...) in front of the table wins
    const all = tableRay.intersectObjects(scene.children, true).filter((h) => visibleChain(h.object) && h.object.material && !(h.object.material.transparent && h.object.material.depthWrite === false));
    return !all.length || all[0].distance >= hits[0].distance - 1e-4;
  }
  function focusTable() {
    markViewButtons('table');
    setView('table', true);
    if (live) live.textContent = 'Zoomed in on the prop table and printer. Use Full setup or Reset to go back.';
  }
  canvas.addEventListener('pointerup', (e) => {
    if (EDIT_MODE || inspectOpen || hatTapHandled || performance.now() < ignoreTapUntil) return;
    const gst = gesture;
    if (pointers.size > 1 || !gst || gst.moved || gst.multi) return;
    if (performance.now() - gst.t > 700) return;
    if (strip.visible && hitStrip(e)) return;      // the printed strip keeps priority
    if (hitScreen(e)) return;                      // booth screen keeps priority
    if (currentView === 'table') return;           // already close: leave taps to the hat / glasses props
    if (!hitTable(e)) return;
    hatTapHandled = true;                          // the booth/strip tap handler skips this tap
    focusTable();
  }, true);
  // mouse: show a pointer cursor over the table while it can be zoomed
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || inspectOpen || EDIT_MODE || currentView === 'table') return;
    if (!canvas.style.cursor && hitTable(e)) canvas.style.cursor = 'pointer';
  }, { passive: true });
  window.__sim.focusTable = focusTable;
  window.__sim.viewState = () => ({ currentView, animating: !!viewAnim, pos: camera.position.toArray(), target: controls.target.toArray(), minDistance: controls.minDistance });
}


// ---------- smoother zoom between the table / booth close-ups and the full setup ----------
{
  const backPill = document.getElementById('sim-back-pill');
  if (backPill) backPill.addEventListener('click', () => {
    markViewButtons('full');
    setView('full', true);
    if (live) live.textContent = 'Back to the full setup.';
  });
  updateBackPill();

  // Auto-recenter on zoom-out: while focused on the table or booth, pinching / scrolling / "-" zooming out
  // eases the orbit target back toward the full-setup centre, so the whole booth comes back into frame.
  const RECENTER_START = 3.0, RECENTER_END = 5.6;
  let lastDist = camera.position.distanceTo(controls.target);
  let zoomAnchor = null;   // target at the moment the zoom-out began
  const fullTarget = () => viewPose('full').t;
  function recenterCheck() {
    const d = camera.position.distanceTo(controls.target);
    const zoomingOut = d > lastDist + 1e-4;
    lastDist = d;
    if (viewAnim || inspectOpen) return;
    if (!(currentView === 'table' || currentView === 'booth')) { zoomAnchor = null; return; }
    if (!zoomingOut) return;
    if (!zoomAnchor) zoomAnchor = controls.target.clone();
    if (d <= RECENTER_START) return;
    const k = Math.min(1, (d - RECENTER_START) / (RECENTER_END - RECENTER_START));
    const e = k * k * (3 - 2 * k);
    const ft = fullTarget();
    // keep the camera looking at the same spot while the target slides: move target, keep camera position
    controls.target.lerpVectors(zoomAnchor, ft, e);
    camera.lookAt(controls.target);
    if (k >= 1) {
      currentView = 'full'; zoomAnchor = null;
      markViewButtons('full');
      updateBackPill();
    }
    lastDist = camera.position.distanceTo(controls.target);
    requestRender();
  }
  controls.addEventListener('change', recenterCheck);

  // Tap the photo booth (stand / pole / head shell, but not the Push to Start screen) to glide to Booth front.
  const boothRay = new THREE.Raycaster();
  const boothNdc = new THREE.Vector2();
  function hitBoothBody(e) {
    const r = canvas.getBoundingClientRect();
    boothNdc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    boothRay.setFromCamera(boothNdc, camera);
    const all = boothRay.intersectObjects(scene.children, true).filter((h) => visibleChain(h.object) && h.object.material && !(h.object.material.transparent && h.object.material.depthWrite === false));
    if (!all.length) return false;
    let o = all[0].object, onBooth = false;
    while (o) { if (o === booth) { onBooth = true; break; } o = o.parent; }
    return onBooth;
  }
  function focusBooth() {
    markViewButtons('booth');
    setView('booth', true);
    if (live) live.textContent = 'Zoomed in on the photo booth. Tap Push to Start on the screen, or use Full setup to go back.';
  }
  canvas.addEventListener('pointerup', (e) => {
    if (EDIT_MODE || inspectOpen || hatTapHandled || performance.now() < ignoreTapUntil) return;
    const gst = gesture;
    if (pointers.size > 1 || !gst || gst.moved || gst.multi) return;
    if (performance.now() - gst.t > 700) return;
    if (strip.visible && hitStrip(e)) return;
    if (hitScreen(e)) return;                 // the Push to Start screen keeps its own tap
    if (currentView === 'booth') return;
    if (!hitBoothBody(e)) return;
    hatTapHandled = true;
    focusBooth();
  }, true);
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || inspectOpen || EDIT_MODE || currentView === 'booth') return;
    if (!canvas.style.cursor && hitBoothBody(e) && !hitScreen(e)) canvas.style.cursor = 'pointer';
  }, { passive: true });
  window.__sim.focusBooth = focusBooth;
}
