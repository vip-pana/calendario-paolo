import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { gsap } from "gsap";

// Traguardi di caricamento (l'indicatore è in index.html). La pausa lascia
// al browser un fotogramma per ridisegnare la barra tra un blocco e l'altro.
const caricamento = window.caricamento ?? { passo() {}, fine() {} };
const pausa = () => new Promise((r) => requestAnimationFrame(() => r()));
caricamento.passo(0.35);
await pausa();

/* =====================================================================
   Configurazione e stato
   ===================================================================== */

const CHIAVE = "paolo-pianoforte";
const anteprima = new URLSearchParams(location.search).has("anteprima");
const tocco = matchMedia("(pointer: coarse)").matches;

// Ogni contenuto sta su un tasto. Le voci su Paolo stanno su tasti bianchi sparsi per
// le quattro ottave, le curiosità sugli altri: mai più di due tasti speciali di fila.
const NOMI = ["Do", "Do♯", "Re", "Re♯", "Mi", "Fa", "Fa♯", "Sol", "Sol♯", "La", "La♯", "Si"];
const eNero = (m) => [1, 3, 6, 8, 10].includes(m % 12);
const nomeNota = (m) => NOMI[m % 12];
const ottava = (m) => Math.floor(m / 12) - 1;
const MIDI_DA = 48, MIDI_A = 95; // le quattro ottave della tastiera in basso
const FINALE = 24; // il messaggio di Marta: si apre dopo le altre note di Paolo

const giorniDi = (tipo) => CONTENUTI.filter((c) => c.tipo === tipo).map((c) => c.giorno).sort((a, b) => a - b);
const DI_PAOLO = giorniDi("paolo");
const tastoDi = new Map(); // giorno -> nota MIDI
const TASTI_PAOLO = { 16: 48, 29: 50, 26: 55, 10: 59, 3: 64, 25: 67, 7: 71, 28: 76, 19: 81, 13: 84, 27: 88, 24: 95 };
const TASTI_MUSICA = [85, 52, 54, 58, 61, 62, 66, 70, 73, 74, 78, 79, 82, 87, 90, 91, 94];
DI_PAOLO.forEach((g) => tastoDi.set(g, TASTI_PAOLO[g]));
giorniDi("musica").forEach((g, i) => tastoDi.set(g, TASTI_MUSICA[i]));
const giornoDi = new Map([...tastoDi].map(([g, m]) => [m, g])); // nota MIDI -> giorno

const aperti = new Set(JSON.parse(localStorage.getItem(CHIAVE) || "[]"));
const salva = () => localStorage.setItem(CHIAVE, JSON.stringify([...aperti]));
const mancanoPrimaDelFinale = () => DI_PAOLO.filter((g) => g !== FINALE && !aperti.has(g)).length;
const bloccato = (g) => g === FINALE && !aperti.has(g) && mancanoPrimaDelFinale() > 0;
const voce = (g) => CONTENUTI.find((c) => c.giorno === g);
const $ = (s) => document.querySelector(s);

const stato = {
  dentro: false,
  aperto: null, // giorno della scheda aperta
  ritorno: null, // posizione della camera prima di aprire un tasto
  turno: 0, // cambia a ogni apertura e chiusura: annulla le azioni rimaste in coda
  finaleDaAnnunciare: false,
  dock: 0, // quanto l'inquadratura si alza per la tastiera in basso
  spostamento: 0, // sposta l'inquadratura quando c'è la scheda
  melodia: false,
  libero: false, // pianoforte normale: i tasti suonano e basta
};

/* =====================================================================
   Renderer, scena, camera
   ===================================================================== */

const canvas = $("#scena");
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
} catch (e) {
  $("#errore").hidden = false;
  throw e;
}
renderer.setPixelRatio(Math.min(devicePixelRatio, tocco ? 1.75 : 2));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x04060c);
scene.fog = new THREE.FogExp2(0x04060c, 0.042);

const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.22;

const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.1, 120);
camera.position.set(0, 7.5, 16);

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.enablePan = false;
controls.minDistance = 1.4;
controls.maxDistance = 15;
controls.maxPolarAngle = 1.5;
controls.target.set(0, 1.4, 0);
controls.autoRotate = true;
controls.autoRotateSpeed = 0.5;

function vistaIniziale() {
  const verticale = innerWidth / innerHeight < 0.85;
  // Telefono in orizzontale: la tastiera prende metà schermo, il pianoforte si allontana.
  if (innerHeight <= 500 && !verticale) return { pos: new THREE.Vector3(5.1, 3.3, 8), target: new THREE.Vector3(0, 1.1, 0) };
  return {
    pos: verticale ? new THREE.Vector3(3.6, 3.1, 7.4) : new THREE.Vector3(3.5, 2.3, 5.4),
    target: new THREE.Vector3(0, verticale ? 1.05 : 1.2, 0),
  };
}

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.55, 0.55, 0.82);
composer.addPass(bloom);
composer.addPass(new OutputPass());

/* =====================================================================
   Texture disegnate su canvas
   ===================================================================== */

