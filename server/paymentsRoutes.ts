import crypto from 'node:crypto';
import { Router } from 'express';
import type { Request, Response } from 'express';
import { recordSecurityEvent } from './securityMiddleware.ts';

export type ServerPlanTier = 'free' | 'starter' | 'professional' | 'business';
export type ServerPaymentProvider =
  | 'payhere_gateway'
  | 'visa_card'
  | 'mastercard'
  | 'bank_transfer_manual'
  | 'stripe_gateway';

interface CanonicalPlanDefinition {
  id: string;
  name: string;
  tier: ServerPlanTier;
  price: number;
  currency: 'LKR';
  durationDays: number;
}

const CANONICAL_PLANS: Record<string, CanonicalPlanDefinition> = {
  free: {
    id: 'free',
    name: 'Free Plan',
    tier: 'free',
    price: 0,
    currency: 'LKR',
    durationDays: 30,
  },
  starter_monthly: {
    id: 'starter_monthly',
    name: 'Starter Plan',
    tier: 'starter',
    price: 5000,
    currency: 'LKR',
    durationDays: 30,
  },
  premium_monthly: {
    id: 'premium_monthly',
    name: 'Starter Plan',
    tier: 'starter',
    price: 5000,
    currency: 'LKR',
    durationDays: 30,
  },
  professional_monthly: {
    id: 'professional_monthly',
    name: 'Professional Plan',
    tier: 'professional',
    price: 10000,
    currency: 'LKR',
    durationDays: 30,
  },
  business_monthly: {
    id: 'business_monthly',
    name: 'Business Plan',
    tier: 'business',
    price: 20000,
    currency: 'LKR',
    durationDays: 30,
  },
};

export interface VerifiedTransactionRecord {
  orderId: string;
  externalTransactionId: string;
  provider: ServerPaymentProvider;
  planId: string;
  planName: string;
  tier: ServerPlanTier;
  amount: number;
  currency: 'LKR' | 'USD';
  status: 'pending_verification' | 'verified' | 'failed';
  signatureVerified: boolean;
  auditSignature: string;
  createdAtMs: number;
  verifiedAtMs: number;
  note: string;
}

const MAX_LEDGER_SIZE = 2000;
const MAX_PROCESSED_TX = 4000;
const MAX_IDEMPOTENCY_KEYS = 1000;
const IDEMPOTENCY_TTL_MS = 10 * 60 * 1000;

const processedExternalTxIds = new Set<string>();
const orderLedger = new Map<string, VerifiedTransactionRecord>();
const checkoutIdempotencyCache = new Map<
  string,
  { expiresAtMs: number; payload: Record<string, unknown> }
>();

const globalPaymentsBoot = globalThis as typeof globalThis & {
  __techmanAuditFallbackSecret?: string;
};

function recordProcessedTx(txKey: string): void {
  if (processedExternalTxIds.size >= MAX_PROCESSED_TX) {
    const oldest = processedExternalTxIds.values().next().value;
    if (oldest) processedExternalTxIds.delete(oldest);
  }
  processedExternalTxIds.add(txKey);
}

function saveLedgerOrder(orderId: string, record: VerifiedTransactionRecord): void {
  if (orderLedger.size >= MAX_LEDGER_SIZE) {
    const oldest = orderLedger.keys().next().value;
    if (oldest) orderLedger.delete(oldest);
  }
  orderLedger.set(orderId, record);
}

function saveIdempotencyResult(key: string, payload: Record<string, unknown>): void {
  const now = Date.now();
  if (checkoutIdempotencyCache.size >= MAX_IDEMPOTENCY_KEYS) {
    for (const [k, entry] of checkoutIdempotencyCache.entries()) {
      if (entry.expiresAtMs <= now) checkoutIdempotencyCache.delete(k);
    }
    while (checkoutIdempotencyCache.size >= MAX_IDEMPOTENCY_KEYS) {
      const oldest = checkoutIdempotencyCache.keys().next().value;
      if (!oldest) break;
      checkoutIdempotencyCache.delete(oldest);
    }
  }
  checkoutIdempotencyCache.set(key, {
    expiresAtMs: now + IDEMPOTENCY_TTL_MS,
    payload,
  });
}

