/* AI-Slop's Fables — the chapter preloader.

   Each chapter page loads this (a plain script, before its module) with the
   chapter's manifest and its other assets on the script tag:

     <script src="preload.js?v=2" data-manifest="art/ch4/manifest.json"
             data-base="art/ch4/" data-assets="art/ch4/ant.glb?v=2 audio/…"></script>

   As soon as the page loads it fetches all of them in the background: every
   layer in the manifest (data-base + file, as the chapters load them), every
   depth map (art/ + file + ?v=1) and every URL in data-assets. The URLs must
   match the ones the chapter asks for, so the chapter finds them in the cache.

   If Begin is clicked before everything is in, the click is held: Begin reads
   Loading and its line fills with the share loaded so far (by bytes). When the
   last asset lands the click goes on through. Once loaded, Begin is never held.

   Models (.glb) wait: nothing of them is fetched until the painted layers are
   all in, or Begin is clicked, whichever comes first, so the title screen gets
   the whole connection. window.__fablesModels resolves then; model3d.js (and
   ch. I's mask and fox) wait on it before they load. Begin is held until the
   models are in too. */
(() => {
    const me = document.currentScript;
    const LIMIT = 6;                      // fetches in flight at once
    const keep = [];                      // decoded images, kept so the chapter finds them in memory
    const jobs = new Map();               // url → { got, size }
    let done = false, held = false, queue = [], running = 0, listed = false;
    const ready = new Promise((resolve) => { window.__fablesLoaded = resolve; });
    let letModels;
    window.__fablesModels = new Promise((resolve) => { letModels = resolve; });
    const later = [];                     // the models, until the gate opens
    let open = false;
    function gate() {
        if (open) return;
        open = true;
        later.splice(0).forEach(add);
        letModels();
    }

    const add = (url) => { if (url && !jobs.has(url)) { jobs.set(url, { got: 0, size: 0, end: false }); queue.push(url); pump(); } };

    function pump() {
        while (running < LIMIT && queue.length) {
            const url = queue.shift();
            running++;
            get(url).finally(() => { running--; jobs.get(url).end = true; tick(); pump(); });
        }
    }

    async function get(url) {
        const job = jobs.get(url);
        try {
            const res = await fetch(url);
            job.size = +res.headers.get('content-length') || 0;
            if (res.body && res.body.getReader) {
                const r = res.body.getReader();
                for (;;) { const { done: d, value } = await r.read(); if (d) break; job.got += value.length; tick(); }
            } else { job.got = (await res.arrayBuffer()).byteLength; }
            if (!job.size) job.size = job.got;
            if (/\.(webp|png|jpe?g)(\?|$)/i.test(url)) {
                const img = new Image(); img.src = url; keep.push(img);
                if (img.decode) await img.decode().catch(() => {});
            }
        } catch { /* missing or offline: counted as done, the chapter copes as before */ }
    }

    // share loaded, by bytes; files whose size isn't known yet count as the average known size
    function share() {
        const all = [...jobs.values()];
        if (!all.length) return 0;
        const known = all.filter((j) => j.size);
        const avg = known.length ? known.reduce((a, j) => a + j.size, 0) / known.length : 1;
        let got = 0, size = 0;
        for (const j of all) { const s = j.size || avg; size += s; got += j.end ? s : Math.min(j.got, s); }
        return size ? got / size : 0;
    }

    function tick() {
        if (held) paint(share());
        if (!open && listed && [...jobs.values()].every((j) => j.end)) gate();
        if (!done && open && listed && [...jobs.values()].every((j) => j.end)) {
            done = true;
            window.__fablesLoaded();
        }
    }

    // ── Begin, held while loading ───────────────────────────────────────────
    let btn, label, bar, word;
    function paint(p) { if (bar) bar.style.transform = `scaleX(${Math.max(0.02, p)})`; }
    function hold() {
        btn = document.getElementById('aiStart');
        if (!btn) return;
        const span = btn.querySelector('span');
        label = span.firstChild; word = label.nodeValue;
        bar = document.createElement('i'); bar.className = 'load'; bar.setAttribute('aria-hidden', 'true');
        span.appendChild(bar);
        label.nodeValue = 'Loading';
        btn.classList.add('loading');
        btn.setAttribute('aria-busy', 'true');
        held = true; paint(share());
        ready.then(() => {
            paint(1);
            setTimeout(() => {
                held = false;
                label.nodeValue = word; bar.remove();
                btn.classList.remove('loading'); btn.removeAttribute('aria-busy');
                btn.click();
            }, 350);
        });
    }
    window.addEventListener('click', (e) => {
        if (done || !e.target.closest || !e.target.closest('#aiStart')) return;
        e.preventDefault(); e.stopImmediatePropagation();
        gate();
        if (!held) hold();
    }, true);

    // ── What to load ────────────────────────────────────────────────────────
    // Phones get smaller paintings where a chapter has them: data-small="s/ 1.5" names the
    // folder under data-base holding the same files at 1/1.5 the size. A phone is a screen
    // whose short side is 500px or less; ?small=1 or ?small=0 forces it either way. The
    // chapter reads window.__fablesSmall ({ dir, scale }) so it asks for the same URLs.
    const [smallDir, smallBy] = (me.dataset.small || '').split(/\s+/);
    const forced = new URLSearchParams(location.search).get('small');
    const phone = forced !== null ? forced !== '0' : Math.min(screen.width, screen.height) <= 500;
    window.__fablesSmall = smallDir && phone ? { dir: smallDir, scale: +smallBy || 1 } : null;

    async function list() {
        const base = (me.dataset.base || 'art/') + (window.__fablesSmall ? window.__fablesSmall.dir : '');
        for (const url of (me.dataset.assets || '').split(/\s+/)) (/\.glb(\?|$)/i.test(url) ? later.push(url) : add(url));
        if (me.dataset.manifest) {
            try {
                const m = await (await fetch(me.dataset.manifest, { cache: 'no-cache' })).json();
                for (const file of Object.values(m.layers || {})) add(base + file);
                for (const file of Object.values(m.depth || {})) add('art/' + file + '?v=1');
            } catch { /* no manifest */ }
        }
        listed = true; tick();
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', list); else list();
})();
