// The "Copy" button next to the email address.
(() => {
  'use strict';

  const button = document.getElementById('copy');
  const address = document.getElementById('mail');
  const message = document.getElementById('said');

  // If copying is blocked, select the address so Ctrl+C or Cmd+C works.
  function selectAddress() {
    getSelection().selectAllChildren(address);
    message.textContent = 'Your browser blocked copying. The address is selected: press Ctrl+C or Cmd+C.';
  }

  button.hidden = false;
  button.addEventListener('click', async () => {
    message.textContent = '';
    try {
      await navigator.clipboard.writeText(address.textContent.trim());
      message.textContent = 'Copied. Go on, write something.';
    } catch {
      selectAddress();
    }
  });
})();
