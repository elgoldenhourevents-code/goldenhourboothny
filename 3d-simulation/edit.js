// Edit layout tools. Loaded only when the page URL has ?edit=1 (see scene.js).
const GOLD = '#e8a33d';

export function initEdit(sim) {
  const { THREE, scene, camera, canvas, stage, controls, layoutItems, requestRender } = sim;
  const DEG = Math.PI / 180;

  // ---------- UI ----------
  const css = document.createElement('style');
  css.textContent = `
  .ed-panel{margin:.8rem auto 0;max-width:1100px;background:#16171b;border:1px solid #e8a33d66;border-radius:14px;padding:.8rem;color:#eee;font-size:.95rem}
  .ed-panel h2{margin:0 0 .5rem;font-size:1.1rem;color:#f4bf68}
  .ed-row{display:flex;flex-wrap:wrap;gap:.5rem;align-items:center;margin:.4rem 0}
  .ed-btn{min-height:44px;min-width:44px;padding:.45rem .8rem;border-radius:10px;border:1px solid #e8a33d;background:#22242a;color:#f4bf68;font-weight:600;cursor:pointer;font-size:.95rem}
  .ed-btn[aria-pressed="true"]{background:#e8a33d;color:#16171b}
  .ed-btn:disabled{opacity:.4;cursor:default}
  .ed-nudge{display:grid;grid-template-columns:repeat(3,44px);grid-template-rows:repeat(2,44px);gap:4px}
  .ed-sel{color:#fff}
  .ed-msg{color:#f4bf68;min-height:1.2em}
  .ed-out{width:100%;min-height:90px;background:#0d0e10;color:#eee;border:1px solid #444;border-radius:8px;font-family:monospace;font-size:.8rem}
  .ed-help{margin:.3rem 0 0;color:#bbb;font-size:.88rem}
  .sim-slogan.ed-movable{cursor:move;outline:2px dashed #e8a33d00;touch-action:none}
  .sim-slogan.ed-movable:hover{outline-color:#e8a33d88}
  .sim-slogan.ed-selected{outline:3px solid #e8a33d;outline-offset:4px}
  `;
  document.head.appendChild(css);

  const panel = document.createElement('div');
  panel.className = 'ed-panel';
  panel.id = 'edit-panel';
  panel.innerHTML = `
    <h2>Edit layout (private)</h2>
    <div class="ed-row"><span>Selected:</span> <strong class="ed-sel" id="ed-selected">nothing. Tap an object in the scene.</strong></div>
    <div class="ed-row" id="ed-objects"></div>
    <div class="ed-row">
      <button type="button" class="ed-btn" id="ed-rot-l" disabled>&#8634; Turn 15&deg; left</button>
      <button type="button" class="ed-btn" id="ed-rot-r" disabled>Turn 15&deg; right &#8635;</button>
      <div class="ed-nudge" aria-label="Nudge selected object">
        <span></span><button type="button" class="ed-btn" data-nudge="0,-1" disabled aria-label="Nudge back">&#8593;</button><span></span>
        <button type="button" class="ed-btn" data-nudge="-1,0" disabled aria-label="Nudge left">&#8592;</button>
        <button type="button" class="ed-btn" data-nudge="0,1" disabled aria-label="Nudge forward">&#8595;</button>
        <button type="button" class="ed-btn" data-nudge="1,0" disabled aria-label="Nudge right">&#8594;</button>
      </div>
    </div>
    <div class="ed-row"><span>Booth style:</span>
      <button type="button" class="ed-btn" data-booth="new" aria-pressed="false">New</button>
      <button type="button" class="ed-btn" data-booth="classic" aria-pressed="false">Classic</button>
    </div>
    <div class="ed-row"><span>Backdrop stand:</span>
      <button type="button" class="ed-btn" data-stand="slim" aria-pressed="false">Slim legs</button>
      <button type="button" class="ed-btn" data-stand="pb" aria-pressed="false">PB Backdrops</button>
    </div>
    <div class="ed-row">
      <button type="button" class="ed-btn" id="ed-reset">Reset</button>
      <button type="button" class="ed-btn" id="ed-save">Save</button>
      <button type="button" class="ed-btn" id="ed-export">Export layout</button>
    </div>
    <div class="ed-msg" id="ed-msg" role="status"></div>
    <textarea class="ed-out" id="ed-out" readonly hidden aria-label="Exported layout JSON"></textarea>
    <p class="ed-help">Tap an object to select it (gold ring). Drag it to move it on the floor. Use the turn buttons or arrows for small moves. Drag the slogan text to move it. Save keeps the layout in this browser; Export copies the positions so they can be made the default.</p>`;
  stage.parentNode.insertBefore(panel, stage.nextSibling);

  const $ = (id) => document.getElementById(id);
  const msg = (t) => { $('ed-msg').textContent = t; };

  // object picker buttons (handy on phones)
  const all = layoutItems.concat([{ id: 'slogan', label: 'Slogan text', slogan: true }]);
  all.forEach((it) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'ed-btn'; b.dataset.pick = it.id; b.textContent = it.label;
    b.setAttribute('aria-pressed', 'false');
    b.addEventListener('click', () => select(it.id));
    $('ed-objects').appendChild(b);
  });

  // ---------- selection highlight: gold ring on the floor ----------
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.5, 0.56, 40),
    new THREE.MeshBasicMaterial({ color: GOLD, side: THREE.DoubleSide, transparent: true, opacity: 0.95, depthWrite: false })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.012;
  ring.visible = false;
  scene.add(ring);
  const v = new THREE.Vector3();
  function updateRing() {
    const it = selected && layoutItems.find((x) => x.id === selected);
    if (!it) { ring.visible = false; requestRender(); return; }
    // world-space bounds from mesh geometry (Box3 is not in the minimal bundle)
    it.obj.updateWorldMatrix(true, true);
    const mn = new THREE.Vector3(Infinity, Infinity, Infinity), mx = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
    it.obj.traverse((o) => {
      if (!o.isMesh || !o.visible || o.geometry.type === 'PlaneGeometry') return; // skip contact shadows
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      const bb = o.geometry.boundingBox;
      for (let i = 0; i < 8; i++) {
        v.set(i & 1 ? bb.max.x : bb.min.x, i & 2 ? bb.max.y : bb.min.y, i & 4 ? bb.max.z : bb.min.z).applyMatrix4(o.matrixWorld);
        mn.min(v); mx.max(v);
      }
    });
    const r = Math.max(mx.x - mn.x, mx.z - mn.z) / 2 + 0.08;
    ring.scale.setScalar(r / 0.53);
    ring.position.set((mn.x + mx.x) / 2, 0.012, (mn.z + mx.z) / 2);
    ring.visible = true;
    requestRender();
  }

  let selected = null;
  function select(id) {
    selected = id;
    const it = all.find((x) => x.id === id);
    $('ed-selected').textContent = it ? it.label : 'nothing. Tap an object in the scene.';
    panel.querySelectorAll('[data-pick]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.pick === id)));
    const isObj = !!id && id !== 'slogan';
    ['ed-rot-l', 'ed-rot-r'].forEach((k) => { $(k).disabled = !isObj || !(layoutItems.find((x) => x.id === id) || {}).turn; });
    panel.querySelectorAll('[data-nudge]').forEach((b) => { b.disabled = !id; });
    sim.sloganEl.classList.toggle('ed-selected', id === 'slogan');
    updateRing();
    window.__simEditSelected = id;
  }

  function changed() {
    sim.updateRopes();
    updateRing();
  }

  // ---------- pointer: select + drag on floor ----------
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const hitPt = new THREE.Vector3();
  // ray vs floor plane y=0 (THREE.Plane is not in the minimal bundle)
  function floorHit(r, out) {
    if (Math.abs(r.direction.y) < 1e-6) return null;
    const t = -r.origin.y / r.direction.y;
    if (t < 0) return null;
    return out.copy(r.direction).multiplyScalar(t).add(r.origin);
  }
  function setNdc(e) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  }
  function pickId(e) {
    setNdc(e);
    ray.setFromCamera(ndc, camera);
    const hits = ray.intersectObjects(layoutItems.map((i) => i.obj), true);
    for (const h of hits) {
      let o = h.object;
      while (o && !o.userData.layoutId) o = o.parent;
      if (o && h.object.visible !== false) return o.userData.layoutId;
    }
    return null;
  }
  let drag = null;
  canvas.style.touchAction = 'none';
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
    const id = pickId(e);
    if (!id) { drag = { pending: true, x: e.clientX, y: e.clientY }; return; }
    select(id);
    const it = layoutItems.find((x) => x.id === id);
    floorHit(ray.ray, hitPt);
    drag = { id, ox: it.obj.position.x - hitPt.x, oz: it.obj.position.z - hitPt.z, moved: false };
    controls.enabled = false;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
  }, true);
  canvas.addEventListener('pointermove', (e) => {
    if (!drag || drag.pending) return;
    const it = layoutItems.find((x) => x.id === drag.id);
    setNdc(e);
    ray.setFromCamera(ndc, camera);
    if (!floorHit(ray.ray, hitPt)) return;
    it.obj.position.x = Math.max(-3.6, Math.min(3.6, hitPt.x + drag.ox));
    it.obj.position.z = Math.max(-3.6, Math.min(3.6, hitPt.z + drag.oz));
    drag.moved = true;
    changed();
    e.preventDefault();
  }, true);
  const endDrag = () => {
    if (drag && drag.pending && selected) { /* tap on empty floor keeps selection */ }
    drag = null;
    controls.enabled = true;
  };
  canvas.addEventListener('pointerup', endDrag, true);
  canvas.addEventListener('pointercancel', endDrag, true);

  // ---------- rotate + nudge ----------
  const turn = (deg) => {
    const it = layoutItems.find((x) => x.id === selected);
    if (!it || !it.turn) return;
    it.obj.rotation.y += deg * DEG;
    changed();
  };
  $('ed-rot-l').addEventListener('click', () => turn(15));
  $('ed-rot-r').addEventListener('click', () => turn(-15));
  panel.querySelectorAll('[data-nudge]').forEach((b) => b.addEventListener('click', () => {
    const [dx, dz] = b.dataset.nudge.split(',').map(Number);
    const step = 0.05;
    if (selected === 'slogan') {
      const s = sim.sloganState();
      sim.setSlogan(s.dx + dx * 10, s.dy + dz * 10);
      return;
    }
    const it = layoutItems.find((x) => x.id === selected);
    if (!it) return;
    it.obj.position.x += dx * step;
    it.obj.position.z += dz * step;
    changed();
  }));

  // ---------- slogan drag ----------
  const slogan = sim.sloganEl;
  slogan.classList.add('ed-movable');
  let sdrag = null;
  slogan.addEventListener('pointerdown', (e) => {
    select('slogan');
    const s = sim.sloganState();
    sdrag = { x: e.clientX, y: e.clientY, dx: s.dx, dy: s.dy };
    try { slogan.setPointerCapture(e.pointerId); } catch (err) {}
    e.preventDefault();
  });
  slogan.addEventListener('pointermove', (e) => {
    if (!sdrag) return;
    sim.setSlogan(sdrag.dx + e.clientX - sdrag.x, sdrag.dy + e.clientY - sdrag.y);
  });
  slogan.addEventListener('pointerup', () => { sdrag = null; });
  slogan.addEventListener('pointercancel', () => { sdrag = null; });

  // ---------- backdrop stand toggle ----------
  function syncStand() {
    const v = sim.getStandStyle();
    panel.querySelectorAll('[data-stand]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.stand === v)));
  }
  panel.querySelectorAll('[data-stand]').forEach((b) => b.addEventListener('click', () => {
    sim.setStandStyle(b.dataset.stand);
    syncStand();
    updateRing();
    msg('Backdrop stand: ' + (b.dataset.stand === 'slim' ? 'Slim legs' : 'PB Backdrops') + '. Press Save to keep it.');
  }));
  syncStand();

  // ---------- booth style toggle (New pill head / Classic v4 head) ----------
  function syncBooth() {
    const v = sim.getBoothStyle();
    panel.querySelectorAll('[data-booth]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.booth === v)));
  }
  panel.querySelectorAll('[data-booth]').forEach((b) => b.addEventListener('click', () => {
    sim.setBoothStyle(b.dataset.booth);
    syncBooth();
    updateRing();
    msg('Booth style: ' + (b.dataset.booth === 'classic' ? 'Classic' : 'New') + '. Press Save to keep it.');
  }));
  syncBooth();

  // ---------- reset / save / export ----------
  $('ed-reset').addEventListener('click', () => {
    sim.applyLayout(sim.DEFAULT_LAYOUT);
    try { localStorage.removeItem(sim.LAYOUT_KEY); } catch (e) {}
    syncStand(); syncBooth(); updateRing();
    msg('Layout reset to the default.');
  });
  $('ed-save').addEventListener('click', () => {
    try { localStorage.setItem(sim.LAYOUT_KEY, JSON.stringify(sim.getLayout())); msg('Saved. This browser will show this layout.'); }
    catch (e) { msg('Could not save in this browser.'); }
  });
  $('ed-export').addEventListener('click', async () => {
    const json = JSON.stringify(sim.getLayout(), null, 2);
    const out = $('ed-out'); out.hidden = false; out.value = json;
    try { await navigator.clipboard.writeText(json); msg('Layout copied. Paste it to Goku to make it the default.'); }
    catch (e) { out.select(); msg('Copy the layout text below.'); }
  });

  select(null);
  stage.classList.add('is-edit');
}
