(function () {
  const exprEl = document.getElementById('expression');
  const exprScroll = document.getElementById('exprScroll');
  const previewEl = document.getElementById('preview');
  const displayCard = document.getElementById('displayCard');
  const keypad = document.getElementById('keypad');
  const sciDrawer = document.getElementById('sciDrawer');
  const sciToggleBtn = document.getElementById('sciToggleBtn');
  const angleModeBtn = document.getElementById('angleModeBtn');
  const themeBtn = document.getElementById('themeBtn');
  const themeIconSun = document.getElementById('themeIconSun');
  const themeIconMoon = document.getElementById('themeIconMoon');
  const metaThemeColor = document.getElementById('metaThemeColor');
  const historyBtn = document.getElementById('historyBtn');
  const historyBackdrop = document.getElementById('historyBackdrop');
  const historySheet = document.getElementById('historySheet');
  const historyList = document.getElementById('historyList');
  const clearHistoryBtn = document.getElementById('clearHistoryBtn');
  const toastEl = document.getElementById('toast');

  let expr = '';
  let justEvaluated = false;
  let isDeg = true;
  let history = [];

  try {
    history = JSON.parse(localStorage.getItem('nibuo_calc_history') || '[]');
    if (!Array.isArray(history)) history = [];
  } catch (e) {
    history = [];
  }

  // Restore saved theme
  try {
    const savedTheme = localStorage.getItem('nibuo_calc_theme');
    if (savedTheme === 'dark') setTheme(true);
  } catch (e) {}

  function haptic(ms = 10) {
    if (navigator.vibrate) {
      try { navigator.vibrate(ms); } catch (e) {}
    }
  }

  function showToast(text) {
    toastEl.textContent = text;
    toastEl.classList.add('show');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => toastEl.classList.remove('show'), 1800);
  }

  function setTheme(dark) {
    document.body.classList.toggle('dark-theme', dark);
    themeIconSun.classList.toggle('hidden', dark);
    themeIconMoon.classList.toggle('hidden', !dark);
    metaThemeColor.setAttribute('content', dark ? '#111318' : '#f8fafd');
    try { localStorage.setItem('nibuo_calc_theme', dark ? 'dark' : 'light'); } catch (e) {}
  }

  themeBtn.addEventListener('click', () => {
    haptic(12);
    const isDark = document.body.classList.contains('dark-theme');
    setTheme(!isDark);
  });

  angleModeBtn.addEventListener('click', () => {
    haptic(12);
    isDeg = !isDeg;
    angleModeBtn.textContent = isDeg ? 'DEG' : 'RAD';
    updateScreen();
  });

  sciToggleBtn.addEventListener('click', () => {
    haptic(10);
    sciDrawer.classList.toggle('open');
  });

  // Format number cleanly like Google Calculator
  function formatNumber(num) {
    if (!Number.isFinite(num)) return 'Error';
    if (Object.is(num, -0)) num = 0;
    const abs = Math.abs(num);
    if (abs !== 0 && (abs >= 1e12 || abs < 1e-9)) {
      return num.toExponential(6).replace(/\.?0+e/, 'e');
    }
    const rounded = Math.round(num * 1e10) / 1e10;
    const parts = String(rounded).split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return parts.join('.');
  }

  function factorial(n) {
    if (n < 0 || !Number.isInteger(n)) return NaN;
    if (n > 170) return Infinity;
    let res = 1;
    for (let i = 2; i <= n; i++) res *= i;
    return res;
  }

  // Safe mathematical expression evaluator
  function evaluateExpression(raw) {
    if (!raw || !raw.trim()) return null;

    let s = raw
      .replace(/,/g, '')
      .replace(/×/g, '*')
      .replace(/÷/g, '/')
      .replace(/−/g, '-')
      .replace(/π/g, '(Math.PI)')
      .replace(/\be\b/g, '(Math.E)');

    // Auto-close open parentheses for live preview
    const openCount = (s.match(/\(/g) || []).length;
    const closeCount = (s.match(/\)/g) || []).length;
    if (openCount > closeCount) {
      s += ')'.repeat(openCount - closeCount);
    }

    // Handle implicit multiplication: 2(, )(, 2Math, )2
    s = s
      .replace(/(\d)\(/g, '$1*(')
      .replace(/\)\(/g, ')*(')
      .replace(/\)(\d)/g, ')*$1')
      .replace(/(\d)(Math\.|sin|cos|tan|ln|log|√)/g, '$1*$2')
      .replace(/\)(sin|cos|tan|ln|log|√)/g, ')*$1');

    // Handle percentage: 50% -> (50/100)
    s = s.replace(/(\d+(?:\.\d+)?)%/g, '($1/100)');

    // Handle factorial: 5! -> __fact(5)
    s = s.replace(/(\d+(?:\.\d+)?)!/g, '__fact($1)');

    // Power operator
    s = s.replace(/\^/g, '**');

    // Functions
    s = s
      .replace(/√\(/g, 'Math.sqrt(')
      .replace(/ln\(/g, 'Math.log(')
      .replace(/log\(/g, 'Math.log10(')
      .replace(/sin\(/g, '__sin(')
      .replace(/cos\(/g, '__cos(')
      .replace(/tan\(/g, '__tan(');

    // Strip trailing dangling operators for smooth live preview
    s = s.replace(/[+\-*/.]+$/, '');
    if (!s) return null;

    // Strict security whitelist check before Function evaluation
    const sanitizedCheck = s
      .replace(/Math\.(PI|E|sqrt|log10|log)/g, '')
      .replace(/__(fact|sin|cos|tan)/g, '');
    if (/[^0-9+\-*/().eE\s]/.test(sanitizedCheck)) {
      return null;
    }

    const __sin = (x) => {
      const rad = isDeg ? (x * Math.PI) / 180 : x;
      const v = Math.sin(rad);
      return Math.abs(v) < 1e-12 ? 0 : v;
    };
    const __cos = (x) => {
      const rad = isDeg ? (x * Math.PI) / 180 : x;
      const v = Math.cos(rad);
      return Math.abs(v) < 1e-12 ? 0 : v;
    };
    const __tan = (x) => {
      if (isDeg && Math.abs((x % 180) - 90) < 1e-10) return Infinity;
      const rad = isDeg ? (x * Math.PI) / 180 : x;
      return Math.tan(rad);
    };
    const __fact = factorial;

    try {
      const fn = new Function('__sin', '__cos', '__tan', '__fact', 'return (' + s + ');');
      const val = fn(__sin, __cos, __tan, __fact);
      if (typeof val !== 'number' || Number.isNaN(val)) return null;
      return val;
    } catch (e) {
      return null;
    }
  }

  function adjustFontSize() {
    const len = expr.length;
    if (len > 18) exprEl.style.fontSize = '28px';
    else if (len > 13) exprEl.style.fontSize = '34px';
    else if (len > 9) exprEl.style.fontSize = '40px';
    else exprEl.style.fontSize = '46px';
  }

  function updateScreen() {
    exprEl.textContent = expr || '0';
    exprEl.classList.toggle('is-result', justEvaluated);
    adjustFontSize();
    exprScroll.scrollLeft = exprScroll.scrollWidth;

    if (!expr || justEvaluated) {
      previewEl.textContent = '';
      return;
    }

    const res = evaluateExpression(expr);
    if (res !== null && Number.isFinite(res)) {
      const formatted = formatNumber(res);
      previewEl.textContent = formatted !== expr ? formatted : '';
    } else {
      previewEl.textContent = '';
    }
  }

  function appendValue(val, type) {
    const operators = ['+', '−', '×', '÷', '^'];

    if (justEvaluated) {
      if (type === 'num' || type === 'dot' || type === 'func' || type === 'const') {
        expr = '';
      }
      justEvaluated = false;
    }

    if (type === 'num') {
      if (expr === '0') expr = val;
      else expr += val;
    } else if (type === 'dot') {
      const lastSegment = expr.split(/[+−×÷^()]/).pop();
      if (!lastSegment.includes('.')) {
        expr += lastSegment === '' ? '0.' : '.';
      }
    } else if (type === 'op') {
      if (!expr && val === '−') {
        expr = '−';
      } else if (expr) {
        const lastChar = expr.slice(-1);
        if (operators.includes(lastChar)) {
          expr = expr.slice(0, -1) + val;
        } else if (lastChar !== '(') {
          expr += val;
        }
      }
    } else if (type === 'paren') {
      const opens = (expr.match(/\(/g) || []).length;
      const closes = (expr.match(/\)/g) || []).length;
      const last = expr.slice(-1);
      if (opens > closes && /[0-9)!πe%]/.test(last)) {
        expr += ')';
      } else {
        expr += '(';
      }
    } else if (type === 'percent') {
      const last = expr.slice(-1);
      if (/[0-9)]/.test(last)) {
        expr += '%';
      }
    } else if (type === 'postfix') {
      const last = expr.slice(-1);
      if (/[0-9)]/.test(last)) {
        expr += val;
      }
    } else if (type === 'func' || type === 'const') {
      expr += val;
    }

    updateScreen();
  }

  function handleClear() {
    expr = '';
    justEvaluated = false;
    updateScreen();
  }

  function handleBackspace() {
    if (justEvaluated) {
      justEvaluated = false;
      updateScreen();
      return;
    }
    const funcs = ['sin(', 'cos(', 'tan(', 'log(', 'ln(', '√('];
    for (const fn of funcs) {
      if (expr.endsWith(fn)) {
        expr = expr.slice(0, -fn.length);
        updateScreen();
        return;
      }
    }
    expr = expr.slice(0, -1);
    updateScreen();
  }

  function handleEquals() {
    if (!expr) return;
    const res = evaluateExpression(expr);
    if (res === null) {
      previewEl.textContent = 'Format error';
      haptic(30);
      return;
    }
    if (!Number.isFinite(res)) {
      previewEl.textContent = "Can't divide by 0";
      haptic(30);
      return;
    }

    const formatted = formatNumber(res);
    if (formatted !== expr) {
      saveHistory(expr, formatted);
    }
    expr = formatted.replace(/,/g, '');
    justEvaluated = true;
    updateScreen();
  }

  function saveHistory(expressionStr, resultStr) {
    history.unshift({ expr: expressionStr, res: resultStr });
    if (history.length > 40) history.pop();
    try { localStorage.setItem('nibuo_calc_history', JSON.stringify(history)); } catch (e) {}
  }

  function renderHistory() {
    if (history.length === 0) {
      historyList.innerHTML = '<div class="empty-history">No calculations yet</div>';
      return;
    }
    historyList.innerHTML = history
      .map(
        (item, idx) =>
          `<div class="history-item" data-idx="${idx}">
            <div class="history-expr">${item.expr}</div>
            <div class="history-res">= ${item.res}</div>
          </div>`
      )
      .join('');
  }

  historyBtn.addEventListener('click', () => {
    haptic(12);
    renderHistory();
    historyBackdrop.classList.remove('hidden');
    historySheet.classList.remove('hidden');
  });

  function closeHistory() {
    historyBackdrop.classList.add('hidden');
    historySheet.classList.add('hidden');
  }

  historyBackdrop.addEventListener('click', closeHistory);

  clearHistoryBtn.addEventListener('click', () => {
    haptic(15);
    history = [];
    try { localStorage.removeItem('nibuo_calc_history'); } catch (e) {}
    renderHistory();
  });

  historyList.addEventListener('click', (e) => {
    const itemEl = e.target.closest('.history-item');
    if (!itemEl) return;
    const idx = parseInt(itemEl.dataset.idx, 10);
    if (history[idx]) {
      haptic(12);
      expr = history[idx].res.replace(/,/g, '');
      justEvaluated = true;
      updateScreen();
      closeHistory();
    }
  });

  // Tap display card to copy current value
  displayCard.addEventListener('click', () => {
    const textToCopy = expr || '0';
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(textToCopy).then(() => {
        haptic(12);
        showToast('Copied: ' + textToCopy);
      }).catch(() => {});
    }
  });

  // Delegate button clicks across keypad and scientific bar
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;
    const val = btn.dataset.val;

    haptic(action === 'equals' ? 18 : 10);

    if (action === 'clear') handleClear();
    else if (action === 'backspace') handleBackspace();
    else if (action === 'equals') handleEquals();
    else appendValue(val, action);
  });

  // Support hardware keyboard input as well
  document.addEventListener('keydown', (e) => {
    if (e.key >= '0' && e.key <= '9') appendValue(e.key, 'num');
    else if (e.key === '.') appendValue('.', 'dot');
    else if (e.key === '+') appendValue('+', 'op');
    else if (e.key === '-') appendValue('−', 'op');
    else if (e.key === '*') appendValue('×', 'op');
    else if (e.key === '/') { e.preventDefault(); appendValue('÷', 'op'); }
    else if (e.key === '%') appendValue('%', 'percent');
    else if (e.key === '(' || e.key === ')') appendValue(e.key, 'paren');
    else if (e.key === 'Enter' || e.key === '=') { e.preventDefault(); handleEquals(); }
    else if (e.key === 'Backspace') handleBackspace();
    else if (e.key === 'Escape') handleClear();
  });

  updateScreen();
})();