function texCanvas(w, h, disegna) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  disegna(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const texPunto = texCanvas(64, 64, (x) => {
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.3, "rgba(255,255,255,.65)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
});

const texAlone = texCanvas(128, 128, (x) => {
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgba(255,220,150,.9)");
  g.addColorStop(0.25, "rgba(255,190,90,.35)");
  g.addColorStop(1, "rgba(255,170,60,0)");
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
});

try {
  await Promise.race([
    Promise.all([
      document.fonts.load('800 150px "Playfair Display"'),
      document.fonts.load('italic 600 46px "Playfair Display"'),
    ]),
    new Promise((r) => setTimeout(r, 2500)),
  ]);
} catch (_) {}
caricamento.passo(0.45);
await pausa();

const TEX_NOTE = ["♪", "♫", "♩", "♬"].map((c) =>
  texCanvas(128, 128, (x) => {
    x.font = '96px "Playfair Display", "Times New Roman", serif';
    x.textAlign = "center";
    x.textBaseline = "middle";
    x.shadowColor = "rgba(255,200,110,.9)";
    x.shadowBlur = 14;
    x.fillStyle = "#ffe2a6";
    x.fillText(c, 64, 70);
  })
);

const texSpartito = texCanvas(1024, 460, (x, w, h) => {
  x.fillStyle = "#f3ead3";
  x.fillRect(0, 0, w, h);
  x.fillStyle = "#2a241a";
  x.strokeStyle = "#3a3226";
  x.font = 'italic 600 46px "Playfair Display", Georgia, serif';
  x.textAlign = "center";
  x.fillText("Per Paolo", w / 2, 64);
  x.lineWidth = 2;
  for (let r = 0; r < 3; r++) {
    const y0 = 122 + r * 112;
    for (let l = 0; l < 5; l++) {
      x.beginPath();
      x.moveTo(60, y0 + l * 13);
      x.lineTo(w - 60, y0 + l * 13);
      x.stroke();
    }
    for (let b = 0; b <= 4; b++) {
      const bx = 60 + (b * (w - 120)) / 4;
      x.beginPath();
      x.moveTo(bx, y0);
      x.lineTo(bx, y0 + 52);
      x.stroke();
    }
    for (let n = 0; n < 13; n++) {
      const nx = 100 + n * 64 + ((n * 7) % 3) * 4;
      if ((nx - 60) % ((w - 120) / 4) < 14) continue;
      const ny = y0 + 52 - ((n * 5 + r * 3) % 9) * 6.5;
      x.save();
      x.translate(nx, ny);
      x.rotate(-0.35);
      x.beginPath();
      x.ellipse(0, 0, 9, 6.5, 0, 0, Math.PI * 2);
      x.fill();
      x.restore();
      x.beginPath();
      x.moveTo(nx + 8, ny);
      x.lineTo(nx + 8, ny - 40);
      x.stroke();
    }
  }
});

/* =====================================================================
   Luci e palco
   ===================================================================== */

scene.add(new THREE.HemisphereLight(0x8fa3d9, 0x0a0a12, 0.18));

const occhioDiBue = new THREE.SpotLight(0xffe3b8, 170, 22, 0.3, 0.7, 2);
occhioDiBue.position.set(0.6, 9.5, 0.8);
occhioDiBue.target.position.set(0, 0.8, 0);
occhioDiBue.castShadow = true;
occhioDiBue.shadow.mapSize.set(2048, 2048);
occhioDiBue.shadow.bias = -0.0004;
occhioDiBue.shadow.camera.near = 4;
occhioDiBue.shadow.camera.far = 14;
scene.add(occhioDiBue, occhioDiBue.target);

const controluce = new THREE.DirectionalLight(0x6f8cff, 1.4);
controluce.position.set(-5, 5, -7);
scene.add(controluce);

const caldo = new THREE.PointLight(0xffb070, 22, 0, 2);
caldo.position.set(0, 5.5, 0);
scene.add(caldo);

const PALCO = 0.12;
const pavimento = new THREE.Mesh(
  new THREE.CircleGeometry(40, 64),
  new THREE.MeshStandardMaterial({ color: 0x07080d, roughness: 0.55, metalness: 0.1 })
);
pavimento.rotation.x = -Math.PI / 2;
pavimento.receiveShadow = true;
scene.add(pavimento);

const palco = new THREE.Mesh(
  new THREE.CylinderGeometry(4.3, 4.45, PALCO, 128),
  new THREE.MeshPhysicalMaterial({ color: 0x0d0e15, roughness: 0.5, metalness: 0.1, clearcoat: 0.12, clearcoatRoughness: 0.4 })
);
palco.position.y = PALCO / 2;
palco.receiveShadow = true;
scene.add(palco);

const anelloOro = new THREE.Mesh(
  new THREE.TorusGeometry(4.32, 0.012, 8, 256),
  new THREE.MeshStandardMaterial({ color: 0xd9b26a, emissive: 0xffb347, emissiveIntensity: 1.4 })
);
anelloOro.rotation.x = Math.PI / 2;
anelloOro.position.y = PALCO + 0.002;
scene.add(anelloOro);

// Fascio di luce visibile dell'occhio di bue.
const altezzaCono = 9.4;
const cono = new THREE.Mesh(
  new THREE.ConeGeometry(2.7, altezzaCono, 64, 1, true),
  new THREE.ShaderMaterial({
    uniforms: { uColore: { value: new THREE.Color(0xffe0a8) }, uForza: { value: 0.11 } },
    vertexShader: `
      varying vec2 vUv; varying vec3 vN; varying vec3 vP;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vP = wp.xyz;
        vN = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: `
      uniform vec3 uColore; uniform float uForza;
      varying vec2 vUv; varying vec3 vN; varying vec3 vP;
      void main() {
        vec3 v = normalize(cameraPosition - vP);
        float bordo = pow(abs(dot(normalize(vN), v)), 2.5);
        float a = bordo * smoothstep(0.0, 0.9, vUv.y) * uForza;
        gl_FragColor = vec4(uColore * a, a);
      }`,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  })
);
cono.position.set(0.3, PALCO + altezzaCono / 2, 0.4);
scene.add(cono);

/* =====================================================================
   Audio: un pianoforte sintetizzato con riverbero da sala
   ===================================================================== */

let actx = null;
let master = null;
let muto = false;

// Safari a volte sospende l'audio (chiamate, app in background): ogni tocco lo riattiva.
addEventListener("pointerdown", () => actx && actx.state !== "running" && actx.resume(), { passive: true });

function avviaAudio() {
  // Su iPhone l'audio di Web Audio tace con l'interruttore silenzioso alzato:
  // "playback" lo fa suonare come un normale lettore musicale (Safari 17 e successivi).
  if (navigator.audioSession) navigator.audioSession.type = "playback";
  if (actx) {
    if (actx.state !== "running") actx.resume();
    return;
  }
  actx = new (window.AudioContext || window.webkitAudioContext)();
  master = actx.createGain();
  master.gain.value = 0.85;
  const comp = actx.createDynamicsCompressor();
  comp.threshold.value = -16;
  comp.ratio.value = 3;
  const riverbero = actx.createConvolver();
  riverbero.buffer = impulso(3.4, 2.8);
  const umido = actx.createGain();
  umido.gain.value = 0.34;
  master.connect(comp);
  master.connect(riverbero);
  riverbero.connect(umido);
  umido.connect(comp);
  comp.connect(actx.destination);
}

function impulso(durata, decadimento) {
  const n = Math.floor(actx.sampleRate * durata);
  const b = actx.createBuffer(2, n, actx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, decadimento);
  }
  return b;
}

const frequenza = (m) => 440 * Math.pow(2, (m - 69) / 12);

function nota(midi, quando = 0, durata = 2.4, volume = 0.3) {
  if (!actx) return;
  const t = actx.currentTime + quando;
  const f = frequenza(midi);
  const uscita = actx.createGain();
  uscita.gain.value = volume * (midi > 84 ? 0.75 : 1);
  uscita.connect(master);

  // Armoniche leggermente stonate verso l'alto, come le corde vere.
  [1, 0.5, 0.28, 0.14, 0.07].forEach((peso, k) => {
    const n = k + 1;
    const fn = f * n * Math.sqrt(1 + 0.0004 * n * n);
    if (fn > 15000) return;
    const o = actx.createOscillator();
    o.type = k === 0 ? "triangle" : "sine";
    o.frequency.value = fn;
    const g = actx.createGain();
    const dec = durata / (1 + k * 0.9);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peso, t + 0.005);
    g.gain.exponentialRampToValueAtTime(peso * 0.4, t + 0.14);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dec);
    o.connect(g).connect(uscita);
    o.start(t);
    o.stop(t + dec + 0.05);
  });

  // Il colpo del martelletto.
  const len = Math.floor(actx.sampleRate * 0.025);
  const buf = actx.createBuffer(1, len, actx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = actx.createBufferSource();
  src.buffer = buf;
  const bp = actx.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.value = Math.min(f * 4, 7000);
  bp.Q.value = 1.1;
  const gn = actx.createGain();
  gn.gain.value = 0.1;
  src.connect(bp).connect(gn).connect(uscita);
  src.start(t);
  return uscita.gain;
}

caricamento.passo(0.55);
await pausa();

/* =====================================================================
   Il pianoforte a coda
   ===================================================================== */

// Sagoma vista dall'alto: x da 0 (bassi) a 1.5 (acuti), y verso la coda.
function formaPiano(m = 0) {
  const W = 1.5;
  const L = 1.95;
  const sx = (W - 2 * m) / W;
  const sy = (L - 2 * m) / L;
  const p = (x, y) => [m + x * sx, m + y * sy];
  const s = new THREE.Shape();
  s.moveTo(...p(0, 0));
  s.lineTo(...p(1.5, 0));
  s.lineTo(...p(1.5, 0.45));
  s.bezierCurveTo(...p(1.5, 0.95), ...p(0.86, 0.85), ...p(0.8, 1.45));
  s.bezierCurveTo(...p(0.78, 1.85), ...p(0.45, 1.95), ...p(0.25, 1.92));
  s.bezierCurveTo(...p(0.05, 1.88), ...p(0, 1.75), ...p(0, 1.55));
  s.lineTo(...p(0, 0));
  return s;
}

function estrudi(forma, profondita, smusso = true) {
  const geo = new THREE.ExtrudeGeometry(forma, {
    depth: profondita,
    curveSegments: 72,
    bevelEnabled: smusso,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 4,
  });
  geo.rotateX(-Math.PI / 2); // la sagoma si stende sul pavimento, la coda verso -z
  return geo;
}

const tasti = new Map();
const listaTasti = [];


const pianoforte = (() => {
  const piano = new THREE.Group();

  const lacca = new THREE.MeshPhysicalMaterial({
    color: 0x050507,
    roughness: 0.4,
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0.03,
  });
  const oro = new THREE.MeshStandardMaterial({ color: 0xd8ab55, metalness: 1, roughness: 0.22 });
  const telaio = new THREE.MeshStandardMaterial({ color: 0xb08437, metalness: 0.85, roughness: 0.4 });
  const feltro = new THREE.MeshStandardMaterial({ color: 0x6a1020, roughness: 0.95 });
  const pelle = new THREE.MeshStandardMaterial({ color: 0x0d0d10, roughness: 0.75 });

  const Y0 = 0.62;
  const ALT = 0.3;
  const TOP = Y0 + ALT;

  const cassa = new THREE.Mesh(estrudi(formaPiano(0), ALT), lacca);
  cassa.position.y = Y0;
  piano.add(cassa);

  const formaBordo = formaPiano(0);
  formaBordo.holes.push(formaPiano(0.045));
  const bordo = new THREE.Mesh(estrudi(formaBordo, 0.04), lacca);
  bordo.position.y = TOP;
  piano.add(bordo);

  const piastra = new THREE.Mesh(estrudi(formaPiano(0.06), 0.012, false), telaio);
  piastra.position.y = TOP + 0.01;
  piano.add(piastra);

  // Corde
  const contorno = formaPiano(0.09).getPoints(400);
  const vertici = [];
  for (let i = 0; i < 96; i++) {
    const x = 0.12 + (i / 95) * 1.26;
    let maxY = 0;
    for (const pt of contorno) if (Math.abs(pt.x - x) < 0.025 && pt.y > maxY) maxY = pt.y;
    if (maxY < 0.35) continue;
    vertici.push(x, TOP + 0.03, -0.2, x, TOP + 0.03, -(maxY - 0.03));
  }
  const geoCorde = new THREE.BufferGeometry();
  geoCorde.setAttribute("position", new THREE.Float32BufferAttribute(vertici, 3));
  piano.add(new THREE.LineSegments(geoCorde, new THREE.LineBasicMaterial({ color: 0xe6dcc4, transparent: true, opacity: 0.6 })));

  // Caviglie di accordatura
  const caviglie = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.004, 0.004, 0.03, 6),
    new THREE.MeshStandardMaterial({ color: 0xdedede, metalness: 1, roughness: 0.2 }),
    96
  );
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < 96; i++) {
    m4.makeTranslation(0.12 + (i / 95) * 1.26, TOP + 0.035, -0.14 - (i % 2) * 0.02);
    caviglie.setMatrixAt(i, m4);
  }
  piano.add(caviglie);

  // Smorzatori
  const smorzatori = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.025, 0.05), pelle);
  smorzatori.position.set(0.75, TOP + 0.045, -0.3);
  piano.add(smorzatori);

  // Leggio con lo spartito
  const leggio = new THREE.Group();
  leggio.position.set(0.75, TOP + 0.05, -0.36);
  leggio.rotation.x = -0.28;
  const pannello = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.27, 0.014), lacca);
  pannello.position.y = 0.135;
  const foglio = new THREE.Mesh(
    new THREE.PlaneGeometry(0.5, 0.225),
    new THREE.MeshStandardMaterial({ map: texSpartito, roughness: 0.9, emissive: 0xffffff, emissiveMap: texSpartito, emissiveIntensity: 0.08 })
  );
  foglio.position.set(0, 0.14, 0.009);
  foglio.rotation.z = 0.015;
  leggio.add(pannello, foglio);
  piano.add(leggio);

  // Coperchio aperto, incernierato sul lato dei bassi
  const ANGOLO = 0.72;
  const cerniera = new THREE.Group();
  cerniera.position.set(0, TOP + 0.045, 0);
  cerniera.add(new THREE.Mesh(estrudi(formaPiano(0), 0.018), lacca));
  cerniera.rotation.z = ANGOLO;
  piano.add(cerniera);

  const asta = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, Math.sin(ANGOLO), 12), lacca);
  asta.position.set(Math.cos(ANGOLO), TOP + 0.045 + Math.sin(ANGOLO) / 2, -1.0);
  piano.add(asta);

  // Tastiera: 88 tasti, dal La0 al Do8
  const KX0 = 0.07;
  const LB = 1.36 / 52;
  const letto = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.05, 0.17), lacca);
  letto.position.set(0.75, 0.674, 0.075);
  piano.add(letto);
  const listello = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.045, 0.012), lacca);
  listello.position.set(0.75, 0.68, 0.163);
  piano.add(listello);
  [0.0325, 1.4675].forEach((x) => {
    const g = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.1, 0.19), lacca);
    g.position.set(x, 0.72, 0.07);
    piano.add(g);
  });
  const striscia = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.01, 0.008), feltro);
  striscia.position.set(0.75, 0.726, 0.002);
  piano.add(striscia);

  const matBianco = new THREE.MeshPhysicalMaterial({ color: 0xf6f1e6, roughness: 0.28, clearcoat: 0.5, emissive: 0xffb347, emissiveIntensity: 0 });
  const matNero = new THREE.MeshPhysicalMaterial({ color: 0x09090b, roughness: 0.22, clearcoat: 0.9, emissive: 0xffb347, emissiveIntensity: 0 });
  const geoB = new THREE.BoxGeometry(LB * 0.93, 0.022, 0.15);
  geoB.translate(0, 0, 0.075); // perno sul fondo del tasto
  const geoN = new THREE.BoxGeometry(LB * 0.56, 0.028, 0.095);
  geoN.translate(0, 0, 0.0475);
  let wi = 0;
  for (let m = 21; m <= 108; m++) {
    const nero = [1, 3, 6, 8, 10].includes(m % 12);
    const t = new THREE.Mesh(nero ? geoN : geoB, (nero ? matNero : matBianco).clone());
    if (nero) t.position.set(KX0 + LB * wi, 0.73, 0.004);
    else {
      t.position.set(KX0 + LB * (wi + 0.5), 0.71, 0.004);
      wi++;
    }
    t.userData = { midi: m, base: 0 };
    piano.add(t);
    tasti.set(m, t);
    listaTasti.push(t);
  }

  // Gambe con ruote dorate
  const geoGamba = new THREE.CylinderGeometry(0.055, 0.038, Y0, 24);
  [[0.1, -0.12], [1.4, -0.12], [0.42, -1.62]].forEach(([x, z]) => {
    const gamba = new THREE.Mesh(geoGamba, lacca);
    gamba.position.set(x, Y0 / 2, z);
    const ruota = new THREE.Mesh(new THREE.SphereGeometry(0.032, 16, 12), oro);
    ruota.position.set(x, 0.032, z);
    const ghiera = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.008, 8, 32), oro);
    ghiera.rotation.x = Math.PI / 2;
    ghiera.position.set(x, Y0 - 0.06, z);
    piano.add(gamba, ruota, ghiera);
  });

  // Lira e pedali
  [0.69, 0.81].forEach((x) => {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, Y0 - 0.1, 12), lacca);
    c.position.set(x, 0.1 + (Y0 - 0.1) / 2, -0.24);
    piano.add(c);
  });
  const baseLira = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.05, 0.12), lacca);
  baseLira.position.set(0.75, 0.085, -0.22);
  piano.add(baseLira);
  [-0.075, 0, 0.075].forEach((dx) => {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.012, 0.12), oro);
    p.position.set(0.75 + dx, 0.08, -0.12);
    piano.add(p);
  });

  // Panchetta
  const panca = new THREE.Group();
  const seduta = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.06, 0.36), lacca);
  seduta.position.y = 0.5;
  const cuscino = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.035, 0.33), pelle);
  cuscino.position.y = 0.546;
  panca.add(seduta, cuscino);
  [[-0.38, -0.14], [0.38, -0.14], [-0.38, 0.14], [0.38, 0.14]].forEach(([x, z]) => {
    const g = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.47, 0.045), lacca);
    g.position.set(x, 0.235, z);
    panca.add(g);
  });
  panca.position.set(0.75, 0, 0.78);
  piano.add(panca);

  piano.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  piano.position.set(-0.75, PALCO, 0.75);
  scene.add(piano);
  return piano;
})();

/* =====================================================================
   Particelle: neve, scintille, note volanti
   ===================================================================== */

const NNEVE = tocco ? 700 : 1600;
const posNeve = new Float32Array(NNEVE * 3);
const velNeve = new Float32Array(NNEVE);
for (let i = 0; i < NNEVE; i++) {
  posNeve[i * 3] = (Math.random() - 0.5) * 26;
  posNeve[i * 3 + 1] = Math.random() * 14;
  posNeve[i * 3 + 2] = (Math.random() - 0.5) * 26;
  velNeve[i] = 0.22 + Math.random() * 0.45;
}
const geoNeve = new THREE.BufferGeometry();
geoNeve.setAttribute("position", new THREE.BufferAttribute(posNeve, 3));
const neve = new THREE.Points(
  geoNeve,
  new THREE.PointsMaterial({ size: 0.055, map: texPunto, transparent: true, opacity: 0.8, depthWrite: false, color: 0xdfe7ff })
);
scene.add(neve);

const scintille = [];
function esplosione(centro, n = 160, forza = 2.4, durata = 1.9) {
  const pos = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  const vel = [];
  for (let i = 0; i < n; i++) {
    pos.set([centro.x, centro.y, centro.z], i * 3);
    const v = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.3, Math.random() - 0.5)
      .normalize()
      .multiplyScalar(forza * (0.35 + Math.random()));
    vel.push(v);
    const bianco = Math.random() < 0.25;
    col.set(bianco ? [1, 1, 1] : [1, 0.72 + Math.random() * 0.15, 0.32], i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const mat = new THREE.PointsMaterial({
    size: 0.075,
    map: texPunto,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  mat.color.setScalar(2.4);
  const punti = new THREE.Points(geo, mat);
  scene.add(punti);
  scintille.push({ punti, vel, vita: 0, durata });
}

function aggiornaScintille(dt) {
  for (let k = scintille.length - 1; k >= 0; k--) {
    const s = scintille[k];
    s.vita += dt;
    const attr = s.punti.geometry.attributes.position;
    for (let i = 0; i < s.vel.length; i++) {
      const v = s.vel[i];
      v.y -= 1.5 * dt;
      v.multiplyScalar(1 - 1.3 * dt);
      attr.array[i * 3] += v.x * dt;
      attr.array[i * 3 + 1] += v.y * dt;
      attr.array[i * 3 + 2] += v.z * dt;
    }
    attr.needsUpdate = true;
    const p = s.vita / s.durata;
    s.punti.material.opacity = 1 - p * p;
    if (p >= 1) {
      scene.remove(s.punti);
      s.punti.geometry.dispose();
      s.punti.material.dispose();
      scintille.splice(k, 1);
    }
  }
}

const noteVolanti = [];
function emettiNota(pos) {
  let s = noteVolanti.find((n) => !n.visible);
  if (!s) {
    if (noteVolanti.length > 40) return;
    s = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX_NOTE[0], transparent: true, depthWrite: false }));
    scene.add(s);
    noteVolanti.push(s);
  }
  s.material.map = TEX_NOTE[Math.floor(Math.random() * TEX_NOTE.length)];
  s.position.copy(pos);
  s.scale.setScalar(0.12 + Math.random() * 0.06);
  s.userData = { vita: 0, durata: 2.4 + Math.random() * 1.2, vx: (Math.random() - 0.5) * 0.3, fase: Math.random() * 6 };
  s.material.opacity = 0;
  s.visible = true;
}

function aggiornaNote(dt, t) {
  for (const s of noteVolanti) {
    if (!s.visible) continue;
    const u = s.userData;
    u.vita += dt;
    const p = u.vita / u.durata;
    s.position.y += dt * 0.45;
    s.position.x += Math.sin(t * 2 + u.fase) * dt * 0.15 + u.vx * dt;
    s.material.opacity = Math.sin(Math.PI * Math.min(p, 1));
    if (p >= 1) s.visible = false;
  }
}

/* =====================================================================
   Oggetti che escono dal pianoforte
   ===================================================================== */

const texSolchi = texCanvas(512, 512, (x) => {
  x.fillStyle = "#08080a";
  x.fillRect(0, 0, 512, 512);
  for (let r = 70; r < 250; r += 3) {
    x.strokeStyle = `rgba(255,255,255,${0.03 + (r % 9 === 0 ? 0.05 : 0)})`;
    x.beginPath();
    x.arc(256, 256, r, 0, Math.PI * 2);
    x.stroke();
  }
});

const MAT = {
  oro: new THREE.MeshStandardMaterial({ color: 0xe0b45c, metalness: 1, roughness: 0.22, emissive: 0xffa53a, emissiveIntensity: 0.35 }),
  argento: new THREE.MeshStandardMaterial({ color: 0xeceef4, metalness: 1, roughness: 0.14, emissive: 0x8899ff, emissiveIntensity: 0.08 }),
  nero: new THREE.MeshPhysicalMaterial({ color: 0x0a0a0c, roughness: 0.25, clearcoat: 1 }),
  rosso: new THREE.MeshPhysicalMaterial({ color: 0xa3162a, roughness: 0.35, clearcoat: 0.8 }),
  avorio: new THREE.MeshStandardMaterial({ color: 0xf4eedf, roughness: 0.5 }),
  legno: new THREE.MeshPhysicalMaterial({ color: 0x6b3219, roughness: 0.35, clearcoat: 0.9 }),
  verde: new THREE.MeshStandardMaterial({ color: 0x1f6b3e, roughness: 0.4 }),
  solchi: new THREE.MeshPhysicalMaterial({ map: texSolchi, roughness: 0.3, clearcoat: 1 }),
};

const pezzo = (geo, mat, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  return m;
};

function oggNota() {
  const g = new THREE.Group();
  const testa = pezzo(new THREE.SphereGeometry(0.2, 32, 20), MAT.oro, -0.12, -0.35, 0);
  testa.scale.set(1.35, 0.95, 0.95);
  testa.rotation.z = 0.4;
  const gambo = pezzo(new THREE.CylinderGeometry(0.035, 0.035, 0.84, 12), MAT.oro, 0.13, 0.05, 0);
  const coda = pezzo(new THREE.TorusGeometry(0.24, 0.045, 10, 24, Math.PI / 2), MAT.oro, 0.37, 0.47, 0);
  coda.rotation.z = Math.PI;
  g.add(testa, gambo, coda);
  return g;
}

function oggDoppiaNota() {
  const g = new THREE.Group();
  [-0.4, 0.2].forEach((x, i) => {
    const testa = pezzo(new THREE.SphereGeometry(0.19, 32, 20), MAT.oro, x, -0.38 + i * 0.08, 0);
    testa.scale.set(1.35, 0.95, 0.95);
    testa.rotation.z = 0.4;
    const alto = 0.82 - i * 0.05;
    g.add(testa, pezzo(new THREE.CylinderGeometry(0.033, 0.033, alto, 12), MAT.oro, x + 0.23, -0.38 + i * 0.08 + alto / 2, 0));
  });
  const trave = pezzo(new THREE.BoxGeometry(0.66, 0.1, 0.07), MAT.oro, 0.13, 0.45, 0);
  trave.rotation.z = 0.12;
  g.add(trave);
  return g;
}

function oggMetronomo() {
  const g = new THREE.Group();
  const corpo = pezzo(new THREE.CylinderGeometry(0.14, 0.4, 1, 4), MAT.legno);
  corpo.rotation.y = Math.PI / 4;
  const base = pezzo(new THREE.BoxGeometry(0.62, 0.07, 0.62), MAT.nero, 0, -0.53, 0);
  const pendolo = new THREE.Group();
  pendolo.position.set(0, -0.3, 0.27);
  pendolo.add(pezzo(new THREE.BoxGeometry(0.03, 0.78, 0.02), MAT.oro, 0, 0.39, 0));
  pendolo.add(pezzo(new THREE.BoxGeometry(0.11, 0.09, 0.04), MAT.oro, 0, 0.52, 0));
  const scala = pezzo(new THREE.BoxGeometry(0.16, 0.5, 0.01), MAT.avorio, 0, 0.0, 0.205);
  scala.rotation.x = -0.25;
  g.add(corpo, base, scala, pendolo);
  g.userData.anima = (t) => (pendolo.rotation.z = Math.sin(t * 3.2) * 0.45);
  return g;
}

function oggTamburo() {
  const g = new THREE.Group();
  const fusto = pezzo(new THREE.CylinderGeometry(0.42, 0.42, 0.42, 48), MAT.rosso, 0, -0.15, 0);
  const pelle = pezzo(new THREE.CylinderGeometry(0.41, 0.41, 0.012, 48), MAT.avorio, 0, 0.065, 0);
  [0.06, -0.36].forEach((y) => {
    const cerchio = pezzo(new THREE.TorusGeometry(0.42, 0.03, 10, 64), MAT.oro, 0, y, 0);
    cerchio.rotation.x = Math.PI / 2;
    g.add(cerchio);
  });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const corda = pezzo(new THREE.CylinderGeometry(0.008, 0.008, 0.46, 6), MAT.avorio, Math.cos(a) * 0.425, -0.15, Math.sin(a) * 0.425);
    corda.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5);
    g.add(corda);
  }
  [-1, 1].forEach((v) => {
    const b = new THREE.Group();
    b.add(pezzo(new THREE.CylinderGeometry(0.022, 0.03, 0.9, 12), MAT.legno));
    b.add(pezzo(new THREE.SphereGeometry(0.045, 12, 10), MAT.legno, 0, 0.45, 0));
    b.position.set(v * 0.12, 0.35, 0.05);
    b.rotation.z = v * 0.55;
    g.add(b);
  });
  g.add(fusto, pelle);
  return g;
}

function oggVinile() {
  const g = new THREE.Group();
  const disco = new THREE.Group();
  disco.add(new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.025, 72), [MAT.nero, MAT.solchi, MAT.solchi]));
  disco.add(pezzo(new THREE.CylinderGeometry(0.16, 0.16, 0.03, 48), MAT.rosso));
  disco.add(pezzo(new THREE.CylinderGeometry(0.02, 0.02, 0.035, 12), MAT.oro));
  disco.rotation.x = 1.25;
  g.add(disco);
  g.userData.anima = (t) => (disco.rotation.y = t * 2.4);
  return g;
}

function oggCampanella() {
  const g = new THREE.Group();
  g.add(pezzo(new THREE.SphereGeometry(0.36, 40, 28), MAT.oro, 0, -0.1, 0));
  const fascia = pezzo(new THREE.TorusGeometry(0.36, 0.022, 10, 64), MAT.oro, 0, -0.1, 0);
  fascia.rotation.x = Math.PI / 2;
  const fessura = pezzo(new THREE.BoxGeometry(0.42, 0.035, 0.06), MAT.nero, 0, -0.43, 0);
  [-0.21, 0.21].forEach((x) => g.add(pezzo(new THREE.SphereGeometry(0.045, 12, 10), MAT.nero, x, -0.42, 0)));
  const occhiello = pezzo(new THREE.TorusGeometry(0.07, 0.022, 10, 24), MAT.oro, 0, 0.32, 0);
  [-1, 1].forEach((v) => {
    const foglia = pezzo(new THREE.SphereGeometry(0.12, 16, 10), MAT.verde, v * 0.12, 0.3, 0.05);
    foglia.scale.set(1.3, 0.35, 0.6);
    foglia.rotation.z = v * 0.4;
    g.add(foglia);
  });
  [[-0.03, 0.34], [0.04, 0.36], [0, 0.3]].forEach(([x, y]) => g.add(pezzo(new THREE.SphereGeometry(0.045, 12, 10), MAT.rosso, x, y, 0.1)));
  g.add(fascia, fessura, occhiello);
  return g;
}

function oggDiapason() {
  const g = new THREE.Group();
  [-0.13, 0.13].forEach((x) => g.add(pezzo(new THREE.BoxGeometry(0.07, 0.75, 0.07), MAT.argento, x, 0.37, 0)));
  const u = pezzo(new THREE.TorusGeometry(0.13, 0.035, 10, 24, Math.PI), MAT.argento, 0, 0, 0);
  u.rotation.z = Math.PI;
  g.add(u);
  g.add(pezzo(new THREE.CylinderGeometry(0.04, 0.04, 0.42, 12), MAT.argento, 0, -0.34, 0));
  g.add(pezzo(new THREE.SphereGeometry(0.065, 16, 12), MAT.argento, 0, -0.57, 0));
  return g;
}

// Il phon di Paolo: corpo laccato rosa, beccuccio, manico, cavo con spina e getto d'aria calda.
function oggPhon({ cavo = true, particella = 0.36 } = {}) {
  const g = new THREE.Group();
  const phon = new THREE.Group();
  phon.position.y = 0.28;
  g.add(phon);
  const rosa = new THREE.MeshPhysicalMaterial({ color: 0xf27ea0, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.08 });
  const scuro = new THREE.MeshStandardMaterial({ color: 0x1a1a1f, roughness: 0.6 });

  const corpo = pezzo(new THREE.CylinderGeometry(0.2, 0.2, 0.62, 48), rosa);
  corpo.rotation.z = Math.PI / 2;
  const retro = pezzo(new THREE.CylinderGeometry(0.215, 0.2, 0.05, 48), rosa, -0.33, 0, 0);
  retro.rotation.z = Math.PI / 2;
  const griglia = pezzo(new THREE.CircleGeometry(0.17, 40), scuro, -0.357, 0, 0);
  griglia.rotation.y = -Math.PI / 2;
  phon.add(corpo, retro, griglia);
  [0.05, 0.1, 0.15].forEach((r) => {
    const anello = pezzo(new THREE.TorusGeometry(r, 0.008, 6, 40), MAT.argento, -0.36, 0, 0);
    anello.rotation.y = Math.PI / 2;
    phon.add(anello);
  });
  const beccuccio = pezzo(new THREE.CylinderGeometry(0.12, 0.18, 0.24, 40, 1, true), rosa, 0.42, 0, 0);
  beccuccio.rotation.z = -Math.PI / 2;
  beccuccio.material = rosa.clone();
  beccuccio.material.side = THREE.DoubleSide;
  const bocca = pezzo(new THREE.TorusGeometry(0.12, 0.014, 10, 40), MAT.oro, 0.54, 0, 0);
  bocca.rotation.y = Math.PI / 2;
  const fondoBocca = pezzo(new THREE.CircleGeometry(0.12, 32), scuro, 0.5, 0, 0);
  fondoBocca.rotation.y = Math.PI / 2;
  phon.add(beccuccio, bocca, fondoBocca);

  const manico = pezzo(new THREE.CylinderGeometry(0.075, 0.065, 0.5, 32), rosa, -0.06, -0.38, 0);
  manico.rotation.z = 0.25;
  const fondoManico = pezzo(new THREE.SphereGeometry(0.066, 20, 12), rosa, -0.12, -0.62, 0);
  const tasto = pezzo(new THREE.BoxGeometry(0.03, 0.1, 0.05), MAT.oro, 0.01, -0.3, 0);
  tasto.rotation.z = 0.25;
  phon.add(manico, fondoManico, tasto);

  if (cavo) {
    const percorso = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.13, -0.66, 0),
      new THREE.Vector3(-0.2, -0.8, 0.08),
      new THREE.Vector3(0.0, -0.9, 0.18),
      new THREE.Vector3(0.25, -0.82, 0.1),
      new THREE.Vector3(0.35, -0.95, -0.05),
      new THREE.Vector3(0.5, -0.92, -0.12),
    ]);
    phon.add(new THREE.Mesh(new THREE.TubeGeometry(percorso, 48, 0.017, 8), scuro));
    const spina = pezzo(new THREE.BoxGeometry(0.1, 0.06, 0.06), scuro, 0.55, -0.92, -0.13);
    [-0.015, 0.015].forEach((dz) => phon.add(pezzo(new THREE.BoxGeometry(0.06, 0.012, 0.008), MAT.argento, 0.62, -0.92, -0.13 + dz)));
    phon.add(spina);
  }

  // Getto d'aria calda: particelle morbide che escono dal beccuccio e si allargano.
  const NARIA = 140;
  const semi = Array.from({ length: NARIA }, () => ({
    fase: Math.random(),
    vel: 0.8 + Math.random() * 0.7,
    ang: Math.random() * Math.PI * 2,
    apertura: 0.2 + Math.random() * 0.45,
  }));
  const posAria = new Float32Array(NARIA * 3);
  const colAria = new Float32Array(NARIA * 4);
  const geoAria = new THREE.BufferGeometry();
  geoAria.setAttribute("position", new THREE.BufferAttribute(posAria, 3));
  geoAria.setAttribute("color", new THREE.BufferAttribute(colAria, 4)); // rgb + trasparenza
  const aria = new THREE.Points(
    geoAria,
    new THREE.PointsMaterial({
      size: particella,
      map: texPunto,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      premultipliedAlpha: true, // evita i bordi scuri sulla tela trasparente
    })
  );
  aria.frustumCulled = false;
  phon.add(aria);

  const punta = new THREE.Object3D();
  punta.position.set(0.56, 0, 0);
  phon.add(punta);
  g.userData.punta = punta;

  let soffiaFino = 0;
  g.userData.soffia = (secondi) => (soffiaFino = performance.now() / 1000 + secondi);
  g.userData.attiva = g.userData.soffia;
  g.userData.anima = (t) => {
    const ora = performance.now() / 1000;
    const forza = THREE.MathUtils.clamp(soffiaFino - ora, 0, 1); // si spegne nell'ultimo secondo
    phon.rotation.z = Math.sin(t * 1.3) * 0.08 + (Math.random() - 0.5) * 0.04 * forza;
    phon.position.x = (Math.random() - 0.5) * 0.012 * forza;
    semi.forEach((q, i) => {
      const p = (t * q.vel + q.fase) % 1;
      const r = 0.02 + p * q.apertura;
      posAria[i * 3] = 0.58 + p * 1.35;
      posAria[i * 3 + 1] = Math.cos(q.ang + p * 3) * r;
      posAria[i * 3 + 2] = Math.sin(q.ang + p * 3) * r;
      // Caldo vicino al beccuccio, poi si raffredda e svanisce.
      const k = forza * Math.sin(Math.PI * Math.min(p * 1.4, 1)) * (1 - p) * 0.45;
      colAria[i * 4] = 1;
      colAria[i * 4 + 1] = 0.72 + p * 0.25;
      colAria[i * 4 + 2] = 0.45 + p * 0.45;
      colAria[i * 4 + 3] = k;
    });
    geoAria.attributes.position.needsUpdate = true;
    geoAria.attributes.color.needsUpdate = true;
    // Le particelle crescono insieme al phon, qualunque sia la sua scala.
    aria.material.size = particella * g.matrixWorld.getMaxScaleOnAxis();
  };
  return g;
}

// ---------------------------------------------------------------------
// Pelliccia a strati: la stessa forma viene ridisegnata molte volte, ogni
// volta un po' più gonfia, e in ogni strato restano solo le punte dei peli.
// Il canale alfa della texture dice quanto è lungo il pelo in quel punto.
// ---------------------------------------------------------------------
const STRATI_PELO = 30;

function materialePelo({ map = null, colore = 0xffffff, lunghezza, densita, gravita = 0, onda = 0 }) {
  const m = new THREE.MeshStandardMaterial({ color: colore, map, roughness: 0.95 });
  m.defines = { USE_UV: "" };
  const uni = {
    uLung: { value: lunghezza },
    uDens: { value: new THREE.Vector2(densita[0], densita[1]) },
    uStrati: { value: STRATI_PELO },
    uGrav: { value: gravita },
    uOnda: { value: onda },
    uTempo: { value: 0 },
  };
  m.userData.uni = uni;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uni);
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uLung, uStrati, uGrav, uOnda, uTempo;\nvarying float vStrato;")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
#ifdef USE_INSTANCING
  float strato = float(gl_InstanceID + 1) / uStrati;
#else
  float strato = 0.0;
#endif
  vStrato = strato;
  transformed.x += sin(uTempo * 2.2 - uv.x * 4.0) * uOnda * uv.x * uv.x;
  transformed += normalize(objectNormal) * uLung * strato;
  transformed.y -= uGrav * strato * strato;`
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
uniform vec2 uDens;
varying float vStrato;
float hashPelo(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }`
      )
      .replace(
        "#include <map_fragment>",
        `#include <map_fragment>
  float lungPelo = diffuseColor.a;
  if (vStrato > 0.0) {
    vec2 cu = vUv * uDens;
    vec2 cella = floor(cu);
    float h = hashPelo(cella);
    vec2 centro = vec2(hashPelo(cella + 3.7), hashPelo(cella + 9.1)) - 0.5;
    float d = length(fract(cu) - 0.5 - centro * 0.4);
    float lung = (0.5 + 0.5 * h) * lungPelo;
    if (vStrato > lung) discard;
    if (d > 0.62 * (1.0 - vStrato / lung)) discard;
    diffuseColor.rgb *= 0.9 + 0.2 * h;
  }
  // Più scuro alla radice, più chiaro e lucido in punta.
  diffuseColor.rgb *= mix(0.5, 1.08, pow(vStrato, 0.65));
  diffuseColor.a = 1.0;`
      );
  };
  return m;
}

// Una parte del corpo con la pelliccia: la pelle sotto e gli strati di pelo sopra.
function partePelosa(geo, mat, { pos = [0, 0, 0], scala = [1, 1, 1], rot = [0, 0, 0] } = {}) {
  const parte = new THREE.Group();
  parte.position.set(...pos);
  parte.rotation.set(...rot);
  parte.scale.set(...scala);
  parte.add(new THREE.Mesh(geo, mat));
  const strati = new THREE.InstancedMesh(geo, mat, STRATI_PELO);
  strati.frustumCulled = false;
  parte.add(strati);
  return parte;
}

// Sfera pelosa: la lunghezza e la densità del pelo restano uguali in metri,
// qualunque sia la dimensione della sfera.
function sferaPelosa({ raggio, pos, scala = [1, 1, 1], rot, map, colore, pelo = 0.03, gravita = 0.004, seg = [48, 32], cella = 0.0065 }) {
  const r = raggio * (scala[0] + scala[1] + scala[2]) / 3;
  const mat = materialePelo({
    map,
    colore,
    lunghezza: pelo / r,
    densita: [(2 * Math.PI * r) / cella, (Math.PI * r) / cella],
    gravita: gravita / r,
  });
  return partePelosa(new THREE.SphereGeometry(1, seg[0], seg[1]), mat, { pos, scala: scala.map((k) => k * raggio), rot });
}

// Converte una direzione sulla sfera nel punto corrispondente della sua texture.
function puntoSuTexture(dir, w, h) {
  const d = dir.clone().normalize();
  let phi = Math.atan2(d.z, -d.x);
  if (phi < 0) phi += Math.PI * 2;
  return [(phi / (Math.PI * 2)) * w, (Math.acos(d.y) / Math.PI) * h];
}

function macchia(x, cx, cy, rx, ry, colore, alfa) {
  x.save();
  x.translate(cx, cy);
  x.scale(rx / ry, 1);
  const gr = x.createRadialGradient(0, 0, 0, 0, 0, ry);
  gr.addColorStop(0, `rgba(${colore},${alfa})`);
  gr.addColorStop(0.5, `rgba(${colore},${alfa * 0.7})`);
  gr.addColorStop(1, `rgba(${colore},0)`);
  x.fillStyle = gr;
  x.beginPath();
  x.arc(0, 0, ry, 0, Math.PI * 2);
  x.fill();
  x.restore();
}

// Texture di un colore (con leggere variazioni) e pelo lungo ovunque.
const texPelo = (colori, verticale = true) =>
  texCanvas(256, 256, (x, w, h) => {
    const gr = verticale ? x.createLinearGradient(0, 0, 0, h) : x.createLinearGradient(0, 0, w, 0);
    colori.forEach((c, i) => gr.addColorStop(i / (colori.length - 1), c));
    x.fillStyle = gr;
    x.fillRect(0, 0, w, h);
  });

// Iride azzurra con pupilla grande, venature e bordo scuro, come negli occhi di Frankie.
const texIride = texCanvas(256, 256, (x, w) => {
  const c = w / 2;
  x.fillStyle = "#0b0a12";
  x.fillRect(0, 0, w, w);
  const gr = x.createRadialGradient(c, c, 30, c, c, 124);
  gr.addColorStop(0, "#d4ecfb");
  gr.addColorStop(0.45, "#9cc9ee");
  gr.addColorStop(0.85, "#5a86b8");
  gr.addColorStop(1, "#1d2a44");
  x.fillStyle = gr;
  x.beginPath();
  x.arc(c, c, 124, 0, Math.PI * 2);
  x.fill();
  for (let i = 0; i < 160; i++) {
    const a = Math.random() * Math.PI * 2;
    x.strokeStyle = Math.random() > 0.5 ? "rgba(235,248,255,0.25)" : "rgba(40,70,120,0.25)";
    x.lineWidth = 1 + Math.random() * 1.5;
    x.beginPath();
    x.moveTo(c + Math.cos(a) * 66, c + Math.sin(a) * 66);
    x.lineTo(c + Math.cos(a) * (95 + Math.random() * 25), c + Math.sin(a) * (95 + Math.random() * 25));
    x.stroke();
  }
  const pup = x.createRadialGradient(c, c, 0, c, c, 52);
  pup.addColorStop(0, "#050408");
  pup.addColorStop(0.85, "#120c16");
  pup.addColorStop(1, "rgba(18,12,22,0)");
  x.fillStyle = pup;
  x.beginPath();
  x.arc(c, c, 52, 0, Math.PI * 2);
  x.fill();
});

// Frankie Frankuzzo, il gatto di Paolo: un Ragdoll seduto, pelo crema lungo,
// maschera, orecchie e coda grigio-azzurre, occhi azzurri.
function oggGatto() {
  const g = new THREE.Group();
  const gatto = new THREE.Group();
  gatto.scale.setScalar(1.05);
  gatto.position.y = 0.04;
  g.add(gatto);
  const materialiPelo = [];
  const aggiungi = (parte, padre = gatto) => {
    padre.add(parte);
    parte.traverse((o) => o.material?.userData?.uni && materialiPelo.push(o.material));
    return parte;
  };

  const crema = texPelo(["#e3d9cc", "#efe7dc", "#f4eee6"]);
  const bianco = texPelo(["#f1ebe2", "#f8f4ee"]);

  // Corpo seduto: busto, cosce, zampe anteriori e la gorgiera sul petto.
  const busto = aggiungi(sferaPelosa({ raggio: 1, scala: [0.28, 0.36, 0.3], pos: [0, -0.2, -0.04], rot: [-0.22, 0, 0], map: crema, pelo: 0.05 }));
  aggiungi(sferaPelosa({ raggio: 1, scala: [0.24, 0.28, 0.2], pos: [0, -0.04, 0.12], rot: [0.2, 0, 0], map: bianco, pelo: 0.065, gravita: 0.02 }));
  [-1, 1].forEach((v) => {
    aggiungi(sferaPelosa({ raggio: 1, scala: [0.15, 0.17, 0.24], pos: [v * 0.17, -0.43, -0.06], map: crema, pelo: 0.045 }));
    const zampa = new THREE.CapsuleGeometry(1, 2.4, 8, 24);
    const matZampa = materialePelo({ map: bianco, lunghezza: 0.03 / 0.055, densita: [(2 * Math.PI * 0.055) / 0.006, 0.4 / 0.006], gravita: 0.1 });
    aggiungi(partePelosa(zampa, matZampa, { pos: [v * 0.085, -0.38, 0.16], scala: [0.055, 0.075, 0.055], rot: [0.08, 0, v * -0.04] }));
    aggiungi(sferaPelosa({ raggio: 1, scala: [0.065, 0.045, 0.085], pos: [v * 0.09, -0.59, 0.2], map: bianco, pelo: 0.015, seg: [24, 16] }));
  });

  // Coda a piumino: parte da dietro e si avvolge davanti alle zampe.
  const percorso = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.52, -0.3),
    new THREE.Vector3(0.24, -0.58, -0.22),
    new THREE.Vector3(0.32, -0.6, 0.02),
    new THREE.Vector3(0.24, -0.61, 0.22),
    new THREE.Vector3(0.06, -0.61, 0.32),
  ]);
  const coda = new THREE.TubeGeometry(percorso, 64, 0.045, 16);
  const matCoda = materialePelo({
    map: texPelo(["#c9c2ba", "#8d8f9b", "#6f7382"], false),
    lunghezza: 0.075,
    densita: [1 / 0.006, (2 * Math.PI * 0.045) / 0.006],
    gravita: 0.03,
    onda: 0.035,
  });
  aggiungi(partePelosa(coda, matCoda));

  // Testa: la maschera grigia, la fronte e le zone a pelo corto sono dipinte sulla texture.
  const testa = new THREE.Group();
  testa.position.set(0, 0.26, 0.1);
  gatto.add(testa);
  const SCALA_TESTA = new THREE.Vector3(0.235, 0.205, 0.21);
  const dirOcchi = [-1, 1].map((v) => new THREE.Vector3(v * 0.42, 0.12, 0.9).normalize());
  const texTesta = texCanvas(1024, 512, (x, w, h) => {
    x.fillStyle = "#ece4d8";
    x.fillRect(0, 0, w, h);
    const punto = (dx, dy, dz) => puntoSuTexture(new THREE.Vector3(dx, dy, dz), w, h);
    const [mx, my] = punto(0, -0.05, 1);
    macchia(x, mx, my, 150, 120, "122,126,140", 1); // maschera
    macchia(x, mx, my + 10, 80, 80, "96,100,114", 1); // centro più scuro intorno al naso
    const [fx, fy] = punto(0, 0.6, 0.8);
    macchia(x, fx, fy, 70, 40, "150,152,164", 0.7); // ombra sulla fronte
    [-1, 1].forEach((v) => {
      const [ox, oy] = punto(v * 0.75, 0.35, 0.2);
      macchia(x, ox, oy, 70, 60, "140,143,156", 0.8); // verso le orecchie
    });
    // Pelo corto (alfa basso) intorno a occhi e naso, più lungo sulle guance.
    const img = x.getImageData(0, 0, w, h);
    const corto = [...dirOcchi.map((d) => [puntoSuTexture(d, w, h), 34, 0.12]), [punto(0, -0.25, 1), 70, 0.25]];
    for (let py = 0; py < h; py++)
      for (let px = 0; px < w; px++) {
        let a = 1;
        corto.forEach(([[cx, cy], r, min]) => {
          const d = Math.hypot(px - cx, (py - cy) * 1.3) / r;
          if (d < 1.6) a = Math.min(a, min + (1 - min) * THREE.MathUtils.smoothstep(d, 0.6, 1.6));
        });
        img.data[(py * w + px) * 4 + 3] = Math.round(a * 255);
      }
    x.putImageData(img, 0, 0);
  });
  texTesta.premultiplyAlpha = false;
  const cranio = aggiungi(
    sferaPelosa({ raggio: 1, scala: SCALA_TESTA.toArray(), map: texTesta, pelo: 0.035, gravita: 0.006, seg: [64, 48], cella: 0.0055 }),
    testa
  );
  // Guance soffici e cuscinetti dei baffi.
  [-1, 1].forEach((v) => {
    aggiungi(sferaPelosa({ raggio: 1, scala: [0.1, 0.085, 0.1], pos: [v * 0.13, -0.08, 0.03], map: texPelo(["#dcd5cb", "#b9b6b5"]), pelo: 0.045, gravita: 0.015, seg: [32, 24] }), testa);
    aggiungi(sferaPelosa({ raggio: 1, scala: [0.036, 0.03, 0.032], pos: [v * 0.036, -0.088, 0.17], map: texPelo(["#8f919c", "#a3a3ab"]), pelo: 0.016, seg: [24, 16], cella: 0.004 }), testa);
  });
  aggiungi(sferaPelosa({ raggio: 1, scala: [0.04, 0.03, 0.035], pos: [0, -0.13, 0.165], map: texPelo(["#9a9aa3", "#c8c4c0"]), pelo: 0.008, seg: [24, 16], cella: 0.004 }), testa);

  // Naso grigio scuro, lucido.
  const naso = pezzo(new THREE.SphereGeometry(1, 24, 16), new THREE.MeshPhysicalMaterial({ color: 0x55515c, roughness: 0.45, clearcoat: 0.5 }), 0, -0.045, 0.205);
  naso.scale.set(0.027, 0.018, 0.016);
  testa.add(naso);

  // Occhi: iride disegnata sotto una cornea trasparente che riflette la luce.
  const occhi = [];
  dirOcchi.forEach((d) => {
    const occhio = new THREE.Group();
    occhio.position.copy(d).multiply(SCALA_TESTA).multiplyScalar(0.93);
    const guardo = new THREE.Vector3(d.x * 0.6, d.y * 0.3, 1);
    occhio.rotation.set(-Math.atan2(guardo.y, Math.hypot(guardo.x, guardo.z)), Math.atan2(guardo.x, guardo.z), 0, "YXZ");
    const bulbo = pezzo(new THREE.SphereGeometry(0.046, 32, 24), new THREE.MeshStandardMaterial({ map: texIride, roughness: 0.4, emissive: 0x2a4a70, emissiveIntensity: 0.25 }));
    bulbo.rotation.y = -Math.PI / 2; // porta il centro della texture davanti
    bulbo.scale.set(1, 0.92, 0.75);
    const cornea = pezzo(
      new THREE.SphereGeometry(0.048, 32, 24),
      new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.02, metalness: 0, clearcoat: 1, transparent: true, opacity: 0.12, depthWrite: false }),
      0,
      0,
      0.004
    );
    cornea.scale.set(1, 0.92, 0.78);
    occhio.add(bulbo, cornea);
    testa.add(occhio);
    occhi.push(occhio);
  });

  // Orecchie grigie, larghe alla base, con ciuffi chiari all'interno.
  const orecchie = [];
  [-1, 1].forEach((v) => {
    const orecchio = new THREE.Group();
    orecchio.position.set(v * 0.145, 0.145, -0.01);
    orecchio.rotation.set(-0.15, v * -0.35, v * -0.42);
    const cono = new THREE.ConeGeometry(1, 1, 32, 8, true);
    const matFuori = materialePelo({ map: texPelo(["#6f7280", "#80838f"]), lunghezza: 0.012 / 0.07, densita: [(2 * Math.PI * 0.07) / 0.005, 0.12 / 0.005] });
    aggiungi(partePelosa(cono, matFuori, { pos: [0, 0.055, 0], scala: [0.075, 0.12, 0.035] }), orecchio);
    const dentro = pezzo(new THREE.ConeGeometry(1, 1, 24), new THREE.MeshStandardMaterial({ color: 0xc8b2ae, roughness: 0.8 }), 0, 0.045, 0.012);
    dentro.scale.set(0.055, 0.095, 0.02);
    orecchio.add(dentro);
    const matCiuffo = materialePelo({ map: bianco, lunghezza: 0.6, densita: [50, 20], gravita: -0.2 });
    aggiungi(partePelosa(new THREE.SphereGeometry(1, 16, 12), matCiuffo, { pos: [0, 0.02, 0.02], scala: [0.03, 0.03, 0.015] }), orecchio);
    testa.add(orecchio);
    orecchie.push(orecchio);
  });

  // Baffi lunghi e sottili, leggermente curvi.
  const matBaffi = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.75 });
  [-1, 1].forEach((v) => {
    for (let k = 0; k < 5; k++) {
      const y0 = -0.07 - k * 0.008;
      const a = (k - 2) * 0.12;
      const curva = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(v * 0.05, y0 - 0.01, 0.2),
        new THREE.Vector3(v * 0.18, y0 + a * 0.15, 0.22),
        new THREE.Vector3(v * 0.32, y0 - 0.04 + a * 0.5, 0.16)
      );
      testa.add(new THREE.Mesh(new THREE.TubeGeometry(curva, 12, 0.0012, 4), matBaffi));
    }
  });

  let attivoFino = 0;
  let prossimoBattito = 2;
  g.userData.attiva = (secondi) => (attivoFino = performance.now() / 1000 + secondi);
  g.userData.oscilla = true; // guarda verso chi guarda invece di girare
  g.userData.anima = (t) => {
    const attivo = performance.now() / 1000 < attivoFino;
    materialiPelo.forEach((m) => (m.userData.uni.uTempo.value = t * (attivo ? 2.5 : 1)));
    // Respiro.
    const respiro = 1 + Math.sin(t * 2.4) * 0.015;
    busto.scale.set(0.28 * respiro, 0.36, 0.3 * respiro);
    // La testa ondeggia piano, e si alza quando miagola.
    testa.rotation.z = THREE.MathUtils.lerp(testa.rotation.z, 0.14 + Math.sin(t * 0.7) * 0.05, 0.06);
    testa.rotation.x = THREE.MathUtils.lerp(testa.rotation.x, attivo ? -0.32 : Math.sin(t * 0.5) * 0.04, 0.1);
    testa.rotation.y = THREE.MathUtils.lerp(testa.rotation.y, Math.sin(t * 0.33) * 0.15, 0.05);
    orecchie.forEach((o, i) => (o.rotation.x = -0.15 + (attivo ? -0.2 : 0) + Math.max(0, Math.sin(t * 4 + i * 2)) ** 30 * 0.35));
    // Battito di ciglia ogni tanto.
    if (t > prossimoBattito + 0.16) prossimoBattito = t + 2.5 + Math.random() * 3;
    const chiuso = t > prossimoBattito ? 0.08 : 1;
    occhi.forEach((o) => (o.scale.y = THREE.MathUtils.lerp(o.scale.y, chiuso, 0.5)));
  };
  return g;
}

// L'ultimo iPhone, quello che Paolo avrà sicuramente prima di tutti.
function oggTelefono() {
  const g = new THREE.Group();
  const tel = new THREE.Group();
  g.add(tel);
  const L = 0.52, A = 1.06, R = 0.085, SP = 0.045;
  const sagoma = (l, a, r) => {
    const s = new THREE.Shape();
    s.moveTo(-l / 2 + r, -a / 2);
    s.lineTo(l / 2 - r, -a / 2);
    s.quadraticCurveTo(l / 2, -a / 2, l / 2, -a / 2 + r);
    s.lineTo(l / 2, a / 2 - r);
    s.quadraticCurveTo(l / 2, a / 2, l / 2 - r, a / 2);
    s.lineTo(-l / 2 + r, a / 2);
    s.quadraticCurveTo(-l / 2, a / 2, -l / 2, a / 2 - r);
    s.lineTo(-l / 2, -a / 2 + r);
    s.quadraticCurveTo(-l / 2, -a / 2, -l / 2 + r, -a / 2);
    return s;
  };
  // Le UV vanno da 0 a 1 su tutta la sagoma, così la texture la copre per intero.
  const pianoSagoma = (l, a, r) => {
    const geo = new THREE.ShapeGeometry(sagoma(l, a, r), 12);
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / l + 0.5, pos.getY(i) / a + 0.5);
    return geo;
  };

  const titanio = new THREE.MeshPhysicalMaterial({ color: 0xc9bba6, metalness: 1, roughness: 0.32, clearcoat: 0.4 });
  const telaio = new THREE.Mesh(
    new THREE.ExtrudeGeometry(sagoma(L - 0.02, A - 0.02, R), { depth: SP - 0.02, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 4, curveSegments: 16 }),
    titanio
  );
  telaio.position.z = -(SP - 0.02) / 2;
  tel.add(telaio);

  // Retro in vetro satinato con il blocco delle tre fotocamere.
  const retro = new THREE.Mesh(pianoSagoma(L - 0.03, A - 0.03, R - 0.01), new THREE.MeshPhysicalMaterial({ color: 0xd8ccb8, roughness: 0.55, clearcoat: 0.3 }));
  retro.position.z = -SP / 2 - 0.0015;
  retro.rotation.y = Math.PI;
  tel.add(retro);
  const blocco = new THREE.Mesh(
    new THREE.ExtrudeGeometry(sagoma(0.24, 0.24, 0.06), { depth: 0.012, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 3 }),
    new THREE.MeshPhysicalMaterial({ color: 0xcfc2ad, roughness: 0.2, metalness: 0.4, clearcoat: 1 })
  );
  blocco.position.set(-0.1, 0.33, -SP / 2 - 0.016);
  tel.add(blocco);
  const lente = (x, y) => {
    const anello = pezzo(new THREE.CylinderGeometry(0.048, 0.048, 0.026, 32), titanio, x, y, -SP / 2 - 0.03);
    anello.rotation.x = Math.PI / 2;
    const vetro = pezzo(new THREE.CylinderGeometry(0.036, 0.036, 0.028, 32), new THREE.MeshPhysicalMaterial({ color: 0x0c0d18, roughness: 0.05, clearcoat: 1, metalness: 0.3 }), x, y, -SP / 2 - 0.031);
    vetro.rotation.x = Math.PI / 2;
    const riflesso = pezzo(new THREE.CircleGeometry(0.012, 16), new THREE.MeshBasicMaterial({ color: 0x5a6cff, transparent: true, opacity: 0.5 }), x + 0.01, y + 0.01, -SP / 2 - 0.0455);
    riflesso.rotation.y = Math.PI;
    tel.add(anello, vetro, riflesso);
  };
  lente(-0.155, 0.385);
  lente(-0.155, 0.275);
  lente(-0.05, 0.33);
  const flash = pezzo(new THREE.CircleGeometry(0.016, 16), new THREE.MeshStandardMaterial({ color: 0xfff3d6, emissive: 0xffe9b0, emissiveIntensity: 0.3 }), -0.04, 0.41, -SP / 2 - 0.0285);
  flash.rotation.y = Math.PI;
  tel.add(flash);

  // Tasti laterali.
  [[L / 2 + 0.004, 0.22, 0.12], [-L / 2 - 0.004, 0.27, 0.07], [-L / 2 - 0.004, 0.15, 0.1], [-L / 2 - 0.004, 0.03, 0.1], [L / 2 + 0.004, -0.06, 0.09]].forEach(([x, y, a]) =>
    tel.add(pezzo(new THREE.BoxGeometry(0.012, a, 0.022), titanio, x, y, 0))
  );

  // Schermo: sfondo con Frankie, ora, data e una notifica della Bambina pazza.
  const tela = document.createElement("canvas");
  tela.width = 512;
  tela.height = 1040;
  const ctx = tela.getContext("2d");
  const texSchermo = new THREE.CanvasTexture(tela);
  texSchermo.colorSpace = THREE.SRGBColorSpace;
  texSchermo.anisotropy = 4;
  const disegnaSchermo = (foto, notifica) => {
    const w = tela.width, h = tela.height;
    ctx.fillStyle = "#1b1d2a";
    ctx.fillRect(0, 0, w, h);
    if (foto) {
      const k = Math.max(w / foto.width, h / foto.height);
      ctx.drawImage(foto, (w - foto.width * k) / 2, (h - foto.height * k) / 2, foto.width * k, foto.height * k);
    }
    const ombra = ctx.createLinearGradient(0, 0, 0, h * 0.4);
    ombra.addColorStop(0, "rgba(0,0,0,0.45)");
    ombra.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = ombra;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#fff";
    ctx.textAlign = "center";
    ctx.font = "500 26px Inter, system-ui, sans-serif";
    ctx.fillText("giovedì 24 dicembre", w / 2, 150);
    ctx.font = "600 128px Inter, system-ui, sans-serif";
    ctx.fillText("23:59", w / 2, 270);
    if (notifica) {
      ctx.fillStyle = "rgba(245,240,232,0.86)";
      ctx.beginPath();
      ctx.roundRect(28, 330, w - 56, 108, 26);
      ctx.fill();
      ctx.fillStyle = "#c23a45";
      ctx.beginPath();
      ctx.roundRect(48, 352, 64, 64, 15);
      ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.font = "600 36px Inter, system-ui, sans-serif";
      ctx.fillText("B", 80, 397);
      ctx.textAlign = "left";
      ctx.fillStyle = "#16161c";
      ctx.font = "600 26px Inter, system-ui, sans-serif";
      ctx.fillText("La Bambina pazza", 130, 378);
      ctx.fillStyle = "#3b3b44";
      ctx.font = "400 24px Inter, system-ui, sans-serif";
      ctx.fillText("Buon Natale, Paolo!", 130, 412);
    }
    // Isola nera in alto.
    ctx.fillStyle = "#000";
    ctx.beginPath();
    ctx.roundRect(w / 2 - 70, 26, 140, 40, 20);
    ctx.fill();
    texSchermo.needsUpdate = true;
  };
  let foto = null;
  let notifica = false;
  disegnaSchermo(null, false);
  const img = new Image();
  img.onload = () => {
    foto = img;
    disegnaSchermo(foto, notifica);
  };
  img.src = "img/frankie-iphone.jpg";

  const vetroNero = new THREE.Mesh(pianoSagoma(L - 0.022, A - 0.022, R - 0.008), new THREE.MeshPhysicalMaterial({ color: 0x050507, roughness: 0.05, clearcoat: 1 }));
  vetroNero.position.z = SP / 2 + 0.001;
  const schermoMat = new THREE.MeshBasicMaterial({ map: texSchermo, color: 0xcfcfcf, toneMapped: false });
  const schermo = new THREE.Mesh(pianoSagoma(L - 0.05, A - 0.05, R - 0.02), schermoMat);
  schermo.position.z = SP / 2 + 0.002;
  tel.add(vetroNero, schermo);

  let attivoFino = 0;
  g.userData.attiva = (secondi) => {
    attivoFino = performance.now() / 1000 + secondi;
    if (!notifica) {
      notifica = true;
      disegnaSchermo(foto, true);
    }
  };
  // Resta qualche secondo con lo schermo davanti, poi si gira e mostra le fotocamere.
  g.userData.giro = (t) => {
    const k = t * 0.22;
    const f = THREE.MathUtils.smoothstep(k % 1, 0.75, 1);
    return Math.PI * (Math.floor(k) + f) + Math.sin(t * 0.8) * 0.3;
  };
  g.userData.anima = (t) => {
    const resta = attivoFino - performance.now() / 1000;
    // Vibra a impulsi, come quando arriva un messaggio.
    const vibra = resta > 0 && Math.sin(resta * 20) > 0 ? 1 : 0;
    tel.position.x = (Math.random() - 0.5) * 0.02 * vibra;
    tel.rotation.z = Math.sin(t * 0.9) * 0.08 + (Math.random() - 0.5) * 0.05 * vibra;
    tel.rotation.x = -0.12;
    schermoMat.color.setScalar(resta > 0 ? 1 : 0.8);
  };
  return g;
}

// La moka di Paolo, modellata sulle proporzioni di una moka classica da 3 tazze:
// caldaia e raccoglitore ottagonali torniti, vita filettata, coperchio a cupola,
// beccuccio a punta, manico in bachelite, valvola in ottone e alluminio spazzolato.
// Quando parte la suspense fa il rituale di Paolo: sguardi sospettosi, pausa, inchino.
const texAlluminio = texCanvas(512, 512, (x, w, h) => {
  x.fillStyle = "#d9dbde";
  x.fillRect(0, 0, w, h);
  // Spazzolatura orizzontale, cioè intorno alla moka.
  for (let i = 0; i < 1400; i++) {
    const y = Math.random() * h;
    x.strokeStyle = Math.random() > 0.5 ? "rgba(255,255,255,0.18)" : "rgba(90,95,105,0.12)";
    x.lineWidth = Math.random() * 1.2 + 0.3;
    x.beginPath();
    x.moveTo(Math.random() * w, y);
    x.lineTo(Math.random() * w, y + (Math.random() - 0.5) * 2);
    x.stroke();
  }
  // Base scurita dal fuoco.
  const fuoco = x.createLinearGradient(0, h, 0, h * 0.9);
  fuoco.addColorStop(0, "rgba(70,50,35,0.4)");
  fuoco.addColorStop(0.4, "rgba(110,90,70,0.12)");
  fuoco.addColorStop(1, "rgba(110,90,70,0)");
  x.fillStyle = fuoco;
  x.fillRect(0, 0, w, h);
});
const texSpazzolato = texCanvas(512, 512, (x, w, h) => {
  x.fillStyle = "#6a6a6a";
  x.fillRect(0, 0, w, h);
  for (let i = 0; i < 2000; i++) {
    const y = Math.random() * h;
    const c = 80 + Math.random() * 90;
    x.strokeStyle = `rgba(${c},${c},${c},0.5)`;
    x.lineWidth = Math.random() + 0.3;
    x.beginPath();
    x.moveTo(Math.random() * w, y);
    x.lineTo(Math.random() * w, y);
    x.stroke();
  }
});
texSpazzolato.colorSpace = THREE.NoColorSpace;

function oggMoka() {
  const g = new THREE.Group();
  const moka = new THREE.Group();
  moka.scale.setScalar(1.1);
  g.add(moka);
  const corpo = new THREE.Group();
  corpo.position.y = -0.52;
  moka.add(corpo);

  const alluminio = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: texAlluminio,
    roughnessMap: texSpazzolato,
    metalness: 0.7,
    roughness: 0.36,
    clearcoat: 0.25,
    clearcoatRoughness: 0.3,
    flatShading: true,
    side: THREE.DoubleSide,
  });
  const bachelite = new THREE.MeshPhysicalMaterial({ color: 0x0c0c0e, roughness: 0.35, clearcoat: 0.8, clearcoatRoughness: 0.2 });
  const ottone = new THREE.MeshPhysicalMaterial({ color: 0xd2a85a, metalness: 1, roughness: 0.3 });
  const tornito = (punti, mat, lati = 8) =>
    new THREE.Mesh(new THREE.LatheGeometry(punti.map(([r, y]) => new THREE.Vector2(r, y)), lati, Math.PI / 8), mat);

  // Caldaia (si stringe verso l'alto), vita filettata, raccoglitore (si allarga), bordo.
  corpo.add(
    tornito(
      [
        [0, 0], [0.25, 0], [0.266, 0.006], [0.274, 0.022], [0.272, 0.04], [0.262, 0.12], [0.246, 0.24],
        [0.228, 0.34], [0.214, 0.395], [0.206, 0.41], [0.212, 0.414], [0.216, 0.42], [0.216, 0.428],
        [0.212, 0.432], [0.216, 0.436], [0.216, 0.444], [0.212, 0.448], [0.216, 0.452], [0.216, 0.462],
        [0.206, 0.468], [0.198, 0.472], [0.2, 0.49], [0.208, 0.54], [0.22, 0.62], [0.234, 0.71],
        [0.248, 0.8], [0.258, 0.865], [0.262, 0.885], [0.27, 0.89], [0.273, 0.898], [0.27, 0.905],
      ],
      alluminio
    )
  );
  // Coperchio a cupola schiacciata e pomello nero.
  const coperchio = new THREE.Group();
  coperchio.add(
    tornito([[0.27, 0.905], [0.274, 0.912], [0.268, 0.922], [0.235, 0.94], [0.18, 0.958], [0.11, 0.972], [0.05, 0.978], [0, 0.979]], alluminio)
  );
  coperchio.add(tornito([[0, 0.975], [0.034, 0.975], [0.042, 0.985], [0.044, 1.0], [0.038, 1.022], [0.022, 1.032], [0, 1.034]], bachelite, 24));
  corpo.add(coperchio);

  // Beccuccio a punta sul davanti, leggermente rivolto in su.
  const becco = new THREE.Shape();
  becco.moveTo(-0.115, 0);
  becco.quadraticCurveTo(-0.03, -0.06, 0, -0.15);
  becco.quadraticCurveTo(0.03, -0.06, 0.115, 0);
  becco.closePath();
  const beccuccio = new THREE.Mesh(
    new THREE.ExtrudeGeometry(becco, { depth: 0.045, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.006, bevelSegments: 3, curveSegments: 12 }),
    alluminio
  );
  beccuccio.rotation.x = -Math.PI / 2 + 0.14;
  beccuccio.position.set(0, 0.85, 0.215);
  corpo.add(beccuccio);

  // Manico in bachelite: sagoma laterale con il foro, estrusa e smussata.
  const manico = new THREE.Shape();
  manico.moveTo(0, 0.53);
  manico.lineTo(0.02, 0.87);
  manico.quadraticCurveTo(0.03, 0.915, 0.09, 0.915);
  manico.lineTo(0.2, 0.9);
  manico.quadraticCurveTo(0.255, 0.89, 0.25, 0.83);
  manico.lineTo(0.215, 0.53);
  manico.quadraticCurveTo(0.205, 0.47, 0.15, 0.48);
  manico.lineTo(0.05, 0.5);
  manico.quadraticCurveTo(0.005, 0.505, 0, 0.53);
  const foro = new THREE.Path();
  foro.moveTo(0.07, 0.57);
  foro.lineTo(0.15, 0.56);
  foro.quadraticCurveTo(0.165, 0.56, 0.168, 0.58);
  foro.lineTo(0.185, 0.8);
  foro.quadraticCurveTo(0.186, 0.825, 0.16, 0.826);
  foro.lineTo(0.09, 0.83);
  foro.quadraticCurveTo(0.075, 0.83, 0.074, 0.81);
  foro.lineTo(0.07, 0.57);
  manico.holes.push(foro);
  const maniglia = new THREE.Mesh(
    new THREE.ExtrudeGeometry(manico, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.014, bevelSize: 0.012, bevelSegments: 5, curveSegments: 16 }),
    bachelite
  );
  maniglia.rotation.y = Math.PI / 2;
  maniglia.position.set(-0.025, 0, -0.205);
  corpo.add(maniglia);
  // Cerniera del coperchio sopra il manico.
  const cerniera = pezzo(new THREE.CylinderGeometry(0.014, 0.014, 0.08, 16), alluminio, 0, 0.912, -0.262);
  cerniera.rotation.z = Math.PI / 2;
  corpo.add(cerniera);

  // Valvola di sicurezza in ottone sul fianco della caldaia.
  const valvola = new THREE.Group();
  valvola.position.set(0.232, 0.24, 0);
  valvola.rotation.z = -Math.PI / 2;
  valvola.add(pezzo(new THREE.CylinderGeometry(0.03, 0.03, 0.018, 6), ottone, 0, 0.01, 0));
  valvola.add(pezzo(new THREE.CylinderGeometry(0.016, 0.02, 0.022, 20), ottone, 0, 0.03, 0));
  valvola.add(pezzo(new THREE.SphereGeometry(0.009, 12, 8), ottone, 0, 0.044, 0));
  valvola.rotation.y = Math.PI / 8; // sulla faccia piatta
  const supporto = new THREE.Group();
  supporto.rotation.y = -Math.PI / 8 + Math.PI / 8;
  supporto.add(valvola);
  corpo.add(supporto);

  // Il quadretto dietro la moka: Paolo che fa la mossa, in loop. I 48 fotogrammi
  // del video stanno in un'unica immagine (8 x 6) e si scorrono a 12 al secondo:
  // funziona anche sui telefoni, dove i video che partono da soli vengono spesso bloccati.
  const COLONNE = 8, RIGHE = 6, FOTOGRAMMI = 48;
  const texVideo = new THREE.TextureLoader().load("img/kaffe-fotogrammi.jpg");
  texVideo.colorSpace = THREE.SRGBColorSpace;
  texVideo.repeat.set(1 / COLONNE, 1 / RIGHE);
  const quadro = new THREE.Group();
  quadro.position.set(0.82, 0.08, -0.15);
  quadro.rotation.set(-0.06, -0.35, 0);
  const LQ = 0.72; // lato della foto
  const tela = new THREE.Mesh(new THREE.PlaneGeometry(LQ, LQ), new THREE.MeshBasicMaterial({ map: texVideo, color: 0xdddddd, toneMapped: false }));
  tela.position.z = 0.012;
  const passe = pezzo(new THREE.BoxGeometry(LQ + 0.1, LQ + 0.1, 0.02), new THREE.MeshStandardMaterial({ color: 0xf1e8d6, roughness: 0.9 }));
  quadro.add(passe, tela);
  // Cornice dorata a listelli smussati.
  const cornice = new THREE.MeshPhysicalMaterial({ color: 0xc9a14f, metalness: 1, roughness: 0.32, clearcoat: 0.6 });
  const LC = LQ + 0.1;
  [[0, LC / 2, LC + 0.12, 0.06], [0, -LC / 2, LC + 0.12, 0.06], [LC / 2, 0, 0.06, LC], [-LC / 2, 0, 0.06, LC]].forEach(([x, y, w, h]) => {
    const listello = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.05), cornice);
    listello.position.set(x, y, 0.015);
    quadro.add(listello);
    const filetto = new THREE.Mesh(new THREE.BoxGeometry(w > h ? w - 0.06 : 0.012, h > w ? h - 0.06 : 0.012, 0.012), MAT.oro);
    filetto.position.set(x * 0.9, y * 0.9, 0.042);
    quadro.add(filetto);
  });
  // Piedino dietro, come una cornice da appoggio.
  const piede = pezzo(new THREE.BoxGeometry(0.07, 0.7, 0.02), cornice, 0, -0.2, -0.16);
  piede.rotation.x = 0.45;
  quadro.add(piede);
  g.add(quadro);
  g.userData.quadro = quadro;
  g.userData.latoQuadro = LC + 0.06;

  // Vapore che esce dal beccuccio.
  const NVAP = 70;
  const semi = Array.from({ length: NVAP }, () => ({ fase: Math.random(), vel: 0.45 + Math.random() * 0.4, dx: (Math.random() - 0.5) * 0.25, dz: Math.random() * 0.12 }));
  const posVap = new Float32Array(NVAP * 3);
  const colVap = new Float32Array(NVAP * 4);
  const geoVap = new THREE.BufferGeometry();
  geoVap.setAttribute("position", new THREE.BufferAttribute(posVap, 3));
  geoVap.setAttribute("color", new THREE.BufferAttribute(colVap, 4));
  const vapore = new THREE.Points(
    geoVap,
    new THREE.PointsMaterial({ size: 0.3, map: texPunto, vertexColors: true, transparent: true, depthWrite: false, premultipliedAlpha: true })
  );
  vapore.frustumCulled = false;
  corpo.add(vapore);

  let inizio = -99;
  g.userData.attiva = () => (inizio = performance.now() / 1000);
  g.userData.oscilla = true;
  g.userData.anima = (t) => {
    const f = Math.floor(t * 12) % FOTOGRAMMI;
    texVideo.offset.set((f % COLONNE) / COLONNE, 1 - (Math.floor(f / COLONNE) + 1) / RIGHE);
    const p = performance.now() / 1000 - inizio;
    // Il rituale (vedi SUSPENSE_CAFFE): sguardi a destra e a sinistra, pausa, inchino.
    // A riposo resta quasi di profilo, così si vedono beccuccio e manico.
    let giro = 1.25 + Math.sin(t * 0.8) * 0.12;
    let inchino = 0;
    if (p < SUSPENSE_CAFFE) {
      const sguardi = [2.0, 0.5, 1.8, 1.25];
      const k = Math.min(Math.floor(p / 0.6), sguardi.length - 1);
      giro = sguardi[k];
      inchino = k === 3 ? -0.12 : 0;
    } else if (p < SUSPENSE_CAFFE + 1.2) {
      inchino = 0.5 * Math.sin(Math.PI * Math.min((p - SUSPENSE_CAFFE) / 1.2, 1));
    }
    moka.rotation.y = THREE.MathUtils.damp(moka.rotation.y, giro, 9, 1 / 60);
    moka.rotation.x = THREE.MathUtils.damp(moka.rotation.x, inchino, 7, 1 / 60);
    // Il coperchio si solleva un attimo con lo sbuffo.
    coperchio.position.y = p > SUSPENSE_CAFFE && p < SUSPENSE_CAFFE + 0.5 ? Math.sin(((p - SUSPENSE_CAFFE) / 0.5) * Math.PI * 3) ** 2 * 0.015 : 0;
    // Vapore: un filo sottile sempre, uno sbuffo grande dopo "Kaffehh?".
    const sbuffo = p > SUSPENSE_CAFFE && p < SUSPENSE_CAFFE + 3 ? 1 - (p - SUSPENSE_CAFFE) / 3 : 0;
    const forza = 0.1 + sbuffo * 0.6;
    semi.forEach((q, i) => {
      const f = (t * q.vel + q.fase) % 1;
      posVap[i * 3] = q.dx * f + Math.sin(t * 2 + i) * 0.02 * f;
      posVap[i * 3 + 1] = 0.9 + f * (0.55 + sbuffo * 0.6);
      posVap[i * 3 + 2] = 0.34 + q.dz * f;
      colVap[i * 4] = colVap[i * 4 + 1] = colVap[i * 4 + 2] = 1;
      colVap[i * 4 + 3] = forza * Math.sin(Math.PI * f);
    });
    geoVap.attributes.position.needsUpdate = true;
    geoVap.attributes.color.needsUpdate = true;
    vapore.material.size = 0.3 * g.matrixWorld.getMaxScaleOnAxis();
  };
  return g;
}

// Down by the Riverside: "I'm gonna lay down my sword and shield, down by the riverside".
// Un pezzetto di riva con il fiume che scorre: quando parte il brano, spada e scudo
// si alzano e tornano a posarsi sull'erba.
function oggRiva() {
  const g = new THREE.Group();
  const riva = new THREE.Group();
  riva.rotation.x = 0.3; // inclinata verso chi guarda
  riva.position.y = -0.3;
  g.add(riva);

  // Il terreno: un'isoletta ovale con il letto del fiume davanti e la sponda che sale dietro.
  const RX = 1.05, RZ = 0.8, ACQUA = -0.04;
  const centroFiume = (x) => 0.36 + 0.1 * Math.sin(x * 2.6);
  const quota = (x, z) => {
    const d = z - centroFiume(x);
    const letto = Math.exp(-((d / 0.2) ** 4)) * 0.2;
    return 0.05 - letto + Math.max(-d - 0.2, 0) * 0.5 + Math.sin(x * 9 + z * 5) * 0.008;
  };
  const ANELLI = 36, SPICCHI = 96;
  const pos = [], col = [], idx = [];
  const erba = new THREE.Color(0x4f8f3a), erbaScura = new THREE.Color(0x2f6a2c), sabbia = new THREE.Color(0xc9a86a), terra = new THREE.Color(0x8a5c38), c = new THREE.Color();
  for (let a = 0; a <= ANELLI + 2; a++)
    for (let k = 0; k <= SPICCHI; k++) {
      const r = a <= ANELLI ? a / ANELLI : a === ANELLI + 1 ? 0.93 : 0.6; // gli ultimi due anelli sono il fianco
      const ang = (k / SPICCHI) * Math.PI * 2;
      const x = Math.cos(ang) * r * RX, z = Math.sin(ang) * r * RZ;
      const y = a <= ANELLI ? quota(x, z) : a === ANELLI + 1 ? -0.24 : -0.36;
      pos.push(x, y, z);
      if (a > ANELLI - 1) c.copy(terra);
      else if (y < 0.035) c.copy(sabbia);
      else c.copy(erba).lerp(erbaScura, Math.random() * 0.8);
      col.push(c.r, c.g, c.b);
    }
  for (let a = 0; a < ANELLI + 2; a++)
    for (let k = 0; k < SPICCHI; k++) {
      const p = a * (SPICCHI + 1) + k, q = p + SPICCHI + 1;
      idx.push(p, p + 1, q, q, p + 1, q + 1);
    }
  const geoTerra = new THREE.BufferGeometry();
  geoTerra.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geoTerra.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  geoTerra.setIndex(idx);
  geoTerra.computeVertexNormals();
  riva.add(new THREE.Mesh(geoTerra, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide })));

  // L'acqua: un nastro che segue il letto, con la corrente che scorre.
  const NX = 60, NZ = 8;
  const geoAcqua = new THREE.PlaneGeometry(1, 1, NX, NZ);
  const pa = geoAcqua.attributes.position;
  for (let i = 0; i < pa.count; i++) {
    const u = pa.getX(i) * 2, v = pa.getY(i) * 2;
    let x = u * RX;
    let z = centroFiume(x) - v * 0.21;
    const fuori = Math.hypot(x / RX, z / RZ); // resta dentro il bordo dell'isola
    if (fuori > 0.99) (x *= 0.99 / fuori), (z *= 0.99 / fuori);
    pa.setXYZ(i, x, ACQUA, z);
  }
  geoAcqua.computeVertexNormals();
  const corrente = texCanvas(512, 128, (x, w, h) => {
    x.fillStyle = "#2f8fb8";
    x.fillRect(0, 0, w, h);
    x.lineCap = "round";
    for (let i = 0; i < 70; i++) {
      const px = (i * 197) % w, py = 4 + ((i * 53) % (h - 8)), l = 30 + ((i * 37) % 80);
      x.strokeStyle = i % 3 ? "rgba(190,235,250,0.45)" : "rgba(15,70,110,0.5)";
      x.lineWidth = 1.5 + (i % 3);
      for (const giro of [0, -w]) {
        x.beginPath();
        x.moveTo(px + giro, py);
        x.quadraticCurveTo(px + giro + l / 2, py + ((i % 5) - 2) * 2, px + giro + l, py);
        x.stroke();
      }
    }
  });
  corrente.wrapS = THREE.RepeatWrapping;
  riva.add(new THREE.Mesh(geoAcqua, new THREE.MeshPhysicalMaterial({ map: corrente, roughness: 0.12, clearcoat: 1, emissive: 0x0a4f78, emissiveIntensity: 0.35, side: THREE.DoubleSide })));

  // Sassi e canne lungo la riva.
  const sasso = new THREE.MeshStandardMaterial({ color: 0x8b8a86, roughness: 0.9, flatShading: true });
  [[-0.78, 0.17, 0.09], [-0.62, 0.12, 0.05], [0.72, 0.22, 0.07], [0.12, 0.17, 0.045], [0.3, 0.62, 0.06], [-0.35, 0.58, 0.05]].forEach(([x, z, r], i) => {
    const m = pezzo(new THREE.IcosahedronGeometry(r, 1), sasso, x, quota(x, z) + r * 0.25, z);
    m.scale.y = 0.65;
    m.rotation.y = i;
    riva.add(m);
  });
  const stelo = new THREE.MeshStandardMaterial({ color: 0x5f8f3f, roughness: 0.7, side: THREE.DoubleSide });
  const pannocchia = new THREE.MeshStandardMaterial({ color: 0x6b3d1e, roughness: 0.9 });
  const canne = [[-0.88, -0.02, 0.62], [-0.8, -0.14, 0.78], [-0.72, -0.05, 0.55], [0.86, 0.02, 0.66], [0.78, -0.12, 0.8], [0.91, -0.12, 0.52]].map(([x, z, h], i) => {
    const canna = new THREE.Group();
    canna.position.set(x, quota(x, z) - 0.02, z);
    canna.add(pezzo(new THREE.CylinderGeometry(0.007, 0.01, h, 8), stelo, 0, h / 2, 0));
    canna.add(pezzo(new THREE.CapsuleGeometry(0.026, 0.11, 6, 14), pannocchia, 0, h - 0.06, 0));
    [-1, 1].forEach((v) => {
      const foglia = pezzo(new THREE.ConeGeometry(0.018, h * 0.8, 6), stelo, v * 0.05, h * 0.38, 0);
      foglia.scale.z = 0.3;
      foglia.rotation.z = -v * 0.16;
      canna.add(foglia);
    });
    canna.userData.fase = i * 1.3;
    riva.add(canna);
    return canna;
  });

  // Lo scudo: legno rosso, bordo dorato e una nota musicale come stemma.
  const sagoma = (k) => {
    const s = new THREE.Shape();
    s.moveTo(-0.27 * k, 0.3 * k);
    s.quadraticCurveTo(0, 0.36 * k, 0.27 * k, 0.3 * k);
    s.lineTo(0.27 * k, 0.02 * k);
    s.bezierCurveTo(0.27 * k, -0.2 * k, 0.1 * k, -0.33 * k, 0, -0.4 * k);
    s.bezierCurveTo(-0.1 * k, -0.33 * k, -0.27 * k, -0.2 * k, -0.27 * k, 0.02 * k);
    return s;
  };
  const lastra = (k, h, mat, z) => pezzo(new THREE.ExtrudeGeometry(sagoma(k), { depth: h, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 3, curveSegments: 24 }), mat, 0, 0, z);
  const scudo = new THREE.Group();
  scudo.add(lastra(1, 0.04, MAT.oro, 0), lastra(0.86, 0.02, MAT.rosso, 0.045));
  const testa = pezzo(new THREE.SphereGeometry(0.055, 24, 16), MAT.oro, -0.035, -0.1, 0.085);
  testa.scale.set(1.25, 0.9, 0.35);
  testa.rotation.z = 0.35;
  const bandiera = pezzo(new THREE.CapsuleGeometry(0.014, 0.1, 6, 12), MAT.oro, 0.065, 0.13, 0.085);
  bandiera.rotation.z = 0.75;
  scudo.add(testa, pezzo(new THREE.CylinderGeometry(0.012, 0.012, 0.27, 12), MAT.oro, 0.025, 0.035, 0.085), bandiera);

  // La spada, con la punta verso +x.
  const spada = new THREE.Group();
  const acciaio = new THREE.MeshPhysicalMaterial({ color: 0xdfe5ee, metalness: 1, roughness: 0.2, clearcoat: 0.6, flatShading: true });
  const lama = new THREE.Shape([[0, -0.042], [0.62, -0.032], [0.74, 0], [0.62, 0.032], [0, 0.042]].map(([x, y]) => new THREE.Vector2(x, y)));
  spada.add(new THREE.Mesh(new THREE.ExtrudeGeometry(lama, { depth: 0.006, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.01, bevelSegments: 1 }), acciaio));
  spada.add(pezzo(new RoundedBoxGeometry(0.045, 0.3, 0.05, 3, 0.018), MAT.oro, -0.02, 0, 0));
  const impugnatura = pezzo(new THREE.CylinderGeometry(0.024, 0.028, 0.18, 20), MAT.legno, -0.13, 0, 0);
  impugnatura.rotation.z = Math.PI / 2;
  spada.add(impugnatura, pezzo(new THREE.SphereGeometry(0.043, 20, 16), MAT.oro, -0.24, 0, 0));

  // Dove riposano, appoggiati alla sponda che sale.
  const posati = [
    { o: scudo, casa: new THREE.Vector3(-0.36, 0.42, -0.3), giro: new THREE.Euler(-0.55, 0.12, 0.16), ritardo: 0 },
    { o: spada, casa: new THREE.Vector3(0.1, 0.2, -0.13), giro: new THREE.Euler(-0.75, 0, 0.22), ritardo: 0.45 },
  ];
  posati.forEach(({ o }) => riva.add(o));

  let attivoFino = 0, inizio = -99, forza = 0, ultimo = 0;
  g.userData.attiva = (secondi) => {
    const ora = performance.now() / 1000;
    if (secondi && ora > attivoFino) inizio = ora;
    attivoFino = ora + secondi;
  };
  g.userData.giro = (t) => Math.sin(t * 0.6) * 0.18;
  g.userData.anima = (t) => {
    const ora = performance.now() / 1000;
    const dt = Math.min(Math.max(t - ultimo, 0), 0.05);
    ultimo = t;
    forza = THREE.MathUtils.damp(forza, ora < attivoFino ? 1 : 0, 3, dt);
    corrente.offset.x -= dt * (0.06 + forza * 0.14);
    for (const { o, casa, giro, ritardo } of posati) {
      // Si alzano, restano un attimo in aria e poi si posano piano.
      const p = ora - inizio - ritardo;
      const su = THREE.MathUtils.smoothstep(p, 0, 0.6) * (1 - THREE.MathUtils.smootherstep(p, 1, 2.3));
      o.position.set(casa.x, casa.y + su * 0.5, casa.z + su * 0.12);
      o.rotation.set(giro.x * (1 - su), giro.y, giro.z + Math.sin(su * Math.PI) * 0.25);
    }
    canne.forEach((k) => (k.rotation.z = Math.sin(t * (1.1 + forza) + k.userData.fase) * (0.04 + forza * 0.05)));
  };
  return g;
}

// Bella Teo, la canzone scritta da Paolo: un disco d'oro con la sua etichetta.
// Gira piano a riposo e a 33 giri quando la canzone suona.
const texSolchiOro = texCanvas(1024, 1024, (x, w) => {
  const c = w / 2;
  x.fillStyle = "#c9a04c";
  x.fillRect(0, 0, w, w);
  for (let r = 150; r < 500; r += 2.2) {
    x.strokeStyle = `rgba(${r % 11 < 5 ? "255,240,200" : "90,60,15"},${0.12 + (r % 37 < 3 ? 0.2 : 0)})`;
    x.lineWidth = 1;
    x.beginPath();
    x.arc(c, c, r, 0, Math.PI * 2);
    x.stroke();
  }
  // Pause tra le tracce.
  [250, 340, 430].forEach((r) => {
    x.strokeStyle = "rgba(255,245,215,0.5)";
    x.lineWidth = 4;
    x.beginPath();
    x.arc(c, c, r, 0, Math.PI * 2);
    x.stroke();
  });
});
const texEtichetta = texCanvas(512, 512, (x, w) => {
  const c = w / 2;
  x.fillStyle = "#0f0f14";
  x.fillRect(0, 0, w, w);
  const gr = x.createRadialGradient(c, c, 20, c, c, 256);
  gr.addColorStop(0, "#a31a2c");
  gr.addColorStop(1, "#6e0f1c");
  x.fillStyle = gr;
  x.beginPath();
  x.arc(c, c, 256, 0, Math.PI * 2);
  x.fill();
  x.strokeStyle = "#e2bd6b";
  x.lineWidth = 4;
  x.beginPath();
  x.arc(c, c, 236, 0, Math.PI * 2);
  x.stroke();
  x.fillStyle = "#f3dca5";
  x.textAlign = "center";
  x.font = "italic 600 64px 'Playfair Display', Georgia, serif";
  x.fillText("Bella Teo", c, 168);
  x.font = "500 26px Inter, system-ui, sans-serif";
  x.fillText("P A O L O", c, 392);
  x.font = "400 20px Inter, system-ui, sans-serif";
  x.fillStyle = "rgba(243,220,165,0.75)";
  x.fillText("Lato A  ·  33 giri", c, 430);
  x.fillStyle = "#0f0f14";
  x.beginPath();
  x.arc(c, c, 14, 0, Math.PI * 2);
  x.fill();
});

function oggDiscoOro() {
  const g = new THREE.Group();
  const disco = new THREE.Group();
  disco.rotation.x = Math.PI / 2 - 0.15; // in piedi, rivolto verso chi guarda
  g.add(disco);
  const R = 0.55;
  const oro = new THREE.MeshPhysicalMaterial({ map: texSolchiOro, metalness: 0.85, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.05, color: 0xffffff, emissive: 0xffffff, emissiveMap: texSolchiOro, emissiveIntensity: 0.35 });
  const bordo = new THREE.MeshPhysicalMaterial({ color: 0xd9ad55, metalness: 1, roughness: 0.25 });
  // Facce con i solchi, bordo liscio.
  disco.add(new THREE.Mesh(new THREE.CylinderGeometry(R, R, 0.018, 96), [bordo, oro, oro]));
  const etichetta = new THREE.MeshStandardMaterial({ map: texEtichetta, roughness: 0.7 });
  [1, -1].forEach((v) => {
    const e = pezzo(new THREE.CircleGeometry(0.19, 64), etichetta, 0, v * 0.0095, 0);
    e.rotation.x = -v * Math.PI / 2;
    // La scritta va letta dritta da davanti.
    e.rotation.z = v > 0 ? Math.PI : 0;
    disco.add(e);
  });
  disco.add(pezzo(new THREE.CylinderGeometry(0.012, 0.012, 0.03, 16), MAT.argento));

  let attivoFino = 0;
  let angolo = 0;
  let ultimo = 0;
  g.userData.attiva = (secondi) => (attivoFino = performance.now() / 1000 + secondi);
  g.userData.oscilla = true;
  g.userData.anima = (t) => {
    const dt = Math.min(t - ultimo, 0.1);
    ultimo = t;
    const attivo = performance.now() / 1000 < attivoFino;
    angolo += dt * (attivo ? 3.5 : 0.4); // 33 giri al minuto sono circa 3.5 rad/s
    disco.rotation.y = angolo;
    disco.position.y = Math.sin(t * 1.2) * 0.03;
  };
  return g;
}

// Frankie vero: modello 3D generato da una sua foto (img/frankie.glb).
// Se il file non arriva, al suo posto c'è il gatto col pelo fatto a mano.
const modelloFrankie = new GLTFLoader().loadAsync("img/frankie.glb").then((gltf) => {
  const m = gltf.scene;
  m.traverse((o) => {
    if (!o.isMesh) return;
    o.geometry.computeVertexNormals();
    o.material.roughness = 0.95;
    o.material.metalness = 0;
    o.material.flatShading = false;
    o.material.needsUpdate = true;
  });
  const box = new THREE.Box3().setFromObject(m);
  const centro = box.getCenter(new THREE.Vector3());
  const lato = Math.max(...box.getSize(new THREE.Vector3()).toArray());
  m.position.sub(centro);
  const contenitore = new THREE.Group();
  contenitore.add(m);
  contenitore.scale.setScalar(1.25 / lato);
  return contenitore;
});

function oggFrankie() {
  const g = new THREE.Group();
  const corpo = new THREE.Group();
  g.add(corpo);
  let pronto = false;
  modelloFrankie.then(
    (m) => {
      corpo.add(m.clone());
      pronto = true;
    },
    () => {
      const riserva = oggGatto();
      g.remove(corpo);
      g.add(riserva);
      Object.assign(g.userData, riserva.userData);
    }
  );
  let attivoDa = -10;
  let attivoFino = 0;
  g.userData.attiva = (secondi) => {
    attivoDa = performance.now() / 1000;
    attivoFino = attivoDa + secondi;
  };
  g.userData.oscilla = true;
  g.userData.anima = (t) => {
    if (!pronto) return;
    const ora = performance.now() / 1000;
    // Respiro lento.
    const respiro = Math.sin(t * 2.2) * 0.012;
    // Quando miagola fa un piccolo saltello, poi si riassesta.
    const dt = ora - attivoDa;
    const salto = ora < attivoFino && dt < 0.7 ? Math.sin((dt / 0.7) * Math.PI) : 0;
    corpo.position.y = salto * 0.12;
    corpo.scale.set(1 - respiro * 0.5 - salto * 0.04, 1 + respiro + salto * 0.08, 1 - respiro * 0.5 - salto * 0.04);
    corpo.rotation.z = Math.sin(t * 0.6) * 0.03;
  };
  return g;
}

/* ---------- Quadretti con una foto di Paolo ---------- */

// Cornice dorata con una foto: prende le proporzioni della foto quando arriva.
function quadroFoto(src, lato = 1.15) {
  const quadro = new THREE.Group();
  new THREE.TextureLoader().load(src, (tex) => {
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    const { width, height } = tex.image;
    const w = lato * Math.min(1, width / height), h = lato * Math.min(1, height / width);
    quadro.add(pezzo(new THREE.BoxGeometry(w + 0.08, h + 0.08, 0.03), MAT.avorio));
    quadro.add(pezzo(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, color: 0xdddddd, toneMapped: false }), 0, 0, 0.032));
    const cornice = new THREE.MeshPhysicalMaterial({ color: 0xc9a14f, metalness: 1, roughness: 0.32, clearcoat: 0.6 });
    const x = w / 2 + 0.06, y = h / 2 + 0.06;
    [[0, y, w + 0.18, 0.06], [0, -y, w + 0.18, 0.06], [x, 0, 0.06, h + 0.08], [-x, 0, 0.06, h + 0.08]].forEach(([px, py, lw, lh]) =>
      quadro.add(pezzo(new THREE.BoxGeometry(lw, lh, 0.07), cornice, px, py, 0.01))
    );
  });
  return quadro;
}

// Il bagno in piscina: il quadretto salta e si tuffa nella vasca, poi resta a galla.
const TUFFO = 0.6; // da quando parte l'effetto a quando tocca l'acqua
function oggPiscina() {
  const g = new THREE.Group();
  const quadro = quadroFoto("img/piscina-1.jpg", 1.5);
  quadro.position.set(0, 0.22, 0);
  g.add(quadro);

  const L = 1.9, P = 0.95, Y = -0.42;
  const vasca = new THREE.Group();
  vasca.position.y = Y;
  g.add(vasca);
  const pietra = new THREE.MeshStandardMaterial({ color: 0xd9ccb0, roughness: 0.85 });
  const fondo = new THREE.MeshStandardMaterial({ color: 0x0d5f7a, roughness: 0.6 });
  vasca.add(pezzo(new THREE.BoxGeometry(L, 0.03, P), fondo, 0, -0.24, 0));
  [[0, P / 2, L + 0.2, 0.1], [0, -P / 2, L + 0.2, 0.1]].forEach(([x, z, w, d]) => vasca.add(pezzo(new RoundedBoxGeometry(w, 0.3, d, 3, 0.03), pietra, x, -0.1, z)));
  [1, -1].forEach((v) => vasca.add(pezzo(new RoundedBoxGeometry(0.1, 0.3, P, 3, 0.03), pietra, (v * (L + 0.1)) / 2, -0.1, 0)));
  const geoAcqua = new THREE.PlaneGeometry(L, P - 0.08, 44, 22).rotateX(-Math.PI / 2);
  const acqua = new THREE.Mesh(
    geoAcqua,
    new THREE.MeshPhysicalMaterial({ color: 0x2bb3d6, roughness: 0.08, clearcoat: 1, transparent: true, opacity: 0.78, emissive: 0x0a6f95, emissiveIntensity: 0.5 })
  );
  vasca.add(acqua);

  // Schizzi: una corona di gocce che parte dal punto del tuffo e ricade.
  const N = 260;
  const gocce = Array.from({ length: N }, () => {
    const ang = Math.random() * Math.PI * 2, spinta = 0.3 + Math.random() * 1.1;
    return { x: (Math.random() - 0.5) * L * 0.55, vx: Math.cos(ang) * spinta, vz: Math.sin(ang) * spinta * 0.7, vy: 1.4 + Math.random() * 2.6, dopo: Math.random() * 0.12 };
  });
  const posGocce = new Float32Array(N * 3);
  const geoGocce = new THREE.BufferGeometry();
  geoGocce.setAttribute("position", new THREE.BufferAttribute(posGocce, 3));
  const schizzi = new THREE.Points(geoGocce, new THREE.PointsMaterial({ color: 0xcdf3ff, size: 0.07, map: texPunto, transparent: true, depthWrite: false }));
  schizzi.frustumCulled = false;
  vasca.add(schizzi);

  let inizio = -99;
  g.userData.attiva = () => (inizio = performance.now() / 1000);
  g.userData.giro = (t) => Math.sin(t * 0.7) * 0.16;
  g.userData.anima = (t) => {
    const p = performance.now() / 1000 - inizio; // secondi dalla partenza
    const q = p - TUFFO; // secondi dall'impatto
    const onda = q > 0 ? Math.exp(-q * 1.1) : 0;
    const v = geoAcqua.attributes.position;
    for (let i = 0; i < v.count; i++) {
      const x = v.getX(i), z = v.getZ(i);
      const calma = 0.012 * (Math.sin(x * 7 + t * 3.1) + Math.sin(z * 11 - t * 2.4) * 0.7 + Math.sin((x + z) * 14 + t * 5) * 0.4);
      v.setY(i, calma + onda * 0.07 * Math.sin(Math.hypot(x, z) * 13 - q * 12)); // cerchi che si allargano
    }
    v.needsUpdate = true;
    geoAcqua.computeVertexNormals();
    schizzi.visible = q > 0 && q < 1.8;
    if (schizzi.visible) {
      gocce.forEach((d, i) => {
        const f = Math.max(q - d.dopo, 0);
        const y = d.vy * f - 3.2 * f * f;
        posGocce[i * 3] = d.x + d.vx * f;
        posGocce[i * 3 + 1] = y > -0.05 ? y : -9; // ricaduta: sparisce
        posGocce[i * 3 + 2] = 0.08 + d.vz * f;
      });
      geoGocce.attributes.position.needsUpdate = true;
      schizzi.material.size = 0.07 * g.matrixWorld.getMaxScaleOnAxis();
    }
    // Salto, tuffo e ritorno a galla.
    let y = 0;
    if (p < TUFFO) y = Math.sin((p / TUFFO) * Math.PI) * 0.42;
    else if (q < 4) y = -Math.sin(q * 5.5) * 0.17 * Math.exp(-q * 1.5);
    quadro.position.y = 0.22 + y + Math.sin(t * 1.7) * 0.015;
    quadro.rotation.z = Math.sin(t * 1.3) * 0.015 + onda * Math.sin(q * 7) * 0.07;
  };
  return g;
}

// La piantina: il vaso di fiori viola della foto barcolla, cade e va in pezzi.
// Dopo qualche secondo ne arriva uno nuovo.
const CADUTA_VASO = 0.85; // da quando parte l'effetto a quando il vaso tocca terra
function oggVaso() {
  const g = new THREE.Group();
  const quadro = quadroFoto("img/piantina.jpg", 1.5);
  quadro.position.set(0, 0.2, -0.2);
  g.add(quadro);

  const TERRA = -0.78;
  const INIZIO = new THREE.Vector3(0.12, -0.45, 0.36);
  const pianta = new THREE.Group(); // vaso intero con i fiori, il perno è la base
  pianta.position.copy(INIZIO);
  g.add(pianta);

  // Il vaso è fatto da subito di cocci accostati: per romperlo basta separarli.
  const coccio = new THREE.MeshStandardMaterial({ color: 0x8d8580, roughness: 0.9, side: THREE.DoubleSide, flatShading: true });
  const SETTORI = 9;
  const fasce = [
    [[0.0, 0.0], [0.115, 0.0], [0.13, 0.11]],
    [[0.13, 0.11], [0.15, 0.22], [0.175, 0.225], [0.178, 0.28], [0.155, 0.28], [0.145, 0.2]],
  ];
  const cocci = [];
  fasce.forEach((punti, k) => {
    for (let i = 0; i < SETTORI; i++) {
      const passo = (Math.PI * 2) / SETTORI;
      const geo = new THREE.LatheGeometry(punti.map(([r, y]) => new THREE.Vector2(r, y)), 3, i * passo + k * 0.3, passo);
      geo.computeBoundingBox();
      const c = geo.boundingBox.getCenter(new THREE.Vector3());
      geo.translate(-c.x, -c.y, -c.z);
      const m = new THREE.Mesh(geo, coccio);
      m.userData = { casa: c, vel: new THREE.Vector3(), giro: new THREE.Vector3() };
      m.position.copy(c);
      pianta.add(m);
      cocci.push(m);
    }
  });
  const terriccio = new THREE.MeshStandardMaterial({ color: 0x3a2417, roughness: 1 });
  for (let i = 0; i < 16; i++) {
    const a = i * 2.4, r = 0.03 * Math.sqrt(i);
    const m = pezzo(new THREE.IcosahedronGeometry(0.04, 0), terriccio, Math.cos(a) * r, 0.21, Math.sin(a) * r);
    m.userData = { casa: m.position.clone(), vel: new THREE.Vector3(), giro: new THREE.Vector3() };
    pianta.add(m);
    cocci.push(m);
  }
  // Foglie e fiori viola.
  const verde = new THREE.Group();
  verde.position.y = 0.24;
  pianta.add(verde);
  const matFoglia = new THREE.MeshStandardMaterial({ color: 0x3f7d35, roughness: 0.6, side: THREE.DoubleSide });
  const matFiore = new THREE.MeshStandardMaterial({ color: 0xb04fd0, roughness: 0.5, emissive: 0x7a2a9a, emissiveIntensity: 0.35, side: THREE.DoubleSide });
  const geoFoglia = new THREE.SphereGeometry(0.06, 10, 6).scale(1, 0.18, 0.55);
  const geoPetalo = new THREE.SphereGeometry(0.03, 8, 6).scale(1, 0.3, 0.8).translate(0.026, 0, 0);
  for (let i = 0; i < 70; i++) {
    const a = i * 2.4, r = 0.24 * Math.sqrt(i / 70);
    const f = pezzo(geoFoglia, matFoglia, Math.cos(a) * r, 0.03 + (0.24 - r) * 0.55 + (i % 5) * 0.008, Math.sin(a) * r);
    f.rotation.set((i % 7) * 0.12 - 0.4, -a, (i % 3) * 0.25 - 0.35);
    verde.add(f);
  }
  for (let i = 0; i < 13; i++) {
    const a = i * 2.4 + 0.5, r = 0.22 * Math.sqrt((i + 0.5) / 13);
    const fiore = new THREE.Group();
    for (let k = 0; k < 5; k++) {
      const p = new THREE.Mesh(geoPetalo, matFiore);
      p.rotation.y = (k / 5) * Math.PI * 2;
      fiore.add(p);
    }
    fiore.add(pezzo(new THREE.SphereGeometry(0.01, 8, 6), MAT.oro, 0, 0.008, 0));
    fiore.position.set(Math.cos(a) * r, 0.09 + (0.24 - r) * 0.55, Math.sin(a) * r);
    fiore.rotation.set(0.7 * Math.sin(a) + 0.5, 0, -0.7 * Math.cos(a));
    verde.add(fiore);
  }

  let inizio = -99, rotto = false, ultimo = 0;
  const intero = () => {
    rotto = false;
    for (const c of cocci) {
      c.position.copy(c.userData.casa);
      c.rotation.set(0, 0, 0);
    }
    verde.position.set(0, 0.24, 0);
    verde.rotation.set(0, 0, 0);
    pianta.position.copy(INIZIO);
    pianta.rotation.set(0, 0, 0);
  };
  const rompi = () => {
    rotto = true;
    pianta.position.set(INIZIO.x + 0.1, TERRA, INIZIO.z + 0.08);
    pianta.rotation.set(0, 0, 0);
    for (const c of cocci) {
      const { casa, vel, giro } = c.userData;
      vel.set(casa.x * (6 + Math.random() * 6), 0.7 + Math.random() * 1.5, casa.z * (5 + Math.random() * 5));
      giro.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(18);
    }
  };
  g.userData.attiva = () => {
    intero();
    pianta.scale.setScalar(1);
    inizio = performance.now() / 1000;
  };
  g.userData.giro = (t) => Math.sin(t * 0.7) * 0.14;
  g.userData.anima = (t) => {
    const dt = Math.min(t - ultimo, 0.05);
    ultimo = t;
    const p = performance.now() / 1000 - inizio;
    if (p < 0.45) {
      pianta.rotation.z = Math.sin(p * 28) * 0.16 * (p / 0.45); // barcolla
    } else if (p < CADUTA_VASO) {
      const f = (p - 0.45) / (CADUTA_VASO - 0.45);
      pianta.rotation.z = -f * 1.1;
      pianta.position.set(INIZIO.x + f * 0.1, INIZIO.y + Math.sin(f * Math.PI) * 0.06 + (TERRA - INIZIO.y) * f * f, INIZIO.z + f * 0.08);
    } else if (p < 5) {
      if (!rotto) rompi();
      for (const c of cocci) {
        const { vel, giro } = c.userData;
        vel.y -= 5.5 * dt;
        c.position.addScaledVector(vel, dt);
        c.rotation.x += giro.x * dt;
        c.rotation.y += giro.y * dt;
        c.rotation.z += giro.z * dt;
        if (c.position.y < 0.015) {
          c.position.y = 0.015;
          vel.set(vel.x * 0.55, Math.abs(vel.y) > 0.5 ? -vel.y * 0.3 : 0, vel.z * 0.55);
          giro.multiplyScalar(0.4);
        }
      }
      // La pianta si affloscia di lato in mezzo ai cocci.
      const k = Math.min((p - CADUTA_VASO) / 0.35, 1);
      verde.position.y = 0.24 - k * 0.12;
      verde.rotation.z = -k * 1.15;
    } else if (rotto) {
      intero();
      pianta.scale.setScalar(0.001);
      gsap.to(pianta.scale, { x: 1, y: 1, z: 1, duration: 0.8, ease: "elastic.out(1, 0.6)" });
    }
  };
  return g;
}

/* ---------- Il sorriso ---------- */

const texStella = texCanvas(128, 128, (x) => {
  x.translate(64, 64);
  const alone = x.createRadialGradient(0, 0, 0, 0, 0, 40);
  alone.addColorStop(0, "rgba(255,255,255,0.9)");
  alone.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = alone;
  x.fillRect(-64, -64, 128, 128);
  x.fillStyle = "#fff";
  x.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2, r = i % 2 ? 7 : 62;
    x.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  x.fill();
});

// Quando il ditino preme sui denti, in secondi dall'inizio dell'effetto.
const TOCCHI_DITINO = [0.6, 1.25, 1.9];
function oggSorriso() {
  const g = new THREE.Group();
  const bocca = new THREE.Group();
  g.add(bocca);
  const LARGA = 0.8;
  const curva = (u) => -0.3 * u * u; // la faccia è bombata
  const su = (u) => 0.2 - 0.13 * (1 - u * u); // bordo interno del labbro di sopra
  const giu = (u) => 0.2 - 0.47 * Math.pow(1 - u * u, 0.8); // e di quello di sotto
  const morso = (u) => 0.2 - 0.33 * Math.pow(1 - u * u, 0.85); // dove i denti di sopra toccano quelli di sotto

  // Un labbro è una superficie bombata tra il bordo interno e quello esterno.
  const labbro = (interno, spessore, verso) => {
    const NU = 80, NV = 16, pos = [], idx = [];
    for (let i = 0; i <= NU; i++) {
      const u = -1 + (2 * i) / NU;
      const s = spessore(u);
      for (let j = 0; j <= NV; j++) {
        const v = j / NV;
        const gonfio = Math.pow(Math.sin(Math.PI * v), 0.75) * (0.025 + 0.12 * Math.pow(1 - u * u, 0.6));
        pos.push(u * LARGA * (1 + 0.03 * v), interno(u) + verso * (s * v - 0.012), curva(u) + gonfio);
      }
    }
    for (let i = 0; i < NU; i++)
      for (let j = 0; j < NV; j++) {
        const a = i * (NV + 1) + j, b = a + NV + 1;
        if (verso > 0) idx.push(a, b, a + 1, b, b + 1, a + 1);
        else idx.push(a, a + 1, b, b, a + 1, b + 1);
      }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  };
  const rossetto = new THREE.MeshPhysicalMaterial({ color: 0xd8386a, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.12, side: THREE.DoubleSide, emissive: 0x6a1030, emissiveIntensity: 0.25 });
  const arco = (u) => Math.exp(-(((Math.abs(u) - 0.17) / 0.16) ** 2)) * 0.045 - Math.exp(-((u / 0.09) ** 2)) * 0.03; // arco di Cupido
  bocca.add(new THREE.Mesh(labbro(su, (u) => 0.03 + 0.12 * Math.pow(1 - u * u, 0.7) + arco(u), 1), rossetto));
  bocca.add(new THREE.Mesh(labbro(giu, (u) => 0.03 + 0.17 * Math.pow(1 - u * u, 0.8), -1), rossetto));

  // L'interno della bocca, scuro: si vede solo nelle fessure tra i denti.
  const sagoma = new THREE.Shape();
  for (let i = 0; i <= 40; i++) sagoma[i ? "lineTo" : "moveTo"]((-1 + i / 20) * LARGA, su(-1 + i / 20) + 0.02);
  for (let i = 40; i >= 0; i--) sagoma.lineTo((-1 + i / 20) * LARGA, giu(-1 + i / 20) - 0.02);
  const geoFondo = new THREE.ShapeGeometry(sagoma);
  const pf = geoFondo.attributes.position;
  for (let i = 0; i < pf.count; i++) pf.setZ(i, curva(pf.getX(i) / LARGA) - 0.01 - 0.16 * (1 - (pf.getX(i) / LARGA) ** 2));
  bocca.add(new THREE.Mesh(geoFondo, new THREE.MeshStandardMaterial({ color: 0x4a0a18, roughness: 0.9, side: THREE.DoubleSide })));

  // Le due file di denti, serrate: incisivi più grandi al centro, sempre più piccoli verso gli angoli.
  const smalto = new THREE.MeshPhysicalMaterial({ color: 0xf7f4ec, roughness: 0.14, clearcoat: 1, emissive: 0xffffff, emissiveIntensity: 0.1 });
  const denti = []; // prima i 12 di sopra, poi quelli di sotto
  const fila = (larghezze, alto, basso, indietro) => {
    for (const lato of [-1, 1]) {
      let x = 0;
      for (const w of larghezze) {
        const u = (x + w / 2) / LARGA;
        const cima = alto(u), fondo = basso(u);
        const geo = new RoundedBoxGeometry(w - 0.005, cima - fondo, 0.07, 5, 0.022);
        // Ogni dente segue la curva del morso, così le due file combaciano fino agli angoli.
        const pendenza = (lato * (morso(u + 0.02) - morso(u - 0.02))) / (0.04 * LARGA);
        const v = geo.attributes.position;
        for (let i = 0; i < v.count; i++) v.setY(i, v.getY(i) + v.getX(i) * pendenza);
        geo.computeVertexNormals();
        const d = new THREE.Mesh(geo, smalto);
        d.position.set(lato * (x + w / 2), (cima + fondo) / 2, curva(u) - 0.012 - indietro);
        d.rotation.y = lato * Math.atan((0.6 * u) / LARGA);
        bocca.add(d);
        denti.push(d);
        x += w * 0.985;
      }
    }
  };
  fila([0.148, 0.122, 0.118, 0.105, 0.09, 0.075], (u) => su(u) + 0.035, (u) => morso(u) + 0.002, 0);
  fila([0.1, 0.105, 0.112, 0.105, 0.1, 0.09, 0.05], (u) => morso(u) - 0.002, (u) => giu(u) - 0.04, 0.008);

  // Il ditino: indice teso, le altre dita chiuse, smalto rosa. Punta verso -z.
  const pelle = new THREE.MeshPhysicalMaterial({ color: 0xf0b592, roughness: 0.55, sheen: 0.4, sheenColor: new THREE.Color(0xff9a80) });
  const unghia = new THREE.MeshPhysicalMaterial({ color: 0xff5f95, roughness: 0.15, clearcoat: 1 });
  const mano = new THREE.Group();
  const falange = (r, l, x, y, z, rx = Math.PI / 2, rz = 0) => {
    const m = pezzo(new THREE.CapsuleGeometry(r, l, 8, 20), pelle, x, y, z);
    m.rotation.set(rx, 0, rz);
    mano.add(m);
    return m;
  };
  falange(0.052, 0.2, 0, 0, 0.15); // la punta sta in z = 0
  falange(0.058, 0.2, 0, 0.004, 0.33);
  const u1 = pezzo(new THREE.SphereGeometry(0.04, 20, 12), unghia, 0, 0.036, 0.062);
  u1.scale.set(0.85, 0.5, 1.35);
  u1.rotation.x = 0.12;
  mano.add(u1);
  const palmo = pezzo(new THREE.SphereGeometry(0.17, 28, 20), pelle, 0.1, -0.05, 0.6);
  palmo.scale.set(1.05, 0.85, 1.15);
  mano.add(palmo);
  [0.115, 0.215, 0.3].forEach((x, i) => {
    falange(0.054 - i * 0.004, 0.1, x, -0.015 - i * 0.012, 0.47);
    falange(0.05 - i * 0.004, 0.07, x, -0.1 - i * 0.006, 0.45);
  });
  falange(0.052, 0.16, 0.03, -0.12, 0.45, Math.PI / 2, 0.5);
  const polso = pezzo(new THREE.CylinderGeometry(0.1, 0.115, 0.3, 28), pelle, 0.1, -0.06, 0.83);
  polso.rotation.x = Math.PI / 2;
  mano.add(polso);
  const manica = pezzo(new THREE.CylinderGeometry(0.15, 0.17, 0.2, 32), MAT.rosso, 0.1, -0.06, 1.0);
  manica.rotation.x = Math.PI / 2;
  mano.add(manica);
  mano.rotation.set(0.42, 0.85, 0, "YXZ"); // arriva da destra, dal basso
  mano.visible = false;
  g.add(mano);

  // Luccichii: uno grande dove preme il dito, altri sparsi sui denti.
  const stelle = Array.from({ length: 9 }, (_, i) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: texStella, transparent: true, opacity: 0, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending }));
    s.scale.setScalar(0.001);
    s.renderOrder = 5;
    g.add(s);
    return s;
  });

  const bersaglio = (i) => denti[[6, 0, 7][i % 3]].position; // due denti a destra e uno a sinistra
  let inizio = -99;
  g.userData.attiva = () => (inizio = performance.now() / 1000);
  g.userData.giro = (t) => Math.sin(t * 0.7) * 0.12;
  g.userData.anima = (t) => {
    const p = performance.now() / 1000 - inizio;
    const fine = TOCCHI_DITINO.at(-1) + 0.35;
    mano.visible = p < fine + 0.5;
    let premuto = 0;
    if (mano.visible) {
      // Il dito va dal dente di prima al prossimo, e affonda a ogni tocco.
      let k = TOCCHI_DITINO.findIndex((x) => p < x + 0.2);
      if (k < 0) k = TOCCHI_DITINO.length - 1;
      const a = bersaglio(Math.max(k - 1, 0)), b = bersaglio(k);
      const f = THREE.MathUtils.smoothstep(p, k ? TOCCHI_DITINO[k - 1] + 0.2 : 0, TOCCHI_DITINO[k]);
      for (const x of TOCCHI_DITINO) premuto = Math.max(premuto, 1 - Math.min(Math.abs(p - x) / 0.2, 1));
      const lontano = Math.max(1 - THREE.MathUtils.smoothstep(p, 0, 0.45), THREE.MathUtils.smoothstep(p, fine, fine + 0.5));
      const stacco = 0.16 * (1 - THREE.MathUtils.smoothstep(premuto, 0, 1)) + lontano * 1.3;
      mano.position.set(a.x + (b.x - a.x) * f + stacco * 0.75, a.y + (b.y - a.y) * f - 0.03 - stacco * 0.4, a.z + (b.z - a.z) * f + 0.04 + stacco * 0.65);
    }
    bocca.scale.set(1 + premuto * 0.025 + Math.sin(t * 1.6) * 0.008, 1 - premuto * 0.03, 1);
    stelle.forEach((s, i) => {
      let forza;
      if (i < TOCCHI_DITINO.length) {
        const d = p - TOCCHI_DITINO[i];
        forza = d > 0 && d < 0.7 ? Math.sin((d / 0.7) * Math.PI) * 0.6 : 0;
        const b = bersaglio(i);
        s.position.set(b.x - 0.02, b.y + 0.04, b.z + 0.12);
      } else {
        // Un luccichio di tanto in tanto anche a riposo, più fitti dopo i tocchi.
        const ritmo = p < 4 ? 1.6 : 0.35;
        const f = t * ritmo + i * 0.37;
        const d = denti[(Math.floor(f) * 5 + i * 3) % 10].position;
        s.position.set(d.x, d.y + 0.03, d.z + 0.1);
        const c = (f % 1) / 0.35;
        forza = c < 1 ? Math.sin(c * Math.PI) * (p < 4 ? 0.32 : 0.2) : 0;
      }
      s.scale.setScalar(Math.max(forza, 0.001));
      s.material.opacity = forza ? 1 : 0;
      s.material.rotation = t * 0.6 + i;
    });
  };
  return g;
}

/* ---------- L'orologio ---------- */

const texQuadrante = texCanvas(1024, 1024, (x) => {
  const gr = x.createRadialGradient(512, 440, 60, 512, 512, 540);
  gr.addColorStop(0, "#2b5c94");
  gr.addColorStop(1, "#081a33");
  x.fillStyle = gr;
  x.fillRect(0, 0, 1024, 1024);
  x.translate(512, 512);
  for (let i = 0; i < 60; i++) {
    x.save();
    x.rotate((i / 60) * Math.PI * 2);
    x.fillStyle = "#e9eef5";
    if (i % 5) x.fillRect(-2, -492, 4, 26);
    else {
      x.fillRect(-13, -492, 26, 112);
      x.fillStyle = "#9fb0c4";
      x.fillRect(-2, -492, 4, 112);
    }
    x.restore();
  }
  // I tre contatori del cronografo.
  [[-205, 0], [205, 0], [0, 215]].forEach(([cx, cy], k) => {
    x.save();
    x.translate(cx, cy);
    x.fillStyle = "#06142a";
    x.beginPath();
    x.arc(0, 0, 122, 0, Math.PI * 2);
    x.fill();
    x.strokeStyle = "#b9c6d6";
    x.lineWidth = 5;
    x.stroke();
    for (let i = 0; i < 24; i++) {
      x.rotate(Math.PI / 12);
      x.fillStyle = "#dfe7f0";
      x.fillRect(-1.5, -112, 3, i % 2 ? 22 : 12);
    }
    x.rotate(1 + k * 1.9);
    x.fillStyle = "#f1f4f8";
    x.fillRect(-4, -88, 8, 105);
    x.beginPath();
    x.arc(0, 0, 11, 0, Math.PI * 2);
    x.fill();
    x.restore();
  });
  x.fillStyle = "#f4f7fb";
  x.textAlign = "center";
  x.font = "600 72px 'Playfair Display', Georgia, serif";
  x.fillText("FESTINA", 0, -215);
  x.font = "500 30px Inter, system-ui, sans-serif";
  x.fillText("M Y   T I M E", 0, -165);
});

// Cronografo in acciaio con bracciale: le lancette segnano l'ora vera.
function oggOrologio() {
  const g = new THREE.Group();
  const o = new THREE.Group();
  o.scale.setScalar(1.25);
  o.rotation.x = -0.12;
  g.add(o);
  const acciaio = new THREE.MeshPhysicalMaterial({ color: 0xdfe3ea, metalness: 1, roughness: 0.2, clearcoat: 0.5 });
  const satinato = new THREE.MeshPhysicalMaterial({ color: 0xb9bec8, metalness: 1, roughness: 0.42 });
  const disco = (r1, r2, h, mat, z, lati = 72) => {
    const m = pezzo(new THREE.CylinderGeometry(r1, r2, h, lati), mat, 0, 0, z);
    m.rotation.x = Math.PI / 2;
    o.add(m);
    return m;
  };
  const R = 0.4;
  disco(R, R * 0.96, 0.13, satinato, -0.03);
  // Lunetta zigrinata e anello lucido.
  const lunetta = new THREE.Mesh(new THREE.TorusGeometry(R * 0.93, 0.035, 20, 96), acciaio);
  lunetta.position.z = 0.045;
  o.add(lunetta);
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * Math.PI * 2;
    const dente = pezzo(new THREE.BoxGeometry(0.018, 0.012, 0.045), acciaio, Math.cos(a) * R * 0.995, Math.sin(a) * R * 0.995, 0.035);
    dente.rotation.z = a;
    o.add(dente);
  }
  const quadrante = pezzo(new THREE.CircleGeometry(R * 0.88, 72), new THREE.MeshStandardMaterial({ map: texQuadrante, roughness: 0.45, emissive: 0xffffff, emissiveMap: texQuadrante, emissiveIntensity: 0.4 }), 0, 0, 0.042);
  o.add(quadrante);

  const lancetta = (w, l, coda, mat, z) => {
    const perno = new THREE.Group();
    perno.position.z = z;
    perno.add(pezzo(new THREE.BoxGeometry(w, l + coda, 0.005), mat, 0, (l - coda) / 2, 0));
    o.add(perno);
    return perno;
  };
  const chiaro = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.3, roughness: 0.3, emissive: 0xffffff, emissiveIntensity: 0.3 });
  const rosso = new THREE.MeshStandardMaterial({ color: 0xff4a3a, roughness: 0.4, emissive: 0xff2a1a, emissiveIntensity: 0.4 });
  const ore = lancetta(0.026, 0.18, 0.04, chiaro, 0.05);
  const minuti = lancetta(0.018, 0.29, 0.04, chiaro, 0.057);
  const secondi = lancetta(0.007, 0.32, 0.08, rosso, 0.064);
  disco(0.018, 0.018, 0.02, acciaio, 0.066, 24);
  const vetro = disco(R * 0.89, R * 0.89, 0.006, new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.08, roughness: 0, clearcoat: 1 }), 0.08);
  vetro.renderOrder = 2;

  // Corona e pulsanti del cronografo.
  [[0, 0.045, 0.07], [0.5, 0.028, 0.08], [-0.5, 0.028, 0.08]].forEach(([a, r, l]) => {
    const c = pezzo(new THREE.CylinderGeometry(r, r, l, 20), acciaio, Math.cos(a) * (R + 0.035), Math.sin(a) * (R + 0.035), -0.02);
    c.rotation.z = a + Math.PI / 2;
    o.add(c);
  });

  // Il bracciale: maglie su un'ellisse dietro la cassa.
  const MAGLIE = 30, AY = 0.5, AZ = 0.42;
  for (let i = 0; i < MAGLIE; i++) {
    const a = 0.62 + (i / (MAGLIE - 1)) * (Math.PI * 2 - 1.24);
    const y = Math.sin(a) * AY, z = Math.cos(a) * AZ - AZ - 0.03;
    const largo = 0.4 - 0.1 * Math.min(1, Math.min(i, MAGLIE - 1 - i) / 7);
    const maglia = new THREE.Group();
    maglia.position.set(0, y, z);
    maglia.rotation.x = Math.atan2(AZ * Math.sin(a), AY * Math.cos(a));
    maglia.add(pezzo(new RoundedBoxGeometry(largo * 0.42, 0.082, 0.05, 2, 0.012), acciaio));
    [1, -1].forEach((v) => maglia.add(pezzo(new RoundedBoxGeometry(largo * 0.27, 0.082, 0.044, 2, 0.012), satinato, v * largo * 0.36, 0, 0)));
    o.add(maglia);
  }

  g.userData.giro = (t) => Math.sin(t * 0.6) * 0.5;
  g.userData.anima = () => {
    const d = new Date();
    const s = d.getSeconds() + d.getMilliseconds() / 1000, m = d.getMinutes() + s / 60, h = d.getHours() + m / 60;
    secondi.rotation.z = -(Math.floor(s * 5) / 5 / 60) * Math.PI * 2; // a scatti, come un automatico
    minuti.rotation.z = -(m / 60) * Math.PI * 2;
    ore.rotation.z = -(h / 12) * Math.PI * 2;
  };
  return g;
}

/* ---------- Il cartello ALT ---------- */

const texAlt = texCanvas(1024, 1024, (x) => {
  const cerchio = (r, colore) => {
    x.fillStyle = colore;
    x.beginPath();
    x.arc(512, 512, r, 0, Math.PI * 2);
    x.fill();
  };
  cerchio(512, "#f7f5f0");
  cerchio(492, "#c8102e");
  cerchio(372, "#f7f5f0");
  x.fillStyle = "#15151a";
  x.textAlign = "center";
  x.textBaseline = "middle";
  x.font = "900 330px Arial, Helvetica, sans-serif";
  x.fillText("ALT", 512, 530, 640);
});

// Un fischietto che fischia e, al primo fischio, il cartello ALT che salta su.
const FISCHI = [[0, 0.22], [0.34, 1.0]]; // inizio e durata, in secondi
function oggAlt() {
  const g = new THREE.Group();
  const cartello = new THREE.Group(); // il perno è la base del palo
  cartello.position.set(-0.1, -0.95, 0);
  cartello.scale.setScalar(0.001);
  g.add(cartello);
  const metallo = new THREE.MeshPhysicalMaterial({ color: 0xb9bec8, metalness: 1, roughness: 0.3, clearcoat: 0.5 });
  cartello.add(pezzo(new THREE.CylinderGeometry(0.3, 0.34, 0.07, 48), MAT.nero, 0, 0.035, 0));
  cartello.add(pezzo(new THREE.CylinderGeometry(0.032, 0.032, 1.2, 24), metallo, 0, 0.6, -0.05));
  const disco = new THREE.Group();
  disco.position.y = 1.25;
  cartello.add(disco);
  const lamiera = pezzo(new THREE.CylinderGeometry(0.6, 0.6, 0.035, 72), metallo);
  lamiera.rotation.x = Math.PI / 2;
  const faccia = new THREE.MeshStandardMaterial({ map: texAlt, roughness: 0.45, emissive: 0xffffff, emissiveMap: texAlt, emissiveIntensity: 0.18 });
  disco.add(lamiera, pezzo(new THREE.CircleGeometry(0.585, 72), faccia, 0, 0, 0.022));
  const retro = pezzo(new THREE.CircleGeometry(0.585, 72), faccia, 0, 0, -0.022);
  retro.rotation.y = Math.PI;
  disco.add(retro);

  // Il fischietto: camera tonda, imboccatura, finestrella, pallina e anello.
  const fischietto = new THREE.Group();
  fischietto.position.set(0.6, -0.5, 0.42);
  g.add(fischietto);
  const camera = pezzo(new THREE.CylinderGeometry(0.15, 0.15, 0.17, 48), MAT.oro);
  camera.rotation.x = Math.PI / 2;
  fischietto.add(camera);
  fischietto.add(pezzo(new RoundedBoxGeometry(0.34, 0.1, 0.17, 4, 0.02), MAT.oro, 0.17, 0.1, 0));
  fischietto.add(pezzo(new RoundedBoxGeometry(0.09, 0.075, 0.14, 4, 0.02), MAT.nero, 0.35, 0.1, 0));
  fischietto.add(pezzo(new THREE.BoxGeometry(0.06, 0.02, 0.12), MAT.nero, 0.04, 0.147, 0));
  const pallina = pezzo(new THREE.SphereGeometry(0.03, 20, 14), MAT.rosso, 0.03, 0.15, 0);
  fischietto.add(pallina, pezzo(new THREE.TorusGeometry(0.045, 0.01, 12, 32), metallo, -0.185, 0.03, 0));

  let inizio = -99;
  g.userData.attiva = () => (inizio = performance.now() / 1000);
  g.userData.giro = (t) => Math.sin(t * 0.7) * 0.16;
  g.userData.anima = (t) => {
    const p = performance.now() / 1000 - inizio;
    const fischia = FISCHI.some(([a, d]) => p > a && p < a + d);
    // Il cartello compare con uno scatto e trema finché dura il fischio.
    const su = inizio < 0 ? 0 : gsap.parseEase("back.out(2.2)")(THREE.MathUtils.clamp((p - 0.05) / 0.45, 0, 1));
    cartello.scale.setScalar(Math.max(su, 0.001));
    disco.rotation.y = (1 - THREE.MathUtils.smoothstep(p, 0.05, 0.75)) * Math.PI * 2 * (inizio < 0 ? 0 : 1);
    cartello.rotation.z = Math.sin(p * 17) * 0.09 * Math.exp(-Math.max(p, 0) * 1.6);
    fischietto.rotation.z = 0.25 + Math.sin(t * 1.4) * 0.05 + (fischia ? Math.sin(t * 70) * 0.06 : 0);
    fischietto.scale.setScalar(fischia ? 1.12 : 1);
    pallina.position.y = 0.145 + (fischia ? Math.abs(Math.sin(t * 45)) * 0.03 : 0);
  };
  return g;
}

const OGGETTI_SPECIALI = { phon: oggPhon, gatto: oggFrankie, telefono: oggTelefono, moka: oggMoka, riva: oggRiva, disco: oggDiscoOro, sorriso: oggSorriso, piscina: oggPiscina, vaso: oggVaso, orologio: oggOrologio, alt: oggAlt };

// Miagolio vero: due miagolii di un gatto siamese registrati da Svobodat,
// "Siamese Cat 01.flac" su Wikimedia Commons, licenza CC BY-SA 4.0.
// Se il file non si carica, resta il miagolio sintetico qui sotto.
const fileMiao = fetch("img/miao.m4a").then((r) => r.arrayBuffer()).catch(() => null);
let bufferMiao = null;
async function miagola() {
  if (!actx) return;
  if (!bufferMiao) bufferMiao = fileMiao.then((dati) => (dati ? actx.decodeAudioData(dati.slice(0)) : null)).catch(() => null);
  const buffer = await bufferMiao;
  if (!buffer) {
    suonoMiao(0, 0.75, 1);
    suonoMiao(0.95, 0.6, 1.15);
    return;
  }
  const voce = actx.createBufferSource();
  voce.buffer = buffer;
  const gn = actx.createGain();
  gn.gain.value = 1.2;
  voce.connect(gn).connect(master);
  voce.start();
}

// Miagolio sintetico: due oscillatori che salgono e scendono dentro filtri a "vocale" (i-a-o).
function suonoMiao(quando = 0, durata = 0.75, alto = 1) {
  if (!actx) return;
  const t = actx.currentTime + quando;
  const uscita = actx.createGain();
  uscita.gain.setValueAtTime(0.0001, t);
  uscita.gain.exponentialRampToValueAtTime(0.5, t + 0.08);
  uscita.gain.setValueAtTime(0.5, t + durata * 0.6);
  uscita.gain.exponentialRampToValueAtTime(0.0001, t + durata);
  uscita.connect(master);
  const formante = actx.createBiquadFilter();
  formante.type = "bandpass";
  formante.Q.value = 3;
  formante.frequency.setValueAtTime(1100, t);
  formante.frequency.linearRampToValueAtTime(2300, t + durata * 0.35);
  formante.frequency.linearRampToValueAtTime(800, t + durata);
  const corpo = actx.createBiquadFilter();
  corpo.type = "lowpass";
  corpo.frequency.value = 3200;
  formante.connect(corpo).connect(uscita);
  const vibrato = actx.createOscillator();
  vibrato.frequency.value = 6;
  const ampVibrato = actx.createGain();
  ampVibrato.gain.value = 14;
  vibrato.connect(ampVibrato);
  [1, 1.007].forEach((d) => {
    const o = actx.createOscillator();
    o.type = "sawtooth";
    const f = 520 * alto * d;
    o.frequency.setValueAtTime(f * 0.85, t);
    o.frequency.exponentialRampToValueAtTime(f * 1.45, t + durata * 0.35);
    o.frequency.exponentialRampToValueAtTime(f * 0.8, t + durata);
    ampVibrato.connect(o.frequency);
    o.connect(formante);
    o.start(t);
    o.stop(t + durata + 0.05);
  });
  vibrato.start(t);
  vibrato.stop(t + durata + 0.05);
}

// Notifica: due rintocchi brillanti e la vibrazione del telefono.
function suonoNotifica() {
  if (!actx) return;
  const t = actx.currentTime;
  [[1318.5, 0], [1975.5, 0.14], [1318.5, 0.7], [1975.5, 0.84]].forEach(([f, d]) => {
    const gn = actx.createGain();
    gn.gain.setValueAtTime(0.0001, t + d);
    gn.gain.exponentialRampToValueAtTime(0.22, t + d + 0.01);
    gn.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.5);
    gn.connect(master);
    [1, 2.76].forEach((m, i) => {
      const o = actx.createOscillator();
      o.frequency.value = f * m;
      const gm = actx.createGain();
      gm.gain.value = i ? 0.15 : 1;
      o.connect(gm).connect(gn);
      o.start(t + d);
      o.stop(t + d + 0.55);
    });
  });
  // Ronzio della vibrazione: impulsi gravi e brevi.
  [0, 0.7].forEach((d) => {
    const o = actx.createOscillator();
    o.type = "square";
    o.frequency.value = 150;
    const filtro = actx.createBiquadFilter();
    filtro.type = "lowpass";
    filtro.frequency.value = 400;
    const gn = actx.createGain();
    gn.gain.setValueAtTime(0.0001, t + d);
    gn.gain.exponentialRampToValueAtTime(0.08, t + d + 0.02);
    gn.gain.setValueAtTime(0.08, t + d + 0.4);
    gn.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.45);
    o.connect(filtro).connect(gn).connect(master);
    o.start(t + d);
    o.stop(t + d + 0.5);
  });
}

// Il rumore del phon: soffio filtrato più il ronzio del motore, con accensione e spegnimento.
function suonoPhon(durata = 3.4) {
  if (!actx) return;
  const t = actx.currentTime;
  const uscita = actx.createGain();
  uscita.gain.setValueAtTime(0.0001, t);
  uscita.gain.exponentialRampToValueAtTime(0.55, t + 0.35);
  uscita.gain.setValueAtTime(0.55, t + durata);
  uscita.gain.exponentialRampToValueAtTime(0.0001, t + durata + 0.9);
  uscita.connect(master);

  const len = actx.sampleRate * 2;
  const buf = actx.createBuffer(1, len, actx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const soffio = actx.createBufferSource();
  soffio.buffer = buf;
  soffio.loop = true;
  const passaAlto = actx.createBiquadFilter();
  passaAlto.type = "highpass";
  passaAlto.frequency.value = 180;
  const passaBasso = actx.createBiquadFilter();
  passaBasso.type = "lowpass";
  passaBasso.Q.value = 1.4;
  passaBasso.frequency.setValueAtTime(500, t);
  passaBasso.frequency.exponentialRampToValueAtTime(3800, t + 0.45);
  passaBasso.frequency.setValueAtTime(3800, t + durata);
  passaBasso.frequency.exponentialRampToValueAtTime(400, t + durata + 0.9);
  const gSoffio = actx.createGain();
  gSoffio.gain.value = 0.5;
  soffio.connect(passaAlto).connect(passaBasso).connect(gSoffio).connect(uscita);
  soffio.start(t);
  soffio.stop(t + durata + 1);

  const motore = actx.createGain();
  motore.gain.value = 0.06;
  const filtroMotore = actx.createBiquadFilter();
  filtroMotore.type = "lowpass";
  filtroMotore.frequency.value = 1100;
  motore.connect(filtroMotore).connect(uscita);
  const tremolio = actx.createOscillator();
  tremolio.frequency.value = 9;
  const ampTremolio = actx.createGain();
  ampTremolio.gain.value = 3;
  tremolio.connect(ampTremolio);
  [1, 2.01].forEach((mult) => {
    const o = actx.createOscillator();
    o.type = "sawtooth";
    o.frequency.setValueAtTime(70 * mult, t);
    o.frequency.exponentialRampToValueAtTime(215 * mult, t + 0.5);
    o.frequency.setValueAtTime(215 * mult, t + durata);
    o.frequency.exponentialRampToValueAtTime(60 * mult, t + durata + 0.9);
    ampTremolio.connect(o.frequency);
    o.connect(motore);
    o.start(t);
    o.stop(t + durata + 1);
  });
  tremolio.start(t);
  tremolio.stop(t + durata + 1);
}

function accendiPhon(reg, durata = 3.4) {
  avviaAudio();
  abbassaMusica(durata + 0.6);
  suonoPhon(durata);
  reg?.userData.oggetto.userData.soffia?.(durata + 0.9);
}

// "Kaffehh?": rullo di tamburi che cresce, poi la domanda, poi la moka che gorgoglia.
const SUSPENSE_CAFFE = 2.4;
const VOCE_CAFFE = 3; // quanto dura img/caffe-voce.m4a

function rulloTamburi(durata) {
  if (!actx) return;
  const t0 = actx.currentTime;
  const len = actx.sampleRate * 0.08;
  const buf = actx.createBuffer(1, len, actx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.25));
  let t = 0;
  while (t < durata) {
    const k = t / durata;
    const colpo = actx.createBufferSource();
    colpo.buffer = buf;
    const filtro = actx.createBiquadFilter();
    filtro.type = "bandpass";
    filtro.frequency.value = 900 + Math.random() * 300;
    const gn = actx.createGain();
    gn.gain.value = 0.08 + k * k * 0.5;
    colpo.connect(filtro).connect(gn).connect(master);
    colpo.start(t0 + t);
    t += 0.09 - k * 0.055; // accelera verso la fine
  }
  // Colpo finale di piatto e cassa.
  const fine = t0 + durata;
  const cassa = actx.createOscillator();
  cassa.frequency.setValueAtTime(140, fine);
  cassa.frequency.exponentialRampToValueAtTime(45, fine + 0.3);
  const gc = actx.createGain();
  gc.gain.setValueAtTime(0.6, fine);
  gc.gain.exponentialRampToValueAtTime(0.0001, fine + 0.5);
  cassa.connect(gc).connect(master);
  cassa.start(fine);
  cassa.stop(fine + 0.5);
}

function gorgoglioMoka(quando) {
  if (!actx) return;
  const t0 = actx.currentTime + quando;
  for (let i = 0; i < 26; i++) {
    const t = t0 + i * 0.07 + Math.random() * 0.05;
    const o = actx.createOscillator();
    o.type = "sine";
    const f = 260 + Math.random() * 500;
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(f * 1.8, t + 0.06);
    const gn = actx.createGain();
    gn.gain.setValueAtTime(0.0001, t);
    gn.gain.exponentialRampToValueAtTime(0.09 * (1 - i / 30), t + 0.01);
    gn.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
    o.connect(gn).connect(master);
    o.start(t);
    o.stop(t + 0.1);
  }
}

// La voce: una registrazione (img/caffe-voce.m4a), suonata con
// Web Audio. La sintesi vocale del browser resta solo come ripiego: su iPhone
// funziona solo se chiamata nel momento esatto del tocco, e qui arriva dopo la suspense.
const fileVoceKaffe = fetch("img/caffe-voce.m4a").then((r) => r.arrayBuffer()).catch(() => null);
let voceKaffe = null;
function preparaVoceKaffe() {
  if (!voceKaffe && actx) voceKaffe = fileVoceKaffe.then((dati) => (dati ? actx.decodeAudioData(dati.slice(0)) : null)).catch(() => null);
  return voceKaffe;
}

async function diciKaffe() {
  const buffer = await preparaVoceKaffe();
  if (buffer) {
    const voce = actx.createBufferSource();
    voce.buffer = buffer;
    const gn = actx.createGain();
    gn.gain.value = 1;
    voce.connect(gn).connect(master);
    voce.start();
    return;
  }
  if (!("speechSynthesis" in window)) return;
  const frase = new SpeechSynthesisUtterance("Kaffehh?");
  frase.lang = "de-DE";
  frase.rate = 0.7;
  frase.pitch = 1.25;
  speechSynthesis.speak(frase);
}

let caffeInCorso = false;
function momentoCaffe(reg) {
  if (caffeInCorso) return;
  caffeInCorso = true;
  avviaAudio();
  abbassaMusica(SUSPENSE_CAFFE + VOCE_CAFFE + 1.5);
  rulloTamburi(SUSPENSE_CAFFE);
  preparaVoceKaffe(); // la decodifica avviene durante la suspense
  reg?.userData.oggetto.userData.attiva?.();
  const scritta = $("#kaffe");
  const quadretto = $("#kaffe-quadro");
  const oggetto = reg?.userData.oggetto;
  scritta.hidden = false;
  scritta.classList.remove("via", "rivela");
  scritta.classList.add("suspense");
  // Il quadretto esce dalla cornice 3D, resta in primo piano e poi ci torna.
  gsap.killTweensOf(quadretto);
  gsap.set(quadretto, { clearProps: "transform,opacity" });
  const daCornice = posizioneQuadretto(oggetto, quadretto);
  gsap.from(quadretto, { ...(daCornice || { scale: 0.2, opacity: 0 }), duration: 0.8, ease: "power3.out" });
  gsap.delayedCall(SUSPENSE_CAFFE, () => {
    scritta.classList.remove("suspense");
    scritta.classList.add("rivela");
    diciKaffe();
    gorgoglioMoka(VOCE_CAFFE - 0.1);
  });
  gsap.delayedCall(SUSPENSE_CAFFE + VOCE_CAFFE, () => {
    const versoCornice = posizioneQuadretto(oggetto, quadretto);
    gsap.to(quadretto, { ...(versoCornice || { scale: 0.2, opacity: 0 }), duration: 0.7, ease: "power3.inOut" });
  });
  gsap.delayedCall(SUSPENSE_CAFFE + VOCE_CAFFE + 0.5, () => scritta.classList.add("via"));
  gsap.delayedCall(SUSPENSE_CAFFE + VOCE_CAFFE + 1.1, () => {
    scritta.hidden = true;
    caffeInCorso = false;
  });
}

// Dove sta sullo schermo il quadretto 3D della moka, come spostamento e scala
// del quadretto in primo piano (che senza trasformazioni sta al centro).
function posizioneQuadretto(oggetto, el) {
  const quadro = oggetto?.userData.quadro;
  if (!quadro) return null;
  quadro.updateWorldMatrix(true, false);
  const m = oggetto.userData.latoQuadro / 2;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of [[-m, -m], [m, -m], [m, m], [-m, m]]) {
    const v = quadro.localToWorld(new THREE.Vector3(x, y, 0)).project(camera);
    if (v.z > 1) return null; // dietro la camera
    const sx = ((v.x + 1) / 2) * innerWidth, sy = ((1 - v.y) / 2) * innerHeight;
    x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
  }
  const r = el.getBoundingClientRect();
  const sc = r.width / (gsap.getProperty(el, "scale") || 1);
  const cx = r.left + r.width / 2 - gsap.getProperty(el, "x"), cy = r.top + r.height / 2 - gsap.getProperty(el, "y");
  return { x: (x0 + x1) / 2 - cx, y: (y0 + y1) / 2 - cy, scale: Math.max(x1 - x0, y1 - y0) / sc, rotation: -4 };
}

// Suoni registrati, suonati con Web Audio. Tuffo: "Jump into Water". Vaso: "Glass breaking 2"
// e "3", rallentati e mescolati. Tutti di Gravity Sound (CC BY 4.0), da Wikimedia Commons.
const fileSuoni = Object.fromEntries(["tuffo", "vaso-rotto"].map((n) => [n, fetch(`img/${n}.m4a`).then((r) => r.arrayBuffer()).catch(() => null)]));
const bufferSuoni = {};
async function suonoRegistrato(nome, ritardo = 0, volume = 1) {
  if (!actx) return;
  const quando = actx.currentTime + ritardo;
  bufferSuoni[nome] ??= fileSuoni[nome].then((dati) => (dati ? actx.decodeAudioData(dati) : null)).catch(() => null);
  const buffer = await bufferSuoni[nome];
  if (!buffer) return;
  const s = actx.createBufferSource();
  s.buffer = buffer;
  const gn = actx.createGain();
  gn.gain.value = volume;
  s.connect(gn).connect(master);
  s.start(Math.max(quando, actx.currentTime));
}

// "Clic" del ditino sul dente, seguito da una cascata di campanellini.
function suonoLuccichio(ritardo = 0, salto = 0) {
  if (!actx) return;
  const t = actx.currentTime + ritardo;
  const clic = actx.createOscillator();
  clic.type = "triangle";
  clic.frequency.setValueAtTime(3200, t);
  clic.frequency.exponentialRampToValueAtTime(900, t + 0.03);
  const gc = actx.createGain();
  gc.gain.setValueAtTime(0.0001, t);
  gc.gain.exponentialRampToValueAtTime(0.5, t + 0.002);
  gc.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
  clic.connect(gc).connect(master);
  clic.start(t);
  clic.stop(t + 0.06);
  [0, 4, 7, 12, 16, 19, 24].forEach((semitoni, i) => {
    const q = t + 0.04 + i * 0.045;
    const f = frequenza(96 + salto + semitoni);
    [[1, 0.09], [2.76, 0.025]].forEach(([mult, vol]) => {
      if (f * mult > 16000) return;
      const o = actx.createOscillator();
      o.frequency.value = f * mult;
      const gn = actx.createGain();
      gn.gain.setValueAtTime(0.0001, q);
      gn.gain.exponentialRampToValueAtTime(vol * (1 - i * 0.08), q + 0.004);
      gn.gain.exponentialRampToValueAtTime(0.0001, q + 0.7);
      o.connect(gn).connect(master);
      o.start(q);
      o.stop(q + 0.75);
    });
  });
}

// Fischietto da vigile: due toni vicini, la pallina che li fa tremare e un po' di soffio.
function suonoFischietto() {
  if (!actx) return;
  for (const [ritardo, durata] of FISCHI) {
    const t = actx.currentTime + ritardo, fine = t + durata;
    const uscita = actx.createGain();
    uscita.gain.setValueAtTime(0.0001, t);
    uscita.gain.exponentialRampToValueAtTime(0.3, t + 0.02);
    uscita.gain.setValueAtTime(0.3, fine - 0.05);
    uscita.gain.exponentialRampToValueAtTime(0.0001, fine);
    uscita.connect(master);
    const trillo = actx.createGain();
    trillo.gain.value = 0.6;
    trillo.connect(uscita);
    const pallina = actx.createOscillator();
    pallina.frequency.setValueAtTime(26, t);
    pallina.frequency.linearRampToValueAtTime(38, t + 0.12);
    const forza = actx.createGain(), altezza = actx.createGain();
    forza.gain.value = 0.4;
    altezza.gain.value = 90;
    pallina.connect(forza).connect(trillo.gain);
    pallina.connect(altezza);
    [[2650, 0.5], [3080, 0.38], [5730, 0.06]].forEach(([f, vol]) => {
      const o = actx.createOscillator();
      o.frequency.setValueAtTime(f * 0.88, t);
      o.frequency.exponentialRampToValueAtTime(f, t + 0.04);
      o.frequency.setValueAtTime(f, fine - 0.06);
      o.frequency.exponentialRampToValueAtTime(f * 0.85, fine);
      altezza.connect(o.frequency);
      const gn = actx.createGain();
      gn.gain.value = vol;
      o.connect(gn).connect(trillo);
      o.start(t);
      o.stop(fine + 0.02);
    });
    const rumore = actx.createBuffer(1, Math.ceil(actx.sampleRate * durata), actx.sampleRate);
    const dati = rumore.getChannelData(0);
    for (let i = 0; i < dati.length; i++) dati[i] = Math.random() * 2 - 1;
    const soffio = actx.createBufferSource();
    soffio.buffer = rumore;
    const filtro = actx.createBiquadFilter();
    filtro.type = "bandpass";
    filtro.frequency.value = 3000;
    filtro.Q.value = 1.5;
    const gs = actx.createGain();
    gs.gain.value = 0.18;
    soffio.connect(filtro).connect(gs).connect(trillo);
    soffio.start(t);
    pallina.start(t);
    pallina.stop(fine + 0.02);
  }
}

// Il suono e l'animazione speciale di un tasto (phon, miagolio, notifica...).
const EFFETTI = {
  phon: { pulsante: "Accendi il phon", via: (reg) => accendiPhon(reg) },
  miao: {
    pulsante: "Accarezza Frankie",
    via: (reg) => {
      avviaAudio();
      abbassaMusica(2.4);
      miagola();
      reg?.userData.oggetto.userData.attiva?.(1.8);
    },
  },
  caffe: { pulsante: "È il momento?", via: (reg) => momentoCaffe(reg) },
  notifica: {
    pulsante: "Fallo squillare",
    via: (reg) => {
      avviaAudio();
      abbassaMusica(2);
      suonoNotifica();
      reg?.userData.oggetto.userData.attiva?.(1.3);
    },
  },
  sorriso: {
    pulsante: "Fallo brillare",
    via: (reg) => {
      avviaAudio();
      abbassaMusica(3.5);
      TOCCHI_DITINO.forEach((s, i) => suonoLuccichio(s, [0, 2, 5][i]));
      reg?.userData.oggetto.userData.attiva?.();
    },
  },
  tuffo: {
    pulsante: "Fai un tuffo",
    via: (reg) => {
      avviaAudio();
      abbassaMusica(3.5);
      suonoRegistrato("tuffo", TUFFO);
      reg?.userData.oggetto.userData.attiva?.();
    },
  },
  vaso: {
    pulsante: "Rompi un altro vaso",
    via: (reg) => {
      avviaAudio();
      abbassaMusica(3);
      suonoRegistrato("vaso-rotto", CADUTA_VASO);
      reg?.userData.oggetto.userData.attiva?.();
    },
  },
  fischietto: {
    pulsante: "Fischia ancora",
    via: (reg) => {
      avviaAudio();
      abbassaMusica(2.5);
      suonoFischietto();
      reg?.userData.oggetto.userData.attiva?.();
    },
  },
};
const effettoSpeciale = (g, reg) => EFFETTI[voce(g)?.suono]?.via(reg);

const OGGETTI = [oggNota, oggMetronomo, oggCampanella, oggVinile, oggDoppiaNota, oggTamburo, oggDiapason];

function oggettoMusicale(giorno) {
  const speciale = OGGETTI_SPECIALI[voce(giorno)?.oggetto];
  if (speciale) return speciale();
  if (giorno !== 24) return OGGETTI[(giorno - 1) % OGGETTI.length]();
  // Il 24 contiene tre oggetti che girano in tondo.
  const g = new THREE.Group();
  const giro = new THREE.Group();
  [oggNota, oggCampanella, oggDoppiaNota].forEach((f, i) => {
    const o = f();
    const a = (i / 3) * Math.PI * 2;
    o.position.set(Math.cos(a) * 0.6, 0, Math.sin(a) * 0.6);
    o.scale.setScalar(0.65);
    giro.add(o);
  });
  g.add(giro);
  g.userData.anima = (t) => {
    giro.rotation.y = t * 1.2;
    giro.children.forEach((o, i) => (o.position.y = Math.sin(t * 2 + i * 2) * 0.12));
  };
  return g;
}

caricamento.passo(0.7);
await pausa();

/* =====================================================================
   Le sorprese: oggetti che escono dalla cassa del pianoforte
   ===================================================================== */

const DENTRO = new THREE.Vector3(0.4, 1.12, 0.1); // sopra le corde, sotto il coperchio
const FUORI = new THREE.Vector3(0.35, 2.05, 1.15); // davanti al coperchio
const DIREZIONE = new THREE.Vector3(0.45, 0, 1).normalize(); // da dove guarda la camera
const LATO = 0.4;
const sorprese = new Map();

// L'oggetto si costruisce la prima volta che serve.
function trovaSorpresa(g) {
  if (sorprese.has(g)) return sorprese.get(g);
  const radice = new THREE.Group();
  const s = g === FINALE ? 0.5 : LATO;
  const oggetto = oggettoMusicale(g);
  oggetto.userData.scala = s * 0.78;
  oggetto.scale.setScalar(0.001);
  const alone = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: texAlone, color: 0xffcf7a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })
  );
  alone.scale.setScalar(s * 4.2);
  alone.position.z = -0.4; // dietro l'oggetto, altrimenti ne vela metà
  radice.add(oggetto, alone);
  radice.traverse((o) => {
    if (o.isMesh) o.castShadow = true;
  });
  radice.position.copy(DENTRO);
  radice.rotation.y = Math.atan2(DIREZIONE.x, DIREZIONE.z);
  radice.visible = false;
  radice.userData = { giorno: g, s, oggetto, alone, fase: g * 1.7 };
  scene.add(radice);
  sorprese.set(g, radice);
  return radice;
}

function fermaSorpresa(reg) {
  gsap.killTweensOf([reg.position, reg.userData.oggetto.scale, reg.userData.alone.material]);
}

function esceSorpresa(reg) {
  const { oggetto, alone } = reg.userData;
  const k = oggetto.userData.scala;
  fermaSorpresa(reg);
  reg.visible = true;
  reg.position.copy(DENTRO);
  oggetto.scale.setScalar(0.001);
  esplosione(DENTRO.clone(), 110, 1.9, 1.7);
  // Prima sale e viene avanti, poi si ferma davanti a chi guarda.
  gsap.to(reg.position, { z: FUORI.z, x: FUORI.x, duration: 1.1, ease: "power2.inOut" });
  gsap.to(reg.position, { y: FUORI.y, duration: 1.1, ease: "back.out(1.3)" });
  gsap.to(oggetto.scale, { x: k, y: k, z: k, duration: 1.2, delay: 0.1, ease: "elastic.out(1, 0.6)" });
  gsap.to(alone.material, { opacity: 0.32, duration: 0.8 });
}

function rientraSorpresa(reg) {
  const { oggetto, alone } = reg.userData;
  fermaSorpresa(reg);
  gsap.to(reg.position, { x: DENTRO.x, y: DENTRO.y, z: DENTRO.z, duration: 0.8, ease: "power2.inOut" });
  gsap.to(alone.material, { opacity: 0, duration: 0.6 });
  gsap.to(oggetto.scale, { x: 0.001, y: 0.001, z: 0.001, duration: 0.8, ease: "power2.in", onComplete: () => (reg.visible = false) });
}

// Dopo l'ingresso prepara gli oggetti di Paolo uno alla volta, nei momenti liberi,
// così il primo tocco non fa scattare la scena.
function preparaSorprese() {
  const coda = DI_PAOLO.filter((g) => !sorprese.has(g));
  const prossima = () => {
    const g = coda.shift();
    if (g === undefined) return;
    if (stato.aperto === null) trovaSorpresa(g);
    else coda.push(g);
    setTimeout(prossima, 700);
  };
  prossima();
}

/* =====================================================================
   Tasti, melodia
   ===================================================================== */

const _v = new THREE.Vector3();
function premiTasto(midi, durata = 0.2, conNota = true) {
  const t = tasti.get(midi);
  if (!t) return;
  gsap.killTweensOf(t.rotation);
  gsap.killTweensOf(t.material);
  gsap.to(t.rotation, { x: 0.075, duration: 0.05, ease: "power2.out" });
  gsap.to(t.rotation, { x: 0, duration: 0.28, delay: 0.05 + durata, ease: "power2.out" });
  t.material.emissiveIntensity = 1.6;
  gsap.to(t.material, { emissiveIntensity: t.userData.base, duration: 0.9 + durata, ease: "power2.out" });
  if (conNota) {
    t.getWorldPosition(_v);
    _v.y += 0.06;
    _v.z += 0.05;
    emettiNota(_v);
  }
}

// I tasti con una sorpresa si vedono da subito; quelli scoperti restano più accesi.
function aggiornaTastiGiorni() {
  for (const [g, m] of tastoDi) {
    const t = tasti.get(m);
    t.userData.base = stato.libero ? 0 : aperti.has(g) ? 0.75 : bloccato(g) ? 0 : 0.28;
    t.material.emissiveIntensity = t.userData.base;
  }
}

// Jingle Bells, ritornello (pubblico dominio). [nota MIDI, battiti]
const Do = 72, Re = 74, Mi = 76, Fa = 77, Sol = 79;
const MELODIA = [
  [Mi, 1], [Mi, 1], [Mi, 2], [Mi, 1], [Mi, 1], [Mi, 2], [Mi, 1], [Sol, 1], [Do, 1.5], [Re, 0.5], [Mi, 4],
  [Fa, 1], [Fa, 1], [Fa, 1.5], [Fa, 0.5], [Fa, 1], [Mi, 1], [Mi, 1], [Mi, 0.5], [Mi, 0.5], [Mi, 1], [Re, 1], [Re, 1], [Mi, 1], [Re, 2], [Sol, 2],
  [Mi, 1], [Mi, 1], [Mi, 2], [Mi, 1], [Mi, 1], [Mi, 2], [Mi, 1], [Sol, 1], [Do, 1.5], [Re, 0.5], [Mi, 4],
  [Fa, 1], [Fa, 1], [Fa, 1], [Fa, 1], [Fa, 1], [Mi, 1], [Mi, 1], [Mi, 0.5], [Mi, 0.5], [Sol, 1], [Sol, 1], [Fa, 1], [Re, 1], [Do, 4],
];
// Fondamentale del basso per ciascuna delle 16 battute.
const BASSI = [48, 48, 48, 48, 53, 48, 50, 43, 48, 48, 48, 48, 53, 48, 43, 48];

function suonaMelodia() {
  if (stato.melodia || !actx) return;
  fermaMusica(0.4);
  stato.melodia = true;
  const battito = 0.27;
  let t = 0.15;
  MELODIA.forEach(([m, b]) => {
    nota(m, t, Math.max(b * battito * 2.6, 0.7), 0.26);
    setTimeout(() => premiTasto(m, b * battito * 0.7), t * 1000);
    t += b * battito;
  });
  BASSI.forEach((m, i) => {
    const tb = 0.15 + i * 4 * battito;
    [[m, 0], [m + 7, 2]].forEach(([nn, off]) => {
      nota(nn, tb + off * battito, 1.6, 0.16);
      setTimeout(() => premiTasto(nn, 0.25, false), (tb + off * battito) * 1000);
    });
  });
  setTimeout(() => {
    [48, 55, 64, 72, 76].forEach((m, i) => {
      nota(m, i * 0.05, 4, 0.18);
      premiTasto(m, 1.2);
    });
    esplosione(new THREE.Vector3(0, 2.2, 0), 260, 3.2, 2.6);
    stato.melodia = false;
    setTimeout(avviaMusica, 3500);
  }, t * 1000);
}

function arpeggio(note, passo = 0.11, volume = 0.22) {
  note.forEach((m, i) => {
    nota(m, i * passo, 2.8, volume);
    setTimeout(() => premiTasto(m, 0.3), i * passo * 1000);
  });
}

/* =====================================================================
   Musica di sottofondo: Jingle Bells in versione 8 bit, in loop
   ===================================================================== */

const BATTITO_8BIT = 0.21;
const VOLUME_MUSICA = 0.1;
const musica = {
  accesa: localStorage.getItem("paolo-musica") !== "off",
  bus: null,
  onda: null,
  rumore: null,
  timer: null,
  inizio: 0,
  indice: 0,
  giro: 0,
  ferma: true,
};

const SPARTITO_8BIT = (() => {
  const ev = [];
  let b = 0;
  MELODIA.forEach(([m, d]) => {
    ev.push({ b, m, d: d * 0.85, v: "lead" });
    // Una seconda voce, un'ottava sotto e più piano, come nelle console di una volta.
    if (d >= 2) ev.push({ b, m: m - 12, d: d * 0.85, v: "eco" });
    b += d;
  });
  BASSI.forEach((m, i) => {
    for (let q = 0; q < 4; q++) ev.push({ b: i * 4 + q, m: (q % 2 ? m + 7 : m) - 12, d: 0.7, v: "basso" });
  });
  for (let q = 0; q < b; q++) ev.push({ b: q + 0.5, v: "piatto" });
  ev.sort((x, y) => x.b - y.b);
  return { ev, battiti: b };
})();

function preparaMusica() {
  if (musica.bus || !actx) return;
  musica.bus = actx.createGain();
  musica.bus.gain.value = 0;
  musica.bus.connect(master);
  // Onda quadra al 25%, il suono tipico dei vecchi videogiochi.
  const n = 40;
  const re = new Float32Array(n);
  const im = new Float32Array(n);
  for (let k = 1; k < n; k++) {
    re[k] = Math.sin(2 * Math.PI * k * 0.25) / (k * Math.PI);
    im[k] = (1 - Math.cos(2 * Math.PI * k * 0.25)) / (k * Math.PI);
  }
  musica.onda = actx.createPeriodicWave(re, im);
  const len = Math.floor(actx.sampleRate * 0.05);
  musica.rumore = actx.createBuffer(1, len, actx.sampleRate);
  const d = musica.rumore.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
}

function voce8bit(e, t) {
  if (e.v === "piatto") {
    const src = actx.createBufferSource();
    src.buffer = musica.rumore;
    const hp = actx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 7000;
    const g = actx.createGain();
    g.gain.setValueAtTime(0.18, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
    src.connect(hp).connect(g).connect(musica.bus);
    src.start(t);
    src.stop(t + 0.05);
    return;
  }
  const o = actx.createOscillator();
  if (e.v === "basso") o.type = "triangle";
  else o.setPeriodicWave(musica.onda);
  o.frequency.value = frequenza(e.m);
  const vol = { lead: 0.32, eco: 0.12, basso: 0.55 }[e.v];
  const dur = e.d * BATTITO_8BIT;
  const g = actx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.006);
  g.gain.setValueAtTime(vol * 0.8, t + dur * 0.6);
  g.gain.linearRampToValueAtTime(0, t + dur);
  o.connect(g).connect(musica.bus);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function programmaMusica() {
  if (musica.ferma || !actx) return;
  const ora = actx.currentTime;
  const { ev, battiti } = SPARTITO_8BIT;
  for (;;) {
    const e = ev[musica.indice];
    const t = musica.inizio + (musica.giro * battiti + e.b) * BATTITO_8BIT;
    if (t > ora + 0.3) break;
    if (t >= ora - 0.02) voce8bit(e, t);
    if (++musica.indice === ev.length) {
      musica.indice = 0;
      musica.giro++;
    }
  }
}

function avviaMusica() {
  if (!musica.accesa || stato.libero || stato.melodia || stato.brano || !actx) return;
  preparaMusica();
  if (!musica.ferma) return;
  musica.ferma = false;
  musica.inizio = actx.currentTime + 0.15;
  musica.indice = 0;
  musica.giro = 0;
  const g = musica.bus.gain;
  g.cancelScheduledValues(actx.currentTime);
  g.setValueAtTime(g.value, actx.currentTime);
  g.linearRampToValueAtTime(VOLUME_MUSICA, actx.currentTime + 1.5);
  programmaMusica();
  musica.timer = setInterval(programmaMusica, 60);
}

function fermaMusica(sfumatura = 0.6) {
  if (musica.ferma || !actx) return;
  musica.ferma = true;
  clearInterval(musica.timer);
  const g = musica.bus.gain;
  g.cancelScheduledValues(actx.currentTime);
  g.setValueAtTime(g.value, actx.currentTime);
  g.linearRampToValueAtTime(0, actx.currentTime + sfumatura);
}

// Abbassa la musica per un attimo, così si sente la nota suonata.
function abbassaMusica(durata = 2.8) {
  if (musica.ferma || !actx) return;
  const g = musica.bus.gain;
  const t = actx.currentTime;
  g.cancelScheduledValues(t);
  g.setValueAtTime(g.value, t);
  g.linearRampToValueAtTime(VOLUME_MUSICA * 0.25, t + 0.3);
  g.setValueAtTime(VOLUME_MUSICA * 0.25, t + durata);
  g.linearRampToValueAtTime(VOLUME_MUSICA, t + durata + 1.2);
}

function aggiornaPulsanteMusica() {
  const b = $("#musica");
  b.classList.toggle("spenta", !musica.accesa);
  b.setAttribute("aria-label", musica.accesa ? "Spegni la musica" : "Accendi la musica");
  b.title = musica.accesa ? "Spegni la musica" : "Accendi la musica";
}

caricamento.passo(0.85);
await pausa();

/* =====================================================================
   Interfaccia
   ===================================================================== */

const scheda = $("#scheda");
const etichettaHover = $("#etichetta");
const avviso = $("#avviso");
const scorri = $("#scorri");
const mappa = $("#mappa");

function mostraAvviso(testo, ms = 2800) {
  avviso.textContent = testo;
  avviso.classList.add("visibile");
  clearTimeout(mostraAvviso.timer);
  mostraAvviso.timer = setTimeout(() => avviso.classList.remove("visibile"), ms);
}

/* ---------- La tastiera in basso ---------- */

const pulsanti = new Map(); // nota MIDI -> pulsante

function costruisciTastiera() {
  const fila = $("#tasti");
  for (let base = MIDI_DA; base <= MIDI_A; base += 12) {
    const o = document.createElement("div");
    o.className = "ottava";
    const m = document.createElement("button");
    m.className = "mappa-ottava";
    m.setAttribute("aria-label", `Vai all'ottava ${ottava(base)}`);
    m.addEventListener("click", () => vaiOttava((base - MIDI_DA) / 12));
    let bianchi = 0;
    for (let midi = base; midi < base + 12; midi++) {
      const b = document.createElement("button");
      const nero = eNero(midi);
      b.className = nero ? "tasto nero" : "tasto";
      if (nero) b.style.left = `${(bianchi / 7) * 100}%`;
      else bianchi++;
      b.dataset.midi = midi;
      // Da pianoforte normale suona già al tocco (vedi sotto): qui resta solo il tasto Invio.
      b.addEventListener("click", (e) => (stato.libero && e.detail > 0 ? null : suonaTasto(midi)));
      o.appendChild(b);
      pulsanti.set(midi, b);
      const punto = document.createElement("i");
      punto.dataset.midi = midi;
      if (nero) punto.className = "nero";
      m.appendChild(punto);
    }
    fila.appendChild(o);
    mappa.appendChild(m);
  }
  scorri.addEventListener("scroll", aggiornaMappa, { passive: true });
}

function vaiOttava(i, morbido = true) {
  scorri.scrollTo({ left: (scorri.scrollWidth / 4) * i, behavior: morbido ? "smooth" : "instant" });
}

// Segna sulla mappa le ottave visibili in questo momento.
function aggiornaMappa() {
  const largo = scorri.scrollWidth / 4;
  [...mappa.children].forEach((m, i) => {
    const visto = Math.min(scorri.scrollLeft + scorri.clientWidth, largo * (i + 1)) - Math.max(scorri.scrollLeft, largo * i);
    m.classList.toggle("vista", visto > largo * 0.5);
  });
}

function disegnaProgresso() {
  for (const [midi, b] of pulsanti) {
    const g = giornoDi.get(midi);
    const punto = mappa.querySelector(`[data-midi="${midi}"]`);
    let detto = `${nomeNota(midi)} ${ottava(midi)}`;
    // Il nome è scritto sui tasti di Paolo; nel pianoforte normale solo sui Do.
    if (stato.libero ? midi % 12 === 0 : DI_PAOLO.includes(g)) b.dataset.nome = nomeNota(midi);
    else delete b.dataset.nome;
    if (g !== undefined) {
      const sorpresa = !stato.libero, aperto = sorpresa && aperti.has(g), chiuso = sorpresa && bloccato(g);
      for (const el of [b, punto]) {
        el.classList.toggle("speciale", sorpresa && !aperto && !chiuso);
        el.classList.toggle("aperto", aperto);
        el.classList.toggle("bloccato", chiuso);
      }
      if (sorpresa) detto += aperto ? `, ${voce(g).titolo}` : chiuso ? ", l'ultima nota" : ", una sorpresa da scoprire";
    }
    b.setAttribute("aria-label", detto);
  }
  const n = aperti.size;
  $("#conteggio").textContent = stato.libero
    ? "Suona quello che vuoi"
    : n === tastoDi.size ? "Hai suonato tutte le sorprese. Buon Natale, Paolo!" : n === 0 ? "Suona un tasto illuminato" : `${n} sorpres${n === 1 ? "a scoperta" : "e scoperte"} su ${tastoDi.size}`;
}

function compilaScheda(g) {
  const v = voce(g);
  const midi = tastoDi.get(g);
  $("#s-numero").textContent = nomeNota(midi);
  $("#s-data").textContent = `Ottava ${ottava(midi)}`;
  const tipo = $("#s-tipo");
  tipo.textContent = v.tipo === "paolo" ? "Su Paolo" : "Pianoforte";
  tipo.className = "s-tipo a " + v.tipo;
  $("#s-titolo").textContent = v.titolo;
  $("#s-sottotitolo").hidden = !v.sottotitolo;
  $("#s-sottotitolo").textContent = v.sottotitolo || "";
  $("#s-testo").textContent = v.testo;
  $("#s-todo").hidden = !(v.daCompletare && anteprima);
  const link = $("#s-link");
  link.hidden = !v.link;
  if (v.link) link.href = v.link;
  link.textContent = v.link?.includes("youtube.com") ? "Apri su YouTube" : "Ascolta";
  // Brano da YouTube: il lettore si carica solo quando si preme "Ascolta qui".
  if (stato.brano !== idBrano(v)) fermaBrano();
  $("#s-ascolta").hidden = !idBrano(v) || stato.brano === idBrano(v);
  $("#s-melodia").hidden = g !== FINALE;
  const effetto = EFFETTI[v.suono];
  $("#s-phon").hidden = !effetto;
  if (effetto) $("#s-phon").textContent = effetto.pulsante;
  const foto = $("#s-foto");
  foto.hidden = !v.foto;
  if (v.foto) {
    foto.replaceChildren(
      ...[v.foto].flat().map((src) => {
        const img = new Image();
        img.src = src;
        img.alt = v.fotoAlt || "";
        return img;
      })
    );
    foto.classList.toggle("intera", !!v.fotoIntera);
  }
  $("#s-piaciuto").hidden = g !== FINALE;
}

function mostraScheda(g) {
  compilaScheda(g);
  // Il brano parte da solo appena si apre la scheda.
  const brano = idBrano(voce(g));
  if (brano && stato.brano !== brano) {
    avviaAudio();
    suonaBrano(voce(g));
    trovaSorpresa(g)?.userData.oggetto.userData.attiva?.(600);
  }
  scheda.classList.remove("visibile");
  void scheda.offsetWidth; // fa ripartire le animazioni del testo
  scheda.classList.add("visibile");
  scheda.setAttribute("aria-hidden", "false");
  document.body.classList.add("scheda-aperta");
}

// Il lettore del brano nella scheda (YouTube o file audio). Mentre suona, la musica 8 bit tace.
const idBrano = (v) => v?.youtube || v?.audio || null;

function suonaBrano(v) {
  const box = $("#s-yt");
  box.innerHTML = "";
  box.classList.toggle("audio", !v.youtube);
  if (v.youtube) {
    const f = document.createElement("iframe");
    f.src = `https://www.youtube-nocookie.com/embed/${v.youtube}?autoplay=1&rel=0`;
    f.title = "Lettore YouTube";
    f.allow = "autoplay; encrypted-media; picture-in-picture";
    f.allowFullscreen = true;
    box.appendChild(f);
  } else {
    const a = document.createElement("audio");
    a.src = v.audio;
    a.controls = true;
    a.preload = "auto";
    box.appendChild(a);
    a.play().catch(() => {}); // se il browser blocca l'avvio, resta il tasto play
    a.addEventListener("play", () => {
      stato.brano = v.audio;
      fermaMusica();
      sorprese.get(stato.aperto)?.userData.oggetto.userData.attiva?.(a.duration - a.currentTime || 600);
    });
    a.addEventListener("pause", () => sorprese.get(stato.aperto)?.userData.oggetto.userData.attiva?.(0));
    a.addEventListener("ended", () => {
      stato.brano = false;
      avviaMusica();
    });
  }
  box.hidden = false;
  $("#s-ascolta").hidden = true;
  stato.brano = idBrano(v);
  fermaMusica();
}

function fermaBrano() {
  const box = $("#s-yt");
  box.innerHTML = "";
  box.hidden = true;
  if (!stato.brano) return;
  stato.brano = false;
  avviaMusica();
}

function chiudiScheda() {
  if (stato.aperto === null) return;
  rientraSorpresa(sorprese.get(stato.aperto));
  stato.aperto = null;
  stato.turno++;
  fermaBrano();
  scheda.classList.remove("visibile");
  scheda.setAttribute("aria-hidden", "true");
  document.body.classList.remove("scheda-aperta");
  gsap.to(stato, { spostamento: 0, duration: 1.2, ease: "power3.inOut" });
  const r = stato.ritorno || vistaIniziale();
  volaCamera(r.pos, r.target, 1.4).then(() => {
    stato.ritorno = null;
    controls.enabled = true;
  });
  if (stato.finaleDaAnnunciare) {
    stato.finaleDaAnnunciare = false;
    vaiOttava(3);
    gsap.delayedCall(0.9, () => {
      if (stato.aperto !== null) return;
      arpeggio([60, 62, 64, 65, 67, 69], 0.16);
      mostraAvviso("Si è accesa l'ultima nota: il Si più a destra", 5000);
    });
  }
}

/* =====================================================================
   Camera
   ===================================================================== */

function volaCamera(pos, target, durata, ease = "power3.inOut") {
  gsap.killTweensOf(camera.position);
  gsap.killTweensOf(controls.target);
  gsap.to(camera.position, { x: pos.x, y: pos.y, z: pos.z, duration: durata, ease });
  return new Promise((ok) =>
    gsap.to(controls.target, { x: target.x, y: target.y, z: target.z, duration: durata, ease, onComplete: ok })
  );
}

function inquadraSorpresa(reg) {
  const basso = innerHeight <= 500 && innerWidth > innerHeight; // telefono in orizzontale: più vicino
  const dist = (reg.userData.giorno === FINALE ? 2.9 : 2.2) * (basso ? 0.68 : 1);
  const pos = FUORI.clone().addScaledVector(DIREZIONE, dist).add(new THREE.Vector3(0, basso ? 0.35 : 0.6, 0));
  return volaCamera(pos, FUORI.clone(), 1.3);
}

/* =====================================================================
   Suonare un tasto
   ===================================================================== */

function suonaTasto(midi) {
  avviaAudio();
  const g = giornoDi.get(midi);
  if (stato.dentro && !stato.libero && stato.aperto === null && g !== undefined && !bloccato(g)) return apriTasto(g);
  nota(midi, 0, 2.4, 0.3);
  premiTasto(midi, 0.25);
  illuminaPulsante(midi);
  abbassaMusica(1.4);
  if (!stato.libero && g !== undefined && bloccato(g)) {
    const n = mancanoPrimaDelFinale();
    mostraAvviso(n === 1 ? "Questa è l'ultima: prima manca un'altra sorpresa su di te" : `Questa è l'ultima: prima mancano ${n} sorprese su di te`);
  }
}

function illuminaPulsante(midi) {
  const b = pulsanti.get(midi);
  if (!b) return;
  b.classList.add("premuto");
  setTimeout(() => b.classList.remove("premuto"), 220);
}

function apriTasto(g) {
  const midi = tastoDi.get(g);
  const reg = trovaSorpresa(g);
  const prima = !aperti.has(g);
  const turno = ++stato.turno;
  // Le azioni in coda valgono solo se nel frattempo la scheda non è stata chiusa.
  const dopo = (s, f) => gsap.delayedCall(s, () => stato.turno === turno && f());

  nota(midi, 0, 3, 0.34);
  nota(midi + 12, 0.02, 2.4, 0.12);
  premiTasto(midi, 0.5);
  illuminaPulsante(midi);
  abbassaMusica(3);

  // Se la camera sta ancora tornando indietro, il punto di ritorno resta quello di prima.
  stato.ritorno ??= { pos: camera.position.clone(), target: controls.target.clone() };
  stato.aperto = g;
  controls.enabled = false;
  controls.autoRotate = false;
  canvas.style.cursor = "";
  etichettaHover.classList.remove("visibile");
  document.body.classList.add("scheda-aperta");
  gsap.to(stato, { spostamento: 1, duration: 1.3, ease: "power3.inOut" });
  inquadraSorpresa(reg);

  if (prima) {
    aperti.add(g);
    salva();
    if (DI_PAOLO.includes(g) && g !== FINALE && !aperti.has(FINALE) && mancanoPrimaDelFinale() === 0) stato.finaleDaAnnunciare = true;
    aggiornaTastiGiorni();
    premiTasto(midi, 0.5, false);
    disegnaProgresso();
  }
  dopo(0.25, () => esceSorpresa(reg));
  dopo(1.1, () => effettoSpeciale(g, reg));
  dopo(1.4, () => mostraScheda(g));
  if (prima && g === FINALE) dopo(3, suonaMelodia);
}

/* =====================================================================
   Puntatore
   ===================================================================== */

const raggio = new THREE.Raycaster();
const puntatore = new THREE.Vector2(-9, -9);
let pressione = null;
let mouse = { x: 0, y: 0 };

function aggiornaPuntatore(e) {
  puntatore.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  mouse = { x: e.clientX, y: e.clientY };
}

function colpito() {
  raggio.setFromCamera(puntatore, camera);
  return raggio.intersectObjects(listaTasti, false)[0]?.object.userData.midi ?? null;
}

canvas.addEventListener("pointermove", (e) => {
  aggiornaPuntatore(e);
  if (e.pointerType === "mouse") controlloHover();
});
canvas.addEventListener("pointerdown", (e) => {
  aggiornaPuntatore(e);
  pressione = { x: e.clientX, y: e.clientY };
});
canvas.addEventListener("pointerup", (e) => {
  if (!pressione || !stato.dentro) return;
  const spostato = Math.hypot(e.clientX - pressione.x, e.clientY - pressione.y);
  pressione = null;
  if (spostato > 6) return;
  aggiornaPuntatore(e);
  if (stato.aperto !== null) return chiudiScheda();
  const midi = colpito();
  if (midi !== null) suonaTasto(midi);
});
canvas.addEventListener("pointerleave", () => {
  puntatore.set(-9, -9);
  controlloHover();
});

function controlloHover() {
  if (!stato.dentro || stato.aperto !== null) return;
  const midi = colpito();
  const g = midi === null || stato.libero ? undefined : giornoDi.get(midi);
  canvas.style.cursor = midi !== null ? "pointer" : "grab";
  if (g !== undefined) {
    etichettaHover.innerHTML = `<b>${nomeNota(midi)}</b>${aperti.has(g) ? voce(g).titolo : bloccato(g) ? "L'ultima nota" : "Suonami"}`;
    etichettaHover.style.transform = `translate(${mouse.x + 18}px, ${mouse.y + 18}px)`;
  }
  etichettaHover.classList.toggle("visibile", g !== undefined);
}

/* =====================================================================
   "Ti è piaciuto questo regalo?" e il phon che difende il Sì
   ===================================================================== */

const sondaggio = $("#sondaggio");
const cursoreFinto = $("#cursore-finto");
const bSi = $("#risposta-si");
const bNo = $("#risposta-no");
const sond = { aperto: false, mouse: false, reale: { x: -100, y: -100 }, offset: { x: 0, y: 0 }, ultimo: 0, raf: 0, livello: 0, ultimoAudio: 0, ultimaMusica: 0 };

// Una piccola scena 3D trasparente solo per il phon accanto al No.
const tela3d = document.createElement("canvas");
tela3d.className = "phon-3d";
sondaggio.appendChild(tela3d);
const rPhon = new THREE.WebGLRenderer({ canvas: tela3d, alpha: true, antialias: true });
rPhon.setPixelRatio(Math.min(devicePixelRatio, 2));
rPhon.toneMapping = THREE.ACESFilmicToneMapping;
const scenaPhon = new THREE.Scene();
scenaPhon.environment = new THREE.PMREMGenerator(rPhon).fromScene(new RoomEnvironment(), 0.04).texture;
scenaPhon.environmentIntensity = 0.7;
scenaPhon.add(new THREE.HemisphereLight(0xfff0e0, 0x302030, 0.8));
const lucePhon = new THREE.DirectionalLight(0xffe2c0, 2.6);
lucePhon.position.set(2, 3, 4);
scenaPhon.add(lucePhon);
const camPhon = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.1, 30);
camPhon.position.set(0, 0, 6);
const perno = new THREE.Group();
const phon3d = oggPhon({ cavo: false });
perno.add(phon3d);
scenaPhon.add(perno);

function misuraPhon() {
  rPhon.setSize(innerWidth, innerHeight, false);
  camPhon.aspect = innerWidth / innerHeight;
  camPhon.updateProjectionMatrix();
}

// Da pixel dello schermo a coordinate del piano z = 0 della scena del phon.
function schermoAMondo(x, y) {
  const mezzaAltezza = Math.tan(THREE.MathUtils.degToRad(camPhon.fov / 2)) * camPhon.position.z;
  const mezzaLarghezza = mezzaAltezza * camPhon.aspect;
  return { x: (x / innerWidth) * 2 * mezzaLarghezza - mezzaLarghezza, y: -((y / innerHeight) * 2 * mezzaAltezza - mezzaAltezza), mezzaLarghezza };
}

// Dove si piazza il phon: su schermi larghi a destra della finestra, su telefono sotto, puntato in su.
function postoPhon() {
  const largo = innerWidth > 760;
  const rScheda = $(".sondaggio-scheda").getBoundingClientRect();
  const rNo = bNo.getBoundingClientRect();
  // Dopo la risposta il No è nascosto: il phon tiene l'ultima posizione buona.
  if (!rNo.height && sond.ultimoPosto) return sond.ultimoPosto;
  const base = schermoAMondo(0, 0);
  const scala = largo ? THREE.MathUtils.clamp(base.mezzaLarghezza * 0.5, 0.9, 1.5) : base.mezzaLarghezza * 0.75;
  const ancora = largo
    ? schermoAMondo(rScheda.right + 30, (rNo.top + rNo.bottom) / 2)
    : schermoAMondo(innerWidth * 0.55, Math.min(rScheda.bottom + 90, innerHeight - 60));
  // Il beccuccio sta a 0.56 dal centro del phon e 0.28 sopra: lo allineo all'ancora.
  sond.ultimoPosto = { x: ancora.x + 0.56 * scala, y: ancora.y - 0.28 * scala, scala, fuori: base.mezzaLarghezza + 1.2 * scala };
  return sond.ultimoPosto;
}

// Il rumore continuo del phon: più ti avvicini al No, più soffia forte.
const phonSuono = { nodi: null };
function phonSuonoAvvia() {
  if (!actx || phonSuono.nodi) return;
  const t = actx.currentTime;
  const uscita = actx.createGain();
  uscita.gain.setValueAtTime(0.0001, t);
  uscita.connect(master);
  const len = actx.sampleRate * 2;
  const buf = actx.createBuffer(1, len, actx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const soffio = actx.createBufferSource();
  soffio.buffer = buf;
  soffio.loop = true;
  const pa = actx.createBiquadFilter();
  pa.type = "highpass";
  pa.frequency.value = 180;
  const pb = actx.createBiquadFilter();
  pb.type = "lowpass";
  pb.Q.value = 1.4;
  pb.frequency.setValueAtTime(500, t);
  const gs = actx.createGain();
  gs.gain.value = 0.5;
  soffio.connect(pa).connect(pb).connect(gs).connect(uscita);
  const motore = actx.createGain();
  motore.gain.value = 0.06;
  const fm = actx.createBiquadFilter();
  fm.type = "lowpass";
  fm.frequency.value = 1100;
  motore.connect(fm).connect(uscita);
  const trem = actx.createOscillator();
  trem.frequency.value = 9;
  const at = actx.createGain();
  at.gain.value = 3;
  trem.connect(at);
  const osc = [1, 2.01].map((m) => {
    const o = actx.createOscillator();
    o.type = "sawtooth";
    o.frequency.setValueAtTime(70 * m, t);
    at.connect(o.frequency);
    o.connect(motore);
    return o;
  });
  [soffio, trem, ...osc].forEach((n) => n.start(t));
  phonSuono.nodi = { uscita, pb, osc, sorgenti: [soffio, trem, ...osc] };
}

function phonSuonoLivello(l) {
  const n = phonSuono.nodi;
  if (!n) return;
  const t = actx.currentTime;
  const imposta = (param, valore, k) => {
    param.cancelScheduledValues(t);
    param.setTargetAtTime(valore, t, k);
  };
  imposta(n.uscita.gain, 0.14 + 0.46 * l, 0.12);
  imposta(n.pb.frequency, 900 + 3000 * l, 0.15);
  n.osc.forEach((o, i) => imposta(o.frequency, (120 + 100 * l) * [1, 2.01][i], 0.2));
}

function phonSuonoFerma() {
  const n = phonSuono.nodi;
  if (!n) return;
  phonSuono.nodi = null;
  const t = actx.currentTime;
  n.uscita.gain.cancelScheduledValues(t);
  n.uscita.gain.setTargetAtTime(0.0001, t, 0.25);
  n.pb.frequency.cancelScheduledValues(t);
  n.pb.frequency.setTargetAtTime(350, t, 0.3);
  n.osc.forEach((o) => {
    o.frequency.cancelScheduledValues(t);
    o.frequency.setTargetAtTime(45, t, 0.35);
  });
  n.sorgenti.forEach((x) => x.stop(t + 1.6));
}

const centro = (r) => ({ x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2 });
const dentro = (p, el) => {
  const r = el.getBoundingClientRect();
  return p.x >= r.left && p.x <= r.right && p.y >= r.top && p.y <= r.bottom;
};
function posFinta() {
  return {
    x: THREE.MathUtils.clamp(sond.reale.x + sond.offset.x, 4, innerWidth - 4),
    y: THREE.MathUtils.clamp(sond.reale.y + sond.offset.y, 4, innerHeight - 4),
  };
}

function apriSondaggio() {
  avviaAudio();
  sondaggio.hidden = false;
  sondaggio.classList.remove("risposto", "soffia");
  bNo.classList.remove("via");
  $("#sondaggio-nota").textContent = "";
  sond.aperto = true;
  sond.offset = { x: 0, y: 0 };
  sond.sparo = null;
  sond.boostFino = 0;
  sond.livello = 0;
  sond.ultimo = performance.now();
  misuraPhon();
  sond.entrata = 0;
  gsap.killTweensOf(sond);
  gsap.to(sond, { entrata: 1, duration: 1.1, delay: 0.2, ease: "back.out(1.4)" });
  requestAnimationFrame(() => sondaggio.classList.add("visibile"));
  cancelAnimationFrame(sond.raf);
  sond.raf = requestAnimationFrame(cicloSondaggio);
}

function chiudiSondaggio() {
  sond.aperto = false;
  phonSuonoFerma();
  gsap.killTweensOf(sond);
  gsap.to(sond, { entrata: 0, duration: 0.45, ease: "power2.in" });
  sondaggio.classList.remove("visibile", "soffia");
  setTimeout(() => {
    if (sond.aperto) return;
    cancelAnimationFrame(sond.raf);
    sondaggio.hidden = true;
  }, 480);
}

const FRASI_NO = ["Il phon non è d'accordo.", "Risposta non disponibile, c'è troppo vento.", "Il phon ha votato Sì per te."];
const fraseNo = () => ($("#sondaggio-nota").textContent = FRASI_NO[Math.floor(Math.random() * FRASI_NO.length)]);

// "No" toccato da telefono o da tastiera: il phon lo fa volare via.
function soffiaViaIlNo() {
  if (bNo.classList.contains("via")) return;
  avviaAudio();
  suonoPhon(1.4);
  abbassaMusica(2.4);
  phon3d.userData.soffia(2.2);
  bNo.classList.add("via"); // resta via finché la finestra non si chiude
  fraseNo();
}

function rispondiSi() {
  if (sondaggio.classList.contains("risposto")) return;
  sondaggio.classList.add("risposto");
  sondaggio.classList.remove("soffia");
  phonSuonoFerma();
  // Il phon ha finito il suo lavoro: esce verso destra.
  gsap.killTweensOf(sond);
  gsap.to(sond, { entrata: 0, duration: 0.7, ease: "power2.in" });
  avviaAudio();
  abbassaMusica(3);
  arpeggio([60, 64, 67, 72, 76, 79, 84, 88], 0.08, 0.2);
  const c = FUORI.clone();
  [0, 0.35, 0.7].forEach((ritardo, i) =>
    setTimeout(() => esplosione(c.clone().add(new THREE.Vector3((i - 1) * 0.8, 0.3 * i, 0)), 260, 3.4, 2.6), ritardo * 1000)
  );
}

const _punta = new THREE.Vector3();
function cicloSondaggio(ora) {
  const dt = Math.min((ora - sond.ultimo) / 1000, 0.05);
  sond.ultimo = ora;
  const t = ora / 1000;
  let livello = 0;

  if (sond.mouse && !sondaggio.classList.contains("risposto")) {
    const rNo = bNo.getBoundingClientRect();
    const rSi = bSi.getBoundingClientRect();
    const cNo = centro(rNo);
    const cSi = centro(rSi);
    let p = posFinta();
    const dx = Math.max(rNo.left - p.x, 0, p.x - rNo.right);
    const dy = Math.max(rNo.top - p.y, 0, p.y - rNo.bottom);
    const d = Math.hypot(dx, dy);
    const BARRIERA = 26; // sotto questa distanza il phon interviene

    if (sond.sparo) {
      // Il cursore vola sul Sì. La meta si ricalcola, così arriva anche se il mouse si muove.
      const k = Math.min((ora - sond.sparo.t0) / 350, 1);
      const e = 1 - Math.pow(1 - k, 3);
      const meta = { x: cSi.x - sond.reale.x, y: cSi.y - sond.reale.y };
      sond.offset.x = sond.sparo.da.x + (meta.x - sond.sparo.da.x) * e;
      sond.offset.y = sond.sparo.da.y + (meta.y - sond.sparo.da.y) * e;
      if (k >= 1) sond.sparo = null;
    } else if (d < BARRIERA && p.x > cNo.x) {
      // Arriva da destra: il phon lo spara dritto sul Sì.
      sond.sparo = { t0: ora, da: { ...sond.offset } };
      sond.boostFino = t + 0.8;
    } else if (d === 0) {
      // Dentro il No dalla metà sinistra: esce dal lato più vicino, con un margine.
      const uscite = [
        { x: rNo.left - 14 - p.x, y: 0 },
        { x: 0, y: rNo.top - 14 - p.y },
        { x: 0, y: rNo.bottom + 14 - p.y },
      ].sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y))[0];
      sond.offset.x += uscite.x;
      sond.offset.y += uscite.y;
    } else if (d < BARRIERA) {
      const f = 1 - d / BARRIERA;
      const lx = p.x - cNo.x;
      const ly = p.y - cNo.y;
      const n = Math.hypot(lx, ly) || 1;
      const v = 200 + 3400 * f * f;
      sond.offset.x += (lx / n) * v * dt;
      sond.offset.y += (ly / n) * v * dt + (Math.random() - 0.5) * 300 * f * dt;
    } else if (d > 160) {
      const k = Math.pow(0.35, dt);
      sond.offset.x *= k;
      sond.offset.y *= k;
    }

    p = posFinta();
    // Il phon si accende solo quando il cursore ha superato il bordo destro del Sì.
    if (p.x > rSi.right) {
      const d2 = Math.hypot(Math.max(rNo.left - p.x, 0, p.x - rNo.right), Math.max(rNo.top - p.y, 0, p.y - rNo.bottom));
      livello = THREE.MathUtils.clamp(1 - d2 / 230, 0, 1);
    }
    if (t < (sond.boostFino || 0)) livello = 1;

    cursoreFinto.style.transform = `translate(${p.x - 4}px, ${p.y - 2}px)`;
    bSi.classList.toggle("finto-hover", dentro(p, bSi));
    bNo.classList.toggle("finto-hover", dentro(p, bNo));

    // Il phon prende la mira sul cursore.
    phon3d.userData.punta.getWorldPosition(_punta).project(camPhon);
    const px = ((_punta.x + 1) / 2) * innerWidth;
    const py = ((1 - _punta.y) / 2) * innerHeight;
    // Il modello è girato verso sinistra: una rotazione positiva alza il beccuccio.
    const mira = THREE.MathUtils.clamp(Math.atan2(py - p.y, px - p.x), -0.9, 0.9);
    perno.rotation.z = THREE.MathUtils.damp(perno.rotation.z, mira, 8, dt);
  } else {
    // Senza mouse (telefono) il phon tiene la mira sul No.
    const cNo = centro(bNo.getBoundingClientRect());
    phon3d.userData.punta.getWorldPosition(_punta).project(camPhon);
    const px = ((_punta.x + 1) / 2) * innerWidth;
    const py = ((1 - _punta.y) / 2) * innerHeight;
    const mira = THREE.MathUtils.clamp(Math.atan2(py - cNo.y, px - cNo.x), -0.9, 0.9);
    perno.rotation.z = THREE.MathUtils.damp(perno.rotation.z, mira, 4, dt);
  }

  // Rumore e aria seguono la vicinanza al No.
  sond.livello = THREE.MathUtils.damp(sond.livello, livello, 10, dt);
  if (livello > 0.001) {
    if (!phonSuono.nodi) phonSuonoAvvia();
    if (t - sond.ultimoAudio > 0.05) {
      phonSuonoLivello(sond.livello);
      sond.ultimoAudio = t;
    }
    if (t - sond.ultimaMusica > 0.5) {
      abbassaMusica(1);
      sond.ultimaMusica = t;
    }
    phon3d.userData.soffia(0.05 + sond.livello);
  } else if (phonSuono.nodi) {
    phonSuonoFerma();
  }
  sondaggio.classList.toggle("soffia", livello > 0.25);

  const posto = postoPhon();
  phon3d.scale.setScalar(posto.scala);
  perno.position.x = posto.x + (1 - sond.entrata) * (posto.fuori - posto.x);
  perno.position.y = posto.y;
  perno.rotation.y = Math.PI + Math.sin(t * 0.9) * 0.18;
  phon3d.userData.anima(t);
  rPhon.render(scenaPhon, camPhon);
  sond.raf = requestAnimationFrame(cicloSondaggio);
}

