import { animate } from './vendor/anime.esm.min.js';

const form = document.querySelector('.register-form');
const password = form.elements.password;
const button = document.querySelector('#toggle-password');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let reveal;

button.hidden = false;
button.addEventListener('click', () => {
  const show = password.type === 'password';
  password.type = show ? 'text' : 'password';
  button.textContent = show ? 'Hide' : 'Show';
  button.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
});

form.addEventListener('change', event => {
  if (event.target.name !== 'role') return;
  const organization = event.target.value === 'organization';
  form.elements.name.autocomplete = organization ? 'organization' : 'name';
  reveal?.revert();
  if (reducedMotion.matches) return;
  const artifact = document.querySelector(organization ? '.art-organization' : '.art-student');
  reveal = animate(artifact, { opacity: [.5, 1], y: [6, 0], rotateX: [-4, 0], duration: 250, ease: 'outCubic' });
});
reducedMotion.addEventListener('change', () => reveal?.revert());
