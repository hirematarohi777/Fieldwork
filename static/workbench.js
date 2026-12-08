import { animate, stagger } from './vendor/anime.esm.min.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const dialog = document.querySelector('.work-dialog');
const surface = dialog.querySelector('.work-dialog-surface');
const body = dialog.querySelector('[data-work-body]');
const closeButton = dialog.querySelector('[data-work-close]');
const title = dialog.querySelector('#work-dialog-title');
const busy = new WeakSet();
let active;
let motion;
let entrance;
let closing = false;

function visible(trigger) {
  const r = trigger.getBoundingClientRect();
  const viewport = document.querySelector('.workbench-main').getBoundingClientRect();
  return trigger.isConnected && r.width > 0 && r.height > 0 &&
    r.bottom > viewport.top && r.top < viewport.bottom && r.left < innerWidth && r.right > 0;
}

function origin(trigger) {
  const box = dialog.getBoundingClientRect();
  const from = trigger.getBoundingClientRect();
  return {
    x: from.left + from.width / 2 - box.left - box.width / 2,
    y: from.top + from.height / 2 - box.top - box.height / 2,
    scaleX: Math.max(.22, Math.min(1, from.width / box.width)),
    scaleY: Math.max(.15, Math.min(1, from.height / box.height))
  };
}

function restore() {
  motion?.revert();
  motion = null;
  surface.removeAttribute('style');
  closing = false;
  if (!active) return;
  const { trigger, content, placeholder } = active;
  active = null;
  placeholder.replaceWith(content);
  trigger.setAttribute('aria-expanded', String(trigger.parentElement.open));
  trigger.focus({ preventScroll: true });
}

function open(trigger) {
  if (dialog.open) return;
  const content = trigger.parentElement.querySelector('[data-work-content]');
  const placeholder = document.createComment('quick view content');
  content.replaceWith(placeholder);
  body.append(content);
  active = { trigger, content, placeholder };
  title.textContent = trigger.dataset.workTitle;
  trigger.setAttribute('aria-expanded', 'true');
  dialog.showModal();
  if (!reduced.matches) {
    const pose = origin(trigger);
    motion = animate(surface, {
      x: [pose.x, 0], y: [pose.y, 0], scaleX: [pose.scaleX, 1], scaleY: [pose.scaleY, 1],
      opacity: [.45, 1], duration: 240, ease: 'outCubic'
    });
  }
}

function dismiss() {
  if (!active || closing) return;
  closing = true;
  if (reduced.matches || !visible(active.trigger)) {
    dialog.close();
    return;
  }
  const pose = origin(active.trigger);
  motion?.cancel();
  motion = animate(surface, { ...pose, opacity: .42, duration: 185, ease: 'inCubic', onComplete: () => dialog.close() });
}

if (typeof dialog.showModal === 'function') {
  for (const trigger of document.querySelectorAll('summary[data-work-title]')) {
    trigger.setAttribute('aria-haspopup', 'dialog');
    trigger.setAttribute('aria-expanded', String(trigger.parentElement.open));
    trigger.addEventListener('click', event => {
      event.preventDefault();
      open(trigger);
    });
  }
  closeButton.addEventListener('click', dismiss);
  dialog.addEventListener('cancel', event => { event.preventDefault(); dismiss(); });
  dialog.addEventListener('close', restore);
  dialog.addEventListener('click', event => { if (event.target === dialog) dismiss(); });
}

if (!reduced.matches) {
  entrance = animate('[data-work-reveal]', {
    opacity: [.84, 1], y: [5, 0], delay: stagger(40), duration: 260, ease: 'inOutSine'
  });
}
reduced.addEventListener('change', () => {
  if (!reduced.matches) return;
  entrance?.revert();
  motion?.revert();
  surface.removeAttribute('style');
  if (closing) dialog.close();
});

for (const form of document.querySelectorAll('[data-work-form]')) {
  form.addEventListener('submit', async event => {
    const submitter = event.submitter || form.querySelector('[data-work-submit]');
    if (!submitter) return;
    event.preventDefault();
    if (busy.has(form)) return;
    busy.add(form);
    const data = new FormData(form, submitter);
    const status = form.querySelector('.work-form-status') || document.createElement('p');
    status.className = 'work-form-status';
    status.setAttribute('role', 'status');
    if (!status.isConnected) form.append(status);
    status.removeAttribute('data-error');
    status.textContent = 'Saving…';
    submitter.dataset.workState = 'Saving…';
    submitter.setAttribute('aria-disabled', 'true');
    try {
      const response = await fetch(form.action, { method: 'POST', body: data, headers: { Accept: 'application/json' } });
      const result = response.headers.get('Content-Type')?.includes('application/json') ? await response.json() : null;
      if (!response.ok || !result?.location) throw new Error(result?.error || 'This action could not be saved. Check your connection and try again.');
      submitter.dataset.workState = 'Saved';
      status.textContent = result.message;
      if (!reduced.matches) animate(submitter, { scale: [.98, 1], duration: 175, ease: 'outCubic' });
      setTimeout(() => location.assign(result.location), reduced.matches ? 0 : 240);
    } catch (error) {
      status.dataset.error = '';
      status.textContent = error.message || 'Try again.';
      delete submitter.dataset.workState;
      submitter.removeAttribute('aria-disabled');
      busy.delete(form);
    }
  });
}
