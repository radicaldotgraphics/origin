/* Sketchpad — radical.graphics/sketchpad

   A sketchpad everyone draws on at once, after Mr.doob's Multiuser Sketchpad.
   The relay (./server, a Cloudflare Durable Object) passes strokes between
   the browsers in a room of up to 20 and keeps nothing, so you only see what
   is drawn while you're here.

   Points travel in CSS pixels measured from the centre of the window, so a
   line drawn in the middle of a phone lands in the middle of a laptop too.
   Each batch repeats the previous batch's last point, so a stroke stays
   joined on every screen without the relay remembering anything. */

// Set to the deployed relay, e.g. 'wss://radical-sketchpad.<you>.workers.dev/ws'.
// Empty means no relay: tabs in this browser still draw together.
const RELAY = '';

const COLORS = ['#000000', '#ff3b30', '#ff9500', '#ffcc00', '#34c759', '#007aff', '#af52de', '#ffffff'];
const SIZES = [1.5, 4, 12];
const SEND_MS = 33;        // batch points ~30 times a second
const CURSOR_MS = 66;
const LOG_MAX = 20000;     // segments kept locally to redraw after a resize

// ── Canvas ──────────────────────────────────────────────────────────────────

const canvas = document.getElementById('skCanvas');
const ctx = canvas.getContext('2d');
const log = [];            // {c, w, p:[x,y,...]} in centre-relative CSS px
let dpr = 1, cw = 0, ch = 0;

function resize() {
    dpr = Math.min(devicePixelRatio || 1, 2);
    cw = innerWidth;
    ch = innerHeight;
    canvas.width = Math.round(cw * dpr);
    canvas.height = Math.round(ch * dpr);
    // (0,0) at the centre, units in CSS pixels
    ctx.setTransform(dpr, 0, 0, dpr, (cw / 2) * dpr, (ch / 2) * dpr);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const s of log) stroke(s.c, s.w, s.p, false);
}

addEventListener('resize', resize);
resize();

function stroke(c, w, p, keep = true) {
    if (!p || p.length < 2) return;
    ctx.strokeStyle = c;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(p[0], p[1]);
    if (p.length === 2) ctx.lineTo(p[0] + 0.01, p[1]);   // a dot
    for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]);
    ctx.stroke();
    if (keep) {
        log.push({ c, w, p });
        if (log.length > LOG_MAX) log.splice(0, log.length - LOG_MAX);
    }
}

// ── Toolbar ─────────────────────────────────────────────────────────────────

let color = COLORS[0];
let size = SIZES[0];

function radio(container, items, render, onPick, initial) {
    const els = items.map((v, i) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.setAttribute('role', 'radio');
        render(b, v);
        b.addEventListener('click', () => {
            els.forEach((e) => e.setAttribute('aria-checked', 'false'));
            b.setAttribute('aria-checked', 'true');
            onPick(v);
        });
        b.setAttribute('aria-checked', String(i === initial));
        container.append(b);
        return b;
    });
}

radio(document.getElementById('skColors'), COLORS, (b, c) => {
    b.className = 'sw';
    b.style.background = c;
    b.setAttribute('aria-label', c === '#ffffff' ? 'White (eraser)' : c);
}, (c) => { color = c; }, 0);

radio(document.getElementById('skSizes'), SIZES, (b, s) => {
    b.className = 'sz';
    b.setAttribute('aria-label', `Size ${s}`);
    const dot = document.createElement('b');
    const d = Math.max(3, Math.min(16, s * 1.3));
    dot.style.width = dot.style.height = d + 'px';
    b.append(dot);
}, (s) => { size = s; }, 0);

document.getElementById('skSave').addEventListener('click', () => {
    canvas.toBlob((blob) => {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'sketchpad.png';
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }, 'image/png');
});

// ── Status ──────────────────────────────────────────────────────────────────

const statusEl = document.getElementById('skStatus');
function status(kind, text) {
    statusEl.className = kind;
    statusEl.querySelector('span').textContent = text;
}

// ── Transport: the relay, or a BroadcastChannel between this browser's tabs ─

const params = new URLSearchParams(location.search);
const relayUrl = params.get('relay') || RELAY;

let sendRaw = () => {};
let myId = Math.random().toString(36).slice(2, 10);
let room = 0;

function onMessage(m) {
    if (m.t === 'hi') {
        myId = m.id;
        room = m.room;
        status('live', people(m.n));
    } else if (m.t === 'n' || m.t === 'bye') {
        if (m.t === 'bye') dropCursor(m.id);
        if (typeof m.n === 'number') status('live', people(m.n));
    } else if (m.t === 'd') {
        stroke(safeColor(m.c), clampSize(m.w), sanitize(m.p));
    } else if (m.t === 'm') {
        showCursor(m.id, m.x, m.y, safeColor(m.c));
    }
}

function people(n) {
    return `Room ${room} · ${n} drawing`;
}