function md5Upper(input: string): string {
  return crypto.createHash('md5').update(input, 'utf8').digest('hex').toUpperCase();
}

function getAuditSecret(): string {
  const configured =
    process.env.PAYMENT_AUDIT_SIGNING_SECRET?.trim() ||
    process.env.PAYHERE_MERCHANT_SECRET?.trim() ||
    process.env.STRIPE_WEBHOOK_SECRET?.trim();
  if (configured) return configured;
  return (globalPaymentsBoot.__techmanAuditFallbackSecret ??= crypto
    .randomBytes(32)
    .toString('hex'));
}

function signAuditRecord(payload: string): string {
  return crypto.createHmac('sha256', getAuditSecret()).update(payload, 'utf8').digest('hex');
}

function computePayHereCheckoutHash(params: {
  merchantId: string;
  orderId: string;
  amount: number;
  currency: string;
  merchantSecret: string;
}): string {
  const formattedAmount = params.amount.toFixed(2);
  const hashedSecret = md5Upper(params.merchantSecret);
  return md5Upper(
    `${params.merchantId}${params.orderId}${formattedAmount}${params.currency}${hashedSecret}`
  );
}

function verifyPayHereWebhookSignature(params: {
  merchantId: string;
  orderId: string;
  payhereAmount: string;
  payhereCurrency: string;
  statusCode: string;
  md5sig: string;
  merchantSecret: string;
}): boolean {
  if (!params.md5sig || !params.merchantSecret) return false;
  const hashedSecret = md5Upper(params.merchantSecret);
  const expected = md5Upper(
    `${params.merchantId}${params.orderId}${params.payhereAmount}${params.payhereCurrency}${params.statusCode}${hashedSecret}`
  );
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(params.md5sig.trim().toUpperCase(), 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function verifyStripeWebhookSignature(
  rawBody: Buffer,
  signatureHeader: string,
  webhookSecret: string
): boolean {
  if (!signatureHeader || !webhookSecret) return false;
  const parts = signatureHeader.split(',').map((p) => p.trim());
  const timestampPart = parts.find((p) => p.startsWith('t='));
  const v1Parts = parts.filter((p) => p.startsWith('v1=')).map((p) => p.slice(3));
  if (!timestampPart || v1Parts.length === 0) return false;

  const timestamp = timestampPart.slice(2);
  const tsNum = Number(timestamp);
  if (!Number.isFinite(tsNum) || Math.abs(Math.floor(Date.now() / 1000) - tsNum) > 300) {
    return false;
  }

  const signedPayload = `${timestamp}.${rawBody.toString('utf8')}`;
  const expectedSig = crypto
    .createHmac('sha256', webhookSecret)
    .update(signedPayload, 'utf8')
    .digest('hex');

  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  return v1Parts.some((candidate) => {
    const candidateBuf = Buffer.from(candidate, 'utf8');
    return expectedBuf.length === candidateBuf.length && crypto.timingSafeEqual(expectedBuf, candidateBuf);
  });
}

export function resolveCanonicalPlan(planId: string): CanonicalPlanDefinition | null {
  return CANONICAL_PLANS[planId] ?? null;
}

export function createPaymentsRouter(): Router {
  const router = Router();

  router.get('/api/payments/status', (_req: Request, res: Response) => {
    const payhereConfigured = Boolean(
      process.env.PAYHERE_MERCHANT_ID?.trim() && process.env.PAYHERE_MERCHANT_SECRET?.trim()
    );
    const stripeConfigured = Boolean(process.env.STRIPE_SECRET_KEY?.trim());
    const payhereSandbox = process.env.PAYHERE_SANDBOX !== 'false';

    res.json({
      payhereConfigured,
      payhereSandbox,
      stripeConfigured,
      visaMastercardSupportedVia: payhereConfigured ? 'payhere' : stripeConfigured ? 'stripe' : 'manual_admin',
      manualTransferSupported: true,
      supportedCurrencies: ['LKR', 'USD'],
      supportedMethods: [
        'payhere_gateway',
        'visa_card',
        'mastercard',
        'bank_transfer_manual',
        'stripe_gateway',
      ],
    });
  });

  router.post('/api/payments/create-checkout', (req: Request, res: Response) => {
    const idempotencyKeyRaw = req.header('Idempotency-Key')?.trim() || '';
    if (idempotencyKeyRaw) {
      if (!/^[a-zA-Z0-9_-]{8,96}$/.test(idempotencyKeyRaw)) {
        res.status(400).json({ error: 'Invalid Idempotency-Key header format.' });
        return;
      }
      const cached = checkoutIdempotencyCache.get(idempotencyKeyRaw);
      if (cached && cached.expiresAtMs > Date.now()) {
        res.json({ ...cached.payload, idempotentReplay: true });
        return;
      }
    }

    const body = req.body as {
      provider?: unknown;
      planId?: unknown;
      amount?: unknown;
      currency?: unknown;
      userEmail?: unknown;
      userName?: unknown;
      originUrl?: unknown;
    };

    const allowedProviders: ServerPaymentProvider[] = [
      'payhere_gateway',
      'visa_card',
      'mastercard',
      'bank_transfer_manual',
      'stripe_gateway',
    ];
    const provider: ServerPaymentProvider =
      typeof body.provider === 'string' && allowedProviders.includes(body.provider as ServerPaymentProvider)
        ? (body.provider as ServerPaymentProvider)
        : 'bank_transfer_manual';

    const planId = typeof body.planId === 'string' ? body.planId.trim() : '';
    const requestedAmount = Number(body.amount);
    const currency = body.currency === 'USD' ? 'USD' : 'LKR';

    if (!planId || !Number.isFinite(requestedAmount) || requestedAmount <= 0) {
      res.status(400).json({ error: 'Valid paid planId and positive amount are required.' });
      return;
    }

    const canonical = resolveCanonicalPlan(planId);
    if (!canonical || canonical.price <= 0) {
      res.status(400).json({ error: 'Unknown or non-paid subscription plan selected.' });
      return;
    }

    // Enforce server-authoritative pricing (reject LKR price tampering or suspiciously low USD amounts)
    if (currency === 'LKR' && Math.abs(canonical.price - requestedAmount) > 0.01) {
      recordSecurityEvent(
        'warn',
        'webhook',
        `Checkout LKR price tampering rejected for plan ${canonical.id}`,
        '/api/payments/create-checkout'
      );
      res.status(400).json({
        error: `Amount mismatch detected. ${canonical.name} requires LKR ${canonical.price.toLocaleString()}.`,
      });
      return;
    }
    const minUsdEquivalent = Math.max(5, Math.floor(canonical.price / 450));
    if (currency === 'USD' && requestedAmount < minUsdEquivalent) {
      recordSecurityEvent(
        'warn',
        'webhook',
        `Checkout USD price threshold rejection for plan ${canonical.id}`,
        '/api/payments/create-checkout'
      );
      res.status(400).json({
        error: `USD checkout amount is below canonical tier threshold for ${canonical.name}.`,
      });
      return;
    }

    const orderId = `TM-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

    if (provider === 'payhere_gateway' || provider === 'visa_card' || provider === 'mastercard') {
      const merchantId = process.env.PAYHERE_MERCHANT_ID?.trim();
      const merchantSecret = process.env.PAYHERE_MERCHANT_SECRET?.trim();
      const stripeKey = process.env.STRIPE_SECRET_KEY?.trim();

      if (merchantId && merchantSecret) {
        const payhereHash = computePayHereCheckoutHash({
          merchantId,
          orderId,
          amount: canonical.price,
          currency,
          merchantSecret,
        });
        const sandbox = process.env.PAYHERE_SANDBOX !== 'false';
        const checkoutUrl = sandbox
          ? 'https://sandbox.payhere.lk/pay/checkout'
          : 'https://www.payhere.lk/pay/checkout';

        const txRecord: VerifiedTransactionRecord = {
          orderId,
          externalTransactionId: '',
          provider,
          planId: canonical.id,
          planName: canonical.name,
          tier: canonical.tier,
          amount: canonical.price,
          currency,
          status: 'pending_verification',
          signatureVerified: false,
          auditSignature: signAuditRecord(`${orderId}:${canonical.id}:${canonical.price}:${currency}`),
          createdAtMs: Date.now(),
          verifiedAtMs: 0,
          note: 'Awaiting signed PayHere/Card gateway webhook confirmation.',
        };
        saveLedgerOrder(orderId, txRecord);

        const responsePayload = {
          ready: true,
          requiresGatewayRedirect: true,
          gateway: 'payhere',
          checkoutUrl,
          orderId,
          provider,
          planId: canonical.id,
          planName: canonical.name,
          amount: canonical.price,
          currency,
          payhereFields: {
            merchant_id: merchantId,
            order_id: orderId,
            items: `${canonical.name} (${canonical.durationDays} Days)`,
            currency,
            amount: canonical.price.toFixed(2),
            hash: payhereHash,
            first_name: typeof body.userName === 'string' ? body.userName.slice(0, 60) : 'TECHMAN',
            last_name: 'Creator',
            email: typeof body.userEmail === 'string' ? body.userEmail.slice(0, 120) : '',
          },
          message:
            'Signed PayHere / Visa / Mastercard checkout payload prepared on server. Subscription activates only after backend webhook signature verification.',
        };
        if (idempotencyKeyRaw) saveIdempotencyResult(idempotencyKeyRaw, responsePayload);
        res.json(responsePayload);
        return;
      }

      if ((provider === 'visa_card' || provider === 'mastercard') && stripeKey) {
        saveLedgerOrder(orderId, {
          orderId,
          externalTransactionId: '',
          provider,
          planId: canonical.id,
          planName: canonical.name,
          tier: canonical.tier,
          amount: canonical.price,
          currency,
          status: 'pending_verification',
          signatureVerified: false,
          auditSignature: signAuditRecord(`${orderId}:${canonical.id}:${canonical.price}:${currency}`),
          createdAtMs: Date.now(),
          verifiedAtMs: 0,
          note: 'Card checkout registered; waiting for verified Stripe webhook confirmation.',
        });
        const responsePayload = {
          ready: true,
          requiresGatewayRedirect: false,
          gateway: 'stripe',
          orderId,
          provider,
          planId: canonical.id,
          planName: canonical.name,
          amount: canonical.price,
          currency,
          message:
            'Card processor configured. Submit the gateway transaction reference below for backend / Super Admin verification.',
        };
        if (idempotencyKeyRaw) saveIdempotencyResult(idempotencyKeyRaw, responsePayload);
        res.json(responsePayload);
        return;
      }

      res.status(503).json({
        error:
          'Online card / PayHere merchant credentials are not configured on this server yet. Switch to Bank Transfer or Manual Admin Verification to submit your receipt reference safely.',
      });
      return;
    }

    if (provider === 'stripe_gateway') {
      const stripeKey = process.env.STRIPE_SECRET_KEY?.trim();
      if (!stripeKey) {
        res.status(503).json({
          error:
            'Stripe secret key is not configured on this server. Use Bank Transfer or Manual Admin Verification instead.',
        });
        return;
      }

      saveLedgerOrder(orderId, {
        orderId,
        externalTransactionId: '',
        provider,
        planId: canonical.id,
        planName: canonical.name,
        tier: canonical.tier,
        amount: canonical.price,
        currency,
        status: 'pending_verification',
        signatureVerified: false,
        auditSignature: signAuditRecord(`${orderId}:${canonical.id}:${canonical.price}:${currency}`),
        createdAtMs: Date.now(),
        verifiedAtMs: 0,
        note: 'Stripe checkout initialized; waiting for verified webhook event.',
      });

      const responsePayload = {
        ready: true,
        orderId,
        provider,
        planId: canonical.id,
        planName: canonical.name,
        amount: canonical.price,
        currency,
        message: 'Stripe checkout initialized on server. Activation occurs after verified webhook.',
      };
      if (idempotencyKeyRaw) saveIdempotencyResult(idempotencyKeyRaw, responsePayload);
      res.json(responsePayload);
      return;
    }

    // Manual Bank Transfer / Admin Verification
    saveLedgerOrder(orderId, {
      orderId,
      externalTransactionId: '',
      provider: 'bank_transfer_manual',
      planId: canonical.id,
      planName: canonical.name,
      tier: canonical.tier,
      amount: canonical.price,
      currency,
      status: 'pending_verification',
      signatureVerified: false,
      auditSignature: signAuditRecord(`${orderId}:${canonical.id}:${canonical.price}:${currency}`),
      createdAtMs: Date.now(),
      verifiedAtMs: 0,
      note: 'Awaiting manual payment verification by Super Admin.',
    });

    const manualPayload = {
      ready: true,
      orderId,
      provider: 'bank_transfer_manual',
      planId: canonical.id,
      planName: canonical.name,
      amount: canonical.price,
      currency,
      message: 'Submit your payment slip or reference below for Super Admin verification.',
    };
    if (idempotencyKeyRaw) saveIdempotencyResult(idempotencyKeyRaw, manualPayload);
    res.json(manualPayload);
  });

  // Official PayHere notify_url webhook endpoint (verifies MD5 signature + amount + currency + idempotency)
  router.post('/api/payments/webhook/payhere', (req: Request, res: Response) => {
    const merchantSecret = process.env.PAYHERE_MERCHANT_SECRET?.trim() || '';
    const configuredMerchantId = process.env.PAYHERE_MERCHANT_ID?.trim() || '';
    if (!merchantSecret || !configuredMerchantId) {
      res.status(503).json({ error: 'PayHere webhook secret not configured.' });
      return;
    }

    const payload = req.body as Record<string, unknown>;
    const merchantId = String(payload.merchant_id || '');
    const orderId = String(payload.order_id || '');
    const paymentId = String(payload.payment_id || '');
    const payhereAmount = String(payload.payhere_amount || '');
    const payhereCurrency = String(payload.payhere_currency || '');
    const statusCode = String(payload.status_code || '');
    const md5sig = String(payload.md5sig || '');

    if (!orderId || !paymentId || merchantId !== configuredMerchantId) {
      recordSecurityEvent('warn', 'webhook', 'PayHere webhook payload or merchant mismatch', '/api/payments/webhook/payhere');
      res.status(400).json({ error: 'Invalid PayHere notification payload or merchant mismatch.' });
      return;
    }

    if (processedExternalTxIds.has(`payhere:${paymentId}`)) {
      res.status(200).json({ ok: true, idempotent: true, orderId });
      return;
    }

    const sigValid = verifyPayHereWebhookSignature({
      merchantId,
      orderId,
      payhereAmount,
      payhereCurrency,
      statusCode,
      md5sig,
      merchantSecret,
    });

    if (!sigValid) {
      recordSecurityEvent('critical', 'webhook', 'Invalid PayHere MD5 webhook signature rejected', '/api/payments/webhook/payhere');
      res.status(401).json({ error: 'Invalid PayHere MD5 signature.' });
      return;
    }

    const existingOrder = orderLedger.get(orderId);
    const paidAmount = Number(payhereAmount);
    if (existingOrder) {
      if (
        Math.abs(existingOrder.amount - paidAmount) > 0.01 ||
        existingOrder.currency !== payhereCurrency
      ) {
        recordSecurityEvent('critical', 'webhook', 'PayHere paid amount or currency mismatch', '/api/payments/webhook/payhere');
        res.status(400).json({ error: 'Paid amount or currency does not match order ledger.' });
        return;
      }
    }

    recordProcessedTx(`payhere:${paymentId}`);
    const isSuccess = statusCode === '2';

    const updated: VerifiedTransactionRecord = {
      orderId,
      externalTransactionId: paymentId,
      provider: existingOrder?.provider ?? 'payhere_gateway',
      planId: existingOrder?.planId ?? 'starter_monthly',
      planName: existingOrder?.planName ?? 'TECHMAN Subscription',
      tier: existingOrder?.tier ?? 'starter',
      amount: paidAmount,
      currency: payhereCurrency === 'USD' ? 'USD' : 'LKR',
      status: isSuccess ? 'verified' : 'failed',
      signatureVerified: true,
      auditSignature: signAuditRecord(`${orderId}:${paymentId}:${paidAmount}:${statusCode}`),
      createdAtMs: existingOrder?.createdAtMs ?? Date.now(),
      verifiedAtMs: isSuccess ? Date.now() : 0,
      note: isSuccess
        ? `PayHere MD5 webhook verified (payment_id=${paymentId}).`
        : `PayHere returned non-success status_code=${statusCode}.`,
    };
    saveLedgerOrder(orderId, updated);

    res.status(200).json({ ok: true, verified: isSuccess, orderId, externalTransactionId: paymentId });
  });

  // Stripe Webhook Endpoint (verifies HMAC-SHA256 stripe-signature + rawBody + idempotency)
  router.post('/api/payments/webhook/stripe', (req: Request, res: Response) => {
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim() || '';
    if (!webhookSecret) {
      res.status(503).json({ error: 'Stripe webhook secret not configured.' });
      return;
    }

    const signatureHeader = String(req.headers['stripe-signature'] || '');
    const rawBody =
      (req as Request & { rawBody?: Buffer }).rawBody ??
      Buffer.from(JSON.stringify(req.body ?? {}), 'utf8');

    if (!verifyStripeWebhookSignature(rawBody, signatureHeader, webhookSecret)) {
      recordSecurityEvent('critical', 'webhook', 'Invalid Stripe HMAC webhook signature rejected', '/api/payments/webhook/stripe');
      res.status(401).json({ error: 'Invalid Stripe webhook signature.' });
      return;
    }

    const event = req.body as {
      id?: string;
      type?: string;
      data?: { object?: { id?: string; metadata?: Record<string, string>; amount_total?: number; currency?: string } };
    };
    const eventId = String(event?.id || '');
    if (!eventId) {
      res.status(400).json({ error: 'Missing Stripe event id.' });
      return;
    }
    if (processedExternalTxIds.has(`stripe:${eventId}`)) {
      res.status(200).json({ ok: true, idempotent: true });
      return;
    }

    recordProcessedTx(`stripe:${eventId}`);
    const obj = event.data?.object;
    const orderId = String(obj?.metadata?.orderId || obj?.id || eventId);
    const existingOrder = orderLedger.get(orderId);
    const isCompleted = event.type === 'checkout.session.completed' || event.type === 'payment_intent.succeeded';

    if (existingOrder) {
      saveLedgerOrder(orderId, {
        ...existingOrder,
        externalTransactionId: eventId,
        status: isCompleted ? 'verified' : existingOrder.status,
        signatureVerified: true,
        verifiedAtMs: isCompleted ? Date.now() : existingOrder.verifiedAtMs,
        note: `Stripe HMAC-SHA256 webhook verified (${event.type}).`,
      });
    }

    res.status(200).json({ ok: true, verified: isCompleted, orderId });
  });

  router.get('/api/payments/verify-order/:orderId', (req: Request, res: Response) => {
    const orderId = String(req.params.orderId || '').trim();
    if (!orderId || !/^[a-zA-Z0-9_-]{3,80}$/.test(orderId)) {
      res.status(400).json({ error: 'Invalid orderId format.' });
      return;
    }
    const record = orderLedger.get(orderId);
    if (!record) {
      res.status(404).json({
        orderId,
        status: 'pending_verification',
        verified: false,
        message: 'Order not verified by payment webhook. Pending manual/gateway confirmation.',
      });
      return;
    }
    res.json({
      ...record,
      verified: record.status === 'verified' && record.signatureVerified,
    });
  });

  return router;
}
