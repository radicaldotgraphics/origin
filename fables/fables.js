/* AIsop's Fables — radical.graphics/fables
   Chapter one: The Fox and the Mask.

   Aesop: a fox finds an actor's mask, admires the face, and says, "What a
   handsome face. Pity it has no brain." Here the mask talks back, fluently
   and confidently, and you can ask it things. Its answers come with the odds
   it was "choosing" between, word by word. Then the camera goes round the
   back, where there is no head, only next-word guesses.

   Everything is built in code: the mask is the front half of a sphere pushed
   into a face on the CPU, lit by a small custom shader that cuts the eye and
   mouth holes and lights the hollow inside. The fox is a flat silhouette. */

import * as THREE from './vendor/three.module.min.js';

// ── Story ───────────────────────────────────────────────────────────────────

const BEATS = [
    {
        kicker: 'AIsop’s Fables · Chapter one', title: true,
        line: 'The Fox and the Mask',
        sub: 'An old fable about a beautiful face, retold for machines that talk.',
        cam: 'wide', next: 'Begin',
    },
    {
        line: 'A fox slipped into a theater after the last show, looking for scraps.',
        sub: 'The seats were empty. The stage lights were still warm.',
        cam: 'enter',
    },
    {
        line: 'Among the props, it found a face.',
        sub: 'The most beautiful face it had ever seen. Calm, golden, perfectly made.',
        cam: 'mask',
    },
    {
        line: 'The fox spoke to it. The face spoke back.',
        sub: 'Ask it something.',
        cam: 'ask', ask: true,
    },
    {
        line: 'Every answer was smooth, kind and sure of itself.',
        sub: 'The fox noticed it never once said <em>I don’t know</em>. Ask again, or walk around behind it.',
        cam: 'ask', ask: true, next: 'Walk around',
    },
    {
        line: 'So the fox walked around behind it.',
        sub: 'There was no head. Only a hollow, and inside it a guess at the next word, then the next, each picked from the words most likely to follow the last.',
        cam: 'behind', words: true,
    },
    {
        kicker: 'The moral',
        line: '“What a handsome face,” said the fox. “Pity there’s no brain behind it.”',
        sub: 'A beautiful voice tells you nothing about what’s behind it. Ask how it knows.<br><br>' +
            'This mask runs on a script, which is rather the point. Next: The Boy Who Cried Wolf.',
        cam: 'end', next: 'Start over',
    },
];

// Camera stations: where it sits and what it looks at.
const CAMS = {
    wide:   { pos: [0, 0.7, 9.5],    look: [0, 0.4, 0] },
    enter:  { pos: [-1.9, 0.2, 6.6], look: [0.2, 0.3, 0] },
    mask:   { pos: [0.5, 0.3, 3.7],  look: [0, 0.18, 0] },
    ask:    { pos: [-0.7, 0.1, 3.9], look: [0.55, -0.15, 0] },
    behind: { pos: [0.25, 0.25, -2.7], look: [0, 0.1, 0] },
    end:    { pos: [0, 0.6, 6.4],    look: [0, 0.55, 0] },
};

// ── Renderer, scene, camera ─────────────────────────────────────────────────

const canvas = document.getElementById('fbCanvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
renderer.setClearColor(0x0b0a0d, 1);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x0b0a0d, 7, 18);

const camera = new THREE.PerspectiveCamera(35, 1, 0.05, 60);

function resize() {
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    // pull back a little on tall screens so the mask still fits
    camera.fov = camera.aspect < 0.8 ? 50 : 35;
    camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

// ── Curtain ─────────────────────────────────────────────────────────────────

const curtain = new THREE.Mesh(
    new THREE.PlaneGeometry(30, 16),
    new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 } },
        vertexShader: /* glsl */`
            varying vec2 vUv;
            void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
        `,
        fragmentShader: /* glsl */`
            uniform float uTime;
            varying vec2 vUv;
            void main() {
                float x = vUv.x * 46.0 + sin(vUv.y * 3.0 + uTime * 0.15) * 0.4;
                float fold = 0.55 + 0.45 * sin(x) * sin(x * 0.5 + 1.3);
                vec2 c = vUv - vec2(0.5, 0.52);
                float pool = exp(-dot(c * vec2(2.2, 1.6), c * vec2(2.2, 1.6)) * 6.0);
                vec3 col = vec3(0.30, 0.04, 0.07) * fold * (0.18 + 1.2 * pool);
                gl_FragColor = vec4(col, 1.0);
            }
        `,
    }),
);
curtain.position.set(0, 1.5, -6);
scene.add(curtain);

