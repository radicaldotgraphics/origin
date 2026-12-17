/* AI-Slop's Fables — warm the chapters from the landing and contents pages.

   Loaded (a plain script) by /fables and /fables/contents. Once the page has
   loaded and gone quiet it fetches, one chapter at a time and at low priority,
   everything each chapter needs for its first screen, so a chapter opens at once:

     its page, stylesheets, images and plain scripts (preload.js among them);
     its module and every module that one imports (model3d.js, three.js and its
     addons from the CDN, by the page's import map), followed down the imports;
     its manifest, and the painted layers its title scene stands on.

   On a desktop (a fine pointer) or a connection that says it's fast, each
   chapter's other data-assets (its audio, ch. II–III's images) come too. The
   models never do: each chapter fetches its own once its title is up.
   Pointing at, touching or focusing a chapter's link warms
   all of that chapter now: every layer in its manifest and every asset but the models, ahead
   of the rest. Nothing is fetched on Save-Data or a 2g connection.

   Everything goes through the browser's HTTP cache at the exact URLs the
   chapters ask for (versions and all); once a chapter is open, its own
   preload.js loads the rest of it in the background as before. */
// the night sky behind the page (its four panels) fades in once they have loaded, rather than popping in
(() => {
    const show = () => document.body.classList.add('sky-in');
    const one = (n) => { const i = new Image(); i.src = `/fables/art/landing/${n}.webp?v=${n === 'fox' ? 2 : 1}`; return i.decode ? i.decode().catch(() => {}) : Promise.resolve(); };
    Promise.all(['wolf', 'fox', 'goose', 'hare'].map(one)).then(show, show);
    setTimeout(show, 4000);       // never leave the page without it

    // with a mouse, the panels follow it (contents.css turns their drift off and reads --mx)
    const sky = document.getElementById('sky');
    if (!sky || !matchMedia('(hover: hover) and (pointer: fine)').matches || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    // each panel answers by how near the cursor is: the one it's over moves furthest and fastest,
    // the ones further off less and more slowly
    // the panels rest a little enlarged; the one the cursor is over shrinks back to its true size
    // (never below it, so the picture always covers its panel)
    const REST = 1.08;
    const panels = [...sky.children].map((el) => ({ el, want: 0, now: 0, rate: 0.05, zoom: REST, z: REST }));
    let raf = 0;
    const step = () => {
        let busy = false;
        for (const p of panels) {
            p.now += (p.want - p.now) * p.rate;
            p.z += (p.zoom - p.z) * 0.07;
            p.el.style.setProperty('--mx', p.now.toFixed(4));
            p.el.style.setProperty('--sc', p.z.toFixed(4));
            if (Math.abs(p.want - p.now) > 0.0005 || Math.abs(p.zoom - p.z) > 0.0005) busy = true;
        }
        raf = busy ? requestAnimationFrame(step) : 0;
    };
    const aim = (x) => {          // x: the cursor's position in px, or null when it has left the page
        const W = innerWidth, mx = x == null ? 0 : (x / W) * 2 - 1;
        panels.forEach((p, i) => {
            const d = x == null ? W : Math.abs(x - (i + 0.5) * W / panels.length);
            const near = 0.2 + 0.8 * Math.max(0, 1 - d / (W * 0.5));    // 1 over the panel's middle, down to 0.2 far off
            p.want = mx * near;
            p.rate = 0.02 + 0.08 * near;                                 // and it gets there sooner
            p.zoom = x != null && Math.floor(x / W * panels.length) === i ? 1 : REST;
        });
        if (!raf) raf = requestAnimationFrame(step);
    };
    addEventListener('pointermove', (e) => aim(e.clientX), { passive: true });
    document.documentElement.addEventListener('pointerleave', () => aim(null));
})();

(() => {
    const CHAPTERS = ['fox', 'wolf', 'jay', 'ant', 'goose', 'hare'];   // VII (wind) and VIII (fleece) are not out yet
    const conn = navigator.connection || {};
    // ?warm forces it (for testing where the connection reports itself slow)
    const force = new URLSearchParams(location.search).has('warm');
    if (!force && (conn.saveData || /2g/.test(conn.effectiveType || ''))) return;
    const rich = matchMedia('(pointer: fine)').matches || (conn.effectiveType === '4g' && conn.type !== 'cellular');

    const seen = new Set();
    /** fetch once, read the body through (so the cache keeps all of it); null if it fails */
    async function get(url, as = 'blob') {
        if (seen.has(url)) return null;
        seen.add(url);
        try {
            const res = await fetch(url, { priority: 'low', credentials: 'same-origin' });
            if (!res.ok) return null;
            return as === 'text' ? await res.text() : await res.blob();
        } catch { return null; }
    }

    /** a module and the modules it imports, resolved by the page's import map */
    async function module(url, map, depth = 0) {
        const src = await get(url, 'text');
        if (!src || depth > 4) return src;
        const next = [];
        for (const [, spec] of src.matchAll(/(?:^|[;\s}=(])(?:import|export)\s*(?:\(\s*|[\w*{}\s,$]*\sfrom\s*)?['"]([^'"]+)['"]/g)) {
            let s = spec;
            for (const [k, v] of Object.entries(map)) {
                if (s === k || (k.endsWith('/') && s.startsWith(k))) { s = v + s.slice(k.length); break; }
            }
            if (/^(\.{1,2}\/|\/|https?:)/.test(s)) next.push(new URL(s, url).href);
        }
        await Promise.all(next.map((u) => module(u, map, depth + 1)));
        return src;
    }

    const warmed = new Map();       // slug → promise (first screen), slug + '+' → promise (all of it)

    async function chapter(slug, all) {
        const page = new URL(`/fables/${slug}/`, location.origin).href;
        seen.delete(page);           // the page itself may be wanted twice (first screen, then all)
        const html = await get(page, 'text');
        if (!html) return;
        const doc = new DOMParser().parseFromString(html, 'text/html');
        const base = new URL(doc.querySelector('base')?.getAttribute('href') || page, page);
        const at = (u) => new URL(u, base).href;
        const sameSite = (u) => new URL(u).origin === location.origin;
        const jobs = [];

        for (const l of doc.querySelectorAll('link[rel="stylesheet"][href]')) if (sameSite(at(l.getAttribute('href')))) jobs.push(get(at(l.getAttribute('href'))));
        for (const i of doc.querySelectorAll('img[src]')) jobs.push(get(at(i.getAttribute('src'))));
        for (const s of doc.querySelectorAll('script[src]:not([type="module"])')) jobs.push(get(at(s.getAttribute('src'))));

        let map = {};
        try { map = JSON.parse(doc.querySelector('script[type="importmap"]')?.textContent || '{}').imports || {}; } catch { }
        const mods = [...doc.querySelectorAll('script[type="module"][src]')].map((s) => at(s.getAttribute('src')));
        const srcs = await Promise.all(mods.map((u) => { seen.delete(u); return module(u, map); }));

        // the manifest, and the layers the title scene stands on (or all of them)
        const pre = doc.querySelector('script[data-manifest]');
        if (pre) {
            const murl = at(pre.dataset.manifest), mbase = pre.dataset.base || '';
            seen.delete(murl);
            const man = JSON.parse(await get(murl, 'text') || '{}');
            const layers = man.layers || {};
            let want = Object.keys(layers);
            if (!all) {
                // title: { layers: L('meadow') … } or title: { layers: ['nightBack', …] … }
                const js = srcs.join('\n'), m = js.match(/\btitle:\s*\{\s*layers:\s*(?:L\(\s*'(\w+)'\s*\)|\[([^\]]*)\])/);
                const names = !m ? [] : m[1] ? Object.keys(layers).filter((k) => new RegExp(`^${m[1]}[A-Z]`).test(k))
                    : [...m[2].matchAll(/'(\w+)'/g)].map((x) => x[1]);
                want = names.length ? names : want.slice(0, 3);
            }
            for (const k of want) if (layers[k]) jobs.push(get(at(mbase + layers[k])));
            // never the models: a chapter loads those itself, once its title is up
            if (all || rich) for (const a of (pre.dataset.assets || '').split(/\s+/).filter(Boolean)) if (!/\.glb(\?|$)/i.test(a)) jobs.push(get(at(a)));
            if (all) for (const d of Object.values(man.depth || {})) jobs.push(get(at('art/' + d + '?v=1')));
        }
        await Promise.all(jobs);
    }

    const first = (slug) => warmed.get(slug) || warmed.set(slug, chapter(slug, false)).get(slug);
    const whole = (slug) => warmed.get(slug + '+') || warmed.set(slug + '+', first(slug).then(() => chapter(slug, true))).get(slug + '+');

    // a chapter's link, pointed at, touched or focused: all of that chapter, now
    const slugOf = (a) => a?.pathname?.match(/^\/fables\/(\w+)\/?$/)?.[1];
    const intent = (e) => { const s = slugOf(e.target.closest?.('a[href]')); if (CHAPTERS.includes(s)) whole(s); };
    for (const ev of ['pointerenter', 'touchstart', 'focusin']) document.addEventListener(ev, intent, { capture: true, passive: true });

    // the rest, one chapter after another, once the page is loaded and quiet
    const idle = (fn) => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 3000 }) : setTimeout(fn, 600));
    const start = () => idle(async () => { for (const s of CHAPTERS) await first(s); });
    if (document.readyState === 'complete') setTimeout(start, 800);
    else addEventListener('load', () => setTimeout(start, 800), { once: true });
})();
