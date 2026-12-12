// Tiny dependency-free syntax highlighter for HTML / CSS / JS.
// Invariant (tested): stripping the tags from the output and un-escaping the
// entities gives back the exact input text, so it can be layered under a textarea.

export type Lang = 'html' | 'css' | 'js' | 'text';

export function langFromPath(path: string): Lang {
  const ext = (path.split('.').pop() || '').toLowerCase();
  if (ext === 'html' || ext === 'htm' || ext === 'svg' || ext === 'xml') return 'html';
  if (ext === 'css') return 'css';
  if (ext === 'js' || ext === 'mjs' || ext === 'json' || ext === 'ts') return 'js';
  return 'text';
}

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function span(cls: string, text: string): string {
  return text ? `<span class="${cls}">${esc(text)}</span>` : '';
}

const JS_KEYWORDS = new Set([
  'break', 'case', 'catch', 'class', 'const', 'continue', 'debugger', 'default', 'delete', 'do', 'else',
  'export', 'extends', 'finally', 'for', 'function', 'if', 'import', 'in', 'instanceof', 'let', 'new',
  'return', 'super', 'switch', 'throw', 'try', 'typeof', 'var', 'void', 'while', 'with', 'yield',
  'async', 'await', 'of', 'static', 'get', 'set',
]);
const JS_LITERALS = new Set(['true', 'false', 'null', 'undefined', 'this', 'NaN', 'Infinity']);

const isIdStart = (c: string) => /[A-Za-z_$]/.test(c);
const isIdPart = (c: string) => /[A-Za-z0-9_$]/.test(c);
const isDigit = (c: string) => c >= '0' && c <= '9';

/** Reads a quoted string starting at i (quote char at code[i]). Returns end index (exclusive). */
function readString(code: string, i: number, quote: string): number {
  let j = i + 1;
  while (j < code.length) {
    const c = code[j];
    if (c === '\\') { j += 2; continue; }
    if (c === quote) return j + 1;
    if (c === '\n' && quote !== '`') return j; // unterminated: stop at EOL
    j++;
  }
  return code.length;
}

export function highlightJs(code: string): string {
  let out = '';
  let i = 0;
  const n = code.length;
  while (i < n) {
    const c = code[i];
    const next = code[i + 1];

    if (c === '/' && next === '/') {
      let j = code.indexOf('\n', i);
      if (j === -1) j = n;
      out += span('tk-c', code.slice(i, j));
      i = j;
    } else if (c === '/' && next === '*') {
      let j = code.indexOf('*/', i + 2);
      j = j === -1 ? n : j + 2;
      out += span('tk-c', code.slice(i, j));
      i = j;
    } else if (c === '"' || c === "'" || c === '`') {
      const j = readString(code, i, c);
      out += span('tk-s', code.slice(i, j));
      i = j;
    } else if (isDigit(c) || (c === '.' && next !== undefined && isDigit(next))) {
      let j = i + 1;
      while (j < n && /[0-9a-fA-FxXoObBeE_.]/.test(code[j])) j++;
      out += span('tk-n', code.slice(i, j));
      i = j;
    } else if (isIdStart(c)) {
      let j = i + 1;
      while (j < n && isIdPart(code[j])) j++;
      const word = code.slice(i, j);
      let k = j;
      while (k < n && (code[k] === ' ' || code[k] === '\t')) k++;
      if (JS_KEYWORDS.has(word)) out += span('tk-k', word);
      else if (JS_LITERALS.has(word)) out += span('tk-l', word);
      else if (code[k] === '(') out += span('tk-f', word);
      else out += esc(word);
      i = j;
    } else {
      out += esc(c);
      i++;
    }
  }
  return out;
}