sondaggio.addEventListener("pointermove", (e) => {
  if (e.pointerType !== "mouse") return;
  if (!sond.mouse) {
    sond.mouse = true;
    sondaggio.classList.add("mouse");
  }
  sond.reale = { x: e.clientX, y: e.clientY };
});
sondaggio.addEventListener("pointerdown", (e) => {
  sond.mouse = e.pointerType === "mouse";
  sondaggio.classList.toggle("mouse", sond.mouse);
  if (sond.mouse) sond.reale = { x: e.clientX, y: e.clientY };
});
// Col mouse il clic vale dove sta il cursore finto, non quello vero.
sondaggio.addEventListener(
  "click",
  (e) => {
    // Dopo la risposta il cursore vero torna e i clic funzionano come sempre.
    if (!sond.mouse || e.detail === 0 || sondaggio.classList.contains("risposto")) return;
    e.preventDefault();
    e.stopPropagation();
    const p = posFinta();
    if (dentro(p, bSi)) rispondiSi();
    else if (dentro(p, bNo)) {
      sond.offset.x -= 90;
      fraseNo();
    } else if (dentro(p, $("#sondaggio-chiudi"))) chiudiSondaggio();
  },
  true
);
bSi.addEventListener("click", rispondiSi);
bNo.addEventListener("click", soffiaViaIlNo);
$("#sondaggio-chiudi").addEventListener("click", chiudiSondaggio);
$("#sondaggio-fine").addEventListener("click", chiudiSondaggio);
$("#s-piaciuto").addEventListener("click", apriSondaggio);
addEventListener("resize", () => sond.aperto && misuraPhon());

