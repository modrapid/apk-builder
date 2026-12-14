export interface ProjectFile {
  path: string;
  content: string;
  isBinary: boolean;
  mimeType: string;
}

export type OutputFormat = 'apk' | 'aab';
export type SourceType = 'url' | 'code' | 'both';
export type Orientation = 'auto' | 'portrait' | 'landscape';

export type AdType = 'admob_banner' | 'admob_interstitial' | 'html' | 'image';
export type AdPlacement = 'top' | 'bottom' | 'popup' | 'inpage';
export type AdTrigger = 'open' | 'pages';
export type AdPosition = 'before' | 'after' | 'start' | 'end';

export interface AdItem {
  id: string;
  name: string;
  enabled: boolean;
  type: AdType;
  unitId: string; // AdMob types only (empty = Google test ad)
  html: string; // html type
  imageUrl: string; // image type
  clickUrl: string; // image type
  placement: AdPlacement; // banner-like ads: top | bottom | popup | inpage
  heightDp: number; // banner / popup height
  closable: boolean; // banner: show a close (x) button
  trigger: AdTrigger; // popup + full-screen: on app open, or every N pages
  every: number;
  delaySec: number;
  maxPerSession: number; // 0 = unlimited
  closeDelaySec: number; // popup: seconds before the close button appears
  selector: string; // inpage: CSS selector
  position: AdPosition; // inpage: where relative to the selector
  urlContains: string; // optional: only on pages whose address contains this text
}

export const AD_TYPE_LABELS: Record<AdType, string> = {
  admob_banner: 'AdMob banner',
  admob_interstitial: 'AdMob full-screen',
  html: 'Custom HTML / script ad',
  image: 'Image ad',
};
export const MAX_ADS = 50;
export const MAX_AD_HTML = 10000;
export const MAX_CUSTOM_CODE = 20000;
export const DEFAULT_UI_ACCENT = '#10b981';

export function newAd(type: AdType): AdItem {
  const banner = type === 'admob_banner' || type === 'html' || type === 'image';
  return {
    id: 'ad' + Math.random().toString(36).slice(2, 8),
    name: AD_TYPE_LABELS[type],
    enabled: true,
    type,
    unitId: '',
    html: '',
    imageUrl: '',
    clickUrl: '',
    placement: banner ? 'bottom' : 'popup',
    heightDp: type === 'html' || type === 'image' ? 60 : 50,
    closable: false,
    trigger: 'pages',
    every: 5,
    delaySec: 3,
    maxPerSession: 3,
    closeDelaySec: 3,
    selector: 'body',
    position: 'end',
    urlContains: '',
  };
}

/** Google's public AdMob test IDs (safe to click, never earn money). */
export const TEST_ADMOB = {
  appId: 'ca-app-pub-3940256099942544~3347511713',
  banner: 'ca-app-pub-3940256099942544/6300978111',
  interstitial: 'ca-app-pub-3940256099942544/1033173712',
};

export const PERMISSION_OPTIONS = [
  // ---- shown by default ----
  { id: 'CAMERA', label: 'Camera', hint: 'Take photos / scan QR codes', featured: true },
  { id: 'RECORD_AUDIO', label: 'Microphone', hint: 'Record audio / voice', featured: true },
  { id: 'LOCATION', label: 'Location', hint: 'GPS / geolocation', featured: true },
  { id: 'NOTIFICATIONS', label: 'Notifications', hint: 'Allow the app to post notifications', featured: true },
  { id: 'FILES', label: 'Files & media', hint: 'Photos, videos, music and storage', featured: true },
  // ---- under "See all" ----
  { id: 'WIFI_STATE', label: 'Wi-Fi state', hint: 'See Wi-Fi connection info', featured: false },
  { id: 'AUDIO_SETTINGS', label: 'Sound settings', hint: 'Change volume / audio mode', featured: false },
  { id: 'BLUETOOTH', label: 'Bluetooth', hint: 'Connect to nearby devices', featured: false },
  { id: 'CONTACTS', label: 'Contacts', hint: 'Read and write contacts', featured: false },
  { id: 'CALENDAR', label: 'Calendar', hint: 'Read and write calendar events', featured: false },
  { id: 'CALL_PHONE', label: 'Phone calls', hint: 'Start phone calls', featured: false },
  { id: 'SEND_SMS', label: 'Send SMS', hint: 'Send text messages', featured: false },
  { id: 'ACTIVITY', label: 'Physical activity', hint: 'Step counter / activity recognition', featured: false },
  { id: 'NFC', label: 'NFC', hint: 'Read / write NFC tags', featured: false },
  { id: 'BIOMETRIC', label: 'Biometrics', hint: 'Fingerprint / face unlock', featured: false },
  { id: 'BOOT', label: 'Start on boot', hint: 'Run after the phone restarts', featured: false },
] as const;