export function highlightCss(code: string): string {
  let out = '';
  let i = 0;
  const n = code.length;
  let depthInRule = 0; // > 0 when inside a declaration block ({ ... } that holds declarations)

  // Decide whether the statement starting at `from` is a selector/at-rule header (ends with "{")
  // or a declaration (ends with ";" or "}").
  const startsBlock = (from: number): boolean => {
    for (let j = from; j < n; j++) {
      const ch = code[j];
      if (ch === '"' || ch === "'") { j = readString(code, j, ch) - 1; continue; }
      if (ch === '/' && code[j + 1] === '*') {
        const e = code.indexOf('*/', j + 2);
        if (e === -1) return false;
        j = e + 1;
        continue;
      }
      if (ch === '(') { // skip url(...) / functions that may contain ; or :
        const e = code.indexOf(')', j);
        if (e === -1) return false;
        j = e;
        continue;
      }
      if (ch === '{') return true;
      if (ch === ';' || ch === '}') return false;
    }
    return false;
  };

  let atStatementStart = true;
  let inDecl = false;     // currently inside a declaration (after the colon)
  let inSelector = false; // currently inside a selector header

  while (i < n) {
    const c = code[i];
    const next = code[i + 1];

    if (c === '/' && next === '*') {
      let j = code.indexOf('*/', i + 2);
      j = j === -1 ? n : j + 2;
      out += span('tk-c', code.slice(i, j));
      i = j;
      continue;
    }
    if (c === '"' || c === "'") {
      const j = readString(code, i, c);
      out += span('tk-s', code.slice(i, j));
      i = j;
      atStatementStart = false;
      continue;
    }
    if (c === '{') {
      out += '{';
      i++;
      depthInRule++;
      atStatementStart = true;
      inDecl = false;
      inSelector = false;
      continue;
    }
    if (c === '}') {
      out += '}';
      i++;
      depthInRule = Math.max(0, depthInRule - 1);
      atStatementStart = true;
      inDecl = false;
      inSelector = false;
      continue;
    }
    if (c === ';') {
      out += ';';
      i++;
      atStatementStart = true;
      inDecl = false;
      continue;
    }
    if (/\s/.test(c)) {
      out += c;
      i++;
      continue;
    }

    if (atStatementStart) {
      atStatementStart = false;
      if (startsBlock(i)) inSelector = true;
      else inDecl = false;
    }

    if (inSelector) {
      // consume until "{", ",", or a comment/string, colouring as selector
      let j = i;
      while (j < n && code[j] !== '{' && !(code[j] === '/' && code[j + 1] === '*') && code[j] !== '"' && code[j] !== "'") j++;
      if (j === i) { out += esc(c); i++; continue; }
      const chunk = code.slice(i, j);
      out += chunk.startsWith('@')
        ? span('tk-k', chunk.replace(/\s+$/, '')) + esc(chunk.slice(chunk.replace(/\s+$/, '').length))
        : span('tk-t', chunk.replace(/\s+$/, '')) + esc(chunk.slice(chunk.replace(/\s+$/, '').length));
      i = j;
      continue;
    }

    if (!inDecl) {
      // property name up to ":" (declaration start)
      const m = /^[-A-Za-z_][-A-Za-z0-9_]*/.exec(code.slice(i, i + 80));
      if (m) {
        out += span('tk-p', m[0]);
        i += m[0].length;
        continue;
      }
      if (c === ':') {
        out += ':';
        i++;
        inDecl = true;
        continue;
      }
      out += esc(c);
      i++;
      continue;
    }

    // declaration value
    if (c === '#') {
      const m = /^#[0-9a-fA-F]{3,8}\b/.exec(code.slice(i, i + 10));
      if (m) { out += span('tk-n', m[0]); i += m[0].length; continue; }
    }
    if (isDigit(c) || ((c === '.' || c === '-') && next !== undefined && isDigit(next))) {
      const m = /^-?[0-9]*\.?[0-9]+(%|[a-zA-Z]+)?/.exec(code.slice(i, i + 24));
      if (m) { out += span('tk-n', m[0]); i += m[0].length; continue; }
    }
    if (c === '!') {
      const m = /^!\s*important/i.exec(code.slice(i, i + 20));
      if (m) { out += span('tk-k', m[0]); i += m[0].length; continue; }
    }
    if (isIdStart(c) || c === '-') {
      const m = /^[-A-Za-z_][-A-Za-z0-9_]*/.exec(code.slice(i, i + 80));
      if (m) {
        const after = code[i + m[0].length];
        out += after === '(' ? span('tk-f', m[0]) : esc(m[0]);
        i += m[0].length;
        continue;
      }
    }
    out += esc(c);
    i++;
  }
  return out;
}

export function highlightHtml(code: string): string {
  let out = '';
  let i = 0;
  const n = code.length;

  while (i < n) {
    const c = code[i];

    if (c === '<') {
      if (code.startsWith('<!--', i)) {
        let j = code.indexOf('-->', i + 4);
        j = j === -1 ? n : j + 3;
        out += span('tk-c', code.slice(i, j));
        i = j;
        continue;
      }
      if (code.startsWith('<!', i) || code.startsWith('<?', i)) {
        let j = code.indexOf('>', i);
        j = j === -1 ? n : j + 1;
        out += span('tk-m', code.slice(i, j));
        i = j;
        continue;
      }
      const tagMatch = /^<\/?([A-Za-z][A-Za-z0-9:-]*)/.exec(code.slice(i, i + 80));
      if (!tagMatch) {
        out += esc(c);
        i++;
        continue;
      }

      const tagName = tagMatch[1].toLowerCase();
      const isClosing = tagMatch[0][1] === '/';
      out += span('tk-p', isClosing ? '</' : '<') + span('tk-t', tagMatch[1]);
      i += tagMatch[0].length;

      // attributes until ">"
      let selfClosed = false;
      while (i < n && code[i] !== '>') {
        const ch = code[i];
        if (/\s/.test(ch)) { out += ch; i++; continue; }
        if (ch === '/' && code[i + 1] === '>') { out += span('tk-p', '/'); i++; selfClosed = true; continue; }
        if (ch === '"' || ch === "'") {
          let j = code.indexOf(ch, i + 1);
          j = j === -1 ? n : j + 1;
          out += span('tk-s', code.slice(i, j));
          i = j;
          continue;
        }
        if (ch === '=') { out += span('tk-p', '='); i++; continue; }
        const a = /^[^\s=>"'/]+/.exec(code.slice(i, i + 120));
        if (a) {
          out += span('tk-a', a[0]);
          i += a[0].length;
          continue;
        }
        out += esc(ch);
        i++;
      }
      if (i < n && code[i] === '>') { out += span('tk-p', '>'); i++; }

      // embedded <script> / <style>
      if (!isClosing && !selfClosed && (tagName === 'script' || tagName === 'style')) {
        const re = new RegExp('</' + tagName + '[\\s>]', 'i');
        const rest = code.slice(i);
        const m = re.exec(rest);
        const end = m ? i + m.index : n;
        const inner = code.slice(i, end);
        out += tagName === 'script' ? highlightJs(inner) : highlightCss(inner);
        i = end;
      }
      continue;
    }

    // plain text up to next "<"
    let j = code.indexOf('<', i);
    if (j === -1) j = n;
    if (j === i) j = i + 1;
    out += esc(code.slice(i, j));
    i = j;
  }
  return out;
}

export function highlight(code: string, lang: Lang): string {
  switch (lang) {
    case 'html': return highlightHtml(code);
    case 'css': return highlightCss(code);
    case 'js': return highlightJs(code);
    default: return esc(code);
  }
}