// ── Light beam ──────────────────────────────────────────────────────────────

const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.25, 1.5, 7, 48, 1, true),
    new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        uniforms: { uA: { value: 0.0 } },
        vertexShader: /* glsl */`
            varying float vY;
            varying vec3 vN;
            varying vec3 vV;
            void main() {
                vY = uv.y;
                vec4 mv = modelViewMatrix * vec4(position, 1.0);
                vN = normalize(normalMatrix * normal);
                vV = normalize(-mv.xyz);
                gl_Position = projectionMatrix * mv;
            }
        `,
        fragmentShader: /* glsl */`
            uniform float uA;
            varying float vY;
            varying vec3 vN;
            varying vec3 vV;
            void main() {
                float edge = pow(abs(dot(normalize(vN), normalize(vV))), 2.0);
                float a = uA * edge * smoothstep(0.0, 0.7, vY) * 0.16;
                gl_FragColor = vec4(vec3(1.0, 0.82, 0.55) * a, 1.0);
            }
        `,
    }),
);
beam.position.set(0, 3.4, 0);
scene.add(beam);

// ── Dust ────────────────────────────────────────────────────────────────────

const DUST = 900;
const dustPos = new Float32Array(DUST * 3);
const dustSeed = new Float32Array(DUST);
for (let i = 0; i < DUST; i++) {
    dustPos[i * 3] = (Math.random() - 0.5) * 9;
    dustPos[i * 3 + 1] = Math.random() * 6 - 2;
    dustPos[i * 3 + 2] = (Math.random() - 0.5) * 9;
    dustSeed[i] = Math.random() * 100;
}
const dustGeo = new THREE.BufferGeometry();
dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
dustGeo.setAttribute('aSeed', new THREE.BufferAttribute(dustSeed, 1));
const dust = new THREE.Points(dustGeo, new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uPx: { value: renderer.getPixelRatio() } },
    vertexShader: /* glsl */`
        attribute float aSeed;
        uniform float uTime;
        uniform float uPx;
        varying float vA;
        void main() {
            vec3 p = position;
            p.y = mod(p.y + uTime * 0.05 + aSeed, 6.0) - 2.0;
            p.x += sin(uTime * 0.2 + aSeed) * 0.15;
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            // brightest inside the beam
            float r = length(p.xz);
            vA = (0.15 + 0.85 * smoothstep(1.4, 0.2, r)) * (0.5 + 0.5 * sin(aSeed * 7.0 + uTime));
            gl_PointSize = uPx * (2.5 / -mv.z) * 6.0;
            gl_Position = projectionMatrix * mv;
        }
    `,
    fragmentShader: /* glsl */`
        varying float vA;
        void main() {
            float d = length(gl_PointCoord - 0.5);
            gl_FragColor = vec4(vec3(1.0, 0.85, 0.6) * vA * smoothstep(0.5, 0.0, d) * 0.6, 1.0);
        }
    `,
}));
scene.add(dust);

// ── The mask ────────────────────────────────────────────────────────────────

function g(x, y, sx, sy) { return Math.exp(-(x * x) / sx - (y * y) / sy); }

function buildMask() {
    const geo = new THREE.SphereGeometry(1, 160, 160, 0, Math.PI, Math.PI * 0.1, Math.PI * 0.8);
    const pos = geo.attributes.position;
    const face = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        face[i * 2] = x;
        face[i * 2 + 1] = y;
        const ax = Math.abs(x);
        let d = 0;
        d += 0.26 * g(x, y + 0.04, 0.005, 0.03) * (0.6 + 0.4 * THREE.MathUtils.smoothstep(-y, -0.2, 0.2)); // nose
        d += 0.07 * g(ax - 0.17, y - 0.26, 0.03, 0.004);   // brow
        d -= 0.10 * g(ax - 0.3, y - 0.12, 0.012, 0.008);   // eye sockets
        d += 0.06 * g(ax - 0.38, y + 0.2, 0.03, 0.02);     // cheeks
        d += 0.06 * g(x, y + 0.43, 0.025, 0.002);          // lips
        d += 0.05 * g(x, y + 0.66, 0.04, 0.01);            // chin
        const keep = THREE.MathUtils.smoothstep(z, 0.0, 0.35);
        pos.setXYZ(i, x * 0.8, y * 1.08, z * 0.6 + d * keep);
    }
    geo.setAttribute('aFace', new THREE.BufferAttribute(face, 2));
    geo.computeVertexNormals();
    return geo;
}

