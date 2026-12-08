import { animate, cubicBezier, stagger } from './vendor/anime.esm.min.js';

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const animateTargets = document.querySelectorAll('[data-animate-in]');

if (!reducedMotion.matches && animateTargets.length) {
  animate(animateTargets, {
    opacity: [0.35, 1],
    y: [14, 0],
    duration: 500,
    delay: stagger(75),
    ease: cubicBezier(0.16, 1, 0.3, 1),
  });
}

const form = document.querySelector('[data-register-form]');
if (form) {
  form.setAttribute('novalidate', '');

  const roleRadios = [...form.querySelectorAll('input[name="role"]')];
  const roleError = document.getElementById('role-error');
  const nameInput = document.getElementById('reg-name');
  const nameLabel = document.getElementById('name-label');
  const nameHint = document.getElementById('name-hint');
  const nameError = document.getElementById('name-error');
  const emailInput = document.getElementById('reg-email');
  const emailError = document.getElementById('email-error');
  const passwordInput = document.getElementById('reg-password');
  const passwordError = document.getElementById('password-error');
  const passwordToggle = document.getElementById('toggle-password');
  const passwordWrap = passwordInput?.closest('.password-wrap');
  const reqRule = document.querySelector('[data-req-length]');
  const reqMeter = document.querySelector('.req-meter');
  const reqMeterBar = reqMeter?.querySelector('i');

  const ROLE_COPY = {
    student: {
      label: 'Full name',
      placeholder: 'e.g. Alex Rivera',
      autocomplete: 'name',
      hint: 'Shown to organizations when you apply and on your portfolio.',
      emptyError: 'Enter your full name.',
    },
    organization: {
      label: 'Organization name',
      placeholder: 'e.g. Leafline Studio',
      autocomplete: 'organization',
      hint: 'Displayed on your posted project briefs and public organization profile.',
      emptyError: 'Enter your organization name.',
    },
  };

  function currentRole() {
    const checked = roleRadios.find(radio => radio.checked);
    return checked ? checked.value : '';
  }

  function syncRoleCopy() {
    const role = currentRole() || 'student';
    const copy = ROLE_COPY[role];
    if (nameLabel) nameLabel.textContent = copy.label;
    if (nameInput) {
      nameInput.placeholder = copy.placeholder;
      nameInput.setAttribute('autocomplete', copy.autocomplete);
    }
    if (nameHint) nameHint.textContent = copy.hint;
  }

  function setError(input, errorEl, message) {
    if (errorEl) errorEl.textContent = message;
    if (input) {
      if (message) {
        input.setAttribute('aria-invalid', 'true');
      } else {
        input.removeAttribute('aria-invalid');
      }
    }
    return !message;
  }

  function validateRole() {
    const valid = Boolean(currentRole());
    if (roleError) {
      roleError.textContent = valid ? '' : 'Select Student or Organization.';
    }
    return valid;
  }

  function validateName() {
    const value = nameInput.value.trim();
    const role = currentRole() || 'student';
    if (!value) {
      return setError(nameInput, nameError, ROLE_COPY[role].emptyError);
    }
    if (value.length > 80) {
      return setError(nameInput, nameError, 'Keep your name under 80 characters.');
    }
    return setError(nameInput, nameError, '');
  }

  function validateEmail() {
    const value = emailInput.value.trim();
    if (!value) {
      return setError(emailInput, emailError, 'Enter your email address.');
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      return setError(emailInput, emailError, 'Enter a valid email address, such as you@example.com.');
    }
    return setError(emailInput, emailError, '');
  }

  function updatePasswordMeter() {
    const len = passwordInput.value.length;
    const met = len >= 8;
    const ratio = Math.min(100, Math.round((len / 12) * 100));
    if (reqRule) reqRule.setAttribute('data-met', met ? 'true' : 'false');
    if (reqMeter) reqMeter.setAttribute('data-met', met ? 'true' : 'false');
    if (reqMeterBar) reqMeterBar.style.width = `${ratio}%`;
  }

  function validatePassword() {
    const value = passwordInput.value;
    if (!value) {
      return setError(passwordInput, passwordError, 'Create a password.');
    }
    if (value.length < 8) {
      return setError(passwordInput, passwordError, 'Use at least 8 characters.');
    }
    if (value.length > 128) {
      return setError(passwordInput, passwordError, 'Use 128 characters or fewer.');
    }
    return setError(passwordInput, passwordError, '');
  }

  if (passwordToggle && passwordInput && passwordWrap) {
    passwordToggle.hidden = false;
    passwordWrap.classList.add('has-toggle');
    passwordToggle.addEventListener('click', () => {
      const showing = passwordInput.type === 'text';
      passwordInput.type = showing ? 'password' : 'text';
      passwordToggle.setAttribute('aria-pressed', String(!showing));
      passwordToggle.setAttribute('aria-label', showing ? 'Show password' : 'Hide password');
      passwordToggle.textContent = showing ? 'Show' : 'Hide';
    });
  }

  for (const radio of roleRadios) {
    radio.addEventListener('change', () => {
      syncRoleCopy();
      validateRole();
      if (nameInput.getAttribute('aria-invalid') === 'true') {
        validateName();
      }
    });
  }

  const touched = new Set();
  for (const [el, validator] of [
    [nameInput, validateName],
    [emailInput, validateEmail],
    [passwordInput, validatePassword],
  ]) {
    if (!el) continue;
    el.addEventListener('blur', () => {
      touched.add(el);
      validator();
    });
    el.addEventListener('input', () => {
      if (el === passwordInput) updatePasswordMeter();
      if (touched.has(el) || el.getAttribute('aria-invalid') === 'true') {
        validator();
      }
    });
  }

  form.addEventListener('submit', event => {
    touched.add(nameInput);
    touched.add(emailInput);
    touched.add(passwordInput);

    const okRole = validateRole();
    const okName = validateName();
    const okEmail = validateEmail();
    const okPassword = validatePassword();

    if (!okRole || !okName || !okEmail || !okPassword) {
      event.preventDefault();
      if (!okRole && roleRadios[0]) {
        roleRadios[0].focus();
      } else if (!okName) {
        nameInput.focus();
      } else if (!okEmail) {
        emailInput.focus();
      } else if (!okPassword) {
        passwordInput.focus();
      }
    }
  });

  syncRoleCopy();
  updatePasswordMeter();
}
