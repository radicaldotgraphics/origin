/* radical.graphics: Google Analytics (GA4), one file for every page.
   Load it in the <head>:  <script src="/analytics.js?v=1" defer></script>

   The measurement ID lives here (and, for now, in the inline tag on the home page, which is a
   build artefact and is left as it was). Nothing is sent from localhost, a LAN address or a file
   opened from disk, so local work and review servers stay out of the numbers: there,
   window.track only logs to the console when the URL has ?ga-debug.

   Not loaded on /matte: its privacy policy says it uses no analytics.

   window.track(name, params)    send a custom event
   window.fablesTrack(...)       the Fables chapters' reading events (see below) */
(() => {
    const ID = 'G-BL1ZXZTVPS';
    const host = location.hostname;
    const local = location.protocol === 'file:' || !host || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.test')
        || /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[?::1)/.test(host);
    const debug = new URLSearchParams(location.search).has('ga-debug');

    window.dataLayer = window.dataLayer || [];
    function gtag() { window.dataLayer.push(arguments); }
    if (!local) {
        window.gtag = window.gtag || gtag;
        const s = document.createElement('script');
        s.async = true;
        s.src = 'https://www.googletagmanager.com/gtag/js?id=' + ID;
        document.head.appendChild(s);
        gtag('js', new Date());
        gtag('config', ID);
    }

    window.track = (name, params = {}) => {
        if (local) { if (debug) console.log('[ga]', name, params); (window.__gaLog = window.__gaLog || []).push([name, params]); return; }
        gtag('event', name, params);
    };

    /* Fables: each chapter's show(i) calls this as a page comes up.
         beats  the chapter's BEATS (title card, story pages, the moral card, then the coda's pages)
         to     the beat coming up;  from  the beat being left
       Events, each with { chapter } (the slug in the URL: fox, wolf, jay, ...):
         chapter_begin      Begin was pressed: the first story page came up            (once a visit)
         chapter_page       a story page came up for the first time  { page, pages }
         chapter_complete   the moral card was reached                                 (once a visit)
         coda_start         the coda's first page came up                              (once a visit)
         coda_complete      the reader went on from the coda's last page (back to the moral card)  (once) */
    const sent = new Set();
    let furthest = 0;
    window.fablesTrack = (beats, to, from) => {
        try {
            const chapter = (location.pathname.match(/\/fables\/([a-z]+)/) || [])[1] || 'unknown';
            const moral = beats.findIndex((b) => b.card === 'moral');
            const firstCoda = beats.findIndex((b) => b.coda);
            let lastCoda = -1;
            beats.forEach((b, k) => { if (b.coda) lastCoda = k; });
            const pages = beats.filter((b, k) => !b.card && !b.coda && (moral < 0 || k < moral)).length;
            const once = (name, params) => { if (!sent.has(name)) { sent.add(name); window.track(name, { chapter, ...params }); } };
            const b = beats[to];
            if (!b) return;
            if (!b.card && !b.coda) {
                once('chapter_begin');
                if (to > furthest) { furthest = to; window.track('chapter_page', { chapter, page: to, pages }); }
            } else if (to === moral) {
                once('chapter_complete', { pages });
                if (from === lastCoda && lastCoda >= 0) once('coda_complete');
            } else if (b.coda) {
                if (to === firstCoda) once('coda_start');
            }
        } catch { /* analytics never breaks the page */ }
    };
})();
