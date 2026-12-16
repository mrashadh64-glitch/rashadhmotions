import express from 'express';
import type { Request, Response } from 'express';
import {
  consumeOAuthState,
  createOAuthState,
  deleteSessionToken,
  getRedirectUri,
  getSessionToken,
  isAllowedRequestOrigin,
  isValidGithubBranch,
  isValidGithubSegment,
  parseCookies,
  renderOAuthCallbackHtml,
  sanitizeGithubRepoPath,
  saveSessionToken,
} from './oauthHelpers.ts';

const STATE_COOKIE = 'oauth_state_nonce';
const SESSION_COOKIE = 'oauth_session';
const GITHUB_API_BASE = 'https://api.github.com';
const GITHUB_AUTHORIZE_URL = 'https://github.com/login/oauth/authorize';
const GITHUB_TOKEN_URL = 'https://github.com/login/oauth/access_token';
const USER_AGENT = 'RashadhMotionStudio';

function getGithubCredentials(): { clientId: string; clientSecret: string } | null {
  const clientId = (process.env.GITHUB_CLIENT_ID ?? '').trim();
  const clientSecret = (process.env.GITHUB_CLIENT_SECRET ?? '').trim();
  if (!clientId || !clientSecret) return null;
  return { clientId, clientSecret };
}

function getBaseCookieOptions(maxAgeMs: number, cookiePath: string) {
  return {
    httpOnly: true,
    secure: true,
    sameSite: 'none' as const,
    path: cookiePath,
    maxAge: maxAgeMs,
  };
}

function getClearCookieOptions(cookiePath: string) {
  return {
    httpOnly: true,
    secure: true,
    sameSite: 'none' as const,
    path: cookiePath,
  };
}

function requireValidOrigin(req: Request, res: Response): boolean {
  const origin = req.get('origin');
  if (!isAllowedRequestOrigin(origin)) {
    res.status(403).json({ error: 'Forbidden request origin.' });
    return false;
  }
  return true;
}

function requireGithubToken(req: Request, res: Response): { sessionId: string; accessToken: string } | null {
  const cookies = parseCookies(req.headers.cookie);
  const sessionId = cookies[SESSION_COOKIE];
  const session = getSessionToken(sessionId);
  if (!sessionId || !session) {
    res.status(401).json({ error: 'Connect your GitHub account first.' });
    return null;
  }
  return { sessionId, accessToken: session.accessToken };
}

async function githubApiFetch(endpointPath: string, accessToken: string, init: RequestInit = {}): Promise<globalThis.Response> {
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${accessToken}`);
  headers.set('Accept', 'application/vnd.github+json');
  headers.set('User-Agent', USER_AGENT);
  headers.set('X-GitHub-Api-Version', '2022-11-28');
  return fetch(`${GITHUB_API_BASE}${endpointPath}`, {
    ...init,
    headers,
    signal: AbortSignal.timeout(15000),
  });
}

async function upsertGithubFile(params: {
  accessToken: string;
  owner: string;
  repo: string;
  branch: string;
  filePath: string;
  contentText: string;
  message: string;
}): Promise<{ ok: true; htmlUrl: string; path: string } | { ok: false; status: number; error: string }> {
  const encodedPath = params.filePath.split('/').map(encodeURIComponent).join('/');
  const baseEndpoint = `/repos/${encodeURIComponent(params.owner)}/${encodeURIComponent(params.repo)}/contents/${encodedPath}`;

  let existingSha: string | undefined;
  const checkRes = await githubApiFetch(`${baseEndpoint}?ref=${encodeURIComponent(params.branch)}`, params.accessToken);
  if (checkRes.ok) {
    const existing = (await checkRes.json()) as { sha?: string };
    if (typeof existing.sha === 'string') {
      existingSha = existing.sha;
    }
  } else if (checkRes.status !== 404) {
    const errBody = (await checkRes.json().catch(() => ({}))) as { message?: string };
    return {
      ok: false,
      status: checkRes.status >= 400 && checkRes.status < 500 ? checkRes.status : 400,
      error: errBody.message || `Could not inspect ${params.filePath} in GitHub repository.`,
    };
  }

  const putRes = await githubApiFetch(baseEndpoint, params.accessToken, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: params.message,
      content: Buffer.from(params.contentText, 'utf8').toString('base64'),
      branch: params.branch,
      ...(existingSha ? { sha: existingSha } : {}),
    }),
  });

  if (!putRes.ok) {
    const errBody = (await putRes.json().catch(() => ({}))) as { message?: string };
    return {
      ok: false,
      status: putRes.status >= 400 && putRes.status < 500 ? putRes.status : 400,
      error: errBody.message || `GitHub rejected upload for ${params.filePath}.`,
    };
  }

  const saved = (await putRes.json()) as { content?: { html_url?: string; path?: string } };
  return {
    ok: true,
    htmlUrl: saved.content?.html_url || `https://github.com/${params.owner}/${params.repo}/blob/${params.branch}/${params.filePath}`,
    path: saved.content?.path || params.filePath,
  };
}

