'use client';

import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Undo2, Redo2, Search, X, ChevronUp, ChevronDown, CaseSensitive } from 'lucide-react';
import { highlight, Lang } from '@/lib/highlight';

interface Props {
  /** Unique per project+file. History is reset when this changes. */
  fileKey: string;
  value: string;
  lang: Lang;
  onChange: (value: string) => void;
}

interface Snapshot {
  value: string;
  selStart: number;
  selEnd: number;
}

const LINE_HEIGHT = 20;
const PAD = 12;
const MAX_HISTORY = 200;
const MERGE_MS = 700;
const HIGHLIGHT_LIMIT = 80000;
const MAX_MARKS = 2000;

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export default function CodeEditor({ fileKey, value, lang, onChange }: Props) {
  const taRef = useRef<HTMLTextAreaElement>(null);
  const hlRef = useRef<HTMLPreElement>(null);
  const markRef = useRef<HTMLPreElement>(null);
  const gutterRef = useRef<HTMLDivElement>(null);
  const measureRef = useRef<HTMLSpanElement>(null);
  const charWRef = useRef<number>(7.8);

  // ----- undo / redo -----
  const pastRef = useRef<Snapshot[]>([]);
  const futureRef = useRef<Snapshot[]>([]);
  const lastValueRef = useRef<string>(value);
  const lastTypeAtRef = useRef<number>(0);
  const selRef = useRef<{ s: number; e: number }>({ s: 0, e: 0 });
  const pendingSelRef = useRef<{ s: number; e: number } | null>(null);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);

  // ----- find / replace -----
  const [findOpen, setFindOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [replacement, setReplacement] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [cur, setCur] = useState(0);

  const syncFlags = () => {
    setCanUndo(pastRef.current.length > 0);
    setCanRedo(futureRef.current.length > 0);
  };

  // Reset history when switching file/project
  useEffect(() => {
    pastRef.current = [];
    futureRef.current = [];
    lastValueRef.current = value;
    lastTypeAtRef.current = 0;
    selRef.current = { s: 0, e: 0 };
    setCur(0);
    syncFlags();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fileKey]);

  // External change (e.g. ZIP import) → history no longer valid
  useEffect(() => {
    if (value !== lastValueRef.current) {
      pastRef.current = [];
      futureRef.current = [];
      lastValueRef.current = value;
      syncFlags();
    }
  }, [value]);

  // Measure monospace char width once (used to scroll to matches horizontally)
  useEffect(() => {
    const el = measureRef.current;
    if (el) {
      const w = el.getBoundingClientRect().width / 50;
      if (w > 0) charWRef.current = w;
    }
  }, []);

  const applySelectionAfterRender = (s: number, e: number) => {
    pendingSelRef.current = { s, e };
  };

  useLayoutEffect(() => {
    const ta = taRef.current;
    const sel = pendingSelRef.current;
    if (ta && sel) {
      pendingSelRef.current = null;
      const s = Math.min(sel.s, ta.value.length);
      const e = Math.min(sel.e, ta.value.length);
      try { ta.setSelectionRange(s, e); } catch { /* ignore */ }
      selRef.current = { s, e };
    }
  });

  /** Apply a new value coming from the user (typing / replace / tab). */
  const commit = (next: string, selStart: number, selEnd: number, kind: 'type' | 'discrete') => {
    if (next === lastValueRef.current) return;
    const now = Date.now();
    const merge = kind === 'type' && now - lastTypeAtRef.current < MERGE_MS && pastRef.current.length > 0;
    if (!merge) {
      pastRef.current.push({ value: lastValueRef.current, selStart: selRef.current.s, selEnd: selRef.current.e });
      if (pastRef.current.length > MAX_HISTORY) pastRef.current.shift();
    }
    futureRef.current = [];
    lastTypeAtRef.current = kind === 'type' ? now : 0;
    lastValueRef.current = next;
    selRef.current = { s: selStart, e: selEnd };
    applySelectionAfterRender(selStart, selEnd);
    onChange(next);
    syncFlags();
  };

  const undo = () => {
    const snap = pastRef.current.pop();
    if (!snap) return;
    futureRef.current.push({ value: lastValueRef.current, selStart: selRef.current.s, selEnd: selRef.current.e });
    lastValueRef.current = snap.value;
    lastTypeAtRef.current = 0;
    applySelectionAfterRender(snap.selStart, snap.selEnd);
    onChange(snap.value);
    syncFlags();
  };

  const redo = () => {
    const snap = futureRef.current.pop();
    if (!snap) return;
    pastRef.current.push({ value: lastValueRef.current, selStart: selRef.current.s, selEnd: selRef.current.e });
    lastValueRef.current = snap.value;
    lastTypeAtRef.current = 0;
    applySelectionAfterRender(snap.selStart, snap.selEnd);
    onChange(snap.value);
    syncFlags();
  };

  // Keep latest undo/redo reachable from the native beforeinput listener
  const undoRef = useRef(undo);
  const redoRef = useRef(redo);
  undoRef.current = undo;
  redoRef.current = redo;

  useEffect(() => {
    const ta = taRef.current;
    if (!ta) return;
    const handler = (ev: Event) => {
      const t = (ev as InputEvent).inputType;
      if (t === 'historyUndo') { ev.preventDefault(); undoRef.current(); }
      else if (t === 'historyRedo') { ev.preventDefault(); redoRef.current(); }
    };
    ta.addEventListener('beforeinput', handler);
    return () => ta.removeEventListener('beforeinput', handler);
  }, []);

  // ----- scroll sync -----
  const syncScroll = () => {
    const ta = taRef.current;
    if (!ta) return;
    const t = `translate(${-ta.scrollLeft}px, ${-ta.scrollTop}px)`;
    if (hlRef.current) hlRef.current.style.transform = t;
    if (markRef.current) markRef.current.style.transform = t;
    if (gutterRef.current) gutterRef.current.style.transform = `translateY(${-ta.scrollTop}px)`;
  };
  useLayoutEffect(() => { syncScroll(); });

  // ----- derived content -----
  const html = useMemo(() => {
    if (value.length > HIGHLIGHT_LIMIT) return escapeHtml(value) + '\n';
    return highlight(value, lang) + '\n';
  }, [value, lang]);

  const lineCount = useMemo(() => {
    let n = 1;
    for (let i = 0; i < value.length; i++) if (value.charCodeAt(i) === 10) n++;
    return n;
  }, [value]);

  const gutterText = useMemo(() => {
    let s = '';
    for (let i = 1; i <= lineCount; i++) s += (i === 1 ? '' : '\n') + i;
    return s + '\n';
  }, [lineCount]);

  const matches = useMemo(() => {
    if (!findOpen || !query) return [] as number[];
    const re = new RegExp(escapeRegExp(query), caseSensitive ? 'g' : 'gi');
    const out: number[] = [];
    let m: RegExpExecArray | null;
    while ((m = re.exec(value)) !== null) {
      out.push(m.index);
      if (m[0].length === 0) re.lastIndex++;
      if (out.length >= 5000) break;
    }
    return out;
  }, [findOpen, query, caseSensitive, value]);

  const curIdx = matches.length === 0 ? 0 : Math.min(cur, matches.length - 1);

  const markHtml = useMemo(() => {
    if (matches.length === 0) return '';
    const len = query.length;
    let out = '';
    let pos = 0;
    const limit = Math.min(matches.length, MAX_MARKS);
    for (let i = 0; i < limit; i++) {
      const at = matches[i];
      if (at < pos) continue;
      out += escapeHtml(value.slice(pos, at));
      out += `<mark class="${i === curIdx ? 'find-cur' : 'find-hit'}">${escapeHtml(value.slice(at, at + len))}</mark>`;
      pos = at + len;
    }
    out += escapeHtml(value.slice(pos));
    return out + '\n';
  }, [matches, curIdx, query, value]);

  const scrollToIndex = (index: number) => {
    const ta = taRef.current;
    if (!ta) return;
    const before = value.slice(0, index);
    const line = (before.match(/\n/g) || []).length;
    const col = index - (before.lastIndexOf('\n') + 1);
    ta.scrollTop = Math.max(0, line * LINE_HEIGHT - ta.clientHeight / 2 + PAD);
    const x = col * charWRef.current;
    ta.scrollLeft = x < ta.clientWidth * 0.6 ? 0 : Math.max(0, x - ta.clientWidth / 3);
    syncScroll();
  };

  const goTo = (i: number) => {
    if (matches.length === 0) return;
    const idx = ((i % matches.length) + matches.length) % matches.length;
    setCur(idx);
    scrollToIndex(matches[idx]);
  };

  // Jump to first match as the user types a query
  useEffect(() => {
    if (findOpen && query && matches.length > 0) {
      setCur(0);
      scrollToIndex(matches[0]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, caseSensitive, findOpen]);

  const replaceCurrent = () => {
    if (matches.length === 0) return;
    const at = matches[curIdx];
    const next = value.slice(0, at) + replacement + value.slice(at + query.length);
    const caret = at + replacement.length;
    commit(next, caret, caret, 'discrete');
  };

  const replaceAll = () => {
    if (matches.length === 0) return;
    const re = new RegExp(escapeRegExp(query), caseSensitive ? 'g' : 'gi');
    const next = value.replace(re, () => replacement);
    commit(next, 0, 0, 'discrete');
  };

  const digits = String(lineCount).length;

  return (
    <div className="flex flex-col flex-1 min-h-0">
      <div className="flex items-center gap-1.5 px-3 py-1.5 bg-zinc-900/60 border-b border-zinc-800 shrink-0">
        <button
          type="button"
          onClick={undo}
          disabled={!canUndo}
          aria-label="Undo"
          className="p-2 rounded-lg bg-zinc-800 text-zinc-200 disabled:opacity-30"
        >
          <Undo2 className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={redo}
          disabled={!canRedo}
          aria-label="Redo"
          className="p-2 rounded-lg bg-zinc-800 text-zinc-200 disabled:opacity-30"
        >
          <Redo2 className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => setFindOpen((v) => !v)}
          aria-label="Find and replace"
          className={`p-2 rounded-lg ${findOpen ? 'bg-emerald-500 text-zinc-950' : 'bg-zinc-800 text-zinc-200'}`}
        >
          <Search className="w-4 h-4" />
        </button>
        <span className="ml-auto text-[11px] text-zinc-500 font-mono">{lineCount} lines</span>
      </div>

      {findOpen && (
        <div className="px-3 py-2 space-y-2 bg-zinc-900 border-b border-zinc-800 shrink-0">
          <div className="flex items-center gap-1.5">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Find"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              className="flex-1 min-w-0 px-3 py-2 rounded-lg bg-zinc-950 border border-zinc-800 text-sm outline-none focus:border-emerald-500"
            />
            <span className="text-[11px] text-zinc-400 font-mono w-12 text-center shrink-0">
              {query ? `${matches.length === 0 ? 0 : curIdx + 1}/${matches.length}` : ''}
            </span>
            <button type="button" onClick={() => goTo(curIdx - 1)} aria-label="Previous match" className="p-2 rounded-lg bg-zinc-800 text-zinc-200">
              <ChevronUp className="w-4 h-4" />
            </button>
            <button type="button" onClick={() => goTo(curIdx + 1)} aria-label="Next match" className="p-2 rounded-lg bg-zinc-800 text-zinc-200">
              <ChevronDown className="w-4 h-4" />
            </button>
            <button type="button" onClick={() => setFindOpen(false)} aria-label="Close find" className="p-2 rounded-lg bg-zinc-800 text-zinc-400">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex items-center gap-1.5">
            <input
              value={replacement}
              onChange={(e) => setReplacement(e.target.value)}
              placeholder="Replace with"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              className="flex-1 min-w-0 px-3 py-2 rounded-lg bg-zinc-950 border border-zinc-800 text-sm outline-none focus:border-emerald-500"
            />
            <button
              type="button"
              onClick={() => setCaseSensitive((v) => !v)}
              aria-label="Match case"
              className={`p-2 rounded-lg ${caseSensitive ? 'bg-emerald-500 text-zinc-950' : 'bg-zinc-800 text-zinc-300'}`}
            >
              <CaseSensitive className="w-4 h-4" />
            </button>
            <button type="button" onClick={replaceCurrent} disabled={matches.length === 0} className="px-3 py-2 rounded-lg bg-zinc-800 text-xs font-semibold disabled:opacity-30">
              Replace
            </button>
            <button type="button" onClick={replaceAll} disabled={matches.length === 0} className="px-3 py-2 rounded-lg bg-zinc-800 text-xs font-semibold disabled:opacity-30">
              All
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-1 min-h-0 bg-zinc-950 code-font">
        <div className="shrink-0 overflow-hidden bg-zinc-900/50 border-r border-zinc-800" style={{ width: `${digits + 2}ch` }}>
          <div ref={gutterRef} className="code-gutter code-font">{gutterText}</div>
        </div>

        <div className="relative flex-1 min-w-0 overflow-hidden">
          <span
            ref={measureRef}
            aria-hidden
            className="code-font"
            style={{ position: 'absolute', visibility: 'hidden', whiteSpace: 'pre', pointerEvents: 'none' }}
          >
            {'M'.repeat(50)}
          </span>
          <pre ref={markRef} aria-hidden className="code-layer code-font" dangerouslySetInnerHTML={{ __html: markHtml }} />
          <pre ref={hlRef} aria-hidden className="code-layer code-font" dangerouslySetInnerHTML={{ __html: html }} />
          <textarea
            ref={taRef}
            value={value}
            wrap="off"
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            autoComplete="off"
            className="code-textarea code-font"
            onScroll={syncScroll}
            onSelect={(e) => {
              const t = e.currentTarget;
              selRef.current = { s: t.selectionStart, e: t.selectionEnd };
            }}
            onChange={(e) => {
              const t = e.target;
              commit(t.value, t.selectionStart, t.selectionEnd, 'type');
            }}
            onKeyDown={(e) => {
              const mod = e.ctrlKey || e.metaKey;
              const k = e.key.toLowerCase();
              if (mod && k === 'z') {
                e.preventDefault();
                if (e.shiftKey) redo(); else undo();
              } else if (mod && k === 'y') {
                e.preventDefault();
                redo();
              } else if (e.key === 'Tab' && !e.shiftKey) {
                e.preventDefault();
                const t = e.currentTarget;
                const s = t.selectionStart;
                const en = t.selectionEnd;
                commit(value.slice(0, s) + '  ' + value.slice(en), s + 2, s + 2, 'discrete');
              }
            }}
          />
        </div>
      </div>
    </div>
  );
}
