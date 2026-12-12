export interface ProjectFile {
  path: string;
  content: string;
  isBinary: boolean;
  mimeType: string;
}

export type OutputFormat = 'apk' | 'aab';
export type SourceType = 'url' | 'code';
export type Orientation = 'auto' | 'portrait' | 'landscape';

export const PERMISSION_OPTIONS = [
  // ---- shown by default ----
  { id: 'CAMERA', label: 'Camera', hint: 'Take photos / scan QR codes', featured: true },
  { id: 'RECORD_AUDIO', label: 'Microphone', hint: 'Record audio / voice', featured: true },
  { id: 'LOCATION', label: 'Location', hint: 'GPS / geolocation', featured: true },
  { id: 'NOTIFICATIONS', label: 'Notifications', hint: 'Allow the app to post notifications', featured: true },
  { id: 'FILES', label: 'Files & media', hint: 'Photos, videos, music and storage', featured: true },
  { id: 'VIBRATE', label: 'Vibration', hint: 'navigator.vibrate()', featured: true },
  // ---- under "See all" ----
  { id: 'NETWORK_STATE', label: 'Network state', hint: 'Detect online / offline', featured: false },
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
  { id: 'WAKE_LOCK', label: 'Keep awake', hint: 'Keep screen / CPU awake', featured: false },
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
  /** 'url' = the app is built from a website link only (no code). Missing/'code' = classic HTML/CSS/JS project. */
  sourceType?: SourceType;
  appUrl?: string;
  /** Version used by the last triggered build (drives the automatic version bump). */
  lastBuiltVersionName?: string;
  lastBuiltVersionCode?: number;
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
