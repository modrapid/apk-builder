'use client';

import React, { useState, useEffect, useRef } from 'react';
import JSZip from 'jszip';
import {
  Code2, FolderOpen, Play, Settings, Hammer, Plus, Trash2, Upload,
  FileArchive, RefreshCw, Maximize2, Minimize2, CheckCircle2, XCircle,
  Loader2, Download, Lock, ExternalLink, Image as ImageIcon, Save,
  Copy, History as HistoryIcon, PackageOpen, X, ChevronDown, LogOut, Palette, Smartphone, Layers, ShieldCheck, Info, Wrench, Link2, Zap, Sun, Moon, Monitor, FileText, Copy as CopyIcon,
} from 'lucide-react';
import {
  ApkProject, ProjectFile, ProjectConfig, BuildStatusResponse, BuildMeta, HistoryItem,
  OutputFormat, Orientation, SourceType, PERMISSION_OPTIONS, resolveAppUrl, bumpVersionName,
  AdItem, AdType, newAd, AD_TYPE_LABELS, MAX_ADS, isLinkSource, DEFAULT_UI_ACCENT, TEST_ADMOB, sanitizeUiConfig,
  DEFAULT_ICON_SCALE, DEFAULT_SPLASH_COLOR, DEFAULT_SPLASH_DURATION,
  validatePackageId, sanitizeRelativePath,
} from '@/lib/types';
import { TEMPLATES, cloneTemplateFiles, DEFAULT_FILES } from '@/lib/templates';
import { langFromPath } from '@/lib/highlight';
import CodeEditor from '@/components/CodeEditor';
import { PRIVACY, TERMS, ABOUT, APP_TAGLINE, APP_VERSION, LegalDoc } from '@/lib/legal';

const STORAGE_KEY = 'pocket_apk_projects_v1';
const AUTH_KEY = 'pocket_apk_password';
const META_KEY = 'pocket_apk_build_meta_v1';
const PROJECT_MANIFEST = 'apk-builder-project.json';

const timeAgo = (iso: string | number): string => {
  const ms = Date.now() - (typeof iso === 'number' ? iso : new Date(iso).getTime());
  const m = Math.floor(ms / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
};

const formatSize = (bytes?: number): string => {
  if (!bytes) return '';
  return bytes > 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
};

/** Reads the top-left pixel of the icon (same logic the cloud build uses for the adaptive-icon background). */
function sampleIconBackground(dataUrl: string): Promise<string> {
  return new Promise((resolve) => {
    const img = new window.Image();
    img.onload = () => {
      try {
        const c = document.createElement('canvas');
        c.width = 1;
        c.height = 1;
        const ctx = c.getContext('2d');
        if (!ctx) return resolve('#ffffff');
        ctx.drawImage(img, 0, 0, 1, 1, 0, 0, 1, 1);
        const d = ctx.getImageData(0, 0, 1, 1).data;
        if (d[3] < 128) return resolve('#ffffff');
        resolve('#' + [d[0], d[1], d[2]].map((v) => v.toString(16).padStart(2, '0')).join(''));
      } catch {
        resolve('#ffffff');
      }
    };
    img.onerror = () => resolve('#ffffff');
    img.src = dataUrl;
  });
}

type TabId = 'editor' | 'files' | 'preview' | 'settings' | 'build';
type CfgTab = 'app' | 'look' | 'access' | 'ads' | 'more';
type ThemePref = 'light' | 'dark' | 'system';

const STARTER_CSS = `/* This CSS is added to every page of your website inside the app.
   Change colours, hide parts, restyle anything. Example:

   .cookie-banner { display: none !important; }
*/
`;

const STARTER_JS = `// This JavaScript runs on every page of your website after it loads.
// Anything a web page can do works here: change the page, add features, call your own APIs.
//
// Native helpers (window.ZappegApp, only for pages of your own website):
//   ZappegApp.toast("Hello")             short message
//   ZappegApp.share("text or link")      share sheet
//   ZappegApp.openExternal(url)          open a link in the phone's browser
//   ZappegApp.copy("text")               copy to the clipboard
//   ZappegApp.vibrate(40)                vibrate (ms)  (navigator.vibrate works too)
//   ZappegApp.setFullscreen(true)        hide / show the system bars
//   ZappegApp.setOrientation("landscape")  "portrait" | "landscape" | "auto"
//   ZappegApp.keepScreenOn(true)         stop the screen from sleeping
//   ZappegApp.setStatusBarColor("#101010")
//   ZappegApp.hasPermission("android.permission.CAMERA")
//   ZappegApp.requestPermission("android.permission.CAMERA")
//   ZappegApp.reload()  ZappegApp.exit()  ZappegApp.version()
//
// Take over the Android back button:
// document.addEventListener('zappegback', (e) => { if (menuIsOpen) { closeMenu(); e.preventDefault(); } });
`;

const defaultConfig = (appName: string): ProjectConfig => ({
  appName,
  packageId: `com.personal.${appName.toLowerCase().replace(/[^a-z0-9]/g, '') || 'app'}`,
  versionName: '1.0.0',
  versionCode: 1,
  internetPermission: true,
  buildType: 'debug',
  outputFormat: 'apk',
  iconScale: DEFAULT_ICON_SCALE,
  splashEnabled: false,
  splashColor: DEFAULT_SPLASH_COLOR,
  splashDuration: DEFAULT_SPLASH_DURATION,
  orientation: 'auto',
  fullscreen: false,
  permissions: [],
  sourceType: 'url',
  appUrl: '',
  pullToRefresh: false,
  loadingBar: true,
  externalInBrowser: true,
  adsAppId: '',
  ads: [],
  uiAccent: DEFAULT_UI_ACCENT,
});

/** Merge a possibly-partial / untrusted config (e.g. from an imported ZIP) with safe defaults. */
function normalizeConfig(raw: Partial<ProjectConfig> | undefined, fallbackName: string): ProjectConfig {
  const base = defaultConfig(typeof raw?.appName === 'string' && raw.appName.trim() ? raw.appName.trim().slice(0, 50) : fallbackName);
  if (!raw) return base;
  return {
    ...base,
    packageId: typeof raw.packageId === 'string' && validatePackageId(raw.packageId) ? raw.packageId : base.packageId,
    versionName: typeof raw.versionName === 'string' && raw.versionName ? raw.versionName : base.versionName,
    versionCode: Math.max(1, Math.floor(Number(raw.versionCode)) || 1),
    internetPermission: typeof raw.internetPermission === 'boolean' ? raw.internetPermission : base.internetPermission,
    buildType: raw.buildType === 'release' ? 'release' : 'debug',
    outputFormat: raw.outputFormat === 'aab' && raw.buildType === 'release' ? 'aab' : 'apk',
    iconScale: Math.min(100, Math.max(50, Math.floor(Number(raw.iconScale)) || DEFAULT_ICON_SCALE)),
    splashEnabled: Boolean(raw.splashEnabled),
    splashColor: typeof raw.splashColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw.splashColor) ? raw.splashColor : DEFAULT_SPLASH_COLOR,
    splashDuration: Math.min(5000, Math.max(500, Math.floor(Number(raw.splashDuration)) || DEFAULT_SPLASH_DURATION)),
    orientation: raw.orientation === 'portrait' || raw.orientation === 'landscape' ? raw.orientation : 'auto',
    fullscreen: Boolean(raw.fullscreen),
    permissions: Array.isArray(raw.permissions) ? raw.permissions.filter((x): x is string => typeof x === 'string') : [],
    // projects saved before link mode existed (no sourceType) stay code projects
    sourceType: raw.sourceType === 'url' || raw.sourceType === 'both' ? raw.sourceType : 'code',
    appUrl: typeof raw.appUrl === 'string' ? raw.appUrl.slice(0, 2000) : '',
    pullToRefresh: Boolean(raw.pullToRefresh),
    loadingBar: raw.loadingBar !== false,
    externalInBrowser: raw.externalInBrowser !== false,
    adsAppId: typeof raw.adsAppId === 'string' ? raw.adsAppId.slice(0, 60) : '',
    ads: Array.isArray(raw.ads)
      ? raw.ads
          .filter((a: unknown): a is Partial<AdItem> => !!a && typeof a === 'object')
          .slice(0, MAX_ADS)
          .map((a: Partial<AdItem>) => ({ ...newAd((a.type as AdType) || 'html'), ...a } as AdItem))
      : [],
    uiAccent: typeof raw.uiAccent === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw.uiAccent) ? raw.uiAccent : DEFAULT_UI_ACCENT,
    updateUrl: typeof raw.updateUrl === 'string' ? raw.updateUrl.slice(0, 500) : '',
    lastBuiltVersionName: typeof raw.lastBuiltVersionName === 'string' ? raw.lastBuiltVersionName : undefined,
    lastBuiltVersionCode: Number.isFinite(Number(raw.lastBuiltVersionCode)) && Number(raw.lastBuiltVersionCode) > 0 ? Math.floor(Number(raw.lastBuiltVersionCode)) : undefined,
  };
}

const TEXT_EXT_RE = /\.(html|htm|css|js|mjs|json|svg|txt|xml|md)$/i;

