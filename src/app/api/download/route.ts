import { NextRequest, NextResponse } from 'next/server';
import { verifyRequestAuth, getGitHubConfig } from '@/lib/auth';
import JSZip from 'jszip';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  if (!verifyRequestAuth(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const artifactId = req.nextUrl.searchParams.get('artifactId');
  const fileName = (req.nextUrl.searchParams.get('name') || 'app-release').replace(/[^a-zA-Z0-9._-]/g, '');

  if (!artifactId || !/^\d+$/.test(artifactId)) {
    return NextResponse.json({ error: 'Valid numeric artifactId is required' }, { status: 400 });
  }

  try {
    const { token, owner, repo } = getGitHubConfig();
    const baseUrl = `https://api.github.com/repos/${owner}/${repo}`;

    const zipRes = await fetch(`${baseUrl}/actions/artifacts/${artifactId}/zip`, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
      },
    });

    if (!zipRes.ok) {
      throw new Error(`Failed to fetch artifact from GitHub (${zipRes.status})`);
    }

    const zipBuffer = await zipRes.arrayBuffer();
    const zip = await JSZip.loadAsync(zipBuffer);

    const isAab = !zip.file('output.apk') && !!zip.file('output.aab');
    const outFile = zip.file(isAab ? 'output.aab' : 'output.apk');
    if (!outFile) {
      throw new Error('Artifact archive did not contain output.apk or output.aab');
    }

    const bytes = await outFile.async('uint8array');
    const ext = isAab ? 'aab' : 'apk';

    return new NextResponse(Buffer.from(bytes), {
      status: 200,
      headers: {
        'Content-Type': isAab ? 'application/octet-stream' : 'application/vnd.android.package-archive',
        'Content-Disposition': `attachment; filename="${fileName}.${ext}"`,
        'Content-Length': bytes.byteLength.toString(),
        'X-File-Ext': ext,
        'Cache-Control': 'no-store',
      },
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to extract APK';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
