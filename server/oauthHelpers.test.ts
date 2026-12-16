import test from 'node:test';
import assert from 'node:assert/strict';
import {
  consumeOAuthState,
  createOAuthState,
  getRedirectUri,
  isAllowedRequestOrigin,
  isValidGithubBranch,
  isValidGithubSegment,
  parseCookies,
  sanitizeGithubRepoPath,
} from './oauthHelpers.ts';

test('OAuth state verification binds browser nonce and enforces single use', () => {
  const { state, nonce } = createOAuthState();
  assert.equal(consumeOAuthState(state, 'wrong-nonce'), false);
  // Failed verification consumes state to prevent replay guessing
  assert.equal(consumeOAuthState(state, nonce), false);

  const fresh = createOAuthState();
  assert.equal(consumeOAuthState(fresh.state, fresh.nonce), true);
  assert.equal(consumeOAuthState(fresh.state, fresh.nonce), false);
});

test('isAllowedRequestOrigin enforces exact origin match without wildcards or subdomains', () => {
  const expected = 'https://ais-dev-example.asia-southeast1.run.app';
  assert.equal(isAllowedRequestOrigin(expected, expected), true);
  assert.equal(isAllowedRequestOrigin(`${expected}.evil.com`, expected), false);
  assert.equal(isAllowedRequestOrigin('http://ais-dev-example.asia-southeast1.run.app', expected), false);
  assert.equal(isAllowedRequestOrigin(undefined, expected), false);
  assert.equal(isAllowedRequestOrigin('', expected), false);
});

test('getRedirectUri appends callback path to APP_URL without trailing slash duplicates', () => {
  assert.equal(
    getRedirectUri('/auth/callback', 'https://example.run.app/'),
    'https://example.run.app/auth/callback'
  );
  assert.equal(getRedirectUri('auth/callback', 'MY_APP_URL', 3000), 'http://localhost:3000/auth/callback');
});

test('parseCookies decodes valid header pairs cleanly', () => {
  const cookies = parseCookies('a=1; oauth_state_nonce=abc%2B123; empty=; badpair');
  assert.deepEqual(cookies, { a: '1', oauth_state_nonce: 'abc+123', empty: '' });
});

test('GitHub identifiers and repo paths reject traversal and unsafe characters', () => {
  assert.equal(isValidGithubSegment('rashadh-reels_2026'), true);
  assert.equal(isValidGithubSegment('../secret'), false);
  assert.equal(isValidGithubBranch('main'), true);
  assert.equal(isValidGithubBranch('feature/reels'), true);
  assert.equal(isValidGithubBranch('main..evil'), false);

  assert.equal(sanitizeGithubRepoPath('projects/my-reel.reelmaker.json'), 'projects/my-reel.reelmaker.json');
  assert.equal(sanitizeGithubRepoPath('/etc/passwd'), null);
  assert.equal(sanitizeGithubRepoPath('projects/../secret.json'), null);
  assert.equal(sanitizeGithubRepoPath('projects\\win.json'), null);
  assert.equal(sanitizeGithubRepoPath('projects/bad\0name.json'), null);
});