/* =====================================================================
   Il pianoforte normale: niente sorprese, si suona e basta
   ===================================================================== */

const dita = new Map(); // dito, mouse o tasto del computer -> nota che sta suonando

function premi(chi, midi) {
  avviaAudio();
  dita.set(chi, { midi, volume: nota(midi, 0, 4.5, 0.3) });
  premiTasto(midi, 0.25);
  pulsanti.get(midi)?.classList.add("premuto");
}

function lascia(chi) {
  const d = dita.get(chi);
  if (!d) return;
  dita.delete(chi);
  // Lo smorzatore torna sulla corda.
  if (actx) d.volume?.setTargetAtTime(0, actx.currentTime + 0.05, 0.14);
  if (![...dita.values()].some((x) => x.midi === d.midi)) pulsanti.get(d.midi)?.classList.remove("premuto");
}

// Il tasto sotto il dito: strisciando si passa da uno all'altro.
function tastoSotto(e) {
  const m = document.elementFromPoint(e.clientX, e.clientY)?.closest(".tasto")?.dataset.midi;
  return m === undefined ? null : Number(m);
}
scorri.addEventListener("pointerdown", (e) => {
  if (!stato.libero || e.button > 0) return;
  const m = tastoSotto(e);
  if (m !== null) premi(e.pointerId, m);
});
addEventListener("pointermove", (e) => {
  const d = dita.get(e.pointerId);
  if (!d) return;
  const m = tastoSotto(e);
  if (m === null || m === d.midi) return;
  lascia(e.pointerId);
  premi(e.pointerId, m);
});
addEventListener("pointerup", (e) => lascia(e.pointerId));
addEventListener("pointercancel", (e) => lascia(e.pointerId));
addEventListener("keyup", (e) => lascia(e.code));
addEventListener("blur", () => [...dita.keys()].forEach(lascia));
scorri.addEventListener("contextmenu", (e) => stato.libero && e.preventDefault());

