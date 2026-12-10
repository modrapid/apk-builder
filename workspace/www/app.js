let count = 0;
const btn = document.getElementById('tapBtn');
btn.addEventListener('click', () => {
  count++;
  btn.textContent = 'Tap Counter: ' + count;
});