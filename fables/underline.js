/* Every underlined button and link in Fables (Begin, Continue, Table of contents, Next chapter):
   the gold line pulses; hovering stops the pulse where it is and runs the line out to full width,
   fast at first and settling; leaving eases it back and the pulse resumes. This is the one place
   that does it. (CSS alone can't: a transition can't start from where a keyframe animation has
   got to, so the line would jump.) */
(() => {
    for (const link of document.querySelectorAll('#aiStart, #aiNext, .navLink:not(.soon)')) {
        const line = link.querySelector('.line');
        if (!line) continue;
        let anim = null;
        const ease = (to, ms, easing, done) => {
            const from = new DOMMatrix(getComputedStyle(line).transform).a;
            anim?.cancel();
            line.classList.add('held');
            anim = line.animate([{ transform: `scaleX(${from})` }, { transform: `scaleX(${to})` }], { duration: ms, easing, fill: 'forwards' });
            if (done) anim.onfinish = done;
        };
        const on = () => ease(1, 450, 'cubic-bezier(0.22, 0.61, 0.36, 1)');
        const off = () => ease(0.03, 600, 'ease-in-out', () => { anim.cancel(); anim = null; line.classList.remove('held'); });
        link.addEventListener('pointerenter', on); link.addEventListener('pointerleave', off);
        link.addEventListener('focus', () => link.matches(':focus-visible') && on()); link.addEventListener('blur', () => anim && off());
    }
})();