async function zipEntryToFile(safePath: string, entry: JSZip.JSZipObject): Promise<ProjectFile> {
  if (TEXT_EXT_RE.test(safePath)) {
    return { path: safePath, content: await entry.async('string'), isBinary: false, mimeType: 'text/plain' };
  }
  const base64 = await entry.async('base64');
  const ext = safePath.split('.').pop()?.toLowerCase() || 'png';
  const mime = ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : ext === 'svg' ? 'image/svg+xml' : `image/${ext}`;
  return { path: safePath, content: `data:${mime};base64,${base64}`, isBinary: true, mimeType: mime };
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/** Collapsible settings section (closed by default, so a stray touch never flips a setting). */
function Section({
  id, icon, title, summary, show = true, open, onToggle, children,
}: {
  id: string;
  icon: React.ReactNode;
  title: string;
  summary?: string;
  show?: boolean;
  open: boolean;
  onToggle: (id: string) => void;
  children?: React.ReactNode;
}) {
  if (!show) return null;
  return (
    <div className="card overflow-hidden !p-0">
      <button
        type="button"
        onClick={() => onToggle(id)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left"
      >
        <span className="section-title">{icon}{title}</span>
        <span className="flex min-w-0 items-center gap-2">
          {summary && !open && <span className="max-w-[120px] truncate text-xs text-zinc-500">{summary}</span>}
          <ChevronDown className={`h-4 w-4 shrink-0 text-zinc-500 transition-transform duration-300 ${open ? 'rotate-180' : ''}`} />
        </span>
      </button>
      <div className={`grid transition-[grid-template-rows] duration-300 ease-out ${open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}>
        <div className="overflow-hidden">
          <div className={`space-y-4 px-4 pb-4 pt-1 transition-[visibility] duration-0 ${open ? '' : 'invisible delay-300'}`}>{children}</div>
        </div>
      </div>
    </div>
  );
}

const AD_EMOJI: Record<AdType, string> = { admob_banner: '📢', admob_interstitial: '🖼️', html: '🧩', image: '🏞️' };

export default function ApkBuilderApp() {
  const [password, setPassword] = useState<string>('');
  const [isUnlocked, setIsUnlocked] = useState<boolean>(false);
  const [authInput, setAuthInput] = useState<string>('');

  const [projects, setProjects] = useState<ApkProject[]>([]);
  const [isLoaded, setIsLoaded] = useState<boolean>(false);
  const [activeProjectId, setActiveProjectId] = useState<string>('');
  const [activeFilePath, setActiveFilePath] = useState<string>('index.html');
  const [activeTab, setActiveTab] = useState<TabId>('editor');

  const [previewSrcDoc, setPreviewSrcDoc] = useState<string>('');
  const [previewFullScreen, setPreviewFullScreen] = useState<boolean>(false);
  const [previewErrors, setPreviewErrors] = useState<string[]>([]);

  const [isTriggering, setIsTriggering] = useState<boolean>(false);
  const [buildId, setBuildId] = useState<string | null>(null);
  const [buildStatus, setBuildStatus] = useState<BuildStatusResponse | null>(null);
  const [buildError, setBuildError] = useState<string | null>(null);
  const [isDownloading, setIsDownloading] = useState<boolean>(false);

  const [showNewProject, setShowNewProject] = useState<boolean>(false);
  const [newProjectName, setNewProjectName] = useState<string>('');
  const [newProjectTemplate, setNewProjectTemplate] = useState<string>('counter');
  const [showAllPerms, setShowAllPerms] = useState<boolean>(false);
  const [cfgTab, setCfgTab] = useState<CfgTab>('app');
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({});
  const [openAdId, setOpenAdId] = useState<string | null>(null);
  const [themePref, setThemePref] = useState<ThemePref>('dark');
  const [menuOpen, setMenuOpen] = useState<boolean>(false);
  const [legalDoc, setLegalDoc] = useState<LegalDoc | null>(null);
  const [previewKey, setPreviewKey] = useState<number>(0);
  const toggleSection = (id: string) => setOpenSections((prev) => ({ ...prev, [id]: !prev[id] }));
  const [newProjectSource, setNewProjectSource] = useState<SourceType | null>(null);
  const [newProjectUrl, setNewProjectUrl] = useState<string>('');

  const [historyItems, setHistoryItems] = useState<HistoryItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState<boolean>(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [buildMetas, setBuildMetas] = useState<BuildMeta[]>([]);
  const [downloadingId, setDownloadingId] = useState<number | null>(null);
  const [iconBg, setIconBg] = useState<string>('#ffffff');

  const [toast, setToast] = useState<string | null>(null);
  const fileUploadRef = useRef<HTMLInputElement>(null);
  const zipUploadRef = useRef<HTMLInputElement>(null);
  const iconUploadRef = useRef<HTMLInputElement>(null);

  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const storageTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingProjects = useRef<ApkProject[] | null>(null);
  const projectsRef = useRef<ApkProject[]>([]);
  const [saveState, setSaveState] = useState<'saved' | 'saving'>('saved');
  const [keyboardOpen, setKeyboardOpen] = useState<boolean>(false);

  const showToast = (msg: string) => {
    setToast(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2800);
  };

  /** Write the latest projects to localStorage (called after a short pause, and when the page is hidden). */
  const flushStorage = () => {
    if (storageTimer.current) {
      clearTimeout(storageTimer.current);
      storageTimer.current = null;
    }
    const data = pendingProjects.current;
    if (!data) return;
    pendingProjects.current = null;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      showToast('Warning: Local storage quota exceeded');
    }
    setSaveState('saved');
  };

  // Keep the layout usable with the on-screen keyboard: hide the bottom nav while typing
  useEffect(() => {
    const vv = window.visualViewport;
    let maxH = vv ? vv.height : window.innerHeight;
    const isEditable = () => {
      const el = document.activeElement as HTMLElement | null;
      return !!el && (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT' || el.tagName === 'SELECT');
    };
    const check = () => {
      const h = vv ? vv.height : window.innerHeight;
      if (h > maxH) maxH = h;
      setKeyboardOpen(maxH - h > 140 && isEditable());
    };
    const onOrientation = () => {
      maxH = vv ? vv.height : window.innerHeight;
      setTimeout(check, 350);
    };
    const onHide = () => {
      if (document.visibilityState === 'hidden') flushStorage();
    };
    check();
    vv?.addEventListener('resize', check);
    window.addEventListener('resize', check);
    window.addEventListener('orientationchange', onOrientation);
    window.addEventListener('pagehide', flushStorage);
    document.addEventListener('visibilitychange', onHide);
    document.addEventListener('focusout', check);
    return () => {
      vv?.removeEventListener('resize', check);
      window.removeEventListener('resize', check);
      window.removeEventListener('orientationchange', onOrientation);
      window.removeEventListener('pagehide', flushStorage);
      document.removeEventListener('visibilitychange', onHide);
      document.removeEventListener('focusout', check);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- theme (light / dark / system) ----
  useEffect(() => {
    try {
      const saved = localStorage.getItem('zappeg-theme');
      if (saved === 'light' || saved === 'dark' || saved === 'system') setThemePref(saved);
    } catch {}
  }, []);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: light)');
    const apply = () => {
      const resolved = themePref === 'system' ? (mq.matches ? 'light' : 'dark') : themePref;
      document.documentElement.setAttribute('data-theme', resolved);
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', resolved === 'light' ? '#f5f6f8' : '#09090b');
    };
    apply();
    if (themePref === 'system') {
      mq.addEventListener('change', apply);
      return () => mq.removeEventListener('change', apply);
    }
  }, [themePref]);

  const chooseTheme = (t: ThemePref) => {
    setThemePref(t);
    try {
      localStorage.setItem('zappeg-theme', t);
    } catch {}
  };

  useEffect(() => {
    const savedPass = localStorage.getItem(AUTH_KEY);
    if (savedPass) {
      setPassword(savedPass);
      setIsUnlocked(true);
    }

    try {
      const metaRaw = localStorage.getItem(META_KEY);
      if (metaRaw) setBuildMetas(JSON.parse(metaRaw));
    } catch {}

    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      try {
        const parsed: ApkProject[] = JSON.parse(raw);
        if (parsed.length > 0) {
          setProjects(parsed);
          setActiveProjectId(parsed[0].id);
          setActiveFilePath(parsed[0].files[0]?.path || 'index.html');
        }
      } catch {}
    }
    // no project is created automatically: the user starts one on purpose
    setIsLoaded(true);
  }, []);

  projectsRef.current = projects;
  const currentProject = projects.find((p) => p.id === activeProjectId) || projects[0];
  const currentFile = currentProject?.files.find((f) => f.path === activeFilePath);

  const saveProjectsToStorage = (updated: ApkProject[]) => {
    setProjects(updated);
    pendingProjects.current = updated;
    setSaveState('saving');
    if (storageTimer.current) clearTimeout(storageTimer.current);
    // Writing a large JSON (icons/assets) on every keystroke makes typing laggy on phones
    storageTimer.current = setTimeout(flushStorage, 500);
  };

  const updateCurrentProject = (updater: (proj: ApkProject) => ApkProject) => {
    if (!currentProject) return;
    const updated = projects.map((p) =>
      p.id === currentProject.id ? updater({ ...p, updatedAt: Date.now() }) : p
    );
    saveProjectsToStorage(updated);
  };

  const setConfig = (patch: Partial<ProjectConfig>) =>
    updateCurrentProject((p) => ({ ...p, config: { ...p.config, ...patch } }));

  const iconDataUrl = currentProject?.config.iconBase64;
  useEffect(() => {
    if (!iconDataUrl) {
      setIconBg('#ffffff');
      return;
    }
    let alive = true;
    sampleIconBackground(iconDataUrl).then((c) => { if (alive) setIconBg(c); });
    return () => { alive = false; };
  }, [iconDataUrl]);

  const handleUnlock = (e: React.FormEvent) => {
    e.preventDefault();
    if (!authInput.trim()) return;
    localStorage.setItem(AUTH_KEY, authInput.trim());
    setPassword(authInput.trim());
    setIsUnlocked(true);
  };

  const buildLivePreview = () => {
    if (!currentProject) return;
    setPreviewErrors([]);

    const indexFile = currentProject.files.find((f) => f.path === 'index.html');
    if (!indexFile) {
      setPreviewSrcDoc('<body style="color:white;font-family:sans-serif;padding:20px">Missing index.html</body>');
      return;
    }

    let html = indexFile.content;

    currentProject.files.forEach((file) => {
      if (file.path === 'index.html') return;
      const escapedPath = file.path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (file.path.endsWith('.css')) {
        const linkRegex = new RegExp(`<link[^>]+href=["'](?:\\.\\/)?${escapedPath}["'][^>]*>`, 'gi');
        html = html.replace(linkRegex, () => `<style>\n${file.content}\n</style>`);
      } else if (file.path.endsWith('.js')) {
        const scriptRegex = new RegExp(`<script[^>]+src=["'](?:\\.\\/)?${escapedPath}["'][^>]*><\\/script>`, 'gi');
        html = html.replace(scriptRegex, () => `<script>\n${file.content}\n<\/script>`);
      } else if (file.isBinary) {
        const attrRegex = new RegExp(`(["'])(?:\\.\\/)?${escapedPath}\\1`, 'gi');
        html = html.replace(attrRegex, () => `"${file.content}"`);
      }
    });

    const errorTrap = `<script>
      window.onerror = function(msg, src, line) {
        window.parent.postMessage({ type: 'PREVIEW_ERROR', message: msg + ' (Line ' + line + ')' }, '*');
      };
    <\/script>`;
    html = /<head[^>]*>/i.test(html)
      ? html.replace(/<head[^>]*>/i, (m) => `${m}\n${errorTrap}`)
      : errorTrap + html;
    setPreviewSrcDoc(html);
  };

  useEffect(() => {
    const handler = (e: MessageEvent) => {
      if (e.data?.type === 'PREVIEW_ERROR') {
        setPreviewErrors((prev) => [...prev.slice(-4), String(e.data.message)]);
      }
    };
    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, []);

  useEffect(() => {
    if (activeTab === 'preview') buildLivePreview();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

  const openNewProject = (preset: SourceType | null = null) => {
    setNewProjectName('');
    setNewProjectTemplate('counter');
    setNewProjectSource(preset);
    setNewProjectUrl('');
    setShowNewProject(true);
  };

  const createProject = () => {
    if (!newProjectSource) return showToast('Choose how to build your app first');
    const name = newProjectName.trim().slice(0, 50) || 'Untitled app';
    let appUrl = '';
    if (newProjectSource !== 'code' && newProjectUrl.trim()) {
      const r = resolveAppUrl(newProjectUrl);
      if (!r.url) return showToast(r.error || 'Invalid link');
      appUrl = r.url;
    }
    const files: ProjectFile[] =
      newProjectSource === 'code'
        ? cloneTemplateFiles(newProjectTemplate)
        : newProjectSource === 'both'
          ? [
              { path: 'custom.css', content: STARTER_CSS, isBinary: false, mimeType: 'text/css' },
              { path: 'custom.js', content: STARTER_JS, isBinary: false, mimeType: 'text/javascript' },
            ]
          : [];
    const newProj: ApkProject = {
      id: 'proj-' + Date.now(),
      updatedAt: Date.now(),
      config: { ...defaultConfig(name), sourceType: newProjectSource, appUrl },
      files,
    };
    saveProjectsToStorage([newProj, ...projects]);
    setActiveProjectId(newProj.id);
    setActiveFilePath(files[0]?.path || 'index.html');
    setActiveTab('editor');
    setShowNewProject(false);
    showToast('Project created');
  };

  const handleCreateFile = () => {
    const rawName = prompt('Enter relative file path (e.g., js/utils.js or about.html):');
    if (!rawName) return;
    const clean = sanitizeRelativePath(rawName.trim());
    if (!clean) return showToast('Invalid file path');
    if (currentProject.files.some((f) => f.path === clean)) return showToast('File already exists');
    const newFile: ProjectFile = { path: clean, content: '', isBinary: false, mimeType: 'text/plain' };
    updateCurrentProject((p) => ({ ...p, files: [...p.files, newFile] }));
    setActiveFilePath(clean);
    setActiveTab('editor');
  };

  const handleAssetUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;

    const folderPrefix = prompt('Optional subfolder (leave blank for root, or e.g. assets):', '') || '';
    const newFiles: ProjectFile[] = [...currentProject.files];

    for (let i = 0; i < fileList.length; i++) {
      const f = fileList[i];
      const rawPath = folderPrefix ? `${folderPrefix}/${f.name}` : f.name;
      const safePath = sanitizeRelativePath(rawPath);
      if (!safePath) continue;

      const isText = f.type.startsWith('text/') || /\.(html|css|js|json|svg|txt|md)$/i.test(f.name);

      if (isText) {
        const text = await f.text();
        const idx = newFiles.findIndex((x) => x.path === safePath);
        const item: ProjectFile = { path: safePath, content: text, isBinary: false, mimeType: f.type || 'text/plain' };
        if (idx >= 0) newFiles[idx] = item; else newFiles.push(item);
      } else {
        const dataUrl = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result as string);
          reader.readAsDataURL(f);
        });
        const idx = newFiles.findIndex((x) => x.path === safePath);
        const item: ProjectFile = { path: safePath, content: dataUrl, isBinary: true, mimeType: f.type || 'application/octet-stream' };
        if (idx >= 0) newFiles[idx] = item; else newFiles.push(item);
      }
    }

    updateCurrentProject((p) => ({ ...p, files: newFiles }));
    showToast(`Uploaded ${fileList.length} file(s)`);
    e.target.value = '';
  };

  const handleZipImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const zip = await JSZip.loadAsync(await file.arrayBuffer());

      // A ZIP exported from this app → restore as a NEW project (settings + icon + files)
      const manifestEntry = zip.file(PROJECT_MANIFEST);
      if (manifestEntry) {
        const manifest = JSON.parse(await manifestEntry.async('string'));
        const restored: ProjectFile[] = [];
        for (const name of Object.keys(zip.files)) {
          const entry = zip.files[name];
          if (entry.dir || !name.startsWith('www/')) continue;
          const safePath = sanitizeRelativePath(name.slice(4));
          if (!safePath) continue;
          restored.push(await zipEntryToFile(safePath, entry));
        }
        if (!restored.some((f) => f.path === 'index.html')) {
          showToast('Error: project ZIP has no www/index.html');
          e.target.value = '';
          return;
        }
        const config = normalizeConfig(manifest?.config, file.name.replace(/\.zip$/i, '').slice(0, 50) || 'Imported App');
        const iconEntry = zip.file('icon.png');
        if (iconEntry) config.iconBase64 = `data:image/png;base64,${await iconEntry.async('base64')}`;
        const imported: ApkProject = { id: 'proj-' + Date.now(), updatedAt: Date.now(), config, files: restored };
        saveProjectsToStorage([imported, ...projects]);
        setActiveProjectId(imported.id);
        setActiveFilePath('index.html');
        showToast(`Imported project "${config.appName}"`);
        e.target.value = '';
        return;
      }

      const extracted: ProjectFile[] = [];
      const entryNames = Object.keys(zip.files).filter((k) => !zip.files[k].dir);
      const topFolders = new Set(entryNames.map((n) => n.split('/')[0]));
      const stripPrefix = topFolders.size === 1 && entryNames.every((n) => n.includes('/'))
        ? `${Array.from(topFolders)[0]}/` : '';

      for (const fullName of entryNames) {
        const entry = zip.files[fullName];
        const relative = stripPrefix ? fullName.slice(stripPrefix.length) : fullName;
        const safePath = sanitizeRelativePath(relative);
        if (!safePath || safePath.startsWith('__MACOSX') || safePath.startsWith('.git/')) continue;

        const isText = /\.(html|htm|css|js|mjs|json|svg|txt|xml)$/i.test(safePath);
        if (isText) {
          const content = await entry.async('string');
          extracted.push({ path: safePath, content, isBinary: false, mimeType: 'text/plain' });
        } else {
          const base64 = await entry.async('base64');
          const ext = safePath.split('.').pop()?.toLowerCase() || 'png';
          const mime = ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : `image/${ext}`;
          extracted.push({ path: safePath, content: `data:${mime};base64,${base64}`, isBinary: true, mimeType: mime });
        }
      }

      if (!extracted.some((f) => f.path === 'index.html')) {
        showToast('Error: ZIP must contain index.html');
        return;
      }

      updateCurrentProject((p) => ({ ...p, files: extracted }));
      setActiveFilePath('index.html');
      showToast(`Imported ${extracted.length} files from ZIP`);
    } catch {
      showToast('Failed to extract ZIP archive');
    }
    e.target.value = '';
  };

  const handleExportProject = async () => {
    if (!currentProject) return;
    try {
      const zip = new JSZip();
      const { iconBase64, ...cfg } = currentProject.config;
      zip.file(PROJECT_MANIFEST, JSON.stringify({ format: 1, exportedAt: new Date().toISOString(), config: cfg }, null, 2));
      if (iconBase64) zip.file('icon.png', iconBase64.replace(/^data:[^;]+;base64,/, ''), { base64: true });
      for (const f of currentProject.files) {
        if (f.isBinary) zip.file(`www/${f.path}`, f.content.replace(/^data:[^;]+;base64,/, ''), { base64: true });
        else zip.file(`www/${f.path}`, f.content);
      }
      const blob = await zip.generateAsync({ type: 'blob' });
      const slug = currentProject.config.appName.replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '') || 'project';
      downloadBlob(blob, `${slug}-project.zip`);
      showToast('Project ZIP exported');
    } catch {
      showToast('Export failed');
    }
  };

  const handleIconUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      updateCurrentProject((p) => ({
        ...p,
        config: { ...p.config, iconBase64: reader.result as string },
      }));
      showToast('App Icon updated');
    };
    reader.readAsDataURL(file);
  };

  const startBuild = async (project: ApkProject, opts?: { noBump?: boolean }) => {
    if (!project) return;
    // Automatic version bump: only when the version was NOT changed since the last build
    if (!opts?.noBump) {
      const c = project.config;
      const lastName =
        c.lastBuiltVersionName ??
        buildMetas.find((m) => m.projectId === project.id)?.versionName;
      const lastCode = c.lastBuiltVersionCode;
      let name = c.versionName;
      let code = c.versionCode;
      if (lastName && name === lastName) name = bumpVersionName(name);
      if (lastCode !== undefined ? code <= lastCode : name !== c.versionName) {
        code = lastCode !== undefined ? lastCode + 1 : code + 1;
      }
      if (name !== c.versionName || code !== c.versionCode) {
        project = { ...project, config: { ...c, versionName: name, versionCode: code } };
        showToast(`Version updated to ${name} (${code})`);
      }
    }
    if (!validatePackageId(project.config.packageId)) {
      setActiveTab('settings');
      showToast('Fix invalid Package ID before building');
      return;
    }
    if (!project.config.appName.trim()) {
      setActiveTab('settings');
      showToast('Enter an app name before building');
      return;
    }
    const isLink = isLinkSource(project.config);
    const isBoth = project.config.sourceType === 'both';
    let buildConfig: ProjectConfig = project.config;
    const uiCheck = sanitizeUiConfig(project.config);
    if (!uiCheck.ui) {
      setCfgTab(/^Permissions/.test(uiCheck.error || '') ? 'access' : 'ads');
      setActiveTab('settings');
      showToast(uiCheck.error || 'Check the app settings');
      return;
    }
    if (isLink) {
      const r = resolveAppUrl(project.config.appUrl);
      if (!r.url) {
        setActiveTab('editor');
        showToast(r.error || 'Enter your website link first');
        return;
      }
      buildConfig = { ...project.config, appUrl: r.url, internetPermission: true };
    }
    const fmt: OutputFormat = project.config.outputFormat === 'aab' ? 'aab' : 'apk';
    if (fmt === 'aab' && project.config.buildType !== 'release') {
      setActiveTab('settings');
      showToast('AAB needs "Signed Release" build type');
      return;
    }

    setIsTriggering(true);
    setBuildError(null);
    setBuildStatus(null);
    setBuildId(null);

    try {
      const res = await fetch('/api/build', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-app-password': password },
        body: JSON.stringify({ config: buildConfig, files: isBoth ? project.files.filter((f) => /\.(css|js)$/i.test(f.path) || f.path === 'offline.html') : isLink ? [] : project.files }),
      });

      const data = await res.json();
      if (!res.ok) {
        if (res.status === 401) {
          setIsUnlocked(false);
          localStorage.removeItem(AUTH_KEY);
        }
        throw new Error(data.error || 'Failed to start cloud build');
      }

      const meta: BuildMeta = {
        buildId: data.buildId,
        projectId: project.id,
        appName: project.config.appName,
        versionName: project.config.versionName,
        buildType: project.config.buildType,
        outputFormat: fmt,
        at: Date.now(),
      };
      setBuildMetas((prev) => {
        const next = [meta, ...prev].slice(0, 50);
        try { localStorage.setItem(META_KEY, JSON.stringify(next)); } catch {}
        return next;
      });

      {
        const patch = {
          versionName: project.config.versionName,
          versionCode: project.config.versionCode,
          lastBuiltVersionName: project.config.versionName,
          lastBuiltVersionCode: project.config.versionCode,
        };
        saveProjectsToStorage(
          projectsRef.current.map((p) => (p.id === project.id ? { ...p, updatedAt: Date.now(), config: { ...p.config, ...patch } } : p))
        );
      }

      setBuildId(data.buildId);
      setBuildStatus({
        runId: 0,
        status: 'queued',
        conclusion: null,
        htmlUrl: '',
        currentStage: 'Uploading Project & Dispatching Cloud Runner...',
        steps: [],
      });
    } catch (err: unknown) {
      setBuildError(err instanceof Error ? err.message : 'Build request failed');
    } finally {
      setIsTriggering(false);
    }
  };

  const handleStartBuild = () => {
    if (currentProject) startBuild(currentProject);
  };

  const loadHistory = async () => {
    if (!password) return;
    setHistoryLoading(true);
    setHistoryError(null);
    try {
      const res = await fetch('/api/history', { headers: { 'x-app-password': password } });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 401) {
          setIsUnlocked(false);
          localStorage.removeItem(AUTH_KEY);
        }
        throw new Error(data.error || 'Failed to load history');
      }
      setHistoryItems(data.items || []);
    } catch (err: unknown) {
      setHistoryError(err instanceof Error ? err.message : 'Failed to load history');
    } finally {
      setHistoryLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'build' && isUnlocked && password) loadHistory();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, isUnlocked]);

  useEffect(() => {
    if (buildStatus?.status === 'completed') loadHistory();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buildStatus?.status]);

  useEffect(() => {
    if (!buildId || buildStatus?.status === 'completed') return;
    const interval = setInterval(async () => {
      try {
        const res = await fetch(`/api/status?buildId=${encodeURIComponent(buildId)}`, {
          headers: { 'x-app-password': password },
        });
        if (!res.ok) return;
        const data: BuildStatusResponse = await res.json();
        setBuildStatus(data);
        if (data.status === 'completed') clearInterval(interval);
      } catch {}
    }, 4500);
    return () => clearInterval(interval);
  }, [buildId, buildStatus?.status, password]);

  const downloadArtifact = async (artifactId: number, baseName: string, kind: OutputFormat) => {
    setDownloadingId(artifactId);
    try {
      const safeName = baseName.replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '') || 'app';
      const res = await fetch(
        `/api/download?artifactId=${artifactId}&name=${encodeURIComponent(safeName)}`,
        { headers: { 'x-app-password': password } }
      );
      if (!res.ok) throw new Error('Failed to download file (it may have expired)');
      const ext = res.headers.get('X-File-Ext') || kind;
      const blob = await res.blob();
      downloadBlob(blob, `${safeName}.${ext}`);
      showToast(ext === 'aab' ? 'AAB download started!' : 'APK download started!');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Download error');
    } finally {
      setDownloadingId(null);
    }
  };

  const handleDownloadApk = () => {
    if (!buildStatus?.artifactId || !currentProject) return;
    const meta = buildMetas.find((m) => m.buildId === buildId);
    const name = meta
      ? `${meta.appName}-v${meta.versionName}`
      : `${currentProject.config.appName}-v${currentProject.config.versionName}`;
    downloadArtifact(buildStatus.artifactId, name, buildStatus.outputKind || meta?.outputFormat || 'apk');
  };

  const handleRebuild = (meta: BuildMeta) => {
    const proj = projects.find((p) => p.id === meta.projectId);
    if (!proj) {
      showToast('Original project no longer exists');
      return;
    }
    setActiveProjectId(proj.id);
    setActiveTab('build');
    startBuild({ ...proj, config: { ...proj.config, buildType: meta.buildType, outputFormat: meta.outputFormat } }, { noBump: true });
  };

  const handleDeleteProject = () => {
    if (!currentProject) return;
    if (!confirm(`Delete "${currentProject.config.appName || 'this project'}"? This cannot be undone.`)) return;
    const remaining = projects.filter((p) => p.id !== currentProject.id);
    saveProjectsToStorage(remaining);
    setActiveProjectId(remaining[0]?.id ?? '');
    setActiveFilePath(remaining[0]?.files[0]?.path || 'index.html');
    setActiveTab('editor');
    showToast('Project deleted');
  };

  const handleLock = () => {
    flushStorage();
    localStorage.removeItem(AUTH_KEY);
    setPassword('');
    setAuthInput('');
    setIsUnlocked(false);
  };

  if (!isUnlocked) {
    return (
      <div className="h-full overflow-y-auto bg-zinc-950">
        <div className="relative flex min-h-full items-center justify-center p-5">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-[radial-gradient(60%_100%_at_50%_0%,rgba(16,185,129,0.18),transparent)]" />
          <form onSubmit={handleUnlock} className="card relative w-full max-w-sm space-y-5 p-6">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-400 to-emerald-600 text-zinc-950 shadow-[0_10px_30px_-10px_rgba(16,185,129,0.8)]">
              <Zap className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight">Zappeg</h1>
              <p className="mt-0.5 text-sm font-medium text-emerald-400">{APP_TAGLINE}</p>
              <p className="mt-3 text-sm text-zinc-400">Enter your access password to continue.</p>
            </div>
            <input
              type="password"
              value={authInput}
              onChange={(e) => setAuthInput(e.target.value)}
              placeholder="APP_ACCESS_PASSWORD"
              className="input !py-3 !text-base"
              required
            />
            <button type="submit" className="btn btn-primary btn-md w-full !py-3.5 !text-base">
              Unlock Builder
            </button>
          </form>
        </div>
      </div>
    );
  }

  const cfg: ProjectConfig = currentProject?.config ?? defaultConfig('');
  const tabNow: TabId | null = currentProject ? activeTab : null;
  const outputFormat: OutputFormat = cfg.outputFormat === 'aab' ? 'aab' : 'apk';
  const iconScale = cfg.iconScale ?? DEFAULT_ICON_SCALE;
  const splashEnabled = Boolean(cfg.splashEnabled);
  const splashColor = cfg.splashColor ?? DEFAULT_SPLASH_COLOR;
  const splashDuration = cfg.splashDuration ?? DEFAULT_SPLASH_DURATION;
  const orientation: Orientation = cfg.orientation ?? 'auto';
  const permissions: string[] = cfg.permissions ?? [];
  const isLinkMode = isLinkSource(cfg);
  const isBothMode = cfg.sourceType === 'both';
  const isLinkOnly = cfg.sourceType === 'url';
  const cfgTabNow: CfgTab = cfgTab;
  const ads: AdItem[] = cfg.ads ?? [];
  const updateAd = (id: string, patch: Partial<AdItem>) => setConfig({ ads: ads.map((a) => (a.id === id ? { ...a, ...patch } : a)) });
  const addAd = (type: AdType) => {
    if (ads.length >= MAX_ADS) return showToast(`At most ${MAX_ADS} ads`);
    const ad = newAd(type);
    setConfig({ ads: [...ads, ad] });
    setOpenAdId(ad.id);
  };
  const removeAd = (id: string) => {
    if (!confirm('Delete this ad?')) return;
    setConfig({ ads: ads.filter((a) => a.id !== id) });
  };
  const duplicateAd = (id: string) => {
    const src = ads.find((a) => a.id === id);
    if (!src || ads.length >= MAX_ADS) return;
    const copy: AdItem = { ...src, id: newAd(src.type).id, name: `${src.name} copy`.slice(0, 40) };
    setConfig({ ads: [...ads, copy] });
    setOpenAdId(copy.id);
  };
  const linkCheck = resolveAppUrl(cfg.appUrl);
  const isBuilding = isTriggering || buildStatus?.status === 'in_progress' || buildStatus?.status === 'queued';

  return (
    <div className="flex h-full flex-col overflow-hidden bg-zinc-950">
      <header className="shrink-0 border-b border-white/[0.06] bg-zinc-950/85 pt-safe backdrop-blur-xl">
        <div className="flex items-center justify-between gap-3 px-4 py-2.5">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 to-emerald-600 text-zinc-950 shadow-[0_8px_20px_-8px_rgba(16,185,129,0.8)]">
              <Zap className="h-5 w-5" />
            </div>
            <div className="relative min-w-0">
              <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-zinc-500">Zappeg</div>
              {currentProject ? (
                <>
                  <select
                    aria-label="Project"
                    value={currentProject.id}
                    onChange={(e) => {
                      const p = projects.find((x) => x.id === e.target.value);
                      if (p) {
                        setActiveProjectId(p.id);
                        setActiveFilePath(p.files[0]?.path || 'index.html');
                      }
                    }}
                    className="max-w-[140px] appearance-none truncate bg-transparent pr-5 text-[15px] font-semibold leading-tight text-zinc-100 outline-none"
                  >
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>{p.config.appName.trim() || 'Untitled app'}</option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none absolute bottom-1 right-0 h-4 w-4 text-zinc-500" />
                </>
              ) : (
                <div className="text-[15px] font-semibold leading-tight text-zinc-100">No project yet</div>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button onClick={() => openNewProject()} aria-label="New project" className="btn btn-secondary btn-icon">
              <Plus className="h-4 w-4" />
            </button>
            {currentProject && (
              <button
                onClick={() => { flushStorage(); showToast('Project saved on this device'); }}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${saveState === 'saved' ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300' : 'border-amber-500/25 bg-amber-500/10 text-amber-300'}`}
              >
                {saveState === 'saved' ? <Save className="h-3.5 w-3.5" /> : <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {saveState === 'saved' ? 'Saved' : 'Saving'}
              </button>
            )}
            <button
              onClick={() => setMenuOpen(!menuOpen)}
              aria-label="Menu"
              aria-expanded={menuOpen}
              className={`relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-colors duration-300 ${menuOpen ? 'border-emerald-500/40 bg-emerald-500/15' : 'border-white/[0.08] bg-zinc-800/80'}`}
            >
              <span className="relative block h-3.5 w-[18px]">
                <span className={`menu-bar absolute left-0 top-0 h-[2px] w-full rounded-full bg-zinc-100 ${menuOpen ? 'translate-y-[6px] rotate-45' : ''}`} />
                <span className={`menu-bar absolute left-0 top-[6px] h-[2px] rounded-full bg-zinc-100 ${menuOpen ? 'w-0 opacity-0' : 'w-3/4'}`} />
                <span className={`menu-bar absolute left-0 top-[12px] h-[2px] w-full rounded-full bg-zinc-100 ${menuOpen ? '-translate-y-[6px] -rotate-45' : ''}`} />
              </span>
            </button>
          </div>
        </div>
      </header>

      {menuOpen && (
        <>
          <div className="fixed inset-0 z-[65] animate-fade-in bg-black/40 backdrop-blur-[2px]" onClick={() => setMenuOpen(false)} />
          <div className="fixed right-3 top-[calc(env(safe-area-inset-top,0px)+62px)] z-[70] w-[19rem] max-w-[calc(100vw-24px)] origin-top-right animate-menu-in overflow-hidden rounded-3xl border border-white/10 bg-zinc-900/95 p-2 shadow-[0_24px_60px_-12px_rgba(0,0,0,0.6)] backdrop-blur-xl">
            <div className="flex items-center gap-3 px-3 pb-3 pt-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-400 to-emerald-600 text-zinc-950 shadow-[0_8px_20px_-8px_rgba(16,185,129,0.8)]">
                <Zap className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="text-base font-bold tracking-tight text-zinc-100">Zappeg</div>
                <div className="truncate text-[11px] text-zinc-500">{APP_TAGLINE}</div>
              </div>
            </div>

            <div className="px-2 pb-2">
              <div className="mb-1.5 px-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-500">Theme</div>
              <div className="relative grid grid-cols-3 rounded-2xl bg-zinc-800/70 p-1">
                <span
                  className="pointer-events-none absolute bottom-1 left-1 top-1 w-[calc((100%-8px)/3)] rounded-xl bg-emerald-500 shadow-[0_6px_16px_-6px_rgba(16,185,129,0.8)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                  style={{ transform: `translateX(${(['light', 'dark', 'system'] as ThemePref[]).indexOf(themePref) * 100}%)` }}
                />
                {([
                  { id: 'light', label: 'Light', Icon: Sun },
                  { id: 'dark', label: 'Dark', Icon: Moon },
                  { id: 'system', label: 'Auto', Icon: Monitor },
                ] as { id: ThemePref; label: string; Icon: typeof Sun }[]).map(({ id, label, Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => chooseTheme(id)}
                    className={`relative z-10 flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition-colors duration-300 ${themePref === id ? 'text-zinc-950' : 'text-zinc-400'}`}
                  >
                    <Icon className="h-3.5 w-3.5" /> {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="my-1 h-px bg-white/[0.06]" />
            {[
              ...(currentProject ? [{ icon: Settings, label: 'Project settings', run: () => setActiveTab('settings') }] : []),
              { icon: ShieldCheck, label: 'Privacy Policy', run: () => setLegalDoc(PRIVACY) },
              { icon: FileText, label: 'Terms of Use', run: () => setLegalDoc(TERMS) },
              { icon: Info, label: 'About Zappeg', run: () => setLegalDoc(ABOUT) },
              { icon: LogOut, label: 'Lock app', run: handleLock },
            ].map((item, i) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => { setMenuOpen(false); item.run(); }}
                  style={{ animationDelay: `${90 + i * 45}ms` }}
                  className="group flex w-full animate-item-in items-center gap-3 rounded-2xl px-3 py-3 text-left text-sm font-medium text-zinc-200 transition-colors hover:bg-white/[0.06] active:bg-white/10"
                >
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-zinc-800/80 text-zinc-400 transition-colors group-hover:bg-emerald-500/15 group-hover:text-emerald-400">
                    <Icon className="h-4 w-4" />
                  </span>
                  {item.label}
                </button>
              );
            })}
            <div className="px-3 pb-2 pt-2 text-[10px] text-zinc-600">Zappeg v{APP_VERSION}</div>
          </div>
        </>
      )}

      {legalDoc && (
        <div className="fixed inset-0 z-[80] flex animate-fade-in items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center" onClick={() => setLegalDoc(null)}>
          <div className="max-h-[86%] w-full max-w-md animate-sheet-in overflow-y-auto rounded-t-[28px] border border-white/[0.08] bg-zinc-900 p-5 pb-8 shadow-2xl sm:rounded-[28px]" onClick={(e) => e.stopPropagation()}>
            <div className="mx-auto -mt-1 mb-3 h-1 w-10 rounded-full bg-zinc-700 sm:hidden" />
            <div className="mb-1 flex items-center justify-between">
              <h2 className="text-lg font-bold tracking-tight">{legalDoc.title}</h2>
              <button onClick={() => setLegalDoc(null)} aria-label="Close" className="btn btn-secondary btn-icon"><X className="h-4 w-4" /></button>
            </div>
            {legalDoc.updated && <p className="mb-4 text-xs text-zinc-500">{legalDoc.updated}</p>}
            <div className="space-y-4">
              {legalDoc.sections.map((sec) => (
                <div key={sec.heading}>
                  <h3 className="mb-1 text-sm font-semibold text-zinc-100">{sec.heading}</h3>
                  <p className="whitespace-pre-line text-sm leading-relaxed text-zinc-400">{sec.body}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className="pointer-events-none fixed left-1/2 top-20 z-[90] -translate-x-1/2 animate-fade-in rounded-full border border-white/10 bg-zinc-800/95 px-4 py-2.5 text-xs font-medium text-zinc-100 shadow-2xl backdrop-blur">
          {toast}
        </div>
      )}

      {showNewProject && (
        <div className="fixed inset-0 z-50 flex animate-fade-in items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center" onClick={() => setShowNewProject(false)}>
          <div
            className="max-h-[90%] w-full max-w-md animate-sheet-in space-y-5 overflow-y-auto rounded-t-[28px] border border-white/[0.08] bg-zinc-900 p-5 pb-8 shadow-2xl sm:rounded-[28px]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto -mt-1 h-1 w-10 rounded-full bg-zinc-700 sm:hidden" />
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold tracking-tight">New project</h2>
              <button onClick={() => setShowNewProject(false)} aria-label="Close" className="btn btn-secondary btn-icon">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div>
              <label className="field-label">App name</label>
              <input
                type="text"
                value={newProjectName}
                maxLength={50}
                placeholder="My app"
                onChange={(e) => setNewProjectName(e.target.value)}
                className="input !text-base"
              />
            </div>
            <div>
              <div className="field-label">How do you want to build it?</div>
              <div className="space-y-2">
                {([
                  { id: 'url', emoji: '🔗', title: 'Website link', desc: 'Paste a link, get an app. No code needed.' },
                  { id: 'code', emoji: '</>', title: 'Code', desc: 'Build from your own HTML, CSS and JavaScript.' },
                  { id: 'both', emoji: '⚡', title: 'Link + Code', desc: 'Your website plus your own CSS / JS added on top.' },
                ] as { id: SourceType; emoji: string; title: string; desc: string }[]).map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => setNewProjectSource(o.id)}
                    className={`flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition ${newProjectSource === o.id ? 'seg-on' : 'seg-off'}`}
                  >
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-zinc-800/80 text-lg font-bold">{o.emoji}</span>
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-zinc-100">{o.title}</span>
                      <span className="block text-xs text-zinc-400">{o.desc}</span>
                    </span>
                  </button>
                ))}
              </div>
            </div>
            {(newProjectSource === 'url' || newProjectSource === 'both') && (
              <div className="animate-fade-in">
                <label className="field-label">Website link</label>
                <input
                  type="url"
                  inputMode="url"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  value={newProjectUrl}
                  onChange={(e) => setNewProjectUrl(e.target.value)}
                  placeholder="https://example.com"
                  className="input !text-base"
                />
              </div>
            )}
            {newProjectSource === 'code' && (
              <div className="animate-fade-in">
                <div className="field-label">Template</div>
                <div className="space-y-2">
                  {TEMPLATES.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setNewProjectTemplate(t.id)}
                      className={`flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition ${newProjectTemplate === t.id ? 'seg-on' : 'seg-off'}`}
                    >
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-zinc-800/80 text-2xl">{t.emoji}</span>
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold text-zinc-100">{t.name}</span>
                        <span className="block text-xs text-zinc-400">{t.description}</span>
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
            <button onClick={createProject} disabled={!newProjectSource} className="btn btn-primary btn-lg w-full">
              {newProjectSource ? 'Create project' : 'Choose an option above'}
            </button>
          </div>
        </div>
      )}

      <main className="flex-1 overflow-y-auto">
        {isLoaded && !currentProject && (
          <div className="mx-auto flex min-h-full w-full max-w-md flex-col justify-center gap-6 p-5">
            <div className="text-center">
              <div className="mx-auto flex h-20 w-20 animate-float items-center justify-center rounded-3xl bg-gradient-to-br from-emerald-400 to-emerald-600 text-zinc-950 shadow-[0_18px_40px_-14px_rgba(16,185,129,0.9)]">
                <Zap className="h-10 w-10" />
              </div>
              <h1 className="mt-5 text-2xl font-bold tracking-tight">Welcome to Zappeg</h1>
              <p className="mt-1.5 text-sm text-zinc-400">{APP_TAGLINE}</p>
            </div>
            <div className="space-y-2.5">
              {([
                { id: 'url', emoji: '🔗', title: 'Website link', desc: 'Paste a link, get an app.' },
                { id: 'code', emoji: '</>', title: 'Code', desc: 'Build from your own HTML, CSS and JS.' },
                { id: 'both', emoji: '⚡', title: 'Link + Code', desc: 'Your website plus your own code on top.' },
              ] as { id: SourceType; emoji: string; title: string; desc: string }[]).map((o, i) => (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => openNewProject(o.id)}
                  style={{ animationDelay: `${i * 70}ms` }}
                  className="card flex w-full animate-item-in items-center gap-3 text-left transition active:scale-[0.99]"
                >
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-zinc-800/80 text-xl font-bold">{o.emoji}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-zinc-100">{o.title}</span>
                    <span className="block text-xs text-zinc-400">{o.desc}</span>
                  </span>
                  <Plus className="h-4 w-4 text-zinc-500" />
                </button>
              ))}
            </div>
          </div>
        )}
        {tabNow === 'editor' && isLinkOnly && (
          <div className="space-y-4 p-4 pb-10">
            <div className="card space-y-4">
              <h2 className="section-title"><Link2 className="h-3.5 w-3.5" /> Website link</h2>
              <div>
                <label className="field-label">App URL</label>
                <input
                  type="url"
                  inputMode="url"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  value={cfg.appUrl ?? ''}
                  onChange={(e) => setConfig({ appUrl: e.target.value })}
                  placeholder="https://example.com"
                  className="input !text-base"
                />
                {(cfg.appUrl ?? '').trim() && linkCheck.error && (
                  <p className="mt-1.5 text-xs text-rose-400">{linkCheck.error}</p>
                )}
                {linkCheck.url && (
                  <p className="mt-1.5 break-all font-mono text-[11px] text-emerald-400">{linkCheck.url}</p>
                )}
              </div>
              <p className="text-xs leading-relaxed text-zinc-400">
                No code needed. The APK opens this link inside a native Android app. Set the name, icon, splash screen and permissions in the Config tab, then tap Build.
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={!linkCheck.url}
                  onClick={() => linkCheck.url && window.open(linkCheck.url, '_blank', 'noopener,noreferrer')}
                  className="btn btn-secondary btn-md disabled:opacity-40"
                >
                  <ExternalLink className="h-4 w-4" /> Open link
                </button>
                <button type="button" onClick={() => setActiveTab('build')} className="btn btn-primary btn-md">
                  <Hammer className="h-4 w-4" /> Go to Build
                </button>
              </div>
            </div>
          </div>
        )}

        {tabNow === 'editor' && !isLinkOnly && (
          <div className="flex flex-col h-full">
            {isBothMode && (
              <div className="shrink-0 border-b border-white/[0.06] bg-zinc-950 px-3 py-2">
                <div className="flex items-center gap-2">
                  <Link2 className="h-4 w-4 shrink-0 text-emerald-400" />
                  <input
                    type="url"
                    inputMode="url"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    value={cfg.appUrl ?? ''}
                    onChange={(e) => setConfig({ appUrl: e.target.value })}
                    placeholder="https://your-website.com"
                    className="input !py-2 !text-sm"
                  />
                </div>
                {(cfg.appUrl ?? '').trim() && linkCheck.error && <p className="mt-1 pl-6 text-xs text-rose-400">{linkCheck.error}</p>}
                <p className="mt-1 pl-6 text-[11px] text-zinc-500">Your .css and .js files below are added to every page of this website.</p>
              </div>
            )}
            <div className="flex shrink-0 items-center gap-1.5 overflow-x-auto border-b border-white/[0.06] bg-zinc-950 px-3 py-2">
              {currentProject.files.filter((f) => !f.isBinary).map((f) => (
                <button
                  key={f.path}
                  onClick={() => setActiveFilePath(f.path)}
                  className={`whitespace-nowrap rounded-lg px-3 py-1.5 font-mono text-xs transition ${activeFilePath === f.path ? 'bg-emerald-500/15 font-semibold text-emerald-300 ring-1 ring-emerald-500/30' : 'bg-zinc-900 text-zinc-400 hover:text-zinc-200'}`}
                >
                  {f.path}
                </button>
              ))}
            </div>

            {currentFile && !currentFile.isBinary ? (
              <CodeEditor
                fileKey={`${currentProject.id}:${currentFile.path}`}
                value={currentFile.content}
                lang={langFromPath(currentFile.path)}
                onChange={(val) => {
                  const path = currentFile.path;
                  updateCurrentProject((p) => ({
                    ...p,
                    files: p.files.map((f) => (f.path === path ? { ...f, content: val } : f)),
                  }));
                }}
              />
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center p-6 text-center text-zinc-400">
                <ImageIcon className="w-10 h-10 mb-2 text-zinc-600" />
                <p className="text-sm">Binary asset selected ({activeFilePath}).</p>
              </div>
            )}
          </div>
        )}

        {tabNow === 'files' && isLinkOnly && (
          <div className="p-4">
            <div className="card space-y-3 text-center">
              <FolderOpen className="mx-auto h-8 w-8 text-zinc-600" />
              <p className="text-sm text-zinc-300">Link mode needs no files.</p>
              <p className="text-xs text-zinc-500">To build from HTML/CSS/JS files, create a new project and choose Code.</p>
            </div>
          </div>
        )}

        {tabNow === 'files' && !isLinkOnly && (
          <div className="p-4 space-y-4">
            <div className="grid grid-cols-2 gap-2">
              <button onClick={handleCreateFile} className="card flex flex-col items-center justify-center gap-2 !p-4 text-xs font-medium text-zinc-200 transition active:scale-[0.98] hover:border-white/15">
                <Plus className="w-5 h-5 text-emerald-400" /> New File
              </button>
              <button onClick={() => fileUploadRef.current?.click()} className="card flex flex-col items-center justify-center gap-2 !p-4 text-xs font-medium text-zinc-200 transition active:scale-[0.98] hover:border-white/15">
                <Upload className="w-5 h-5 text-sky-400" /> Upload Asset
              </button>
              <button onClick={() => zipUploadRef.current?.click()} className="card flex flex-col items-center justify-center gap-2 !p-4 text-xs font-medium text-zinc-200 transition active:scale-[0.98] hover:border-white/15">
                <FileArchive className="w-5 h-5 text-amber-400" /> Import ZIP
              </button>
              <button onClick={handleExportProject} className="card flex flex-col items-center justify-center gap-2 !p-4 text-xs font-medium text-zinc-200 transition active:scale-[0.98] hover:border-white/15">
                <PackageOpen className="w-5 h-5 text-emerald-400" /> Export Project ZIP
              </button>
            </div>
            <input ref={fileUploadRef} type="file" multiple className="hidden" onChange={handleAssetUpload} />
            <input ref={zipUploadRef} type="file" accept=".zip" className="hidden" onChange={handleZipImport} />
            <div className="card divide-y divide-white/[0.06] !p-0 overflow-hidden">
              {currentProject.files.map((file) => (
                <div key={file.path} className="flex items-center justify-between px-4 py-3 transition hover:bg-white/[0.02]">
                  <button
                    onClick={() => { setActiveFilePath(file.path); if (!file.isBinary) setActiveTab('editor'); }}
                    className="flex items-center gap-3 min-w-0 text-left flex-1"
                  >
                    {file.isBinary ? <ImageIcon className="w-4 h-4 text-purple-400 shrink-0" /> : <Code2 className="w-4 h-4 text-emerald-400 shrink-0" />}
                    <span className="text-sm font-mono truncate">{file.path}</span>
                  </button>
                  {file.path !== 'index.html' && (
                    <button
                      onClick={() => {
                        if (!confirm(`Delete ${file.path}?`)) return;
                        updateCurrentProject((p) => ({ ...p, files: p.files.filter((f) => f.path !== file.path) }));
                        if (activeFilePath === file.path) setActiveFilePath('index.html');
                      }}
                      aria-label="Delete file" className="btn btn-ghost btn-icon !h-8 !w-8 hover:!text-rose-400"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {tabNow === 'preview' && (
          <div className={previewFullScreen ? 'fixed inset-0 z-50 bg-zinc-950 flex flex-col' : 'flex flex-col h-full'}>
            <div className="flex shrink-0 items-center justify-between border-b border-white/[0.06] bg-zinc-950 px-4 py-2.5">
              <span className="section-title"><Smartphone className="h-3.5 w-3.5" /> Live preview</span>
              <div className="flex items-center gap-2">
                <button onClick={() => { buildLivePreview(); setPreviewKey((k) => k + 1); }} className="btn btn-secondary btn-sm">
                  <RefreshCw className="w-3.5 h-3.5" /> Reload
                </button>
                <button onClick={() => setPreviewFullScreen(!previewFullScreen)} aria-label="Toggle fullscreen preview" className="btn btn-secondary btn-sm !px-2">
                  {previewFullScreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                </button>
              </div>
            </div>
            {previewErrors.length > 0 && (
              <div className="shrink-0 border-b border-rose-900/60 bg-rose-950/80 px-4 py-2 font-mono text-xs text-rose-200">
                {previewErrors.map((err, i) => <div key={i}>Runtime Error: {err}</div>)}
              </div>
            )}
            {isLinkMode ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
                <Smartphone className="h-10 w-10 text-zinc-600" />
                {linkCheck.url ? (
                  <>
                    <p className="text-sm text-zinc-300">Most websites do not allow being shown inside another page, so an in-app preview is not possible for link apps.</p>
                    <p className="break-all font-mono text-xs text-emerald-400">{linkCheck.url}</p>
                    <button
                      type="button"
                      onClick={() => window.open(linkCheck.url, '_blank', 'noopener,noreferrer')}
                      className="btn btn-primary btn-md"
                    >
                      <ExternalLink className="h-4 w-4" /> Open link in browser
                    </button>
                    <p className="text-xs text-zinc-500">The built APK loads the link natively and is not affected.</p>
                  </>
                ) : (
                  <p className="text-sm text-zinc-400">Enter a website link in the first tab first.</p>
                )}
              </div>
            ) : (
              <iframe key={previewKey} title="App Live Preview" sandbox="allow-scripts allow-forms allow-modals" srcDoc={previewSrcDoc} className="flex-1 w-full bg-[#ffffff] border-0" />
            )}
          </div>
        )}

        {tabNow === 'settings' && (
          <div className="pb-10">
            <div className="sticky top-0 z-10 border-b border-white/[0.06] bg-zinc-950/90 px-4 py-2.5 backdrop-blur-xl">
              <div className="flex gap-2 overflow-x-auto">
                {([
                  { id: 'app', label: 'App', Icon: Info },
                  { id: 'look', label: 'Look', Icon: Palette },
                  { id: 'access', label: 'Access', Icon: ShieldCheck },
                  { id: 'ads', label: 'Ads', Icon: Zap },
                  { id: 'more', label: 'More', Icon: Settings },
                ] as { id: CfgTab; label: string; Icon: typeof Info }[]).map(({ id, label, Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setCfgTab(id)}
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-all duration-200 ${cfgTabNow === id ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300' : 'border-white/[0.07] bg-zinc-900/60 text-zinc-400'}`}
                  >
                    <Icon className="h-3.5 w-3.5" /> {label}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-3 p-4">
            <Section id="meta" show={cfgTabNow === 'app'} open={Boolean(openSections['meta'])} onToggle={toggleSection} icon={<Info className="h-3.5 w-3.5" />} title="Android App Metadata" summary={cfg.appName}>
              <div>
                <label className="field-label">Application Name</label>
                <input
                  type="text"
                  value={cfg.appName}
                  onChange={(e) => setConfig({ appName: e.target.value })}
                  className="input"
                />
              </div>
              <div>
                <label className="field-label">Package ID</label>
                <input
                  type="text"
                  value={cfg.packageId}
                  onChange={(e) => setConfig({ packageId: e.target.value.toLowerCase() })}
                  className="input font-mono"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="field-label">Version Name</label>
                  <input
                    type="text"
                    value={cfg.versionName}
                    onChange={(e) => setConfig({ versionName: e.target.value })}
                    className="input"
                  />
                </div>
                <div>
                  <label className="field-label">Version Code</label>
                  <input
                    type="number"
                    min={1}
                    value={cfg.versionCode}
                    onChange={(e) => setConfig({ versionCode: parseInt(e.target.value, 10) || 1 })}
                    className="input"
                  />
                </div>
              </div>
              <label className="flex items-center justify-between gap-4 border-t border-white/[0.06] pt-4">
                <div>
                  <div className="text-sm font-medium text-zinc-100">Internet Access Permission</div>
                  <div className="text-xs text-zinc-500">Allow network requests</div>
                </div>
                <input
                  type="checkbox"
                  checked={cfg.internetPermission}
                  onChange={(e) => setConfig({ internetPermission: e.target.checked })}
                  className="switch"
                />
              </label>
                        </Section>

            <Section id="output" show={cfgTabNow === 'app'} open={Boolean(openSections['output'])} onToggle={toggleSection} icon={<Layers className="h-3.5 w-3.5" />} title="Build Output" summary={`${cfg.buildType === 'release' ? 'Release' : 'Debug'} · ${outputFormat.toUpperCase()}`}>
              <div>
                <div className="field-label">Build Type</div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setConfig({ buildType: 'debug', outputFormat: 'apk' })}
                    className={`rounded-xl border p-3 text-left transition ${cfg.buildType === 'debug' ? 'seg-on' : 'seg-off'}`}
                  >
                    <div className="text-xs font-bold">Debug APK</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfig({ buildType: 'release' })}
                    className={`rounded-xl border p-3 text-left transition ${cfg.buildType === 'release' ? 'seg-on' : 'seg-off'}`}
                  >
                    <div className="text-xs font-bold">Signed Release</div>
                  </button>
                </div>
              </div>
              <div>
                <div className="field-label">File Format</div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setConfig({ outputFormat: 'apk' })}
                    className={`rounded-xl border p-3 text-left transition ${outputFormat === 'apk' ? 'seg-on' : 'seg-off'}`}
                  >
                    <div className="text-xs font-bold">APK</div>
                    <div className="text-[11px] opacity-70">Install directly</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfig({ outputFormat: 'aab', buildType: 'release' })}
                    className={`rounded-xl border p-3 text-left transition ${outputFormat === 'aab' ? 'seg-on' : 'seg-off'}`}
                  >
                    <div className="text-xs font-bold">AAB</div>
                    <div className="text-[11px] opacity-70">For Play Store (signed)</div>
                  </button>
                </div>
                {outputFormat === 'aab' && (
                  <p className="text-[11px] text-amber-300/80 mt-2">AAB needs the Signed Release type, so it was switched for you.</p>
                )}
              </div>
                        </Section>
            <Section id="update" show={cfgTabNow === 'app'} open={Boolean(openSections['update'])} onToggle={toggleSection} icon={<Layers className="h-3.5 w-3.5" />} title="In-app update" summary={cfg.updateUrl ? (cfg.updateUrl === 'auto' ? 'Auto' : 'On') : 'Off'}>
              <button
                type="button"
                onClick={() => setConfig({ updateUrl: cfg.updateUrl === 'auto' ? '' : 'auto' })}
                className={cfg.updateUrl === 'auto' ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
              >
                {cfg.updateUrl === 'auto' ? 'Automatic updates: ON' : 'Turn on automatic updates'}
              </button>
              <p className="mt-2 text-xs opacity-70">
                ON: every Signed Release APK build is published automatically and installed apps update themselves. Nothing else to do. Needs a public GitHub repo.
              </p>
              <input
                type="text"
                value={cfg.updateUrl ?? ''}
                onChange={(e) => setConfig({ updateUrl: e.target.value })}
                placeholder="auto  (or your own https://.../update.json)"
                className="input mt-2"
              />
              <p className="mt-2 text-xs opacity-70">Needs Signed Release + APK. Leave empty to turn off.</p>
            </Section>

            <Section id="icon" show={cfgTabNow === 'look'} open={Boolean(openSections['icon'])} onToggle={toggleSection} icon={<Palette className="h-3.5 w-3.5" />} title="Icon" summary={cfg.iconBase64 ? 'Custom' : 'Default'}>
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm font-medium text-zinc-100">Launcher Icon</div>
                  <div className="text-xs text-zinc-500">Square PNG, 512x512+ (your image is used as-is, no added colour)</div>
                </div>
                <button onClick={() => iconUploadRef.current?.click()} className="btn btn-secondary btn-sm">Choose PNG</button>
                <input ref={iconUploadRef} type="file" accept="image/png" className="hidden" onChange={handleIconUpload} />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs text-zinc-400">Icon size on launcher</span>
                  <span className="text-xs font-mono text-emerald-400">{iconScale}%</span>
                </div>
                <input
                  type="range"
                  min={50}
                  max={100}
                  step={1}
                  value={iconScale}
                  onChange={(e) => setConfig({ iconScale: parseInt(e.target.value, 10) })}
                  className="range"
                />
                <div className="flex justify-between text-[10px] text-zinc-500">
                  <span>Smaller</span>
                  <span>Bigger</span>
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-500">
                  66% fits the launcher shape exactly, like normal apps. Lower = more space around the logo, higher = edges get cropped. Applies to opaque icons; transparent PNGs are used as-is.
                </p>
              </div>
              {cfg.iconBase64 ? (
                <div className="flex items-center justify-center gap-6 py-2">
                  {[{ label: 'Round', radius: '50%' }, { label: 'Squircle', radius: '28%' }].map((shape) => (
                    <div key={shape.label} className="text-center">
                      <div
                        className="relative overflow-hidden mx-auto"
                        style={{ width: 72, height: 72, borderRadius: shape.radius, background: iconBg }}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={cfg.iconBase64}
                          alt=""
                          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', filter: 'blur(8px)', transform: 'scale(1.4)' }}
                        />
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={cfg.iconBase64}
                          alt=""
                          style={{
                            position: 'absolute',
                            width: `${(108 * iconScale) / 100}px`,
                            height: `${(108 * iconScale) / 100}px`,
                            left: '50%',
                            top: '50%',
                            transform: 'translate(-50%, -50%)',
                            objectFit: 'contain',
                          }}
                        />
                      </div>
                      <div className="text-[10px] text-zinc-500 mt-1.5">{shape.label}</div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-zinc-500">Choose a PNG icon to see a live launcher preview.</p>
              )}
                        </Section>

            <Section id="splash" show={cfgTabNow === 'look'} open={Boolean(openSections['splash'])} onToggle={toggleSection} icon={<Smartphone className="h-3.5 w-3.5" />} title="Splash Screen" summary={splashEnabled ? 'On' : 'Off'}>
              <label className="flex items-center justify-between">
                <div>
                  <div className="text-sm font-medium text-zinc-100">Show splash screen</div>
                  <div className="text-xs text-zinc-500">Colour + logo while the app opens</div>
                </div>
                <input
                  type="checkbox"
                  checked={splashEnabled}
                  onChange={(e) => setConfig({ splashEnabled: e.target.checked })}
                  className="switch"
                />
              </label>
              {splashEnabled && (
                <>
                  <div className="flex items-center gap-3">
                    <input
                      type="color"
                      value={splashColor}
                      onChange={(e) => setConfig({ splashColor: e.target.value })}
                      className="w-12 h-10 rounded-lg bg-transparent border border-zinc-700"
                      aria-label="Splash colour"
                    />
                    <input
                      type="text"
                      value={splashColor}
                      maxLength={7}
                      onChange={(e) => {
                        const v = e.target.value;
                        if (/^#[0-9a-fA-F]{0,6}$/.test(v)) setConfig({ splashColor: v });
                      }}
                      onBlur={() => {
                        if (!/^#[0-9a-fA-F]{6}$/.test(splashColor)) setConfig({ splashColor: DEFAULT_SPLASH_COLOR });
                      }}
                      className="flex-1 px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 font-mono text-sm"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs text-zinc-400">Duration</span>
                      <span className="text-xs font-mono text-emerald-400">{(splashDuration / 1000).toFixed(1)}s</span>
                    </div>
                    <input
                      type="range"
                      min={500}
                      max={5000}
                      step={100}
                      value={splashDuration}
                      onChange={(e) => setConfig({ splashDuration: parseInt(e.target.value, 10) })}
                      className="range"
                    />
                  </div>
                  <div
                    className="mx-auto flex items-center justify-center rounded-2xl border border-zinc-700"
                    style={{ width: 110, height: 190, background: /^#[0-9a-fA-F]{6}$/.test(splashColor) ? splashColor : DEFAULT_SPLASH_COLOR }}
                  >
                    {cfg.iconBase64 ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={cfg.iconBase64} alt="" style={{ width: 44, height: 44, objectFit: 'contain', borderRadius: 10 }} />
                    ) : (
                      <span className="text-[10px] text-[#ffffff99]">no icon</span>
                    )}
                  </div>
                </>
              )}
                        </Section>

            <Section id="screen" show={cfgTabNow === 'look'} open={Boolean(openSections['screen'])} onToggle={toggleSection} icon={<Smartphone className="h-3.5 w-3.5" />} title="Screen" summary={`${orientation}${cfg.fullscreen ? ' · fullscreen' : ''}`}>
              <div>
                <div className="field-label">Orientation</div>
                <div className="grid grid-cols-3 gap-2">
                  {(['auto', 'portrait', 'landscape'] as Orientation[]).map((o) => (
                    <button
                      key={o}
                      type="button"
                      onClick={() => setConfig({ orientation: o })}
                      className={`rounded-xl border py-2.5 text-xs font-semibold capitalize transition ${orientation === o ? 'seg-on' : 'seg-off'}`}
                    >
                      {o}
                    </button>
                  ))}
                </div>
              </div>
              <label className="flex items-center justify-between gap-4 border-t border-white/[0.06] pt-4">
                <div>
                  <div className="text-sm font-medium text-zinc-100">Fullscreen</div>
                  <div className="text-xs text-zinc-500">Hide the status bar</div>
                </div>
                <input
                  type="checkbox"
                  checked={Boolean(cfg.fullscreen)}
                  onChange={(e) => setConfig({ fullscreen: e.target.checked })}
                  className="switch"
                />
              </label>
                        </Section>

            <Section id="perms" show={cfgTabNow === 'access'} open={Boolean(openSections['perms'])} onToggle={toggleSection} icon={<ShieldCheck className="h-3.5 w-3.5" />} title="Extra Permissions" summary={`${permissions.length} selected`}>
              {PERMISSION_OPTIONS.filter((perm) => showAllPerms || perm.featured || permissions.includes(perm.id)).map((perm) => (
                <label key={perm.id} className="flex items-center justify-between">
                  <div>
                    <div className="text-sm font-medium text-zinc-100">{perm.label}</div>
                    <div className="text-xs text-zinc-500">{perm.hint}</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={permissions.includes(perm.id)}
                    onChange={(e) =>
                      setConfig({
                        permissions: e.target.checked
                          ? [...permissions.filter((x) => x !== perm.id), perm.id]
                          : permissions.filter((x) => x !== perm.id),
                      })
                    }
                    className="switch"
                  />
                </label>
              ))}
              <button
                type="button"
                onClick={() => setShowAllPerms(!showAllPerms)}
                className="btn btn-secondary btn-sm w-full"
              >
                {showAllPerms ? 'Show less' : `See all (${PERMISSION_OPTIONS.length})`}
              </button>
              <div className="rounded-xl bg-zinc-800/50 p-3 text-xs leading-relaxed text-zinc-400">
                Always on: vibration, network state and keep-awake. {!isLinkOnly && 'Camera, microphone, location and notifications used in your code are detected automatically.'} The app asks the user at the moment your code needs a permission.
              </div>
              <div>
                <label className="field-label">Other Android permissions</label>
                <textarea
                  value={cfg.customPermissions ?? ''}
                  onChange={(e) => setConfig({ customPermissions: e.target.value })}
                  rows={3}
                  spellCheck={false}
                  autoCapitalize="characters"
                  placeholder={'READ_CONTACTS\nBLUETOOTH_CONNECT'}
                  className="input font-mono text-xs"
                />
                <p className="mt-1.5 text-xs text-zinc-500">One per line. Any android.permission name. Your code can ask for them with ZappegApp.requestPermission(&quot;android.permission.NAME&quot;).</p>
              </div>
                        </Section>

            <Section id="behaviour" show={cfgTabNow === 'access'} open={Boolean(openSections['behaviour'])} onToggle={toggleSection} icon={<Wrench className="h-3.5 w-3.5" />} title="App behaviour" summary={cfg.protectText !== false ? 'Text protected' : 'Default'}>
              <label className="flex items-center justify-between">
                <div className="pr-3">
                  <div className="text-sm font-medium text-zinc-100">Protect UI text</div>
                  <div className="text-xs text-zinc-500">Long-press does not select buttons, titles and menus. Inputs, paragraphs, code and anything you mark with class &quot;selectable&quot; stay copyable. Your own CSS always wins.</div>
                </div>
                <input type="checkbox" checked={cfg.protectText !== false} onChange={(e) => setConfig({ protectText: e.target.checked })} className="switch" />
              </label>
              <label className="flex items-center justify-between">
                <div>
                  <div className="text-sm font-medium text-zinc-100">Loading bar</div>
                  <div className="text-xs text-zinc-500">Thin bar at the top while a page loads</div>
                </div>
                <input type="checkbox" checked={cfg.loadingBar !== false} onChange={(e) => setConfig({ loadingBar: e.target.checked })} className="switch" />
              </label>
              <label className="flex items-center justify-between">
                <div className="pr-3">
                  <div className="text-sm font-medium text-zinc-100">Pull to refresh</div>
                  <div className="text-xs text-zinc-500">Only from the top-right corner of the screen, so your website's own swipe gestures keep working everywhere else</div>
                </div>
                <input type="checkbox" checked={Boolean(cfg.pullToRefresh)} onChange={(e) => setConfig({ pullToRefresh: e.target.checked })} className="switch" />
              </label>
              {isLinkMode && (
                <>
                  <label className="flex items-center justify-between">
                    <div className="pr-3">
                      <div className="text-sm font-medium text-zinc-100">Open other websites in browser</div>
                      <div className="text-xs text-zinc-500">Links to other domains leave the app</div>
                    </div>
                    <input type="checkbox" checked={cfg.externalInBrowser !== false} onChange={(e) => setConfig({ externalInBrowser: e.target.checked })} className="switch" />
                  </label>
                  <div>
                    <label className="field-label">When the website cannot load</label>
                    <select value={cfg.offlinePage === 'android' ? 'android' : 'app'} onChange={(e) => setConfig({ offlinePage: e.target.value as 'app' | 'android' })} className="input">
                      <option value="app">Show an app-style offline screen</option>
                      <option value="android">Show Android&apos;s own error page</option>
                    </select>
                    {isBothMode && <p className="mt-1.5 text-xs text-zinc-500">Add a file named offline.html to your project to design this screen yourself (window.ZAPPEG_URL is the address that failed).</p>}
                  </div>
                </>
              )}
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm font-medium text-zinc-100">Loading colour</div>
                  <div className="text-xs text-zinc-500">Loading bar and refresh spinner</div>
                </div>
                <input type="color" value={cfg.uiAccent ?? DEFAULT_UI_ACCENT} onChange={(e) => setConfig({ uiAccent: e.target.value })} className="h-9 w-14 rounded-lg border border-white/10 bg-transparent" />
              </div>
            </Section>

            <Section id="ads" show={cfgTabNow === 'ads'} open={Boolean(openSections['ads'])} onToggle={toggleSection} icon={<Zap className="h-3.5 w-3.5" />} title="Ad manager" summary={`${ads.length} ad${ads.length === 1 ? '' : 's'}`}>
              {ads.some((a) => a.enabled && a.type.startsWith('admob')) && (
                <div>
                  <label className="field-label">AdMob App ID</label>
                  <input value={cfg.adsAppId ?? ''} onChange={(e) => setConfig({ adsAppId: e.target.value.trim() })} placeholder={TEST_ADMOB.appId} className="input font-mono text-xs" autoCapitalize="none" spellCheck={false} />
                  <p className="mt-1.5 text-xs text-zinc-500">Empty = Google test ads (safe while testing). Never click your own live ads.</p>
                </div>
              )}

              {ads.length === 0 && <p className="rounded-xl border border-dashed border-white/10 p-4 text-center text-xs text-zinc-500">No ads yet. Add as many as you like, each with its own place and timing.</p>}

              {ads.map((ad) => {
                const open = openAdId === ad.id;
                const isAdmob = ad.type.startsWith('admob');
                const fixed = ad.placement === 'top' || ad.placement === 'bottom';
                const fullscreen = ad.type === 'admob_interstitial' || ad.placement === 'popup';
                const placementLabel = ad.type === 'admob_interstitial' ? 'Full-screen' : ad.placement === 'top' ? 'Top bar' : ad.placement === 'bottom' ? 'Bottom bar' : ad.placement === 'popup' ? 'Pop-up' : 'Inside page';
                return (
                  <div key={ad.id} className={`rounded-2xl border bg-zinc-950/40 transition-colors ${ad.enabled ? 'border-white/[0.08]' : 'border-white/[0.04] opacity-60'}`}>
                    <div className="flex items-center gap-2 p-3">
                      <button type="button" onClick={() => setOpenAdId(open ? null : ad.id)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-zinc-800 text-base">{AD_EMOJI[ad.type]}</span>
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-semibold text-zinc-100">{ad.name}</span>
                          <span className="block truncate text-xs text-zinc-500">{AD_TYPE_LABELS[ad.type]} · {placementLabel}</span>
                        </span>
                      </button>
                      <input type="checkbox" checked={ad.enabled} onChange={(e) => updateAd(ad.id, { enabled: e.target.checked })} className="switch" aria-label="Ad on/off" />
                    </div>
                    {open && (
                      <div className="space-y-3 border-t border-white/[0.06] p-3">
                        <div>
                          <label className="field-label">Name</label>
                          <input value={ad.name} maxLength={40} onChange={(e) => updateAd(ad.id, { name: e.target.value })} className="input" />
                        </div>

                        {isAdmob && (
                          <div>
                            <label className="field-label">Ad unit ID</label>
                            <input value={ad.unitId} onChange={(e) => updateAd(ad.id, { unitId: e.target.value.trim() })} placeholder={ad.type === 'admob_banner' ? TEST_ADMOB.banner : TEST_ADMOB.interstitial} className="input font-mono text-xs" autoCapitalize="none" spellCheck={false} />
                            <p className="mt-1 text-xs text-zinc-500">Empty = Google test ad.</p>
                          </div>
                        )}
                        {ad.type === 'html' && (
                          <div>
                            <label className="field-label">Ad code (HTML / script)</label>
                            <textarea value={ad.html} maxLength={10000} rows={5} spellCheck={false} onChange={(e) => updateAd(ad.id, { html: e.target.value })} placeholder="Paste the code from your ad network here" className="input font-mono text-xs" />
                          </div>
                        )}
                        {ad.type === 'image' && (
                          <>
                            <div>
                              <label className="field-label">Image link</label>
                              <input value={ad.imageUrl} onChange={(e) => updateAd(ad.id, { imageUrl: e.target.value.trim() })} placeholder="https://example.com/banner.png" className="input text-xs" autoCapitalize="none" spellCheck={false} />
                            </div>
                            <div>
                              <label className="field-label">Opens when tapped</label>
                              <input value={ad.clickUrl} onChange={(e) => updateAd(ad.id, { clickUrl: e.target.value.trim() })} placeholder="https://example.com/offer" className="input text-xs" autoCapitalize="none" spellCheck={false} />
                            </div>
                          </>
                        )}

                        {ad.type !== 'admob_interstitial' && (
                          <div>
                            <label className="field-label">Where to show</label>
                            <select value={ad.placement} onChange={(e) => updateAd(ad.id, { placement: e.target.value as AdItem['placement'] })} className="input">
                              <option value="bottom">Bottom of the screen</option>
                              <option value="top">Top of the screen</option>
                              {!isAdmob && <option value="popup">Pop-up in the middle</option>}
                              {!isAdmob && <option value="inpage">Inside the website page</option>}
                            </select>
                          </div>
                        )}

                        {fixed && !isAdmob && (
                          <div>
                            <label className="field-label">Height (dp)</label>
                            <input type="number" min={30} max={500} value={ad.heightDp} onChange={(e) => updateAd(ad.id, { heightDp: Number(e.target.value) })} className="input" />
                          </div>
                        )}
                        {fixed && (
                          <label className="flex items-center justify-between">
                            <div>
                              <div className="text-sm font-medium text-zinc-100">Close button</div>
                              <div className="text-xs text-zinc-500">Let people dismiss it until the app restarts</div>
                            </div>
                            <input type="checkbox" checked={ad.closable} onChange={(e) => updateAd(ad.id, { closable: e.target.checked })} className="switch" />
                          </label>
                        )}

                        {fullscreen && (
                          <>
                            {ad.placement === 'popup' && !isAdmob && (
                              <div className="grid grid-cols-2 gap-3">
                                <div>
                                  <label className="field-label">Height (dp)</label>
                                  <input type="number" min={150} max={500} value={ad.heightDp} onChange={(e) => updateAd(ad.id, { heightDp: Number(e.target.value) })} className="input" />
                                </div>
                                <div>
                                  <label className="field-label">Close after (sec)</label>
                                  <input type="number" min={0} max={15} value={ad.closeDelaySec} onChange={(e) => updateAd(ad.id, { closeDelaySec: Number(e.target.value) })} className="input" />
                                </div>
                              </div>
                            )}
                            <div>
                              <label className="field-label">When to show</label>
                              <select value={ad.trigger} onChange={(e) => updateAd(ad.id, { trigger: e.target.value as AdItem['trigger'] })} className="input">
                                <option value="pages">Every few pages</option>
                                <option value="open">When the app opens</option>
                              </select>
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                              {ad.trigger === 'pages' ? (
                                <div>
                                  <label className="field-label">Every N pages</label>
                                  <input type="number" min={2} max={50} value={ad.every} onChange={(e) => updateAd(ad.id, { every: Number(e.target.value) })} className="input" />
                                </div>
                              ) : (
                                <div>
                                  <label className="field-label">Delay (sec)</label>
                                  <input type="number" min={0} max={120} value={ad.delaySec} onChange={(e) => updateAd(ad.id, { delaySec: Number(e.target.value) })} className="input" />
                                </div>
                              )}
                              <div>
                                <label className="field-label">Max per session</label>
                                <input type="number" min={0} max={50} value={ad.maxPerSession} onChange={(e) => updateAd(ad.id, { maxPerSession: Number(e.target.value) })} className="input" />
                              </div>
                            </div>
                            <p className="text-xs text-zinc-500">0 = no limit. Two full-screen ads are never shown less than 45 seconds apart.</p>
                          </>
                        )}

                        {ad.placement === 'inpage' && !isAdmob && (
                          <>
                            <div>
                              <label className="field-label">Page element (CSS selector)</label>
                              <input value={ad.selector} onChange={(e) => updateAd(ad.id, { selector: e.target.value })} placeholder="body, #feed, .post:first-child" className="input font-mono text-xs" autoCapitalize="none" spellCheck={false} />
                            </div>
                            <div>
                              <label className="field-label">Position</label>
                              <select value={ad.position} onChange={(e) => updateAd(ad.id, { position: e.target.value as AdItem['position'] })} className="input">
                                <option value="before">Before the element</option>
                                <option value="after">After the element</option>
                                <option value="start">Inside, at the start</option>
                                <option value="end">Inside, at the end</option>
                              </select>
                            </div>
                          </>
                        )}

                        {(ad.placement === 'inpage' || (fullscreen && ad.trigger === 'pages')) && (
                          <div>
                            <label className="field-label">Only on pages containing (optional)</label>
                            <input value={ad.urlContains} onChange={(e) => updateAd(ad.id, { urlContains: e.target.value })} placeholder="/watch or /post/" className="input text-xs" autoCapitalize="none" spellCheck={false} />
                          </div>
                        )}

                        <div className="grid grid-cols-2 gap-2 pt-1">
                          <button type="button" onClick={() => duplicateAd(ad.id)} className="btn btn-secondary btn-sm"><CopyIcon className="h-3.5 w-3.5" /> Duplicate</button>
                          <button type="button" onClick={() => removeAd(ad.id)} className="btn btn-danger btn-sm"><Trash2 className="h-3.5 w-3.5" /> Delete</button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}

              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={() => addAd('admob_banner')} className="btn btn-secondary btn-sm"><Plus className="h-3.5 w-3.5" /> AdMob banner</button>
                <button type="button" onClick={() => addAd('admob_interstitial')} className="btn btn-secondary btn-sm"><Plus className="h-3.5 w-3.5" /> AdMob full-screen</button>
                <button type="button" onClick={() => addAd('html')} className="btn btn-secondary btn-sm"><Plus className="h-3.5 w-3.5" /> HTML / script ad</button>
                <button type="button" onClick={() => addAd('image')} className="btn btn-secondary btn-sm"><Plus className="h-3.5 w-3.5" /> Image ad</button>
              </div>
              <p className="text-xs leading-relaxed text-zinc-500">
                Custom HTML ads can use any ad network&apos;s code. Website AdSense ads are not allowed inside an app, use AdMob. Follow each network&apos;s rules.
              </p>
            </Section>

            <Section id="session" show={cfgTabNow === 'more'} open={Boolean(openSections['session'])} onToggle={toggleSection} icon={<Wrench className="h-3.5 w-3.5" />} title="Project &amp; session">
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={handleLock} className="btn btn-secondary btn-md">
                  <LogOut className="h-4 w-4" /> Lock app
                </button>
                <button type="button" onClick={handleDeleteProject} className="btn btn-danger btn-md">
                  <Trash2 className="h-4 w-4" /> Delete project
                </button>
              </div>
              <p className="hint">Projects are stored on this device only. Use Files → Export Project ZIP to keep a backup.</p>
                        </Section>
            </div>
          </div>
        )}

        {tabNow === 'build' && (
          <div className="p-4 space-y-4">
            <div className="card space-y-4">
              <div>
                <h2 className="text-base font-bold">{cfg.appName}</h2>
                <p className="text-xs font-mono text-zinc-400">{cfg.packageId}</p>
                <div className="flex flex-wrap gap-1.5 mt-2">
                  <span className="chip">v{cfg.versionName} ({cfg.versionCode})</span>
                  <span className="chip">{cfg.buildType === 'release' ? 'Signed Release' : 'Debug'}</span>
                  <span className="chip chip-accent uppercase">{outputFormat}</span>
                  {isLinkMode && <span className="chip">🔗 {linkCheck.url ? new URL(linkCheck.url).hostname : 'no link'}</span>}
                </div>
              </div>
              <button
                onClick={handleStartBuild}
                disabled={isBuilding}
                className="btn btn-primary btn-lg w-full"
              >
                {isBuilding ? (
                  <><Loader2 className="w-5 h-5 animate-spin" /> Compiling in Cloud...</>
                ) : (
                  <><Hammer className="w-5 h-5" /> {outputFormat === 'aab' ? 'Build Android App Bundle (AAB)' : 'Build Android APK'}</>
                )}
              </button>
              {buildError && <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-800 text-rose-200 text-xs">{buildError}</div>}
            </div>

            {buildStatus && (
              <div className="card space-y-4">
                <div className="flex items-center justify-between">
                  <span className="section-title"><Wrench className="h-3.5 w-3.5" /> Cloud build pipeline</span>
                  {buildStatus.htmlUrl && (
                    <a href={buildStatus.htmlUrl} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-xs text-emerald-400">
                      Raw Logs <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
                <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/[0.06] p-3 text-sm font-medium text-emerald-300">
                  {buildStatus.currentStage}
                </div>
                {buildStatus.steps.map((step, idx) => (
                  <div key={idx} className="flex items-center justify-between text-xs py-1">
                    <span className="text-zinc-300 truncate pr-2">{step.name}</span>
                    {step.conclusion === 'success' ? <CheckCircle2 className="w-4 h-4 text-emerald-400" /> :
                     step.conclusion === 'failure' ? <XCircle className="w-4 h-4 text-rose-400" /> :
                     step.status === 'in_progress' ? <Loader2 className="w-4 h-4 text-amber-400 animate-spin" /> :
                     <span className="w-2 h-2 rounded-full bg-zinc-700" />}
                  </div>
                ))}

                {buildStatus.status === 'completed' && buildStatus.conclusion === 'failure' && (
                  <div className="space-y-3">
                    {buildStatus.errorHint && (
                      <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-sm leading-relaxed">
                        💡 {buildStatus.errorHint}
                      </div>
                    )}
                    {buildStatus.errorLogs ? (
                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="text-xs font-bold uppercase text-rose-300">Error details</span>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await navigator.clipboard.writeText(buildStatus.errorLogs || '');
                                showToast('Error copied');
                              } catch {
                                showToast('Copy failed');
                              }
                            }}
                            className="btn btn-secondary btn-sm"
                          >
                            <Copy className="w-3 h-3" /> Copy
                          </button>
                        </div>
                        <pre className="max-h-64 overflow-auto p-3 rounded-xl bg-zinc-950 border border-rose-900/60 text-[11px] leading-relaxed text-rose-200 whitespace-pre-wrap break-words font-mono">{buildStatus.errorLogs}</pre>
                      </div>
                    ) : (
                      <p className="text-xs text-zinc-400">Open &quot;Raw Logs&quot; above to see the full error output.</p>
                    )}
                  </div>
                )}

                {buildStatus.status === 'completed' && buildStatus.conclusion === 'success' && buildStatus.artifactId && (
                  <>
                    <button
                      onClick={handleDownloadApk}
                      disabled={downloadingId === buildStatus.artifactId}
                      className="btn btn-sky btn-lg w-full"
                    >
                      {downloadingId === buildStatus.artifactId ? <Loader2 className="w-5 h-5 animate-spin" /> : <Download className="w-5 h-5" />}
                      {buildStatus.outputKind === 'aab' ? 'Download AAB (Play Store)' : 'Download Installable APK'}
                    </button>
                    {buildStatus.outputKind === 'aab' ? (
                      <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 p-4 text-sm text-sky-100 leading-relaxed">
                        <p className="font-semibold mb-1">ℹ️ AAB ফাইল ফোনে সরাসরি ইনস্টল হয় না</p>
                        <p>এই ফাইলটি Google Play Console-এ আপলোড করার জন্য। ফোনে টেস্ট করতে চাইলে APK বিল্ড করুন।</p>
                      </div>
                    ) : (
                      <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-100 leading-relaxed">
                        <p className="font-semibold mb-1">⚠️ ইনস্টলের সময় &quot;App blocked&quot; দেখালে ভয় পাবেন না</p>
                        <p className="mb-2">এটা Google Play Protect-এর সাধারণ সতর্কবার্তা, কারণ অ্যাপটি Play Store-এর বাইরে থেকে ডাউনলোড করা।</p>
                        <ol className="list-decimal pl-5 space-y-1">
                          <li>সতর্কবার্তায় &quot;Install anyway&quot; বা &quot;More details → Install anyway&quot; চাপুন।</li>
                          <li>ইনস্টল না হলে: Play Store → প্রোফাইল ছবি → Play Protect → ⚙️ সেটিংস → &quot;Scan apps with Play Protect&quot; সাময়িক বন্ধ করুন।</li>
                          <li>ইনস্টল শেষে আবার চালু করে দিন।</li>
                        </ol>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            <div className="card space-y-3">
              <div className="flex items-center justify-between">
                <span className="section-title">
                  <HistoryIcon className="h-3.5 w-3.5" /> Build history
                </span>
                <button
                  type="button"
                  onClick={loadHistory}
                  disabled={historyLoading}
                  className="btn btn-secondary btn-sm"
                >
                  <RefreshCw className={`w-3 h-3 ${historyLoading ? 'animate-spin' : ''}`} /> Refresh
                </button>
              </div>
              {historyError && <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-800 text-rose-200 text-xs">{historyError}</div>}
              {!historyError && historyItems.length === 0 && !historyLoading && (
                <p className="text-xs text-zinc-500 text-center py-4">No builds yet.</p>
              )}
              {historyItems.map((it) => {
                const meta = buildMetas.find((m) => m.buildId === it.buildId);
                const ok = it.conclusion === 'success';
                const running = it.status !== 'completed';
                const kind: OutputFormat = it.outputKind || meta?.outputFormat || 'apk';
                const title = meta ? `${meta.appName} v${meta.versionName}` : `Build ${it.buildId ? it.buildId.slice(-5) : it.runId}`;
                return (
                  <div key={it.runId} className="space-y-2.5 rounded-xl border border-white/[0.06] bg-zinc-950/70 p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold truncate">{title}</div>
                        <div className="text-[11px] text-zinc-500">
                          {timeAgo(it.createdAt)} · {it.buildType} · {kind.toUpperCase()}
                          {it.sizeBytes ? ` · ${formatSize(it.sizeBytes)}` : ''}
                        </div>
                      </div>
                      {running ? <Loader2 className="w-4 h-4 text-amber-400 animate-spin shrink-0" /> :
                       ok ? <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" /> :
                       <XCircle className="w-4 h-4 text-rose-400 shrink-0" />}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {ok && it.artifactId && (
                        <button
                          type="button"
                          onClick={() => downloadArtifact(it.artifactId as number, meta ? `${meta.appName}-v${meta.versionName}` : `build-${it.buildId || it.runId}`, kind)}
                          disabled={downloadingId === it.artifactId}
                          className="btn btn-sky btn-sm"
                        >
                          {downloadingId === it.artifactId ? <Loader2 className="w-3 h-3 animate-spin" /> : <Download className="w-3 h-3" />} Download
                        </button>
                      )}
                      {ok && it.expired && <span className="text-[11px] text-zinc-500">File expired</span>}
                      {meta && !running && (
                        <button
                          type="button"
                          onClick={() => handleRebuild(meta)}
                          disabled={isBuilding}
                          className="btn btn-secondary btn-sm"
                        >
                          <RefreshCw className="w-3 h-3" /> Rebuild
                        </button>
                      )}
                      <a href={it.htmlUrl} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-[11px] text-zinc-400 ml-auto">
                        Logs <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </main>

      {!keyboardOpen && currentProject && (
        <nav className="grid shrink-0 grid-cols-5 border-t border-white/[0.06] bg-zinc-950/90 pb-safe backdrop-blur-xl">
          {[
            { id: 'editor', label: isLinkOnly ? 'Link' : 'Code', icon: isLinkOnly ? Link2 : Code2 },
            { id: 'files', label: 'Files', icon: FolderOpen },
            { id: 'preview', label: 'Preview', icon: Play },
            { id: 'settings', label: 'Config', icon: Settings },
            { id: 'build', label: 'Build', icon: Hammer },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button key={tab.id} onClick={() => setActiveTab(tab.id as TabId)} data-active={active} className="tab-btn">
                <span className="tab-pill">
                  <Icon className="h-5 w-5" />
                </span>
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>
      )}
    </div>
  );
}