export type PermissionId = (typeof PERMISSION_OPTIONS)[number]['id'];
export const PERMISSION_IDS: string[] = PERMISSION_OPTIONS.map((p) => p.id);

export const DEFAULT_ICON_SCALE = 66;
export const DEFAULT_SPLASH_COLOR = '#0f172a';
export const DEFAULT_SPLASH_DURATION = 1500;

export interface ProjectConfig {
  appName: string;
  packageId: string;
  versionName: string;
  versionCode: number;
  internetPermission: boolean;
  buildType: 'debug' | 'release';
  iconBase64?: string;
  // --- optional settings (older saved projects may not have them) ---
  outputFormat?: OutputFormat;
  iconScale?: number;
  splashEnabled?: boolean;
  splashColor?: string;
  splashDuration?: number;
  orientation?: Orientation;
  fullscreen?: boolean;
  permissions?: string[];
  /** 'url' = website link only, 'both' = website link + your own CSS/JS code injected into it, missing/'code' = classic HTML/CSS/JS project. */
  sourceType?: SourceType;
  appUrl?: string;
  /** Version used by the last triggered build (drives the automatic version bump). */
  lastBuiltVersionName?: string;
  lastBuiltVersionCode?: number;
  // --- link / link+code extras (ignored in code mode) ---
  pullToRefresh?: boolean;
  loadingBar?: boolean;
  externalInBrowser?: boolean;
  uiAccent?: string;
  adsAppId?: string;
  ads?: AdItem[];
  /** all modes */
  protectText?: boolean; // stop long-press text selection on UI text (your CSS can always override)
  offlinePage?: 'app' | 'android'; // link modes: what to show when the website cannot load
  updateUrl?: string; // https link of update.json (in-app update)
  customPermissions?: string; // extra Android permissions, one per line
}

export interface ApkProject {
  id: string;
  updatedAt: number;
  config: ProjectConfig;
  files: ProjectFile[];
}

export type BuildStepStatus = 'pending' | 'active' | 'completed' | 'failed';

export interface BuildStatusResponse {
  runId: number;
  status: 'queued' | 'in_progress' | 'completed';
  conclusion: 'success' | 'failure' | 'cancelled' | null;
  htmlUrl: string;
  currentStage: string;
  steps: {
    name: string;
    status: string;
    conclusion: string | null;
  }[];
  artifactId?: number;
  outputKind?: OutputFormat;
  errorLogs?: string;
  errorHint?: string;
}

export interface HistoryItem {
  runId: number;
  buildId: string;
  buildType: string;
  status: string;
  conclusion: string | null;
  createdAt: string;
  htmlUrl: string;
  artifactId?: number;
  outputKind?: OutputFormat;
  expired?: boolean;
  sizeBytes?: number;
}

/** Local metadata saved in the browser for each triggered build. */
export interface BuildMeta {
  buildId: string;
  projectId: string;
  appName: string;
  versionName: string;
  buildType: 'debug' | 'release';
  outputFormat: OutputFormat;
  at: number;
}

export function validatePackageId(pkg: string): boolean {
  return /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/.test(pkg);
}

export function sanitizeRelativePath(rawPath: string): string | null {
  const normalized = rawPath.replace(/\\/g, '/').replace(/^\/+/, '');
  if (
    !normalized ||
    normalized.includes('\0') ||
    normalized.split('/').some((part) => part === '..' || part === '.')
  ) {
    return null;
  }
  return normalized;
}

export function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const n = Math.floor(Number(value));
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

export function isHexColor(v: unknown): v is string {
  return typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v);
}