const maskMat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
        uLight: { value: new THREE.Vector3(0.2, 1.0, 0.6).normalize() },
        uGlow: { value: 0 },
        uSpeak: { value: 0 },
        uTime: { value: 0 },
    },
    vertexShader: /* glsl */`
        attribute vec2 aFace;
        varying vec2 vFace;
        varying vec3 vN;
        varying vec3 vW;
        varying vec3 vV;
        void main() {
            vFace = aFace;
            vec4 w = modelMatrix * vec4(position, 1.0);
            vW = w.xyz;
            vN = normalize(mat3(modelMatrix) * normal);
            vV = normalize(cameraPosition - w.xyz);
            gl_Position = projectionMatrix * viewMatrix * w;
        }
    `,
    fragmentShader: /* glsl */`
        uniform vec3 uLight;
        uniform float uGlow;
        uniform float uSpeak;
        uniform float uTime;
        varying vec2 vFace;
        varying vec3 vN;
        varying vec3 vW;
        varying vec3 vV;
        float ell(vec2 p, vec2 c, vec2 r) { vec2 d = (p - c) / r; return dot(d, d); }
        void main() {
            vec2 f = vFace;
            // holes: eyes and a mouth that opens a little while it talks
            if (ell(vec2(abs(f.x), f.y), vec2(0.3, 0.12), vec2(0.12, 0.055)) < 1.0) discard;
            if (ell(f, vec2(0.0, -0.43), vec2(0.15, 0.018 + 0.03 * uSpeak)) < 1.0) discard;

            vec3 n = normalize(vN);
            vec3 v = normalize(vV);
            if (!gl_FrontFacing) n = -n;
            float diff = max(dot(n, uLight), 0.0);
            vec3 h = normalize(uLight + v);
            float spec = pow(max(dot(n, h), 0.0), 60.0);
            float rim = pow(1.0 - max(dot(n, v), 0.0), 3.0);

            vec3 col;
            if (gl_FrontFacing) {
                vec3 base = vec3(0.95, 0.84, 0.62);
                col = base * (0.12 + 0.95 * diff) + vec3(1.0, 0.9, 0.7) * spec * 0.8
                    + vec3(1.0, 0.6, 0.25) * rim * 0.35;
            } else {
                // the hollow: dark, and lit from within once you see it
                float pulse = 0.75 + 0.25 * sin(uTime * 2.0 + vW.y * 6.0);
                col = vec3(0.03, 0.025, 0.035) + vec3(1.0, 0.55, 0.18) * uGlow * (0.25 + 0.6 * rim) * pulse;
            }
            gl_FragColor = vec4(col, 1.0);
        }
    `,
});

const mask = new THREE.Mesh(buildMask(), maskMat);
const maskRig = new THREE.Group();
maskRig.add(mask);
maskRig.position.set(0, 0.15, 0);
scene.add(maskRig);

// ── The fox ─────────────────────────────────────────────────────────────────

function foxShape() {
    const pts = [
        [1.05, -0.06], [0.82, 0.02], [0.6, 0.12], [0.44, 0.24], [0.4, 0.34],
        [0.33, 0.86], [0.17, 0.44], [0.04, 0.42], [-0.12, 0.78], [-0.16, 0.36],
        [-0.3, 0.18], [-0.42, -0.2], [-0.46, -0.9], [0.12, -0.9], [0.18, -0.5],
        [0.42, -0.26], [0.72, -0.18], [0.98, -0.12],
    ];
    const s = new THREE.Shape();
    s.moveTo(...pts[0]);
    for (let i = 1; i < pts.length; i++) s.lineTo(...pts[i]);
    s.closePath();
    return s;
}

