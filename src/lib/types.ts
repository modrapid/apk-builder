export interface ProjectFile {
  path: string;
  content: string;
  isBinary: boolean;
  mimeType: string;
}

export interface ProjectConfig {
  appName: string;
  packageId: string;
  versionName: string;
  versionCode: number;
  internetPermission: boolean;
  buildType: 'debug' | 'release';
  iconBase64?: string;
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
  errorLogs?: string;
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