const safeColor = (c) => (COLORS.includes(c) ? c : '#000000');
const clampSize = (w) => Math.max(0.5, Math.min(40, Number(w) || 1.5));
function sanitize(p) {
    if (!Array.isArray(p) || p.length > 4000) return null;
    for (let i = 0; i < p.length; i++) if (!Number.isFinite(p[i])) return null;
    return p;
}

function connectRelay() {
    status('', 'Connecting…');
    let ws;
    try { ws = new WebSocket(relayUrl); } catch { return goSolo(); }
    let opened = false;
    ws.onopen = () => { opened = true; retry = 1000; sendRaw = (s) => ws.readyState === 1 && ws.send(s); };
    ws.onmessage = (e) => { try { onMessage(JSON.parse(e.data)); } catch { /* ignore */ } };
    ws.onclose = () => {
        sendRaw = () => {};
        if (!opened && !everOpened) return goSolo();
        status('', 'Reconnecting…');
        setTimeout(connectRelay, retry);
        retry = Math.min(retry * 2, 15000);
    };
    ws.addEventListener('open', () => { everOpened = true; });
}
let retry = 1000;
let everOpened = false;

function goSolo() {
    // Peers are other tabs in this browser; count anyone heard from lately.
    const bc = new BroadcastChannel('radical-sketchpad');
    const seen = new Map();
    const count = () => {
        const now = Date.now();
        for (const [id, t] of seen) if (now - t > 6000) seen.delete(id);
        const n = seen.size + 1;
        status('solo', relayUrl ? `Relay offline · ${n} tab${n > 1 ? 's' : ''} here`
            : `Local only · ${n} tab${n > 1 ? 's' : ''} in this browser`);
    };
    bc.onmessage = (e) => {
        const m = e.data;
        if (!m || m.id === myId) return;
        seen.set(m.id, Date.now());
        if (m.t !== 'ping') onMessage(m);
        count();
    };
    sendRaw = (s) => bc.postMessage(JSON.parse(s));
    setInterval(() => { bc.postMessage({ t: 'ping', id: myId }); count(); }, 2000);
    bc.postMessage({ t: 'ping', id: myId });
    count();
}

function send(m) {
    m.id = myId;   // the relay overwrites this; tabs use it as is
    sendRaw(JSON.stringify(m));
}

if (relayUrl) connectRelay();
else goSolo();

// ── Drawing ─────────────────────────────────────────────────────────────────

let down = false;
let last = null;           // last point drawn locally
let pending = [];          // points not yet sent
let lastSent = null;       // the final point of the previous batch
let lastCursor = 0;
const hint = document.getElementById('skHint');

const toLocal = (e) => [Math.round((e.clientX - cw / 2) * 10) / 10, Math.round((e.clientY - ch / 2) * 10) / 10];

canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    down = true;
    hint.classList.add('gone');
    const p = toLocal(e);
    last = p;
    lastSent = null;
    pending = [...p];
    stroke(color, size, p);
});

canvas.addEventListener('pointermove', (e) => {
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    const tip = toLocal(e);
    const now = performance.now();
    if (now - lastCursor > CURSOR_MS) {
        lastCursor = now;
        send({ t: 'm', x: tip[0], y: tip[1], c: color });
    }
    if (!down) return;
    for (const ev of evs.length ? evs : [e]) {
        const p = toLocal(ev);
        if (last && p[0] === last[0] && p[1] === last[1]) continue;
        stroke(color, size, [...last, ...p]);
        pending.push(...p);
        last = p;
    }
});

function lift() {
    if (!down) return;
    down = false;
    flush();
    lastSent = null;
}

canvas.addEventListener('pointerup', lift);
canvas.addEventListener('pointercancel', lift);

function flush() {
    if (!pending.length) return;
    const p = lastSent ? [...lastSent, ...pending] : pending;
    send({ t: 'd', c: color, w: size, p });
    lastSent = pending.slice(-2);
    pending = [];
}

setInterval(() => { if (down) flush(); }, SEND_MS);

// ── Other people's cursors ──────────────────────────────────────────────────

const cursorLayer = document.getElementById('skCursors');
const cursors = new Map();

function showCursor(id, x, y, c) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    let cur = cursors.get(id);
    if (!cur) {
        const el = document.createElement('div');
        el.className = 'cur';
        cursorLayer.append(el);
        cur = { el, timer: 0 };
        cursors.set(id, cur);
    }
    cur.el.style.color = c === '#ffffff' ? '#999' : c;
    cur.el.style.transform = `translate(${x + cw / 2}px, ${y + ch / 2}px)`;
    cur.el.classList.remove('idle');
    clearTimeout(cur.timer);
    cur.timer = setTimeout(() => cur.el.classList.add('idle'), 3000);
}

function dropCursor(id) {
    const cur = cursors.get(id);
    if (!cur) return;
    cur.el.remove();
    cursors.delete(id);
}