export function createGithubRouter(): express.Router {
  const router = express.Router();

  router.get('/api/auth/url', (_req: Request, res: Response) => {
    const creds = getGithubCredentials();
    const redirectUri = getRedirectUri('/auth/callback');
    if (!creds) {
      res.status(400).json({
        error: 'GitHub OAuth is not configured yet. Add GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET in Settings > Secrets.',
        redirectUri,
      });
      return;
    }

    const { state, nonce } = createOAuthState();
    res.cookie(STATE_COOKIE, nonce, getBaseCookieOptions(10 * 60 * 1000, '/auth/callback'));

    const params = new URLSearchParams({
      client_id: creds.clientId,
      redirect_uri: redirectUri,
      scope: 'read:user repo',
      state,
    });
    res.json({ url: `${GITHUB_AUTHORIZE_URL}?${params.toString()}` });
  });

  router.get(['/auth/callback', '/auth/callback/'], async (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');

    const sendError = (status: number, message: string) => {
      res.clearCookie(STATE_COOKIE, getClearCookieOptions('/auth/callback'));
      res.status(status).send(renderOAuthCallbackHtml({ ok: false, error: message }));
    };

    const oauthError = typeof req.query.error === 'string' ? req.query.error.trim() : '';
    if (oauthError) {
      const desc = typeof req.query.error_description === 'string' ? req.query.error_description.trim() : 'Authorization was declined on GitHub.';
      sendError(400, desc);
      return;
    }

    const code = typeof req.query.code === 'string' ? req.query.code.trim() : '';
    const state = typeof req.query.state === 'string' ? req.query.state.trim() : '';
    const cookies = parseCookies(req.headers.cookie);
    const nonceCookie = cookies[STATE_COOKIE];
    res.clearCookie(STATE_COOKIE, getClearCookieOptions('/auth/callback'));

    if (!code || !state || !consumeOAuthState(state, nonceCookie)) {
      sendError(400, 'Sign-in state expired or did not match this browser. Close this window and click Connect GitHub again.');
      return;
    }

    const creds = getGithubCredentials();
    if (!creds) {
      sendError(500, 'GitHub OAuth credentials are missing on the server.');
      return;
    }

    try {
      const redirectUri = getRedirectUri('/auth/callback');
      const tokenRes = await fetch(GITHUB_TOKEN_URL, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          'User-Agent': USER_AGENT,
        },
        body: JSON.stringify({
          client_id: creds.clientId,
          client_secret: creds.clientSecret,
          code,
          redirect_uri: redirectUri,
        }),
        signal: AbortSignal.timeout(12000),
      });

      const tokenJson = (await tokenRes.json().catch(() => ({}))) as {
        access_token?: string;
        scope?: string;
        error?: string;
        error_description?: string;
      };

      if (!tokenRes.ok || !tokenJson.access_token) {
        sendError(400, tokenJson.error_description || 'Could not complete GitHub token exchange. Verify your Client Secret and callback URL.');
        return;
      }

      const sessionId = saveSessionToken(tokenJson.access_token, tokenJson.scope ?? '');
      res.cookie(SESSION_COOKIE, sessionId, getBaseCookieOptions(24 * 60 * 60 * 1000, '/'));
      res.status(200).send(renderOAuthCallbackHtml({ ok: true }));
    } catch {
      sendError(500, 'Network error while reaching GitHub. Close this window and try again.');
    }
  });

  const handleAuthStatus = async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const configured = Boolean(getGithubCredentials());
    const redirectUri = getRedirectUri('/auth/callback');
    const cookies = parseCookies(req.headers.cookie);
    const sessionId = cookies[SESSION_COOKIE];
    const session = getSessionToken(sessionId);

    if (!session) {
      res.json({ configured, connected: false, redirectUri });
      return;
    }

    try {
      const userRes = await githubApiFetch('/user', session.accessToken);
      if (userRes.status === 401) {
        deleteSessionToken(sessionId);
        res.clearCookie(SESSION_COOKIE, getClearCookieOptions('/'));
        res.json({ configured, connected: false, redirectUri });
        return;
      }
      if (!userRes.ok) {
        res.json({ configured, connected: false, redirectUri });
        return;
      }
      const profile = (await userRes.json()) as {
        login?: string;
        name?: string | null;
        avatar_url?: string;
        html_url?: string;
      };
      res.json({
        configured,
        connected: Boolean(profile.login),
        redirectUri,
        user: profile.login
          ? {
              login: profile.login,
              name: profile.name || profile.login,
              avatarUrl: profile.avatar_url || '',
              htmlUrl: profile.html_url || `https://github.com/${profile.login}`,
            }
          : undefined,
      });
    } catch {
      res.json({ configured, connected: false, redirectUri });
    }
  };

  router.get('/api/auth/status', handleAuthStatus);
  router.get('/api/github/status', handleAuthStatus);

  router.post('/api/auth/logout', (req: Request, res: Response) => {
    if (!requireValidOrigin(req, res)) return;
    const cookies = parseCookies(req.headers.cookie);
    deleteSessionToken(cookies[SESSION_COOKIE]);
    res.clearCookie(SESSION_COOKIE, getClearCookieOptions('/'));
    res.json({ ok: true });
  });

  router.get('/api/github/repos', async (req: Request, res: Response) => {
    const auth = requireGithubToken(req, res);
    if (!auth) return;
    try {
      const reposRes = await githubApiFetch('/user/repos?sort=updated&per_page=30&affiliation=owner,collaborator', auth.accessToken);
      if (reposRes.status === 401) {
        deleteSessionToken(auth.sessionId);
        res.clearCookie(SESSION_COOKIE, getClearCookieOptions('/'));
        res.status(401).json({ error: 'GitHub session expired. Please connect again.' });
        return;
      }
      if (!reposRes.ok) {
        res.status(400).json({ error: 'Could not load repositories from GitHub.' });
        return;
      }
      const list = (await reposRes.json()) as Array<{
        id: number;
        name: string;
        full_name: string;
        private: boolean;
        default_branch: string;
        html_url: string;
        updated_at: string;
        owner?: { login?: string };
      }>;
      res.json({
        repos: list.map((r) => ({
          id: r.id,
          name: r.name,
          owner: r.owner?.login || r.full_name.split('/')[0] || '',
          fullName: r.full_name,
          isPrivate: Boolean(r.private),
          defaultBranch: r.default_branch || 'main',
          htmlUrl: r.html_url,
          updatedAt: r.updated_at,
        })),
      });
    } catch {
      res.status(500).json({ error: 'Unable to contact GitHub right now.' });
    }
  });

  router.post('/api/github/create-repo', async (req: Request, res: Response) => {
    if (!requireValidOrigin(req, res)) return;
    const auth = requireGithubToken(req, res);
    if (!auth) return;

    const body = req.body as { name?: unknown; description?: unknown; isPrivate?: unknown };
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const description = typeof body.description === 'string' ? body.description.trim().slice(0, 240) : 'Rashadh Motion Studio reel projects';
    const isPrivate = body.isPrivate !== false;

    if (!isValidGithubSegment(name)) {
      res.status(400).json({ error: 'Repository name must use 1-100 letters, numbers, dots, dashes, or underscores.' });
      return;
    }

    try {
      const createRes = await githubApiFetch('/user/repos', auth.accessToken, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          description,
          private: isPrivate,
          auto_init: true,
        }),
      });
      const payload = (await createRes.json().catch(() => ({}))) as {
        id?: number;
        name?: string;
        full_name?: string;
        private?: boolean;
        default_branch?: string;
        html_url?: string;
        updated_at?: string;
        owner?: { login?: string };
        message?: string;
      };
      if (!createRes.ok || !payload.name) {
        res.status(createRes.status >= 400 && createRes.status < 500 ? createRes.status : 400).json({
          error: payload.message || 'GitHub could not create this repository.',
        });
        return;
      }
      res.status(201).json({
        repo: {
          id: payload.id ?? Date.now(),
          name: payload.name,
          owner: payload.owner?.login || payload.full_name?.split('/')[0] || '',
          fullName: payload.full_name || payload.name,
          isPrivate: Boolean(payload.private),
          defaultBranch: payload.default_branch || 'main',
          htmlUrl: payload.html_url || '',
          updatedAt: payload.updated_at || new Date().toISOString(),
        },
      });
    } catch {
      res.status(500).json({ error: 'Unable to create repository on GitHub right now.' });
    }
  });

  router.post('/api/github/push-project', async (req: Request, res: Response) => {
    if (!requireValidOrigin(req, res)) return;
    const auth = requireGithubToken(req, res);
    if (!auth) return;

    const body = req.body as {
      owner?: unknown;
      repo?: unknown;
      branch?: unknown;
      filePath?: unknown;
      commitMessage?: unknown;
      projectJson?: unknown;
      directorJson?: unknown;
      srtContent?: unknown;
    };

    if (!isValidGithubSegment(body.owner) || !isValidGithubSegment(body.repo)) {
      res.status(400).json({ error: 'Select a valid GitHub repository first.' });
      return;
    }
    const branch = isValidGithubBranch(body.branch) ? body.branch.trim() : 'main';
    const primaryPath = sanitizeGithubRepoPath(body.filePath);
    if (!primaryPath || !primaryPath.endsWith('.json')) {
      res.status(400).json({ error: 'File path must stay inside the repository and end with .json.' });
      return;
    }
    if (typeof body.projectJson !== 'string' || body.projectJson.length < 2 || body.projectJson.length > 8_000_000) {
      res.status(400).json({ error: 'Project JSON payload is missing or exceeds 8 MB.' });
      return;
    }
    const commitMessage =
      typeof body.commitMessage === 'string' && body.commitMessage.trim()
        ? body.commitMessage.trim().slice(0, 140)
        : `Save ${primaryPath} from Rashadh Motion Studio`;

    const filesToPush: Array<{ path: string; content: string }> = [{ path: primaryPath, content: body.projectJson }];
    const stem = primaryPath.replace(/\.reelmaker\.json$/i, '').replace(/\.json$/i, '');

    if (typeof body.directorJson === 'string' && body.directorJson.trim().length > 2) {
      const directorPath = sanitizeGithubRepoPath(`${stem}.director.json`);
      if (directorPath) {
        filesToPush.push({ path: directorPath, content: body.directorJson.slice(0, 1_000_000) });
      }
    }
    if (typeof body.srtContent === 'string' && body.srtContent.trim().length > 2) {
      const srtPath = sanitizeGithubRepoPath(`${stem}.srt`);
      if (srtPath) {
        filesToPush.push({ path: srtPath, content: body.srtContent.slice(0, 500_000) });
      }
    }

    try {
      const savedFiles: Array<{ path: string; htmlUrl: string }> = [];
      for (const file of filesToPush) {
        const result = await upsertGithubFile({
          accessToken: auth.accessToken,
          owner: body.owner,
          repo: body.repo,
          branch,
          filePath: file.path,
          contentText: file.content,
          message: commitMessage,
        });
        if (!result.ok) {
          res.status(result.status).json({ error: result.error });
          return;
        }
        savedFiles.push({ path: result.path, htmlUrl: result.htmlUrl });
      }
      res.json({ ok: true, files: savedFiles });
    } catch {
      res.status(500).json({ error: 'Failed while uploading project files to GitHub.' });
    }
  });

  router.get('/api/github/repo-files', async (req: Request, res: Response) => {
    const auth = requireGithubToken(req, res);
    if (!auth) return;

    const owner = req.query.owner;
    const repo = req.query.repo;
    const branch = isValidGithubBranch(req.query.branch) ? String(req.query.branch).trim() : 'main';

    if (!isValidGithubSegment(owner) || !isValidGithubSegment(repo)) {
      res.status(400).json({ error: 'Invalid repository identifier.' });
      return;
    }

    try {
      const collected: Array<{ name: string; path: string; size: number; htmlUrl: string }> = [];
      for (const folder of ['projects', '']) {
        const suffix = folder ? `/contents/${folder}` : '/contents';
        const listRes = await githubApiFetch(
          `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}${suffix}?ref=${encodeURIComponent(branch)}`,
          auth.accessToken
        );
        if (!listRes.ok) continue;
        const entries = (await listRes.json()) as unknown;
        if (!Array.isArray(entries)) continue;
        for (const item of entries) {
          if (!item || typeof item !== 'object') continue;
          const rec = item as { type?: string; name?: string; path?: string; size?: number; html_url?: string };
          if (rec.type === 'file' && typeof rec.name === 'string' && typeof rec.path === 'string' && rec.name.endsWith('.reelmaker.json')) {
            if (!collected.some((existing) => existing.path === rec.path)) {
              collected.push({
                name: rec.name,
                path: rec.path,
                size: Number(rec.size || 0),
                htmlUrl: rec.html_url || '',
              });
            }
          }
        }
      }
      res.json({ files: collected });
    } catch {
      res.status(500).json({ error: 'Could not inspect saved reel drafts in this repository.' });
    }
  });

  router.get('/api/github/file-content', async (req: Request, res: Response) => {
    const auth = requireGithubToken(req, res);
    if (!auth) return;

    const owner = req.query.owner;
    const repo = req.query.repo;
    const branch = isValidGithubBranch(req.query.branch) ? String(req.query.branch).trim() : 'main';
    const filePath = sanitizeGithubRepoPath(req.query.path);

    if (!isValidGithubSegment(owner) || !isValidGithubSegment(repo) || !filePath || !filePath.endsWith('.json')) {
      res.status(400).json({ error: 'Invalid repository file request.' });
      return;
    }

    try {
      const encodedPath = filePath.split('/').map(encodeURIComponent).join('/');
      const fileRes = await githubApiFetch(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodedPath}?ref=${encodeURIComponent(branch)}`,
        auth.accessToken
      );
      if (!fileRes.ok) {
        res.status(fileRes.status === 404 ? 404 : 400).json({ error: 'Could not read that project file from GitHub.' });
        return;
      }
      const payload = (await fileRes.json()) as { content?: string; encoding?: string; name?: string };
      if (!payload.content || payload.encoding !== 'base64') {
        res.status(400).json({ error: 'Selected file could not be decoded as UTF-8 JSON.' });
        return;
      }
      const text = Buffer.from(payload.content.replace(/\n/g, ''), 'base64').toString('utf8');
      res.json({ path: filePath, content: text });
    } catch {
      res.status(500).json({ error: 'Failed while downloading project file from GitHub.' });
    }
  });

  return router;
}
