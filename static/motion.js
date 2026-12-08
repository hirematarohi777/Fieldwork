import { animate, spring } from './vendor/anime.esm.min.js';

const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
const dock = document.querySelector('.dock');
const notch = dock.querySelector('.notch');
const dot = notch.firstElementChild;
const fallback = dock.querySelector('.selected') ?? dock.querySelector('a');
const links = [...dock.querySelectorAll('a')];
let notchAnimation;
let dotAnimation;

function positionNotch(link, motion = false) {
  const x = link.offsetLeft + (link.offsetWidth - notch.offsetWidth) / 2;
  notchAnimation?.cancel();
  dotAnimation?.cancel();
  if (motion && !reduced.matches) {
    notchAnimation = animate(notch, { left: x, ease: spring({ stiffness: 230, damping: 19 }) });
    dotAnimation = animate(dot, { y: [0, -6, 0], scale: [1, 1.3, 1], duration: 330 });
  } else {
    notch.style.left = x + 'px';
    dot.style.transform = '';
  }
}

positionNotch(fallback);
document.fonts?.ready.then(() => positionNotch(fallback));
new ResizeObserver(() => positionNotch(fallback)).observe(dock);
dock.addEventListener('pointerleave', () => positionNotch(fallback, true));
dock.addEventListener('focusout', event => {
  if (!dock.contains(event.relatedTarget)) positionNotch(fallback, true);
});
for (const link of links) {
  link.addEventListener('pointerenter', () => positionNotch(link, true));
  link.addEventListener('focus', () => positionNotch(link, true));
}
