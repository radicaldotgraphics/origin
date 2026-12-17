/* AI-Slop's Fables: a Share button on a chapter's title card and moral card.
   Loaded (a plain script) by each chapter's page. The button goes in the card's top right corner
   (beside Read it again, on the moral). It opens the system share sheet where there is one
   (phones, Safari), and otherwise copies the chapter's link and says so. The link shared is the
   chapter's own address (its og:url), so the preview shows that chapter's share image. */
(() => {
    const nav = document.querySelector('#aiCard .cardNav');
    if (!nav) return;
    const meta = (p) => document.querySelector(`meta[property="${p}"]`)?.content;
    const url = meta('og:url') || location.origin + location.pathname;
    const title = meta('og:title') || document.title;
    const text = meta('og:description') || '';

    const btn = document.createElement('button');
    btn.id = 'aiShare'; btn.type = 'button';
    btn.setAttribute('aria-label', 'Share this fable'); btn.title = 'Share';
    btn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M7.5 7.5 12 3l4.5 4.5" /><path d="M8 11H6.5A1.5 1.5 0 0 0 5 12.5v7A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5v-7a1.5 1.5 0 0 0-1.5-1.5H16" /></svg><span class="said" role="status" aria-live="polite"></span>';
    nav.appendChild(btn);
    const said = btn.querySelector('.said');

    const from = () => (document.getElementById('aiMoral')?.hidden ? 'title' : 'moral');
    let hush;
    const say = (s) => { said.textContent = s; btn.classList.add('saying'); clearTimeout(hush); hush = setTimeout(() => btn.classList.remove('saying'), 1800); };

    btn.addEventListener('click', async () => {
        const where = from();
        if (navigator.share) {
            try {
                await navigator.share({ title, text, url });
                window.track?.('share', { method: 'sheet', from: where, chapter: (location.pathname.match(/\/fables\/([a-z]+)/) || [])[1] });
            } catch (e) { /* closed without sharing */ }
            return;
        }
        try {
            await navigator.clipboard.writeText(url);
            say('Link copied');
            window.track?.('share', { method: 'copy', from: where, chapter: (location.pathname.match(/\/fables\/([a-z]+)/) || [])[1] });
        } catch (e) {
            // no clipboard either: show the link so it can be copied by hand
            window.prompt('Copy this link', url);
        }
    });
})();
