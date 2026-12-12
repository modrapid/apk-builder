'use client';

import React, { useState, useEffect, useRef } from 'react';
import JSZip from 'jszip';
import {
  Code2, FolderOpen, Play, Settings, Hammer, Plus, Trash2, Upload,
  FileArchive, RefreshCw, Maximize2, Minimize2, CheckCircle2, XCircle,
  Loader2, Download, Lock, ExternalLink, Image as ImageIcon, Save,
  Copy, History as HistoryIcon, PackageOpen, X,
} from 'lucide-react';
import {
  ApkProject, ProjectFile, ProjectConfig, BuildStatusResponse, BuildMeta, HistoryItem,
  OutputFormat, Orientation, PERMISSION_OPTIONS,
  DEFAULT_ICON_SCALE, DEFAULT_SPLASH_COLOR, DEFAULT_SPLASH_DURATION,
  validatePackageId, sanitizeRelativePath,
} from '@/lib/types';
import { TEMPLATES, cloneTemplateFiles, DEFAULT_FILES } from '@/lib/templates';
import { langFromPath } from '@/lib/highlight';
import CodeEditor from '@/components/CodeEditor';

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

export default function ApkBuilderApp() {
  const [password, setPassword] = useState<string>('');
  const [isUnlocked, setIsUnlocked] = useState<boolean>(false);
  const [authInput, setAuthInput] = useState<string>('');

  const [projects, setProjects] = useState<ApkProject[]>([]);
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
  const [newProjectName, setNewProjectName] = useState<string>('New Android App');
  const [newProjectTemplate, setNewProjectTemplate] = useState<string>('counter');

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

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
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
          return;
        }
      } catch {}
    }

    const initial: ApkProject = {
      id: 'proj-' + Date.now(),
      updatedAt: Date.now(),
      config: {
        appName: 'My Pocket App',
        packageId: 'com.personal.pocketapp',
        versionName: '1.0.0',
        versionCode: 1,
        internetPermission: true,
        buildType: 'debug',
      },
      files: cloneTemplateFiles('counter'),
    };
    setProjects([initial]);
    setActiveProjectId(initial.id);
  }, []);

  const currentProject = projects.find((p) => p.id === activeProjectId) || projects[0];
  const currentFile = currentProject?.files.find((f) => f.path === activeFilePath);

  const saveProjectsToStorage = (updated: ApkProject[]) => {
    setProjects(updated);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    } catch {
      showToast('Warning: Local storage quota exceeded');
    }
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
        html = html.replace(linkRegex, `<style>\n${file.content}\n</style>`);
      } else if (file.path.endsWith('.js')) {
        const scriptRegex = new RegExp(`<script[^>]+src=["'](?:\\.\\/)?${escapedPath}["'][^>]*><\\/script>`, 'gi');
        html = html.replace(scriptRegex, `<script>\n${file.content}\n<\/script>`);
      } else if (file.isBinary) {
        const attrRegex = new RegExp(`(["'])(?:\\.\\/)?${escapedPath}\\1`, 'gi');
        html = html.replace(attrRegex, `"${file.content}"`);
      }
    });

    const errorTrap = `<script>
      window.onerror = function(msg, src, line) {
        window.parent.postMessage({ type: 'PREVIEW_ERROR', message: msg + ' (Line ' + line + ')' }, '*');
      };
    <\/script>`;
    html = html.replace('<head>', `<head>\n${errorTrap}`);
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

  const createProject = () => {
    const name = newProjectName.trim().slice(0, 50) || 'New Android App';
    const newProj: ApkProject = {
      id: 'proj-' + Date.now(),
      updatedAt: Date.now(),
      config: defaultConfig(name),
      files: cloneTemplateFiles(newProjectTemplate),
    };
    saveProjectsToStorage([newProj, ...projects]);
    setActiveProjectId(newProj.id);
    setActiveFilePath('index.html');
    setActiveTab('editor');
    setShowNewProject(false);
    showToast('Created new project');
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

  const startBuild = async (project: ApkProject) => {
    if (!project) return;
    if (!validatePackageId(project.config.packageId)) {
      setActiveTab('settings');
      showToast('Fix invalid Package ID before building');
      return;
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
        body: JSON.stringify({ config: project.config, files: project.files }),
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
    startBuild({ ...proj, config: { ...proj.config, buildType: meta.buildType, outputFormat: meta.outputFormat } });
  };

  if (!isUnlocked) {
    return (
      <div className="min-h-screen flex items-center justify-center p-5 bg-zinc-950">
        <form onSubmit={handleUnlock} className="w-full max-w-sm bg-zinc-900 border border-zinc-800 rounded-2xl p-6 space-y-4">
          <div className="w-12 h-12 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
            <Lock className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold">PocketAPK Builder</h1>
            <p className="text-sm text-zinc-400 mt-1">Enter your personal access password to unlock.</p>
          </div>
          <input
            type="password"
            value={authInput}
            onChange={(e) => setAuthInput(e.target.value)}
            placeholder="APP_ACCESS_PASSWORD"
            className="w-full px-4 py-3 rounded-xl bg-zinc-950 border border-zinc-800 focus:border-emerald-500 outline-none text-base"
            required
          />
          <button type="submit" className="w-full py-3.5 rounded-xl bg-emerald-500 text-zinc-950 font-semibold text-base">
            Unlock Builder
          </button>
        </form>
      </div>
    );
  }

  if (!currentProject) return null;

  const cfg = currentProject.config;
  const outputFormat: OutputFormat = cfg.outputFormat === 'aab' ? 'aab' : 'apk';
  const iconScale = cfg.iconScale ?? DEFAULT_ICON_SCALE;
  const splashEnabled = Boolean(cfg.splashEnabled);
  const splashColor = cfg.splashColor ?? DEFAULT_SPLASH_COLOR;
  const splashDuration = cfg.splashDuration ?? DEFAULT_SPLASH_DURATION;
  const orientation: Orientation = cfg.orientation ?? 'auto';
  const permissions: string[] = cfg.permissions ?? [];
  const isBuilding = isTriggering || buildStatus?.status === 'in_progress' || buildStatus?.status === 'queued';

  return (
    <div className="flex flex-col h-dvh max-h-dvh overflow-hidden bg-zinc-950">
      <header className="flex items-center justify-between px-4 py-3 bg-zinc-900 border-b border-zinc-800 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <select
            value={currentProject.id}
            onChange={(e) => {
              const p = projects.find((x) => x.id === e.target.value);
              if (p) {
                setActiveProjectId(p.id);
                setActiveFilePath(p.files[0]?.path || 'index.html');
              }
            }}
            className="bg-zinc-800 text-zinc-100 text-sm font-semibold px-3 py-1.5 rounded-lg border border-zinc-700 truncate max-w-[180px]"
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>{p.config.appName}</option>
            ))}
          </select>
          <button
            onClick={() => {
              setNewProjectName('New Android App');
              setNewProjectTemplate('counter');
              setShowNewProject(true);
            }}
            aria-label="New project"
            className="p-2 rounded-lg bg-zinc-800 text-zinc-300"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>

        <button onClick={() => showToast('Project saved locally')} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-xs font-semibold">
          <Save className="w-3.5 h-3.5" /> Saved
        </button>
      </header>

      {toast && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 bg-zinc-800 border border-zinc-700 text-zinc-100 text-xs font-medium px-4 py-2.5 rounded-full shadow-xl">
          {toast}
        </div>
      )}

      {showNewProject && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-end sm:items-center justify-center" onClick={() => setShowNewProject(false)}>
          <div
            className="w-full max-w-md max-h-[85dvh] overflow-y-auto bg-zinc-900 border border-zinc-800 rounded-t-3xl sm:rounded-3xl p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold">New Project</h2>
              <button onClick={() => setShowNewProject(false)} aria-label="Close" className="p-2 rounded-lg bg-zinc-800 text-zinc-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs text-zinc-400 mb-1">App Name</label>
              <input
                type="text"
                value={newProjectName}
                maxLength={50}
                onChange={(e) => setNewProjectName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-base outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <div className="text-xs text-zinc-400 mb-2">Template</div>
              <div className="space-y-2">
                {TEMPLATES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setNewProjectTemplate(t.id)}
                    className={`w-full flex items-center gap-3 p-3 rounded-xl border text-left ${newProjectTemplate === t.id ? 'bg-emerald-500/10 border-emerald-500' : 'bg-zinc-950 border-zinc-800'}`}
                  >
                    <span className="text-2xl">{t.emoji}</span>
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold">{t.name}</span>
                      <span className="block text-xs text-zinc-400">{t.description}</span>
                    </span>
                  </button>
                ))}
              </div>
            </div>
            <button onClick={createProject} className="w-full py-3.5 rounded-xl bg-emerald-500 text-zinc-950 font-bold text-base">
              Create Project
            </button>
          </div>
        </div>
      )}

      <main className="flex-1 overflow-y-auto">
        {activeTab === 'editor' && (
          <div className="flex flex-col h-full">
            <div className="flex items-center gap-1.5 px-3 py-2 bg-zinc-900/60 border-b border-zinc-800 overflow-x-auto shrink-0">
              {currentProject.files.filter((f) => !f.isBinary).map((f) => (
                <button
                  key={f.path}
                  onClick={() => setActiveFilePath(f.path)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-mono whitespace-nowrap ${activeFilePath === f.path ? 'bg-emerald-500 text-zinc-950 font-bold' : 'bg-zinc-800 text-zinc-300'}`}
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

        {activeTab === 'files' && (
          <div className="p-4 space-y-4">
            <div className="grid grid-cols-2 gap-2">
              <button onClick={handleCreateFile} className="flex flex-col items-center justify-center gap-1.5 p-3 rounded-xl bg-zinc-900 border border-zinc-800 text-xs font-medium">
                <Plus className="w-5 h-5 text-emerald-400" /> New File
              </button>
              <button onClick={() => fileUploadRef.current?.click()} className="flex flex-col items-center justify-center gap-1.5 p-3 rounded-xl bg-zinc-900 border border-zinc-800 text-xs font-medium">
                <Upload className="w-5 h-5 text-sky-400" /> Upload Asset
              </button>
              <button onClick={() => zipUploadRef.current?.click()} className="flex flex-col items-center justify-center gap-1.5 p-3 rounded-xl bg-zinc-900 border border-zinc-800 text-xs font-medium">
                <FileArchive className="w-5 h-5 text-amber-400" /> Import ZIP
              </button>
              <button onClick={handleExportProject} className="flex flex-col items-center justify-center gap-1.5 p-3 rounded-xl bg-zinc-900 border border-zinc-800 text-xs font-medium">
                <PackageOpen className="w-5 h-5 text-emerald-400" /> Export Project ZIP
              </button>
            </div>
            <input ref={fileUploadRef} type="file" multiple className="hidden" onChange={handleAssetUpload} />
            <input ref={zipUploadRef} type="file" accept=".zip" className="hidden" onChange={handleZipImport} />
            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl divide-y divide-zinc-800">
              {currentProject.files.map((file) => (
                <div key={file.path} className="flex items-center justify-between px-4 py-3">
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
                        updateCurrentProject((p) => ({ ...p, files: p.files.filter((f) => f.path !== file.path) }));
                        if (activeFilePath === file.path) setActiveFilePath('index.html');
                      }}
                      className="p-2 text-zinc-500 hover:text-rose-400"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'preview' && (
          <div className={previewFullScreen ? 'fixed inset-0 z-50 bg-zinc-950 flex flex-col' : 'flex flex-col h-full'}>
            <div className="flex items-center justify-between px-4 py-2.5 bg-zinc-900 border-b border-zinc-800">
              <span className="text-xs font-semibold text-zinc-400">Sandboxed Mobile Preview</span>
              <div className="flex items-center gap-2">
                <button onClick={buildLivePreview} className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-zinc-800 text-xs font-medium">
                  <RefreshCw className="w-3.5 h-3.5" /> Reload
                </button>
                <button onClick={() => setPreviewFullScreen(!previewFullScreen)} className="p-1.5 rounded-lg bg-zinc-800 text-zinc-300">
                  {previewFullScreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                </button>
              </div>
            </div>
            {previewErrors.length > 0 && (
              <div className="bg-rose-950/90 border-b border-rose-800 px-4 py-2 text-xs font-mono text-rose-200">
                {previewErrors.map((err, i) => <div key={i}>Runtime Error: {err}</div>)}
              </div>
            )}
            <iframe title="App Live Preview" sandbox="allow-scripts allow-forms allow-modals" srcDoc={previewSrcDoc} className="flex-1 w-full bg-white border-0" />
          </div>
        )}

        {activeTab === 'settings' && (
          <div className="p-4 space-y-4 pb-10">
            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-4">
              <h2 className="text-sm font-bold uppercase tracking-wider text-zinc-400">Android App Metadata</h2>
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Application Name</label>
                <input
                  type="text"
                  value={cfg.appName}
                  onChange={(e) => setConfig({ appName: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Package ID</label>
                <input
                  type="text"
                  value={cfg.packageId}
                  onChange={(e) => setConfig({ packageId: e.target.value.toLowerCase() })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 font-mono text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Version Name</label>
                  <input
                    type="text"
                    value={cfg.versionName}
                    onChange={(e) => setConfig({ versionName: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Version Code</label>
                  <input
                    type="number"
                    min={1}
                    value={cfg.versionCode}
                    onChange={(e) => setConfig({ versionCode: parseInt(e.target.value, 10) || 1 })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm"
                  />
                </div>
              </div>
              <label className="flex items-center justify-between pt-2 border-t border-zinc-800">
                <div>
                  <div className="text-sm font-medium">Internet Access Permission</div>
                  <div className="text-xs text-zinc-400">Allow network requests</div>
                </div>
                <input
                  type="checkbox"
                  checked={cfg.internetPermission}
                  onChange={(e) => setConfig({ internetPermission: e.target.checked })}
                  className="w-5 h-5 accent-emerald-500"
                />
              </label>
            </div>

            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-4">
              <h2 className="text-sm font-bold uppercase tracking-wider text-zinc-400">Build Output</h2>
              <div>
                <div className="text-xs text-zinc-400 mb-2">Build Type</div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setConfig({ buildType: 'debug', outputFormat: 'apk' })}
                    className={`p-3 rounded-xl border text-left ${cfg.buildType === 'debug' ? 'bg-emerald-500/10 border-emerald-500 text-emerald-300' : 'bg-zinc-950 border-zinc-800 text-zinc-400'}`}
                  >
                    <div className="text-xs font-bold">Debug APK</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfig({ buildType: 'release' })}
                    className={`p-3 rounded-xl border text-left ${cfg.buildType === 'release' ? 'bg-emerald-500/10 border-emerald-500 text-emerald-300' : 'bg-zinc-950 border-zinc-800 text-zinc-400'}`}
                  >
                    <div className="text-xs font-bold">Signed Release</div>
                  </button>
                </div>
              </div>
              <div>
                <div className="text-xs text-zinc-400 mb-2">File Format</div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setConfig({ outputFormat: 'apk' })}
                    className={`p-3 rounded-xl border text-left ${outputFormat === 'apk' ? 'bg-emerald-500/10 border-emerald-500 text-emerald-300' : 'bg-zinc-950 border-zinc-800 text-zinc-400'}`}
                  >
                    <div className="text-xs font-bold">APK</div>
                    <div className="text-[11px] opacity-70">Install directly</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfig({ outputFormat: 'aab', buildType: 'release' })}
                    className={`p-3 rounded-xl border text-left ${outputFormat === 'aab' ? 'bg-emerald-500/10 border-emerald-500 text-emerald-300' : 'bg-zinc-950 border-zinc-800 text-zinc-400'}`}
                  >
                    <div className="text-xs font-bold">AAB</div>
                    <div className="text-[11px] opacity-70">For Play Store (signed)</div>
                  </button>
                </div>
                {outputFormat === 'aab' && (
                  <p className="text-[11px] text-amber-300/80 mt-2">AAB needs the Signed Release type, so it was switched for you.</p>
                )}
              </div>
            </div>

            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-4">
              <h2 className="text-sm font-bold uppercase tracking-wider text-zinc-400">Icon</h2>
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm font-medium">Launcher Icon</div>
                  <div className="text-xs text-zinc-400">PNG (512x512 recommended)</div>
                </div>
                <button onClick={() => iconUploadRef.current?.click()} className="px-3.5 py-2 rounded-xl bg-zinc-800 text-xs font-semibold">Choose PNG</button>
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
                  className="w-full accent-emerald-500"
                />
                <div className="flex justify-between text-[10px] text-zinc-500">
                  <span>Smaller</span>
                  <span>Bigger</span>
                </div>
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
            </div>

            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-4">
              <h2 className="text-sm font-bold uppercase tracking-wider text-zinc-400">Splash Screen</h2>
              <label className="flex items-center justify-between">
                <div>
                  <div className="text-sm font-medium">Show splash screen</div>
                  <div className="text-xs text-zinc-400">Colour + logo while the app opens</div>
                </div>
                <input
                  type="checkbox"
                  checked={splashEnabled}
                  onChange={(e) => setConfig({ splashEnabled: e.target.checked })}
                  className="w-5 h-5 accent-emerald-500"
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
                      className="w-full accent-emerald-500"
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
                      <span className="text-[10px] text-white/60">no icon</span>
                    )}
                  </div>
                </>
              )}
            </div>

            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-4">
              <h2 className="text-sm font-bold uppercase tracking-wider text-zinc-400">Screen</h2>
              <div>
                <div className="text-xs text-zinc-400 mb-2">Orientation</div>
                <div className="grid grid-cols-3 gap-2">
                  {(['auto', 'portrait', 'landscape'] as Orientation[]).map((o) => (
                    <button
                      key={o}
                      type="button"
                      onClick={() => setConfig({ orientation: o })}
                      className={`py-2.5 rounded-xl border text-xs font-bold capitalize ${orientation === o ? 'bg-emerald-500/10 border-emerald-500 text-emerald-300' : 'bg-zinc-950 border-zinc-800 text-zinc-400'}`}
                    >
                      {o}
                    </button>
                  ))}
                </div>
              </div>
              <label className="flex items-center justify-between pt-2 border-t border-zinc-800">
                <div>
                  <div className="text-sm font-medium">Fullscreen</div>
                  <div className="text-xs text-zinc-400">Hide the status bar</div>
                </div>
                <input
                  type="checkbox"
                  checked={Boolean(cfg.fullscreen)}
                  onChange={(e) => setConfig({ fullscreen: e.target.checked })}
                  className="w-5 h-5 accent-emerald-500"
                />
              </label>
            </div>

            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-3">
              <h2 className="text-sm font-bold uppercase tracking-wider text-zinc-400">Extra Permissions</h2>
              {PERMISSION_OPTIONS.map((perm) => (
                <label key={perm.id} className="flex items-center justify-between">
                  <div>
                    <div className="text-sm font-medium">{perm.label}</div>
                    <div className="text-xs text-zinc-400">{perm.hint}</div>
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
                    className="w-5 h-5 accent-emerald-500"
                  />
                </label>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'build' && (
          <div className="p-4 space-y-4">
            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-4">
              <div>
                <h2 className="text-base font-bold">{cfg.appName}</h2>
                <p className="text-xs font-mono text-zinc-400">{cfg.packageId}</p>
                <div className="flex flex-wrap gap-1.5 mt-2">
                  <span className="px-2 py-0.5 rounded-md bg-zinc-800 text-[11px] text-zinc-300">v{cfg.versionName} ({cfg.versionCode})</span>
                  <span className="px-2 py-0.5 rounded-md bg-zinc-800 text-[11px] text-zinc-300">{cfg.buildType === 'release' ? 'Signed Release' : 'Debug'}</span>
                  <span className="px-2 py-0.5 rounded-md bg-emerald-500/10 text-[11px] text-emerald-300 uppercase">{outputFormat}</span>
                </div>
              </div>
              <button
                onClick={handleStartBuild}
                disabled={isBuilding}
                className="w-full py-4 rounded-xl bg-emerald-500 disabled:bg-zinc-800 text-zinc-950 font-bold text-base flex items-center justify-center gap-2"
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
              <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase text-zinc-400">Cloud Build Pipeline</span>
                  {buildStatus.htmlUrl && (
                    <a href={buildStatus.htmlUrl} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-xs text-emerald-400">
                      Raw Logs <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
                <div className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 text-sm font-medium text-emerald-400">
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
                            className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-zinc-800 text-xs text-zinc-200"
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
                      className="w-full py-4 rounded-xl bg-sky-500 text-zinc-950 font-bold text-base flex items-center justify-center gap-2"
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

            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-bold uppercase text-zinc-400">
                  <HistoryIcon className="w-3.5 h-3.5" /> Build History
                </span>
                <button
                  type="button"
                  onClick={loadHistory}
                  disabled={historyLoading}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-zinc-800 text-xs text-zinc-200"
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
                  <div key={it.runId} className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 space-y-2">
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
                          className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-sky-500 text-zinc-950 text-xs font-bold"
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
                          className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-zinc-800 text-zinc-200 text-xs font-semibold disabled:opacity-40"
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

      <nav className="grid grid-cols-5 bg-zinc-900 border-t border-zinc-800 shrink-0 pb-safe">
        {[
          { id: 'editor', label: 'Code', icon: Code2 },
          { id: 'files', label: 'Files', icon: FolderOpen },
          { id: 'preview', label: 'Preview', icon: Play },
          { id: 'settings', label: 'Config', icon: Settings },
          { id: 'build', label: 'Build', icon: Hammer },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button key={tab.id} onClick={() => setActiveTab(tab.id as TabId)} className={`flex flex-col items-center justify-center py-2.5 gap-1 ${active ? 'text-emerald-400' : 'text-zinc-500'}`}>
              <Icon className="w-5 h-5" />
              <span className="text-[11px] font-medium">{tab.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
