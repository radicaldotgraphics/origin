/* The crest icons (contents entries, coming-soon entries, each chapter's title card): on hover each
   glyph slips out of its disc (the left one down, the right one up), a touch of ease in and a long
   ease out, then comes back round from the other side the same way; the disc clips it all the way.
   It plays once per hover. One number, p, says how far through the sequence a crest is (0 to 1), and
   only ever moves a frame's worth at a time, so nothing can jump: hovering runs it forward; leaving
   before the glyph has left the disc (p under TURN) runs it backward from where it is, frame by
   frame, to rest; hovering again mid-way turns it forward again from where it is; leaving after
   TURN lets it finish, since it is already on its way home. This is the one place that does it.
   (CSS alone can't: taking :hover away drops the animation and the glyph jumps to rest.) */
(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const MS = 560, TURN = 0.45;
    // cubic-bezier(0.3, 0, 0.1, 1)
    const X1 = 0.3, Y1 = 0, X2 = 0.1, Y2 = 1;
    const bez = (a, b, t) => 3 * a * t * (1 - t) * (1 - t) + 3 * b * t * t * (1 - t) + t * t * t;
    const ease = (x) => {
        let lo = 0, hi = 1;
        for (let i = 0; i < 22; i++) { const m = (lo + hi) / 2; if (bez(X1, X2, m) < x) lo = m; else hi = m; }
        return bez(Y1, Y2, (lo + hi) / 2);
    };
    // where a glyph sits at p, in its own travel d: out to +d, then in from -d
    const at = (p) => p <= 0 || p >= 1 ? 0 : p < TURN ? ease(p / TURN) : ease((p - TURN) / (1 - TURN)) - 1;

    for (const host of document.querySelectorAll('.toc a, .toc li.soon, .title .crest')) {
        const glyphs = [...host.querySelectorAll('.glyph')].map((g) => ({
            g, d: (parseFloat(getComputedStyle(g).getPropertyValue('--d')) || 0) * (g.classList.contains('r') ? -1 : 1),
        }));
        if (!glyphs.length) continue;
        let p = 0, dir = 0, last = 0, raf = 0;
        const draw = () => { for (const { g, d } of glyphs) g.style.transform = p > 0 && p < 1 ? `translateY(${at(p) * d}px)` : ''; };
        const tick = () => {
            // the clock is read here, not taken from the frame's own timestamp: that one is the frame's start,
            // which can be earlier than the hover that asked for it, and a step backward from 0 would end it at once
            const now = performance.now(), dt = Math.max(0, Math.min(50, now - last)); last = now;
            p += dir * dt / MS;
            if (p <= 0 || p >= 1) { p = 0; dir = 0; raf = 0; draw(); return; }   // back at rest, either way round
            draw();
            raf = requestAnimationFrame(tick);
        };
        const run = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); } };
        host.addEventListener('pointerenter', () => { if (dir === 0 && p === 0) p = 1e-4; dir = 1; run(); });
        host.addEventListener('pointerleave', () => { if (dir && p < TURN) { dir = -1; run(); } });
    }
})();
