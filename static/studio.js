import { animate } from './vendor/anime.esm.min.js';

const track = document.querySelector('[data-studio]');
const stage = track.querySelector('.studio-stage');
const camera = track.querySelector('.studio-camera');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
let frame = 0;
let driftX = 0;
let driftY = 0;
let aimX = 0;
let aimY = 0;

function draw() {
  frame = 0;
  if (reduced.matches) return;

  const trackBox = track.getBoundingClientRect();
  const travel = track.clientHeight - stage.clientHeight;
  const stickyTop = parseFloat(getComputedStyle(stage).top);
  const progress = travel > 0 ? Math.max(0, Math.min(1, (stickyTop - trackBox.top) / travel)) : 0;
  const eased = progress * progress * (3 - 2 * progress);
  const pointerWeight = 1 - eased;
  driftX += (aimX - driftX) * .16;
  driftY += (aimY - driftY) * .16;

  camera.style.setProperty('--camera-progress', eased.toFixed(5));
  camera.style.setProperty('--drift-x', (driftX * pointerWeight).toFixed(2) + 'px');
  camera.style.setProperty('--drift-y', (driftY * pointerWeight).toFixed(2) + 'px');

  if (pointerWeight && (Math.abs(driftX - aimX) > .04 || Math.abs(driftY - aimY) > .04)) schedule();
}

function schedule() {
  if (!frame && !reduced.matches) frame = requestAnimationFrame(draw);
}

function resetPointer() {
  aimX = 0;
  aimY = 0;
  schedule();
}

function updateMotion() {
  track.classList.toggle('has-camera', !reduced.matches);
  aimX = aimY = driftX = driftY = 0;
  if (reduced.matches) {
    cancelAnimationFrame(frame);
    frame = 0;
    camera.removeAttribute('style');
  } else {
    schedule();
  }
}

stage.addEventListener('pointermove', event => {
  if (!finePointer.matches || event.pointerType !== 'mouse' || reduced.matches) return;
  const rect = stage.getBoundingClientRect();
  aimX = (event.clientX - rect.left - rect.width / 2) / rect.width * 12;
  aimY = Math.max(-.5, Math.min(.5, (event.clientY - rect.top) / rect.height - .5)) * 8;
  schedule();
}, { passive: true });

stage.addEventListener('pointerleave', resetPointer);
finePointer.addEventListener('change', resetPointer);
reduced.addEventListener('change', updateMotion);
window.addEventListener('scroll', schedule, { passive: true });
window.addEventListener('resize', schedule, { passive: true });
window.addEventListener('pageshow', schedule);
new ResizeObserver(schedule).observe(track);
updateMotion();

const supportingCopy = new IntersectionObserver(entries => {
  for (const { isIntersecting, target } of entries) {
    if (!isIntersecting) continue;
    if (!reduced.matches) {
      animate(target, { opacity: [.7, 1], y: [8, 0], duration: 400, ease: 'outCubic' });
    }
    supportingCopy.unobserve(target);
  }
}, { threshold: .25 });

document.querySelectorAll('[data-studio-reveal]').forEach(element => supportingCopy.observe(element));
