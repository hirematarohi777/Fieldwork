import { animate, stagger } from './vendor/anime.esm.min.js';

const form = document.querySelector('.profile-form');
const saveButton = document.querySelector('.profile-save');
const saveLabel = document.querySelector('[data-save-label]');
const saveStatus = document.querySelector('#profile-save-status');
const preview = document.querySelector('.profile-preview');
const dialog = document.querySelector('.profile-dialog');
const previewLink = document.querySelector('[data-profile-preview]');
const previewLoader = dialog.querySelector('.profile-peek-status');
const previewBody = dialog.querySelector('[data-profile-peek]');
const navigationStatus = document.querySelector('.profile-navigation-status');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const fields = ['name', 'bio', 'skills'];
const read = () => Object.fromEntries(fields.map(key => [key, form.elements[key].value]));
const equal = (left, right) => fields.every(key => left[key] === right[key]);
const emptyBio = preview.querySelector('[data-preview-bio]').previousElementSibling.textContent === 'Bio'
  ? 'Add a bio in the editor.' : 'Add a description in the editor.';
const emptySkills = preview.querySelector('[data-preview-skills]').previousElementSibling.textContent === 'Skills'
  ? 'Add skills in the editor.' : 'Add focus areas in the editor.';
let persisted = JSON.parse(form.dataset.persisted);
let saving = false;
let saveMotion;
let entranceMotion;
let dialogMotion;
let request;
let previewTimer;
let navigationTimer;

function setStatus(text, error = false) {
  saveStatus.dataset.error = error;
  if (saveStatus.textContent !== text) saveStatus.textContent = text;
}

function setButton(state) {
  if (saveButton.dataset.state === state) return;
  saveMotion?.revert();
  saveButton.dataset.state = state;
  saveLabel.textContent = { idle: 'Save profile', saving: 'Saving…', saved: 'Saved' }[state];
  if (reduced.matches) return;
  const target = state === 'saved' ? saveButton.querySelector('.profile-check') : saveLabel;
  saveMotion = animate(target, {
    opacity: [.55, 1], scale: state === 'saved' ? [.77, 1] : [.96, 1],
    duration: state === 'saved' ? 290 : 140, ease: state === 'saved' ? 'outBack(1.35)' : 'outCubic'
  });
}

function renderPreview(values) {
  preview.querySelector('[data-preview-name]').textContent = values.name.trim() || 'Your name';
  preview.querySelector('[data-preview-bio]').textContent = values.bio.trim() || emptyBio;
  const tags = values.skills.split(',').map(tag => tag.trim()).filter(Boolean);
  const nodes = tags.length ? tags : [emptySkills];
  preview.querySelector('[data-preview-skills]').replaceChildren(...nodes.map(value => {
    const node = document.createElement(tags.length ? 'span' : 'p');
    node.textContent = value;
    return node;
  }));
}

function fieldErrors(errors = {}) {
  for (const name of fields) {
    const input = form.elements[name];
    document.querySelector('#profile-' + name + '-error').textContent = errors[name] || '';
    if (errors[name]) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
  }
}

form.addEventListener('input', event => {
  if (!fields.includes(event.target.name)) return;
  const values = read();
  renderPreview(values);
  event.target.removeAttribute('aria-invalid');
  document.querySelector('#profile-' + event.target.name + '-error').textContent = '';
  if (saving) return;
  setButton('idle');
  setStatus(equal(values, persisted) ? '' : 'Unsaved changes.');
});

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (saving) return;
  const submitted = read();
  const body = new FormData(form);
  saving = true;
  saveButton.setAttribute('aria-disabled', 'true');
  fieldErrors();
  setButton('saving');
  setStatus('Saving profile…');
  try {
    const response = await fetch(form.action, { method: 'POST', body, headers: { Accept: 'application/json' } });
    if (response.redirected || !response.headers.get('Content-Type')?.includes('application/json')) throw new Error('Unexpected profile response');
    const result = await response.json();
    if (!response.ok) {
      const current = read();
      const errors = Object.fromEntries(fields.filter(key => submitted[key] === current[key] && result.errors?.[key])
        .map(key => [key, result.errors[key]]));
      fieldErrors(errors);
      setButton('idle');
      setStatus(result.errors?.save || (Object.keys(errors).length
        ? 'Check the marked fields and try again.' : 'Your profile could not be saved. Try again.'), true);
      return;
    }

    persisted = result.profile;
    document.querySelector('.account .text-link').textContent = persisted.name.split(/\s+/)[0];
    for (const key of fields) {
      if (form.elements[key].value === submitted[key]) form.elements[key].value = persisted[key];
    }
    const current = read();
    renderPreview(current);
    const hasNewChanges = !equal(current, persisted);
    setButton(hasNewChanges ? 'idle' : 'saved');
    setStatus(hasNewChanges ? 'Profile saved. New changes are unsaved.' : 'Profile saved.');
  } catch {
    setButton('idle');
    setStatus('Your profile could not be saved. Try again.', true);
  } finally {
    saving = false;
    saveButton.removeAttribute('aria-disabled');
  }
});

