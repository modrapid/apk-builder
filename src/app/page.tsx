'use client';

import React, { useState, useEffect, useRef } from 'react';
import JSZip from 'jszip';
import {
  Code2, FolderOpen, Play, Settings, Hammer, Plus, Trash2, Upload,
  FileArchive, RefreshCw, Maximize2, Minimize2, CheckCircle2, XCircle,
  Loader2, Download, Lock, ExternalLink, Image as ImageIcon, Save,
} from 'lucide-react';
import {
  ApkProject, ProjectFile, BuildStatusResponse,
  validatePackageId, sanitizeRelativePath,
} from '@/lib/types';

const DEFAULT_FILES: ProjectFile[] = [
  {
    path: 'index.html',
    isBinary: false,
    mimeType: 'text/html',
    content: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, user-scalable=no" />
  <title>My Android App</title>
  <link rel="stylesheet" href="style.css" />
</head>
<body>
  <main class="card">
    <div class="badge">Compiled on Cloud</div>
    <h1>Hello Android!</h1>
    <p>Built 100% from my smartphone without a PC.</p>
    <button id="tapBtn">Tap Counter: 0</button>
  </main>
  <script src="app.js"><\/script>
</body>
</html>`,
  },
  {
    path: 'style.css',
    isBinary: false,
    mimeType: 'text/css',
    content: `* { box-sizing: border-box; margin: 0; padding: 0; font-family: system-ui, -apple-system, sans-serif; }
body { min-height: 100vh; display: flex; align-items: center; justify-content: center; background: linear-gradient(135deg, #0f172a, #1e293b); color: #f8fafc; padding: 20px; }
.card { background: rgba(255, 255, 255, 0.06); border: 1px solid rgba(255, 255, 255, 0.12); border-radius: 20px; padding: 28px; text-align: center; width: 100%; max-width: 360px; }
.badge { display: inline-block; background: #10b98122; color: #34d399; font-size: 12px; font-weight: 600; padding: 4px 12px; border-radius: 99px; margin-bottom: 12px; }
h1 { font-size: 26px; margin-bottom: 8px; }
p { color: #94a3b8; font-size: 15px; margin-bottom: 24px; }
button { width: 100%; padding: 14px; font-size: 16px; font-weight: 600; border: none; border-radius: 12px; background: #10b981; color: #022c22; }`,
  },
  {
    path: 'app.js',
    isBinary: false,
    mimeType: 'application/javascript',
    content: `let count = 0;
const btn = document.getElementById('tapBtn');
btn.addEventListener('click', () => {
  count++;
  btn.textContent = 'Tap Counter: ' + count;
});`,
  },
];

const STORAGE_KEY = 'pocket_apk_projects_v1';
const AUTH_KEY = 'pocket_apk_password';

type TabId = 'editor' | 'files' | 'preview' | 'settings' | 'build';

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
      files: DEFAULT_FILES,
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

  const handleStartBuild = async () => {
    if (!currentProject) return;
    if (!validatePackageId(currentProject.config.packageId)) {
      setActiveTab('settings');
      showToast('Fix invalid Package ID before building');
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
        body: JSON.stringify({ config: currentProject.config, files: currentProject.files }),
      });

      const data = await res.json();
      if (!res.ok) {
        if (res.status === 401) {
          setIsUnlocked(false);
          localStorage.removeItem(AUTH_KEY);
        }
        throw new Error(data.error || 'Failed to start cloud build');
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

  const handleDownloadApk = async () => {
    if (!buildStatus?.artifactId || !currentProject) return;
    setIsDownloading(true);
    try {
      const safeName = `${currentProject.config.appName.replace(/\s+/g, '-')}-v${currentProject.config.versionName}`;
      const res = await fetch(
        `/api/download?artifactId=${buildStatus.artifactId}&name=${encodeURIComponent(safeName)}`,
        { headers: { 'x-app-password': password } }
      );
      if (!res.ok) throw new Error('Failed to download APK binary');

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${safeName}.apk`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast('APK download started!');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Download error');
    } finally {
      setIsDownloading(false);
    }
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

  return (
    <div className="flex flex-col h-screen max-h-screen overflow-hidden bg-zinc-950">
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
              const name = prompt('New Project App Name:', 'New Android App');
              if (!name) return;
              const newProj: ApkProject = {
                id: 'proj-' + Date.now(),
                updatedAt: Date.now(),
                config: {
                  appName: name.trim(),
                  packageId: `com.personal.${name.toLowerCase().replace(/[^a-z0-9]/g, '') || 'app'}`,
                  versionName: '1.0.0',
                  versionCode: 1,
                  internetPermission: true,
                  buildType: 'debug',
                },
                files: DEFAULT_FILES,
              };
              saveProjectsToStorage([newProj, ...projects]);
              setActiveProjectId(newProj.id);
              setActiveFilePath('index.html');
              showToast('Created new project');
            }}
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
              <textarea
                value={currentFile.content}
                onChange={(e) => {
                  const val = e.target.value;
                  updateCurrentProject((p) => ({
                    ...p,
                    files: p.files.map((f) => (f.path === currentFile.path ? { ...f, content: val } : f)),
                  }));
                }}
                spellCheck={false}
                autoCapitalize="off"
                autoCorrect="off"
                className="flex-1 w-full p-4 bg-zinc-950 text-zinc-100 font-mono text-sm leading-relaxed outline-none resize-none"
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
            <div className="grid grid-cols-3 gap-2">
              <button onClick={handleCreateFile} className="flex flex-col items-center justify-center gap-1.5 p-3 rounded-xl bg-zinc-900 border border-zinc-800 text-xs font-medium">
                <Plus className="w-5 h-5 text-emerald-400" /> New File
              </button>
              <button onClick={() => fileUploadRef.current?.click()} className="flex flex-col items-center justify-center gap-1.5 p-3 rounded-xl bg-zinc-900 border border-zinc-800 text-xs font-medium">
                <Upload className="w-5 h-5 text-sky-400" /> Upload Asset
              </button>
              <button onClick={() => zipUploadRef.current?.click()} className="flex flex-col items-center justify-center gap-1.5 p-3 rounded-xl bg-zinc-900 border border-zinc-800 text-xs font-medium">
                <FileArchive className="w-5 h-5 text-amber-400" /> Import ZIP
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
                  value={currentProject.config.appName}
                  onChange={(e) => updateCurrentProject((p) => ({ ...p, config: { ...p.config, appName: e.target.value } }))}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Package ID</label>
                <input
                  type="text"
                  value={currentProject.config.packageId}
                  onChange={(e) => updateCurrentProject((p) => ({ ...p, config: { ...p.config, packageId: e.target.value.toLowerCase() } }))}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 font-mono text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Version Name</label>
                  <input
                    type="text"
                    value={currentProject.config.versionName}
                    onChange={(e) => updateCurrentProject((p) => ({ ...p, config: { ...p.config, versionName: e.target.value } }))}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Version Code</label>
                  <input
                    type="number"
                    min={1}
                    value={currentProject.config.versionCode}
                    onChange={(e) => updateCurrentProject((p) => ({ ...p, config: { ...p.config, versionCode: parseInt(e.target.value, 10) || 1 } }))}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm"
                  />
                </div>
              </div>
              <div className="flex items-center justify-between pt-2">
                <div>
                  <div className="text-sm font-medium">Launcher Icon</div>
                  <div className="text-xs text-zinc-400">PNG (512x512 recommended)</div>
                </div>
                <button onClick={() => iconUploadRef.current?.click()} className="px-3.5 py-2 rounded-xl bg-zinc-800 text-xs font-semibold">Choose PNG</button>
                <input ref={iconUploadRef} type="file" accept="image/png" className="hidden" onChange={handleIconUpload} />
              </div>
              <label className="flex items-center justify-between pt-2 border-t border-zinc-800">
                <div>
                  <div className="text-sm font-medium">Internet Access Permission</div>
                  <div className="text-xs text-zinc-400">Allow network requests</div>
                </div>
                <input
                  type="checkbox"
                  checked={currentProject.config.internetPermission}
                  onChange={(e) => updateCurrentProject((p) => ({ ...p, config: { ...p.config, internetPermission: e.target.checked } }))}
                  className="w-5 h-5 accent-emerald-500"
                />
              </label>
              <div className="pt-2 border-t border-zinc-800 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => updateCurrentProject((p) => ({ ...p, config: { ...p.config, buildType: 'debug' } }))}
                  className={`p-3 rounded-xl border text-left ${currentProject.config.buildType === 'debug' ? 'bg-emerald-500/10 border-emerald-500 text-emerald-300' : 'bg-zinc-950 border-zinc-800 text-zinc-400'}`}
                >
                  <div className="text-xs font-bold">Debug APK</div>
                </button>
                <button
                  type="button"
                  onClick={() => updateCurrentProject((p) => ({ ...p, config: { ...p.config, buildType: 'release' } }))}
                  className={`p-3 rounded-xl border text-left ${currentProject.config.buildType === 'release' ? 'bg-emerald-500/10 border-emerald-500 text-emerald-300' : 'bg-zinc-950 border-zinc-800 text-zinc-400'}`}
                >
                  <div className="text-xs font-bold">Signed Release</div>
                </button>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'build' && (
          <div className="p-4 space-y-4">
            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-4">
              <div>
                <h2 className="text-base font-bold">{currentProject.config.appName}</h2>
                <p className="text-xs font-mono text-zinc-400">{currentProject.config.packageId}</p>
              </div>
              <button
                onClick={handleStartBuild}
                disabled={isTriggering || buildStatus?.status === 'in_progress' || buildStatus?.status === 'queued'}
                className="w-full py-4 rounded-xl bg-emerald-500 disabled:bg-zinc-800 text-zinc-950 font-bold text-base flex items-center justify-center gap-2"
              >
                {isTriggering || buildStatus?.status === 'in_progress' || buildStatus?.status === 'queued' ? (
                  <><Loader2 className="w-5 h-5 animate-spin" /> Compiling in Cloud...</>
                ) : (
                  <><Hammer className="w-5 h-5" /> Build Android APK</>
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
                {buildStatus.status === 'completed' && buildStatus.conclusion === 'success' && buildStatus.artifactId && (
                  <button
                    onClick={handleDownloadApk}
                    disabled={isDownloading}
                    className="w-full py-4 rounded-xl bg-sky-500 text-zinc-950 font-bold text-base flex items-center justify-center gap-2"
                  >
                    {isDownloading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Download className="w-5 h-5" />}
                    Download Installable APK
                  </button>
                )}
              </div>
            )}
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
