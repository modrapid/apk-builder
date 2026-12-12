import { NextRequest, NextResponse } from 'next/server';
import { verifyRequestAuth, getGitHubConfig } from '@/lib/auth';
import type { HistoryItem } from '@/lib/types';

export const dynamic = 'force-dynamic';

interface GhRun {
  id: number;
  display_title?: string;
  name?: string;
  status: string;
  conclusion: string | null;
  created_at: string;
  html_url: string;
}

interface GhArtifact {
  id: number;
  name: string;
  expired: boolean;
  size_in_bytes: number;
  workflow_run?: { id: number } | null;
}

export async function GET(req: NextRequest) {
  if (!verifyRequestAuth(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { token, owner, repo } = getGitHubConfig();
    const headers = {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
    };
    const baseUrl = `https://api.github.com/repos/${owner}/${repo}`;

    const [runsRes, artsRes] = await Promise.all([
      fetch(`${baseUrl}/actions/workflows/build-apk.yml/runs?event=workflow_dispatch&per_page=20`, { headers, cache: 'no-store' }),
      fetch(`${baseUrl}/actions/artifacts?per_page=100`, { headers, cache: 'no-store' }),
    ]);

    if (!runsRes.ok) throw new Error('Failed to load build history.');
    const runs: GhRun[] = (await runsRes.json()).workflow_runs || [];
    const artifacts: GhArtifact[] = artsRes.ok ? (await artsRes.json()).artifacts || [] : [];

    const items: HistoryItem[] = runs.map((r) => {
      const title = r.display_title || r.name || '';
      // run-name looks like: "APK Build <buildId> (<type>)"
      const m = title.match(/APK Build\s+(\S+)\s+\((\w+)\)/);
      const art = artifacts.find(
        (a) => a.workflow_run?.id === r.id && (a.name.startsWith('apk-') || a.name.startsWith('aab-'))
      );
      return {
        runId: r.id,
        buildId: m?.[1] || '',
        buildType: m?.[2] || 'unknown',
        status: r.status,
        conclusion: r.conclusion,
        createdAt: r.created_at,
        htmlUrl: r.html_url,
        artifactId: art && !art.expired ? art.id : undefined,
        outputKind: art ? (art.name.startsWith('aab-') ? 'aab' : 'apk') : undefined,
        expired: art ? art.expired : undefined,
        sizeBytes: art?.size_in_bytes,
      };
    });

    return NextResponse.json({ items });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'History request failed';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