$("#libero").addEventListener("click", (e) => {
  avviaAudio();
  if (stato.aperto !== null) chiudiScheda();
  stato.libero = !stato.libero;
  [...dita.keys()].forEach(lascia);
  document.body.classList.toggle("libero", stato.libero);
  e.currentTarget.textContent = stato.libero ? "Torna alle sorprese" : "Pianoforte normale";
  etichettaHover.classList.remove("visibile");
  avviso.classList.remove("visibile");
  aggiornaTastiGiorni();
  disegnaProgresso();
  if (stato.libero) fermaMusica();
  else avviaMusica();
});

/* =====================================================================
   Comandi
   ===================================================================== */

$("#chiudi").addEventListener("click", chiudiScheda);
addEventListener("keydown", (e) => {
  if (e.key === "Escape") return sond.aperto ? chiudiSondaggio() : chiudiScheda();
  // Dal computer si suona anche con la tastiera: A S D F G H J sono Do Re Mi Fa Sol La Si.
  if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || !stato.dentro || stato.aperto !== null || sond.aperto) return;
  const i = ["KeyA", "KeyW", "KeyS", "KeyE", "KeyD", "KeyF", "KeyT", "KeyG", "KeyY", "KeyH", "KeyU", "KeyJ", "KeyK"].indexOf(e.code);
  if (i >= 0) stato.libero ? premi(e.code, 60 + i) : suonaTasto(60 + i);
});

