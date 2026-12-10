import { NextRequest, NextResponse } from 'next/server';
import { verifyRequestAuth, getGitHubConfig } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  if (!verifyRequestAuth(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const buildId = req.nextUrl.searchParams.get('buildId');
  if (!buildId) {
    return NextResponse.json({ error: 'Missing buildId parameter' }, { status: 400 });
  }

  try {
    const { token, owner, repo } = getGitHubConfig();
    const headers = {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
    };
    const baseUrl = `https://api.github.com/repos/${owner}/${repo}`;

    const runsRes = await fetch(`${baseUrl}/actions/workflows/build-apk.yml/runs?per_page=10`, {
      headers,
      cache: 'no-store',
    });

    if (!runsRes.ok) {
      throw new Error('Failed to query workflow runs.');
    }

    const runsData = await runsRes.json();
    const runs = runsData.workflow_runs || [];

    let matchedRun = runs.find((r: { display_title?: string }) =>
      r.display_title?.includes(buildId)
    );

    if (!matchedRun && runs.length > 0) {
      const recent = runs[0];
      const ageMs = Date.now() - new Date(recent.created_at).getTime();
      if (ageMs < 120000) {
        matchedRun = recent;
      }
    }

    if (!matchedRun) {
      return NextResponse.json({
        status: 'queued',
        conclusion: null,
        currentStage: 'Waiting for GitHub Runner assignment...',
        steps: [],
      });
    }

    const jobsRes = await fetch(`${baseUrl}/actions/runs/${matchedRun.id}/jobs`, {
      headers,
      cache: 'no-store',
    });
    const jobsData = jobsRes.ok ? await jobsRes.json() : { jobs: [] };
    const job = jobsData.jobs?.[0];
    const steps = (job?.steps || []).map((s: { name: string; status: string; conclusion: string | null }) => ({
      name: s.name,
      status: s.status,
      conclusion: s.conclusion,
    }));

    const activeStep = steps.find((s: { status: string }) => s.status === 'in_progress');
    const failedStep = steps.find((s: { conclusion: string | null }) => s.conclusion === 'failure');

    let currentStage = 'Initializing cloud runner...';
    if (failedStep) {
      currentStage = `Failed at: ${failedStep.name}`;
    } else if (activeStep) {
      currentStage = activeStep.name;
    } else if (matchedRun.conclusion === 'success') {
      currentStage = 'Build Complete & APK Verified';
    }

    let artifactId: number | undefined;
    if (matchedRun.status === 'completed' && matchedRun.conclusion === 'success') {
      const artRes = await fetch(`${baseUrl}/actions/runs/${matchedRun.id}/artifacts`, {
        headers,
        cache: 'no-store',
      });
      if (artRes.ok) {
        const artData = await artRes.json();
        const targetArtifact = (artData.artifacts || []).find(
          (a: { name: string }) => a.name === `apk-${buildId}`
        ) || artData.artifacts?.[0];
        if (targetArtifact) {
          artifactId = targetArtifact.id;
        }
      }
    }

    return NextResponse.json({
      runId: matchedRun.id,
      status: matchedRun.status,
      conclusion: matchedRun.conclusion,
      htmlUrl: matchedRun.html_url,
      currentStage,
      steps,
      artifactId,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Status check failed';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