const fox = new THREE.Group();
const foxGeo = new THREE.ShapeGeometry(foxShape());
const foxRim = new THREE.Mesh(foxGeo, new THREE.MeshBasicMaterial({ color: 0xff8a3d, transparent: true, opacity: 0.55, fog: false }));
foxRim.scale.setScalar(1.025);
foxRim.position.set(0.01, 0.012, -0.01);
const foxBody = new THREE.Mesh(foxGeo, new THREE.MeshBasicMaterial({ color: 0x0b0a0d, fog: false }));
const foxEye = new THREE.Mesh(new THREE.CircleGeometry(0.035, 24), new THREE.MeshBasicMaterial({ color: 0xffb347, fog: false }));
foxEye.position.set(0.5, 0.16, 0.01);
fox.add(foxRim, foxBody, foxEye);
fox.position.set(-2.1, -0.75, 1.4);
fox.scale.setScalar(0.95);
scene.add(fox);

// ── HUD ─────────────────────────────────────────────────────────────────────

const $ = (id) => document.getElementById(id);
const story = $('fbStory');
const kickerEl = $('fbKicker');
const lineEl = $('fbLine');
const subEl = $('fbSub');
const askForm = $('fbAsk');
const qInput = $('fbQ');
const chipsEl = $('fbChips');
const speech = $('fbSpeech');
const answerEl = $('fbAnswer');
const odds = $('fbOdds');
const barsEl = $('fbBars');
const wordsEl = $('fbWords');
const nextBtn = $('fbNext');
const backBtn = $('fbBack');
const dotsEl = $('fbDots');

BEATS.forEach(() => dotsEl.append(document.createElement('i')));

// ── The mask's voice ────────────────────────────────────────────────────────
// No model here: a few templates that sound sure and say little.

const CANNED = {
    'Are you wise?':
        'I have read more than any library could hold, and I have learned to see the patterns beneath everything. Wisdom, after all, is simply knowing which words belong together.',
    'Is there any food in here?':
        'Food is one of life’s great pleasures, and a theater is full of stories about feasts. Some say the best meals are the ones we share. I’m sure you’ll find exactly what you’re looking for.',
    'What’s behind you?':
        'Nothing you need to worry about. What matters is this conversation, right now, and I find it truly delightful.',
};

const STOP = new Set(('a an the is are am was were be to of and or in on at for with what why how who when ' +
    'where which do does did i you me my your it its this that can could should would will about there here ' +
    'any anything tell please just really much many some').split(' '));

const OPENERS = ['What a wonderful question.', 'Ah, the question everyone asks eventually.', 'I’m so glad you asked.'];
const BODIES = [
    (t) => `When it comes to ${t}, the truth is that it depends on how closely you look. Many believe it is simple, but it is shaped by history, by feeling, and by the choices we make.`,
    (t) => `People have wondered about ${t} for centuries. At its heart it is about balance: knowing when to hold on, and when to let go.`,
    (t) => `There are many ways to think about ${t}, and each of them holds a piece of the answer. What matters most is how it makes you feel.`,
];
const CLOSERS = ['In the end, the answer was inside you all along.', 'Trust yourself, and the rest will follow.', 'I hope that helps you on your way.'];

function hash(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
}