if (!reduced.matches) {
  entranceMotion = animate('[data-profile-reveal]', {
    opacity: [.84, 1], y: [5, 0], delay: stagger(45), duration: 270, ease: 'inOutSine'
  });
}

function stopPreview() {
  request?.abort();
  request = null;
  clearTimeout(previewTimer);
  previewLoader.hidden = true;
  dialogMotion?.revert();
}

previewLink.addEventListener('click', async event => {
  if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || !dialog.showModal) return;
  event.preventDefault();
  stopPreview();
  const controller = new AbortController();
  request = controller;
  previewBody.replaceChildren();
  dialog.showModal();
  const origin = previewLink.getBoundingClientRect();
  const bounds = dialog.getBoundingClientRect();
  const x = Math.max(0, Math.min(bounds.width, origin.x + origin.width / 2 - bounds.x));
  const y = Math.max(0, Math.min(bounds.height, origin.y + origin.height / 2 - bounds.y));
  dialog.style.transformOrigin = x + 'px ' + y + 'px';
  if (!reduced.matches) {
    dialogMotion = animate(dialog, { opacity: [.72, 1], scale: [.975, 1], duration: 220, ease: 'outCubic' });
  }
  previewTimer = setTimeout(() => { previewLoader.hidden = false; }, 110);
  try {
    const response = await fetch(previewLink.href, { signal: controller.signal });
    if (!response.ok || response.redirected) throw new Error('Preview unavailable');
    const html = new DOMParser().parseFromString(await response.text(), 'text/html');
    const screen = html.querySelector('main .screen');
    if (!screen) throw new Error('Preview content unavailable');
    screen.querySelector('.screen-heading .back-link')?.remove();
    if (previewLink.pathname === '/portfolio') screen.querySelector('.screen-heading')?.remove();
    if (request === controller) previewBody.replaceChildren(...screen.childNodes);
  } catch (error) {
    if (error.name !== 'AbortError' && request === controller) {
      const message = document.createElement('p');
      message.textContent = 'The preview could not load. Use the link below to open the page.';
      message.setAttribute('role', 'status');
      previewBody.replaceChildren(message);
    }
  } finally {
    if (request === controller) {
      clearTimeout(previewTimer);
      previewLoader.hidden = true;
      request = null;
    }
  }
});

dialog.addEventListener('close', () => {
  stopPreview();
  navigationStatus.hidden = true;
  clearTimeout(navigationTimer);
  previewLink.focus();
});

for (const link of document.querySelectorAll('[data-profile-nav]')) {
  link.addEventListener('click', event => {
    if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.defaultPrevented || saving) return;
    if (dialog.open) stopPreview();
    (dialog.open ? dialog : document.querySelector('.profile-main')).append(navigationStatus);
    clearTimeout(navigationTimer);
    navigationTimer = setTimeout(() => { navigationStatus.hidden = false; }, 180);
  });
}
addEventListener('pagehide', () => clearTimeout(navigationTimer));
addEventListener('pageshow', () => { navigationStatus.hidden = true; });
reduced.addEventListener('change', () => {
  if (!reduced.matches) return;
  saveMotion?.revert();
  entranceMotion?.revert();
  dialogMotion?.revert();
});