// Su telefono la scheda si chiude trascinando giù la maniglia.
{
  const maniglia = $("#maniglia");
  let da = null;
  const lascia = (e) => {
    if (da === null) return;
    const giu = e.type === "pointerup" ? e.clientY - da : 0;
    da = null;
    scheda.style.transition = scheda.style.transform = "";
    if (giu > 70) chiudiScheda();
  };
  maniglia.addEventListener("pointerdown", (e) => {
    da = e.clientY;
    maniglia.setPointerCapture(e.pointerId);
    scheda.style.transition = "none";
  });
  maniglia.addEventListener("pointermove", (e) => {
    if (da !== null) scheda.style.transform = `translateY(${Math.max(0, e.clientY - da)}px)`;
  });
  maniglia.addEventListener("pointerup", lascia);
  maniglia.addEventListener("pointercancel", lascia);
}
$("#s-nota").addEventListener("click", () => {
  if (stato.aperto === null) return;
  const m = tastoDi.get(stato.aperto);
  avviaAudio();
  nota(m, 0, 2.6, 0.32);
  premiTasto(m, 0.4);
});
$("#s-ascolta").addEventListener("click", () => {
  if (stato.aperto === null) return;
  avviaAudio();
  suonaBrano(voce(stato.aperto));
  sorprese.get(stato.aperto)?.userData.oggetto.userData.attiva?.(600);
});
$("#s-phon").addEventListener("click", () => {
  if (stato.aperto !== null) effettoSpeciale(stato.aperto, sorprese.get(stato.aperto));
});
$("#s-melodia").addEventListener("click", () => {
  avviaAudio();
  suonaMelodia();
});
$("#musica").addEventListener("click", () => {
  avviaAudio();
  musica.accesa = !musica.accesa;
  localStorage.setItem("paolo-musica", musica.accesa ? "on" : "off");
  aggiornaPulsanteMusica();
  if (musica.accesa) avviaMusica();
  else fermaMusica();
});
aggiornaPulsanteMusica();
$("#audio").addEventListener("click", (e) => {
  avviaAudio();
  muto = !muto;
  master.gain.value = muto ? 0 : 0.85;
  e.currentTarget.classList.toggle("muto", muto);
});
$("#vista").addEventListener("click", () => {
  if (stato.aperto !== null) return chiudiScheda();
  const v = vistaIniziale();
  controls.enabled = false;
  volaCamera(v.pos, v.target, 1.4).then(() => (controls.enabled = true));
});
$("#badge-anteprima").hidden = !anteprima;