/** Adds https:// when the user typed a bare domain such as "example.com". */
export function normalizeAppUrl(raw: unknown): string {
  const s = typeof raw === 'string' ? raw.trim() : '';
  if (!s) return '';
  return /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(s) ? s : `https://${s}`;
}

/** Validates a website link. Returns the clean absolute URL, or an error message. */
export function resolveAppUrl(raw: unknown): { url?: string; error?: string } {
  const s = normalizeAppUrl(raw);
  if (!s) return { error: 'Enter your website link.' };
  let u: URL;
  try {
    u = new URL(s);
  } catch {
    return { error: 'This link is not valid.' };
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') {
    return { error: 'Link must start with https:// or http://' };
  }
  if (u.username || u.password) return { error: 'Remove the username/password from the link.' };
  if (!u.hostname.includes('.')) return { error: 'Enter a public website address (e.g. https://example.com).' };
  const href = u.href;
  if (href.length > 2000) return { error: 'Link is too long.' };
  if (!/^https?:\/\/[A-Za-z0-9\-._~:/?#@!&*+,;=%()]+$/.test(href)) {
    return { error: 'Link contains unsupported characters.' };
  }
  return { url: href };
}

/** "1.0.5" -> "1.0.6" (bumps the last number in the version; adds ".1" if there is none). */
export function bumpVersionName(v: string): string {
  const m = /^(.*?)(\d+)(\D*)$/.exec(v);
  if (!m) return `${v || '1.0.0'}.1`;
  return `${m[1]}${parseInt(m[2], 10) + 1}${m[3]}`;
}

export interface UiSettings {
  pullToRefresh: boolean;
  loadingBar: boolean;
  externalInBrowser: boolean;
  uiAccent: string;
  adsTestMode: boolean;
  adsAppId: string;
  ads: AdItem[];
  /** gives your JS access to native helpers (window.ZappegApp) on your own pages */
  bridge: boolean;
  protectText: boolean;
  offlinePage: 'app' | 'android';
  customPermissions: string[];
  updateUrl?: string;
  /** set by the server: link / link+code app and the website host */
  link: boolean;
  appHost: string;
}

const PERM_NAME_RE = /^(?:android\.permission\.)?([A-Z][A-Z0-9_]{2,60})$/;

/** "READ_CONTACTS" or "android.permission.READ_CONTACTS" (one per line / comma separated) -> full names */
export function parseCustomPermissions(raw: unknown): { list?: string[]; error?: string } {
  const parts = String(raw ?? '')
    .split(/[\s,;]+/)
    .map((x) => x.trim())
    .filter(Boolean);
  const out: string[] = [];
  for (const part of parts) {
    const m = PERM_NAME_RE.exec(part.toUpperCase().startsWith('ANDROID.PERMISSION.') ? 'android.permission.' + part.slice(19).toUpperCase() : part.toUpperCase());
    if (!m) return { error: `Permissions: "${part}" is not a valid Android permission name (example: READ_CONTACTS).` };
    const full = 'android.permission.' + m[1];
    if (!out.includes(full)) out.push(full);
  }
  if (out.length > 40) return { error: 'Permissions: at most 40 extra permissions.' };
  return { list: out };
}

const ADMOB_APP_RE = /^ca-app-pub-\d{16}~\d{10}$/;
const ADMOB_UNIT_RE = /^ca-app-pub-\d{16}\/\d{10}$/;
const ADS_PLACEMENTS: AdPlacement[] = ['top', 'bottom', 'popup', 'inpage'];

/** Validates + cleans the link / link+code extras. Returns the final settings, or an error message for the user. */
export function sanitizeUiConfig(c: Partial<ProjectConfig>): { ui?: UiSettings; error?: string } {
  const rows = Array.isArray(c.ads) ? c.ads : [];
  if (rows.length > MAX_ADS) return { error: `Ads: at most ${MAX_ADS} ads.` };

  let adsTestMode = false;
  const appIdInput = String(c.adsAppId ?? '').trim();
  let usesRealUnit = false;
  const ads: AdItem[] = [];

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i] as Partial<AdItem>;
    const base = newAd((['admob_banner', 'admob_interstitial', 'html', 'image'] as AdType[]).includes(r.type as AdType) ? (r.type as AdType) : 'html');
    const name = String(r.name ?? '').trim().slice(0, 40) || `Ad ${i + 1}`;
    const label = `Ads: "${name}"`;
    const ad: AdItem = {
      ...base,
      id: String(r.id ?? base.id).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 20) || base.id,
      name,
      enabled: r.enabled !== false,
      placement: ADS_PLACEMENTS.includes(r.placement as AdPlacement) ? (r.placement as AdPlacement) : base.placement,
      heightDp: clampInt(r.heightDp, 30, 500, base.heightDp),
      closable: Boolean(r.closable),
      trigger: r.trigger === 'open' ? 'open' : 'pages',
      every: clampInt(r.every, 2, 50, 5),
      delaySec: clampInt(r.delaySec, 0, 120, 3),
      maxPerSession: clampInt(r.maxPerSession, 0, 50, 3),
      closeDelaySec: clampInt(r.closeDelaySec, 0, 15, 3),
      selector: String(r.selector ?? 'body').trim().slice(0, 200) || 'body',
      position: (['before', 'after', 'start', 'end'] as AdPosition[]).includes(r.position as AdPosition) ? (r.position as AdPosition) : 'end',
      urlContains: String(r.urlContains ?? '').trim().slice(0, 200),
    };
    if (!ad.enabled) {
      ads.push(ad);
      continue;
    }
    if (ad.type === 'admob_banner' || ad.type === 'admob_interstitial') {
      if (ad.type === 'admob_banner' && ad.placement !== 'top') ad.placement = 'bottom';
      if (ad.type === 'admob_interstitial') ad.placement = 'popup';
      const unit = String(r.unitId ?? '').trim();
      if (unit) {
        if (!ADMOB_UNIT_RE.test(unit)) return { error: `${label}: ad unit ID looks like ca-app-pub-1234567890123456/1234567890.` };
        ad.unitId = unit;
        usesRealUnit = true;
      } else {
        ad.unitId = ad.type === 'admob_banner' ? TEST_ADMOB.banner : TEST_ADMOB.interstitial;
        adsTestMode = true;
      }
    } else if (ad.type === 'html') {
      ad.html = String(r.html ?? '').trim();
      if (!ad.html) return { error: `${label}: paste the ad code (HTML / script).` };
      if (ad.html.length > MAX_AD_HTML) return { error: `${label}: ad code is too long (max ${MAX_AD_HTML} characters).` };
    } else {
      const img = resolveAppUrl(r.imageUrl);
      const click = resolveAppUrl(r.clickUrl);
      if (!img.url) return { error: `${label}: image link - ${img.error}` };
      if (!click.url) return { error: `${label}: click link - ${click.error}` };
      ad.imageUrl = img.url;
      ad.clickUrl = click.url;
    }
    ads.push(ad);
  }

  const perms = parseCustomPermissions(c.customPermissions);
  if (!perms.list) return { error: perms.error };

  let adsAppId = '';
  const needsAdmob = ads.some((a) => a.enabled && (a.type === 'admob_banner' || a.type === 'admob_interstitial'));
  if (needsAdmob) {
    if (appIdInput) {
      if (!ADMOB_APP_RE.test(appIdInput)) return { error: 'Ads: AdMob App ID looks like ca-app-pub-1234567890123456~1234567890.' };
      adsAppId = appIdInput;
    } else if (usesRealUnit) {
      return { error: 'Ads: add your AdMob App ID (needed for your own ad unit IDs).' };
    } else {
      adsAppId = TEST_ADMOB.appId;
      adsTestMode = true;
    }
  }

  return {
    ui: {
      pullToRefresh: Boolean(c.pullToRefresh),
      loadingBar: c.loadingBar !== false,
      externalInBrowser: c.externalInBrowser !== false,
      uiAccent: isHexColor(c.uiAccent) ? c.uiAccent : DEFAULT_UI_ACCENT,
      adsTestMode,
      adsAppId,
      ads,
      bridge: true,
      protectText: c.protectText !== false,
      offlinePage: c.offlinePage === 'android' ? 'android' : 'app',
      customPermissions: perms.list ?? [],
      link: isLinkSource(c),
      appHost: '',
    },
  };
}

/** true for link and link+code projects */
export function isLinkSource(c: { sourceType?: string }): boolean {
  return c.sourceType === 'url' || c.sourceType === 'both';
}
