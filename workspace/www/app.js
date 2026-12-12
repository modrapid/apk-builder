const arena = document.getElementById('arena');
const scoreEl = document.getElementById('score');
const timeEl = document.getElementById('time');
const bestEl = document.getElementById('best');
const overlay = document.getElementById('overlay');
const msg = document.getElementById('msg');
const startBtn = document.getElementById('startBtn');

const ROUND_SECONDS = 30;
let score = 0, timeLeft = ROUND_SECONDS, timer = null, running = false;
let best = 0;
try { best = parseInt(localStorage.getItem('tap_best') || '0', 10) || 0; } catch (e) {}
bestEl.textContent = best;

function spawn() {
  if (!running) return;
  arena.innerHTML = '';
  const size = 64;
  const x = Math.random() * (arena.clientWidth - size);
  const y = 60 + Math.random() * (arena.clientHeight - size - 60);
  const t = document.createElement('div');
  t.className = 'target';
  t.style.left = x + 'px';
  t.style.top = y + 'px';
  const hit = function (e) {
    e.preventDefault();
    if (!running) return;
    score++;
    scoreEl.textContent = score;
    if (navigator.vibrate) navigator.vibrate(15);
    spawn();
  };
  t.addEventListener('touchstart', hit, { passive: false });
  t.addEventListener('mousedown', hit);
  arena.appendChild(t);
}

function endGame() {
  running = false;
  clearInterval(timer);
  arena.innerHTML = '';
  if (score > best) {
    best = score;
    bestEl.textContent = best;
    try { localStorage.setItem('tap_best', String(best)); } catch (e) {}
    msg.textContent = 'New best score: ' + score + '! 🎉';
  } else {
    msg.textContent = 'Time up! You scored ' + score + '.';
  }
  startBtn.textContent = 'Play again';
  overlay.classList.remove('hidden');
}

function startGame() {
  score = 0;
  timeLeft = ROUND_SECONDS;
  scoreEl.textContent = 0;
  timeEl.textContent = timeLeft;
  overlay.classList.add('hidden');
  running = true;
  spawn();
  timer = setInterval(function () {
    timeLeft--;
    timeEl.textContent = timeLeft;
    if (timeLeft <= 0) endGame();
  }, 1000);
}

startBtn.addEventListener('click', startGame);