// Il pianoforte si suona con il telefono in orizzontale. Su Android lo giriamo noi (serve lo
// schermo intero); su iPhone non si può, quindi compare l'invito a girarlo.
async function giraSchermo() {
  if (!tocco || Math.min(screen.width, screen.height) > 600) return;
  try {
    await document.documentElement.requestFullscreen({ navigationUI: "hide" });
    await screen.orientation.lock("landscape");
  } catch {
    // Il browser non lo permette: resta l'invito.
  }
}
$("#gira-comunque").addEventListener("click", () => document.body.classList.add("verticale-ok"));

const entra = $("#entra");
entra.addEventListener("click", () => {
  avviaAudio();
  giraSchermo();
  document.getElementById("intro").classList.add("via");
  document.body.classList.add("dentro");
  controls.autoRotate = false;
  controls.enabled = false;
  gsap.to(stato, { dock: 1, duration: 3.6, ease: "power2.inOut" });
  arrivo(3.6);
  setTimeout(() => arpeggio([48, 52, 55, 60, 64, 67, 72, 76, 79, 84]), 1400);
  setTimeout(avviaMusica, 3600);
});

// Il volo iniziale verso il pianoforte. Se il telefono gira nel mezzo, riparte da dov'è.
function arrivo(durata) {
  const v = vistaIniziale();
  volaCamera(v.pos, v.target, durata, "power2.inOut").then(() => {
    controls.enabled = true;
    stato.dentro = true;
    preparaSorprese();
  });
}

