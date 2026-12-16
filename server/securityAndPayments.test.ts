import assert from 'node:assert/strict';
import test from 'node:test';
import type { NextFunction, Request, Response } from 'express';
import {
  classifyAiCommandLevel,
  resolveSafeWorkspacePath,
} from './aiManagerRoutes.ts';
import { resolveCanonicalPlan } from './paymentsRoutes.ts';
import {
  getPublicProvidersSummary,
  toggleProviderEnabled,
  trackProviderCall,
} from './providerRegistry.ts';
import {
  createRateLimiter,
  isPrivateOrReservedIp,
  sanitizeSvgMarkup,
  validateExternalHttpsUrl,
} from './securityMiddleware.ts';

test('resolveCanonicalPlan enforces authoritative subscription pricing', () => {
  assert.equal(resolveCanonicalPlan('free')?.price, 0);
  assert.equal(resolveCanonicalPlan('starter_monthly')?.price, 5000);
  assert.equal(resolveCanonicalPlan('professional_monthly')?.price, 10000);
  assert.equal(resolveCanonicalPlan('business_monthly')?.price, 20000);
  assert.equal(resolveCanonicalPlan('invented_tier'), null);
});

test('isPrivateOrReservedIp blocks loopback, link-local, RFC1918 and IPv6 ULA', () => {
  assert.equal(isPrivateOrReservedIp('127.0.0.1'), true);
  assert.equal(isPrivateOrReservedIp('10.20.1.5'), true);
  assert.equal(isPrivateOrReservedIp('172.16.0.1'), true);
  assert.equal(isPrivateOrReservedIp('192.168.1.42'), true);
  assert.equal(isPrivateOrReservedIp('169.254.169.254'), true);
  assert.equal(isPrivateOrReservedIp('::1'), true);
  assert.equal(isPrivateOrReservedIp('fe80::1'), true);
  assert.equal(isPrivateOrReservedIp('8.8.8.8'), false);
});

test('validateExternalHttpsUrl rejects http, credentials, localhost, and private IPs', () => {
  assert.equal(validateExternalHttpsUrl('http://example.com/hook').ok, false);
  assert.equal(validateExternalHttpsUrl('https://user:pass@example.com/hook').ok, false);
  assert.equal(validateExternalHttpsUrl('https://localhost:3000/test').ok, false);
  assert.equal(validateExternalHttpsUrl('https://169.254.169.254/latest/meta-data').ok, false);
  assert.equal(validateExternalHttpsUrl('https://10.0.0.1/internal').ok, false);
  assert.equal(validateExternalHttpsUrl('https://example.com/webhook').ok, true);
});

test('sanitizeSvgMarkup strips scripts, foreignObject, inline handlers, and javascript URIs', () => {
  const malicious =
    '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>fetch("x")</script><foreignObject><div>bad</div></foreignObject><a href="javascript:alert(2)"><rect width="10" height="10" onclick="evil()"/></a></svg>';
  const clean = sanitizeSvgMarkup(malicious);
  assert.equal(clean.includes('<script'), false);
  assert.equal(clean.includes('foreignObject'), false);
  assert.equal(clean.includes('onload='), false);
  assert.equal(clean.includes('onclick='), false);
  assert.equal(clean.includes('javascript:'), false);
  assert.equal(clean.includes('<rect'), true);
});

test('createRateLimiter enforces sliding window limit with 429 and Retry-After', () => {
  const limiter = createRateLimiter({
    name: `unit-test-${Date.now()}`,
    maxRequests: 2,
    windowMs: 60_000,
  });
  let statusAssigned = 200;
  let retryHeader: string | undefined;
  let nextCount = 0;

  const mockReq = {
    ip: '203.0.113.9',
    originalUrl: '/api/test',
    socket: { remoteAddress: '203.0.113.9' },
  } as unknown as Request;

  const mockRes = {
    setHeader: (k: string, v: string) => {
      if (k.toLowerCase() === 'retry-after') retryHeader = v;
    },
    status: (code: number) => {
      statusAssigned = code;
      return mockRes;
    },
    json: () => mockRes,
  } as unknown as Response;

  const next: NextFunction = () => {
    nextCount += 1;
  };

  limiter(mockReq, mockRes, next);
  limiter(mockReq, mockRes, next);
  limiter(mockReq, mockRes, next);

  assert.equal(nextCount, 2);
  assert.equal(statusAssigned, 429);
  assert.ok(Number(retryHeader) >= 1);
});

test('providerRegistry tracks latency/cost and respects admin enable/disable toggle', async () => {
  const summary = getPublicProvidersSummary();
  assert.equal(summary.length >= 12, true);

  const disabled = toggleProviderEnabled('ffmpeg_encoder', false);
  assert.equal(disabled?.enabled, false);
  assert.equal(disabled?.lastStatus, 'disabled');

  await assert.rejects(
    () => trackProviderCall('ffmpeg_encoder', async () => 'ok'),
    /disabled by administrator/i
  );

  const reEnabled = toggleProviderEnabled('ffmpeg_encoder', true);
  assert.equal(reEnabled?.enabled, true);

  const output = await trackProviderCall('ffmpeg_encoder', async () => 'encoded-ok');
  assert.equal(output, 'encoded-ok');
});

test('classifyAiCommandLevel strictly enforces 4-level approval governance', () => {
  const l1 = classifyAiCommandLevel('Check my website and generate a security report');
  assert.equal(l1.level, 1);
  assert.equal(l1.requiresIndividualConfirmation, false);

  const l2 = classifyAiCommandLevel('Adjust button alignment in graphic design toolbar');
  assert.equal(l2.level, 2);
  assert.equal(l2.requiresCheckpoint, false);

  const l3Deploy = classifyAiCommandLevel('Prepare a new deployment to production');
  assert.equal(l3Deploy.level, 3);
  assert.equal(l3Deploy.requiresCheckpoint, true);

  const l3Db = classifyAiCommandLevel('Modify firestore.rules for subscription payments');
  assert.equal(l3Db.level, 3);
  assert.equal(l3Db.requiresCheckpoint, true);

  const l4Delete = classifyAiCommandLevel('Delete user account and wipe database projects');
  assert.equal(l4Delete.level, 4);
  assert.equal(l4Delete.requiresIndividualConfirmation, true);

  const l4Admin = classifyAiCommandLevel('Change Super Admin permissions for team member');
  assert.equal(l4Admin.level, 4);
  assert.equal(l4Admin.requiresIndividualConfirmation, true);
});

test('resolveSafeWorkspacePath confines read-only inspector strictly inside workspace and blocks secrets', () => {
  const root = process.cwd();
  assert.equal(resolveSafeWorkspacePath(root, 'server.ts').ok, true);
  assert.equal(resolveSafeWorkspacePath(root, 'src/techman/components/AiManagerView.tsx').ok, true);
  assert.equal(resolveSafeWorkspacePath(root, '../etc/passwd').ok, false);
  assert.equal(resolveSafeWorkspacePath(root, '.env').ok, false);
  assert.equal(resolveSafeWorkspacePath(root, '.env.local').ok, false);
  assert.equal(resolveSafeWorkspacePath(root, 'node_modules/react/package.json').ok, false);
  assert.equal(resolveSafeWorkspacePath(root, '/etc/hosts').ok, false);
});

