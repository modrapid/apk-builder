import { NextRequest, NextResponse } from 'next/server';
import { verifyRequestAuth, getGitHubConfig } from '@/lib/auth';
import {
  ProjectConfig, ProjectFile, UiSettings, validatePackageId, sanitizeRelativePath,
  clampInt, isHexColor, PERMISSION_IDS, resolveAppUrl, sanitizeUiConfig, isLinkSource,
  DEFAULT_ICON_SCALE, DEFAULT_SPLASH_COLOR, DEFAULT_SPLASH_DURATION,
} from '@/lib/types';

export async function POST(req: NextRequest) {
  if (!verifyRequestAuth(req)) {
    return NextResponse.json({ error: 'Unauthorized: Invalid access password.' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const config: ProjectConfig = body.config;
    const files: ProjectFile[] = body.files;

    if (!config || !validatePackageId(config.packageId)) {
      return NextResponse.json(
        { error: 'Invalid Package ID. Must be lowercase reverse-domain format (e.g., com.personal.myapp).' },
        { status: 400 }
      );
    }

    if (!config.appName || config.appName.trim().length === 0 || config.appName.length > 50) {
      return NextResponse.json({ error: 'App Name must be 1-50 characters.' }, { status: 400 });
    }

    // Link mode: the APK is built from a website link only (no project files needed).
    const isUrlMode = isLinkSource(config);
    const isBothMode = config.sourceType === 'both';
    let appUrl = '';
    let uiSettings: UiSettings | null = null;
    if (isUrlMode) {
      const resolved = resolveAppUrl(config.appUrl);
      if (!resolved.url) {
        return NextResponse.json({ error: resolved.error || 'Invalid website link.' }, { status: 400 });
      }
      appUrl = resolved.url;
    } else {
      if (!Array.isArray(files) || files.length === 0) {
        return NextResponse.json({ error: 'Project has no files.' }, { status: 400 });
      }

      const hasIndex = files.some((f) => sanitizeRelativePath(f.path) === 'index.html');
      if (!hasIndex) {
        return NextResponse.json({ error: 'Project must contain an index.html file at the root.' }, { status: 400 });
      }
    }

    const { token, owner, repo } = getGitHubConfig();
    const headers = {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'Content-Type': 'application/json',
    };

    const baseUrl = `https://api.github.com/repos/${owner}/${repo}`;

    const repoRes = await fetch(baseUrl, { headers });
    if (!repoRes.ok) {
      throw new Error(`Failed to access GitHub repository: ${repoRes.statusText}`);
    }
    const repoData = await repoRes.json();
    const defaultBranch = repoData.default_branch || 'main';

    const refRes = await fetch(`${baseUrl}/git/ref/heads/${defaultBranch}`, { headers });
    if (!refRes.ok) {
      throw new Error(`Failed to fetch base branch ref: ${refRes.statusText}`);
    }
    const refData = await refRes.json();
    const baseCommitSha = refData.object.sha;

    const treeItems: { path: string; mode: string; type: string; sha: string }[] = [];

    const createBlob = async (content: string, encoding: 'utf-8' | 'base64') => {
      const blobRes = await fetch(`${baseUrl}/git/blobs`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ content, encoding }),
      });
      if (!blobRes.ok) {
        const err = await blobRes.text();
        throw new Error(`GitHub Blob creation failed: ${err}`);
      }
      const data = await blobRes.json();
      return data.sha as string;
    };

    const outputFormat = config.outputFormat === 'aab' ? 'aab' : 'apk';
    if (outputFormat === 'aab' && config.buildType !== 'release') {
      return NextResponse.json(
        { error: 'AAB output requires a Signed Release build. Switch Build Type to "Signed Release".' },
        { status: 400 }
      );
    }

    const orientation = ['auto', 'portrait', 'landscape'].includes(String(config.orientation))
      ? String(config.orientation)
      : 'auto';

    const permissions = Array.isArray(config.permissions)
      ? Array.from(new Set(config.permissions.filter((p): p is string => typeof p === 'string' && PERMISSION_IDS.includes(p))))
      : [];

    const uiCheck = sanitizeUiConfig(config);
    if (!uiCheck.ui) {
      return NextResponse.json({ error: uiCheck.error || 'Invalid app settings.' }, { status: 400 });
    }
    uiSettings = uiCheck.ui;
    uiSettings.link = isUrlMode;
    uiSettings.appHost = isUrlMode ? new URL(appUrl).hostname : 'localhost';

    const updateUrl = String(config.updateUrl ?? '').trim();
    const autoUpdate = updateUrl.toLowerCase() === 'auto';
    if (updateUrl) {
      if (!autoUpdate && !/^https:\/\/[A-Za-z0-9\-._~:/?#@!&*+,;=%()]+$/.test(updateUrl)) {
        return NextResponse.json({ error: 'Update link must be a valid https:// URL.' }, { status: 400 });
      }
      if (config.buildType !== 'release' || outputFormat !== 'apk') {
        return NextResponse.json({ error: 'Auto update needs a Signed Release APK.' }, { status: 400 });
      }
    }
    uiSettings.updateUrl = autoUpdate ? 'auto' : updateUrl;

    const cleanConfig = {
      appName: config.appName.trim(),
      packageId: config.packageId.trim(),
      versionName: (config.versionName || '1.0.0').replace(/[^0-9a-zA-Z.-]/g, ''),
      versionCode: Math.max(1, Math.floor(Number(config.versionCode) || 1)),
      // A link app cannot work without internet
      internetPermission: isUrlMode || updateUrl ? true : Boolean(config.internetPermission),
      sourceType: isBothMode ? 'both' : isUrlMode ? 'url' : 'code',
      appUrl: isUrlMode ? appUrl : '',
      outputFormat,
      iconScale: clampInt(config.iconScale, 50, 100, DEFAULT_ICON_SCALE),
      splashEnabled: Boolean(config.splashEnabled),
      splashColor: isHexColor(config.splashColor) ? config.splashColor : DEFAULT_SPLASH_COLOR,
      splashDuration: clampInt(config.splashDuration, 500, 5000, DEFAULT_SPLASH_DURATION),
      orientation,
      fullscreen: Boolean(config.fullscreen),
      permissions,
      ui: uiSettings,
    };
    const configSha = await createBlob(JSON.stringify(cleanConfig, null, 2), 'utf-8');
    treeItems.push({ path: 'workspace/config.json', mode: '100644', type: 'blob', sha: configSha });

    if (config.iconBase64) {
      const rawBase64 = config.iconBase64.replace(/^data:image\/\w+;base64,/, '');
      const iconSha = await createBlob(rawBase64, 'base64');
      treeItems.push({ path: 'workspace/icon.png', mode: '100644', type: 'blob', sha: iconSha });
    }

    // link: no files; link + code: only the CSS / JS files that get injected into the website
    const filesToSend = !isUrlMode
      ? files
      : isBothMode && Array.isArray(files)
        ? files.filter((f) => /\.(css|js)$/i.test(String(f.path)) || String(f.path) === 'offline.html')
        : [];
    for (const file of filesToSend) {
      const safePath = sanitizeRelativePath(file.path);
      if (!safePath) {
        return NextResponse.json({ error: `Unsafe file path detected: ${file.path}` }, { status: 400 });
      }

      if (file.isBinary) {
        const rawBase64 = file.content.replace(/^data:[^;]+;base64,/, '');
        const sha = await createBlob(rawBase64, 'base64');
        treeItems.push({ path: `workspace/www/${safePath}`, mode: '100644', type: 'blob', sha });
      } else {
        const sha = await createBlob(file.content, 'utf-8');
        treeItems.push({ path: `workspace/www/${safePath}`, mode: '100644', type: 'blob', sha });
      }
    }

    const treeRes = await fetch(`${baseUrl}/git/trees`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ base_tree: baseCommitSha, tree: treeItems }),
    });
    if (!treeRes.ok) throw new Error('Failed to create Git tree.');
    const treeData = await treeRes.json();

    const buildId = `${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    const branchName = `build-${buildId}`;

    const commitRes = await fetch(`${baseUrl}/git/commits`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        message: `Cloud APK Build ${buildId}`,
        tree: treeData.sha,
        parents: [baseCommitSha],
      }),
    });
    if (!commitRes.ok) throw new Error('Failed to create Git commit.');
    const commitData = await commitRes.json();

    const createRefRes = await fetch(`${baseUrl}/git/refs`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        ref: `refs/heads/${branchName}`,
        sha: commitData.sha,
      }),
    });
    if (!createRefRes.ok) throw new Error('Failed to create temporary build branch.');

    const dispatchRes = await fetch(`${baseUrl}/actions/workflows/build-apk.yml/dispatches`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        ref: defaultBranch,
        inputs: {
          build_id: buildId,
          branch_name: branchName,
          build_type: config.buildType === 'release' ? 'release' : 'debug',
        },
      }),
    });

    if (!dispatchRes.ok) {
      const errText = await dispatchRes.text();
      throw new Error(`Failed to trigger GitHub Actions workflow: ${errText}`);
    }

    return NextResponse.json({
      success: true,
      buildId,
      branchName,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unexpected server error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