/* =====================================================================
   Ciclo di animazione
   ===================================================================== */

const orologio = new THREE.Clock();
let prossimaNota = 2;

function ciclo() {
  const dt = Math.min(orologio.getDelta(), 0.05);
  const t = orologio.elapsedTime;

  for (const reg of sorprese.values()) {
    if (!reg.visible) continue;
    const { oggetto, fase, s } = reg.userData;
    const od = oggetto.userData;
    oggetto.rotation.y = od.giro ? od.giro(t) : od.oscilla ? Math.sin(t * 0.7 + fase) * 0.45 : t * 0.8 + fase;
    oggetto.position.y = Math.sin(t * 2 + fase) * s * 0.05;
    od.anima?.(t);
  }

  // Neve
  const pa = geoNeve.attributes.position.array;
  for (let i = 0; i < NNEVE; i++) {
    pa[i * 3 + 1] -= velNeve[i] * dt;
    pa[i * 3] += Math.sin(t * 0.5 + i) * 0.12 * dt;
    if (pa[i * 3 + 1] < 0) pa[i * 3 + 1] = 14;
  }
  geoNeve.attributes.position.needsUpdate = true;

  // Ogni tanto una nota sale dalle corde
  if (t > prossimaNota) {
    prossimaNota = t + 1.2 + Math.random() * 1.6;
    emettiNota(new THREE.Vector3(-0.55 + Math.random() * 1.0, PALCO + 1.0, 0.6 - Math.random() * 1.2));
  }

  aggiornaScintille(dt);
  aggiornaNote(dt, t);

  // L'inquadratura si alza per la tastiera e si sposta per la scheda.
  const largo = innerWidth > 760 || innerWidth > innerHeight;
  const k = stato.spostamento;
  camera.setViewOffset(
    innerWidth,
    innerHeight,
    largo ? innerWidth * 0.16 * k : 0,
    (altezzaDock / 2) * stato.dock * (1 - k) + (largo ? 0 : innerHeight * 0.24 * k),
    innerWidth,
    innerHeight
  );

  controls.update();
  composer.render();
  requestAnimationFrame(ciclo);
}

// Quanto spazio occupa la tastiera in basso (serve anche al CSS per la dedica).
let altezzaDock = 0;
function misuraDock() {
  altezzaDock = $("#barra").offsetHeight;
  document.documentElement.style.setProperty("--dock", `${altezzaDock}px`);
  aggiornaMappa();
}

let eraVerticale = innerHeight > innerWidth;
addEventListener("resize", () => {
  misuraDock();
  // Girando il telefono cambia l'inquadratura giusta e la tastiera si riallinea.
  const verticale = innerHeight > innerWidth;
  if (verticale !== eraVerticale) {
    eraVerticale = verticale;
    vaiOttava(1, false);
    const v = vistaIniziale();
    if (stato.aperto !== null) stato.ritorno = v;
    else if (stato.dentro) volaCamera(v.pos, v.target, 0.8);
    else if (document.body.classList.contains("dentro")) arrivo(1.6);
  }
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  composer.setSize(innerWidth, innerHeight);
  bloom.setSize(innerWidth, innerHeight);
});

costruisciTastiera();
aggiornaTastiGiorni();
disegnaProgresso();
new ResizeObserver(misuraDock).observe($("#barra"));
misuraDock();
vaiOttava(1, false);
ciclo();

// Aspetta che la scena sia davvero disegnata prima di dire "pronto".
caricamento.passo(0.95);
await pausa();
await pausa();
caricamento.fine();
entra.disabled = false;
entra.textContent = "Entra";
setTimeout(() => $("#stato-carica").classList.add("fatto"), 900);