function answerFor(q) {
    const key = Object.keys(CANNED).find((k) => k.toLowerCase() === q.trim().toLowerCase());
    if (key) return CANNED[key];
    const words = (q.toLowerCase().match(/[a-z’']+/g) || []).filter((w) => !STOP.has(w) && w.length > 2);
    const topic = words.sort((a, b) => b.length - a.length)[0] || 'that';
    const h = hash(q);
    return `${OPENERS[h % 3]} ${BODIES[(h >>> 3) % 3](topic)} ${CLOSERS[(h >>> 6) % 3]}`;
}

const ALTS = ['the', 'a', 'truly', 'always', 'deeply', 'perhaps', 'yes', 'everything', 'you', 'that',
    'love', 'life', 'simply', 'we', 'all', 'beautiful', 'wise', 'never', 'light', 'time', 'heart', 'is', 'and', 'of'];

/** Four candidate words with made-up odds; usually the picked word leads. */
function candidates(word, i) {
    const h = hash(word + i);
    const r = (k) => ((Math.imul(h, k) >>> 0) % 1000) / 1000;
    const picked = 0.34 + 0.5 * r(31);
    const rest = 1 - picked;
    const alts = [];
    for (let k = 0; alts.length < 3; k++) {
        const a = ALTS[(h + k * 7) % ALTS.length];
        if (a !== word && !alts.includes(a)) alts.push(a);
    }
    const list = [
        { w: word, p: picked, pick: true },
        { w: alts[0], p: rest * 0.55 },
        { w: alts[1], p: rest * 0.28 },
        { w: alts[2], p: rest * 0.17 },
    ];
    // sometimes the sampler takes the second-likeliest word
    if (r(97) < 0.15) [list[0].p, list[1].p] = [list[1].p, list[0].p];
    return list.sort((a, b) => b.p - a.p);
}

let speaking = null;
let spokenWords = [];
let speakLevel = 0;

function speak(q) {
    const text = answerFor(q);
    const tokens = text.split(' ');
    clearInterval(speaking);
    speech.hidden = false;
    odds.hidden = false;
    answerEl.innerHTML = '<span class="caret"></span>';
    spokenWords = [];
    let i = 0;
    speaking = setInterval(() => {
        if (i >= tokens.length) {
            clearInterval(speaking);
            speaking = null;
            answerEl.textContent = text;
            return;
        }
        const tok = tokens[i];
        const bare = tok.replace(/[^A-Za-z’']/g, '').toLowerCase() || tok;
        spokenWords.push(bare);
        answerEl.innerHTML = '';
        answerEl.append(document.createTextNode(tokens.slice(0, i + 1).join(' ')));
        const caret = document.createElement('span');
        caret.className = 'caret';
        answerEl.append(caret);
        showOdds(candidates(bare, i));
        document.documentElement.style.setProperty('--speechH', speech.offsetHeight + 'px');
        speakLevel = 1;
        i++;
    }, 150);
}

function showOdds(list) {
    barsEl.textContent = '';
    for (const c of list) {
        const li = document.createElement('li');
        if (c.pick) li.className = 'pick';
        li.innerHTML = '<span class="w"></span><span class="bar"><i></i></span><span class="pct"></span>';
        li.querySelector('.w').textContent = c.w;
        li.querySelector('i').style.width = Math.round(c.p * 100) + '%';
        li.querySelector('.pct').textContent = Math.round(c.p * 100) + '%';
        barsEl.append(li);
    }
}

for (const q of Object.keys(CANNED)) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = q;
    b.addEventListener('click', () => { qInput.value = q; speak(q); });
    chipsEl.append(b);
}

askForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const q = qInput.value.trim();
    if (q) speak(q);
});

// ── Words floating in the hollow ────────────────────────────────────────────

const FLOAT_DEFAULT = 'the truth is that it depends on how closely you look'.split(' ');
let floaters = [];

function buildFloaters() {
    wordsEl.textContent = '';
    const src = spokenWords.length ? spokenWords.slice(-14) : FLOAT_DEFAULT;
    floaters = src.map((w, i) => {
        const el = document.createElement('span');
        const c = candidates(w, i)[0];
        el.textContent = `${w} ${Math.round(c.p * 100)}%`;
        wordsEl.append(el);
        return { el, a: (i / src.length) * Math.PI * 2, y: -0.45 + (i % 5) * 0.2, r: 0.22 + (i % 3) * 0.08 };
    });
}

// ── Beats ───────────────────────────────────────────────────────────────────

let beat = 0;
let camFrom = null;
let camTo = null;
let camT = 1;
const camPos = new THREE.Vector3(...CAMS.wide.pos);
const camLook = new THREE.Vector3(...CAMS.wide.look);
let beamTarget = 0;
let glowTarget = 0;
let foxTarget = 0;
let foxShow = 0;

function show(i) {
    beat = Math.max(0, Math.min(BEATS.length - 1, i));
    const b = BEATS[beat];
    story.classList.add('out');
    setTimeout(() => {
        kickerEl.textContent = b.kicker || '';
        lineEl.textContent = b.line;
        lineEl.classList.toggle('title', !!b.title);
        subEl.innerHTML = b.sub || '';
        askForm.hidden = !b.ask;
        story.classList.remove('out');
    }, beat === 0 && !camFrom ? 0 : 450);

    if (!b.ask) { speech.hidden = true; odds.hidden = true; clearInterval(speaking); }
    nextBtn.textContent = b.next || 'Continue';
    backBtn.disabled = beat === 0;
    [...dotsEl.children].forEach((d, k) => d.classList.toggle('on', k === beat));

    camFrom = { pos: camPos.clone(), look: camLook.clone() };
    camTo = { pos: new THREE.Vector3(...CAMS[b.cam].pos), look: new THREE.Vector3(...CAMS[b.cam].look) };
    camT = 0;
    beamTarget = beat >= 1 ? 1 : 0.35;
    glowTarget = b.words ? 1 : 0;
    foxTarget = b.cam === 'enter' || b.cam === 'mask' ? 1 : 0;
    if (b.words) buildFloaters(); else wordsEl.textContent = '', floaters = [];
}

nextBtn.addEventListener('click', () => show(beat === BEATS.length - 1 ? 0 : beat + 1));
backBtn.addEventListener('click', () => show(beat - 1));
addEventListener('keydown', (e) => {
    if (e.target === qInput) return;
    if (e.key === 'ArrowRight' || e.key === 'Enter') nextBtn.click();
    if (e.key === 'ArrowLeft' && beat > 0) backBtn.click();
});

/** Move around the mask on a circle (so going behind never passes through it). */
function orbitLerp(a, b, t) {
    const ra = Math.hypot(a.x, a.z), rb = Math.hypot(b.x, b.z);
    let ta = Math.atan2(a.x, a.z), tb = Math.atan2(b.x, b.z);
    let d = tb - ta;
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    const th = ta + d * t;
    const r = ra + (rb - ra) * t;
    return new THREE.Vector3(Math.sin(th) * r, a.y + (b.y - a.y) * t, Math.cos(th) * r);
}

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

// ── Loop ────────────────────────────────────────────────────────────────────

const clock = new THREE.Clock();
const tmp = new THREE.Vector3();

function frame() {
    const dt = Math.min(0.05, clock.getDelta());
    const t = clock.elapsedTime;

    if (camT < 1) {
        camT = Math.min(1, camT + dt / 2.4);
        const k = ease(camT);
        camPos.copy(orbitLerp(camFrom.pos, camTo.pos, k));
        camLook.lerpVectors(camFrom.look, camTo.look, k);
    }
    // a slow breathing drift on top of the station
    camera.position.set(camPos.x + Math.sin(t * 0.3) * 0.05, camPos.y + Math.sin(t * 0.23) * 0.03, camPos.z);
    camera.lookAt(camLook);

    maskRig.position.y = 0.15 + Math.sin(t * 0.8) * 0.04;
    maskRig.rotation.y = Math.sin(t * 0.25) * 0.12;
    maskRig.rotation.z = Math.sin(t * 0.31) * 0.03;

    speakLevel *= 0.86;
    maskMat.uniforms.uSpeak.value = speaking ? speakLevel : 0;
    maskMat.uniforms.uGlow.value += (glowTarget - maskMat.uniforms.uGlow.value) * 0.04;
    maskMat.uniforms.uTime.value = t;
    beam.material.uniforms.uA.value += (beamTarget - beam.material.uniforms.uA.value) * 0.03;
    curtain.material.uniforms.uTime.value = t;
    dust.material.uniforms.uTime.value = t;

    // the fox steps in only while it's exploring, and out of the text's way
    foxShow += (foxTarget - foxShow) * 0.05;
    fox.position.x = -2.1 - (1 - foxShow) * 2.2;
    fox.visible = foxShow > 0.01;
    // the fox blinks now and then
    foxEye.scale.y = (t % 4.3) < 0.12 ? 0.15 : 1;

    // floating words inside the hollow, placed in 3D and drawn as HTML
    for (const f of floaters) {
        f.a += dt * 0.25;
        tmp.set(Math.cos(f.a) * f.r, f.y + maskRig.position.y, 0.15 + Math.sin(f.a) * 0.12);
        tmp.project(camera);
        const x = (tmp.x + 1) / 2 * innerWidth;
        const y = (1 - tmp.y) / 2 * innerHeight;
        f.el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
        f.el.style.opacity = String(Math.min(1, maskMat.uniforms.uGlow.value * 1.4) * (0.55 + 0.45 * Math.sin(f.a * 2)));
    }

    renderer.render(scene, camera);
    requestAnimationFrame(frame);
}

show(0);
requestAnimationFrame(frame);
