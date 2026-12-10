import { NextRequest } from 'next/server';
import crypto from 'crypto';

export function verifyRequestAuth(req: NextRequest): boolean {
  const expectedPassword = process.env.APP_ACCESS_PASSWORD;
  if (!expectedPassword) {
    console.error('APP_ACCESS_PASSWORD environment variable is not configured.');
    return false;
  }

  const provided = req.headers.get('x-app-password') || '';
  const a = Buffer.from(provided);
  const b = Buffer.from(expectedPassword);

  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function getGitHubConfig() {
  const token = process.env.GITHUB_TOKEN;
  const owner = process.env.GITHUB_OWNER;
  const repo = process.env.GITHUB_REPO;

  if (!token || !owner || !repo) {
    throw new Error('Missing GitHub server environment variables (GITHUB_TOKEN, GITHUB_OWNER, GITHUB_REPO).');
  }

  return { token, owner, repo };
}
