const password = document.querySelector('#login-password');
const visibility = document.querySelector('#login-visibility');
visibility.hidden = false;
visibility.addEventListener('click', () => {
  const reveal = password.type === 'password';
  password.type = reveal ? 'text' : 'password';
  visibility.firstChild.textContent = reveal ? 'Hide' : 'Show';
});
