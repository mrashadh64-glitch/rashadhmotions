import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import type { ContentDayItem, PlanDayStatus, ScriptLanguage } from '../types/studio';
import { db } from './client';
import { handleFirestoreError, OperationType } from './errors';

export const SUPER_ADMIN_EMAIL = 'mrashadh64@gmail.com';

export type StudioNoteKind = 'chat' | 'doc' | 'decision' | 'location' | 'transcript';
export type UserRole = 'free' | 'premium' | 'super_admin';
export type PlanTier = 'free' | 'starter' | 'professional' | 'business';
export type SubscriptionStatus =
  | 'none'
  | 'active'
  | 'expired'
  | 'pending'
  | 'suspended'
  | 'cancelled';
export type PaymentProvider =
  | 'bank_transfer_manual'
  | 'payhere_gateway'
  | 'visa_card'
  | 'mastercard'
  | 'stripe_gateway';
export type PaymentStatus = 'pending_verification' | 'verified' | 'rejected';

export interface PlanUsageLimits {
  monthlyExports: number; // -1 for unlimited
  maxResolution: '720p' | '1080p' | '4k';
  cloudStorageMb: number;
  maxProjects: number;
  watermarkRequired: boolean;
  commercialUse: boolean;
  prioritySupport: boolean;
  allowAdvancedGraphic: boolean;
  allowReferencePro: boolean;
  allowKineticType: boolean;
  allowMotionStudio: boolean;
  allowProVideoEditor: boolean;
}

export interface StudioNoteItem {
  id: string;
  ownerId: string;
  kind: StudioNoteKind;
  title: string;
  body: string;
  placeId: string;
  updatedAtMs: number;
}

export interface UserWorkspaceProfile {
  ownerId: string;
  displayName: string;
  email: string;
  role: UserRole;
  planTier: PlanTier;
  subscriptionStatus: SubscriptionStatus;
  subscriptionPlanId: string;
  subscriptionStartAtMs: number;
  subscriptionExpiresAtMs: number;
  lastPaymentStatus: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface CloudDesignProjectRecord {
  id: string;
  ownerId: string;
  title: string;
  category: string;
  studioTool: string;
  aspectRatio: '16:9' | '9:16' | '1:1' | 'custom';
  canvasWidth: number;
  canvasHeight: number;
  durationSec: number;
  layerCount: number;
  designState: Record<string, unknown>;
  updatedAtMs: number;
}

export interface SubscriptionPlanRecord {
  id: string;
  name: string;
  tier: PlanTier;
  currency: 'LKR' | 'USD';
  price: number;
  durationDays: number;
  active: boolean;
  recommended: boolean;
  features: string[];
  limits: PlanUsageLimits;
  updatedAtMs: number;
}

export interface SubscriptionPaymentRecord {
  id: string;
  ownerId: string;
  userEmail: string;
  userName: string;
  planId: string;
  planName: string;
  amount: number;
  currency: 'LKR' | 'USD';
  provider: PaymentProvider;
  referenceCode: string;
  status: PaymentStatus;
  adminNote: string;
  verifiedAtMs: number;
  expiresAtMs: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface PaymentTransactionRecord {
  id: string;
  ownerId: string;
  paymentId: string;
  planId: string;
  provider: PaymentProvider;
  externalTransactionId: string;
  amount: number;
  currency: 'LKR' | 'USD';
  status: 'pending_verification' | 'verified' | 'failed' | 'rejected';
  signatureVerified: boolean;
  note: string;
  createdAtMs: number;
}

export type SubscriptionHistoryAction =
  | 'activated'
  | 'renewed'
  | 'upgraded'
  | 'extended'
  | 'cancelled'
  | 'suspended'
  | 'reactivated';

export interface SubscriptionHistoryRecord {
  id: string;
  ownerId: string;
  userEmail: string;
  planId: string;
  planName: string;
  tier: PlanTier;
  action: SubscriptionHistoryAction;
  actorEmail: string;
  amount: number;
  currency: 'LKR' | 'USD';
  expiresAtMs: number;
  note: string;
  createdAtMs: number;
}

export interface PlatformSettingsRecord {
  supportEmail: string;
  whatsappNumber: string;
  platformNotice: string;
  freeExportLimit: number;
  requireVerifiedSubscriptionForPro: boolean;
  updatedAtMs: number;
}

export const DEFAULT_LIMITS_BY_TIER: Record<PlanTier, PlanUsageLimits> = {
  free: {
    monthlyExports: 5,
    maxResolution: '720p',
    cloudStorageMb: 250,
    maxProjects: 5,
    watermarkRequired: true,
    commercialUse: false,
    prioritySupport: false,
    allowAdvancedGraphic: false,
    allowReferencePro: false,
    allowKineticType: false,
    allowMotionStudio: false,
    allowProVideoEditor: false,
  },
  starter: {
    monthlyExports: 50,
    maxResolution: '1080p',
    cloudStorageMb: 2000,
    maxProjects: 50,
    watermarkRequired: false,
    commercialUse: false,
    prioritySupport: false,
    allowAdvancedGraphic: false,
    allowReferencePro: true,
    allowKineticType: false,
    allowMotionStudio: true,
    allowProVideoEditor: false,
  },
  professional: {
    monthlyExports: 200,
    maxResolution: '1080p',
    cloudStorageMb: 10000,
    maxProjects: 250,
    watermarkRequired: false,
    commercialUse: true,
    prioritySupport: false,
    allowAdvancedGraphic: true,
    allowReferencePro: true,
    allowKineticType: true,
    allowMotionStudio: true,
    allowProVideoEditor: true,
  },
  business: {
    monthlyExports: -1,
    maxResolution: '4k',
    cloudStorageMb: 50000,
    maxProjects: 1000,
    watermarkRequired: false,
    commercialUse: true,
    prioritySupport: true,
    allowAdvancedGraphic: true,
    allowReferencePro: true,
    allowKineticType: true,
    allowMotionStudio: true,
    allowProVideoEditor: true,
  },
};

export const DEFAULT_SUBSCRIPTION_PLANS: SubscriptionPlanRecord[] = [
  {
    id: 'free',
    name: 'Free Plan',
    tier: 'free',
    currency: 'LKR',
    price: 0,
    durationDays: 30,
    active: true,
    recommended: false,
    features: [
      'Limited graphic design tools & basic editing',
      'Limited starter templates & basic asset library',
      'Up to 5 monthly exports (720p HD)',
      'Watermarked exports where applicable',
      'Limited cloud storage (250 MB · 5 projects)',
    ],
    limits: DEFAULT_LIMITS_BY_TIER.free,
    updatedAtMs: Date.now(),
  },
  {
    id: 'starter_monthly',
    name: 'Starter Plan',
    tier: 'starter',
    currency: 'LKR',
    price: 5000,
    durationDays: 30,
    active: true,
    recommended: false,
    features: [
      'Basic Graphic Design Studio & Poster Editor',
      'Social Media Design & Premium Templates',
      'Reference Image Editing & Basic Motion Graphics',
      'Up to 50 monthly exports (1080p Full HD, no watermark)',
      'Cloud Project Storage (2 GB · 50 projects)',
    ],
    limits: DEFAULT_LIMITS_BY_TIER.starter,
    updatedAtMs: Date.now(),
  },
  {
    id: 'professional_monthly',
    name: 'Professional Plan',
    tier: 'professional',
    currency: 'LKR',
    price: 10000,
    durationDays: 30,
    active: true,
    recommended: true,
    features: [
      'Everything in Starter + Advanced Graphic Design Editor',
      'Advanced Reference-to-Editable Design & Kinetic Typography',
      'Motion Graphics Studio & Professional Video Editing',
      'Advanced Animation Tools & Premium Asset Library',
      'High-resolution exports (200/mo · 1080p/2K) + 10 GB cloud storage',
    ],
    limits: DEFAULT_LIMITS_BY_TIER.professional,
    updatedAtMs: Date.now(),
  },
  {
    id: 'business_monthly',
    name: 'Business Plan',
    tier: 'business',
    currency: 'LKR',
    price: 20000,
    durationDays: 30,
    active: true,
    recommended: false,
    features: [
      'Everything in Professional + All Premium Studio Tools',
      'Advanced Video & Motion Graphics + 4K UHD Export',
      'Unlimited monthly exports & 50 GB maximum cloud storage',
      'Priority Support (0710108803 / mrashadh64@gmail.com)',
      'Full commercial-use license rights',
    ],
    limits: DEFAULT_LIMITS_BY_TIER.business,
    updatedAtMs: Date.now(),
  },
];

export const DEFAULT_SUBSCRIPTION_PLAN: SubscriptionPlanRecord = DEFAULT_SUBSCRIPTION_PLANS[1];

export const DEFAULT_PLATFORM_SETTINGS: PlatformSettingsRecord = {
  supportEmail: 'mrashadh64@gmail.com',
  whatsappNumber: '0710108803',
  platformNotice: 'TECHMAN PRO STUDIO · Graphic Design, Motion Graphics & Video Editing Platform',
  freeExportLimit: 5,
  requireVerifiedSubscriptionForPro: false,
  updatedAtMs: Date.now(),
};

const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]+$/;
const SAFE_PLACE_ID_REGEX = /^[a-zA-Z0-9_-]*$/;

function sanitizeId(raw: string, fallback: string, maxLen = 120): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, maxLen);
  return cleaned && SAFE_ID_REGEX.test(cleaned) ? cleaned : fallback;
}

function sanitizePlaceId(raw: string | undefined): string {
  const cleaned = (raw ?? '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 160);
  return SAFE_PLACE_ID_REGEX.test(cleaned) ? cleaned : '';
}

function clampString(raw: string | undefined, maxLen: number, fallback = ''): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return fallback;
  return trimmed.slice(0, maxLen);
}

function toMillis(ts: unknown, fallback = Date.now()): number {
  const rec = ts as { toMillis?: () => number } | undefined;
  return typeof rec?.toMillis === 'function' ? rec.toMillis() : fallback;
}

function isOwnerEmail(email: string | null | undefined): boolean {
  return (email ?? '').trim().toLowerCase() === SUPER_ADMIN_EMAIL;
}

export function inferTierFromPlanId(planId: string | undefined): PlanTier {
  const id = (planId ?? '').toLowerCase();
  if (id.includes('business') || id.includes('owner')) return 'business';
  if (id.includes('professional') || id.includes('pro_10')) return 'professional';
  if (id.includes('starter') || id.includes('premium')) return 'starter';
  return 'free';
}

export function isSubscriptionExpired(profile: UserWorkspaceProfile | null): boolean {
  if (!profile) return false;
  if (profile.role === 'super_admin' || isOwnerEmail(profile.email)) return false;
  if (profile.subscriptionStatus === 'suspended' || profile.subscriptionStatus === 'cancelled') {
    return false;
  }
  if (profile.subscriptionExpiresAtMs > 0 && profile.subscriptionExpiresAtMs < Date.now()) {
    return true;
  }
  return profile.subscriptionStatus === 'expired';
}

export function computeEffectiveRole(profile: UserWorkspaceProfile | null, user: User | null): UserRole {
  if (!user) return 'free';
  if (user.emailVerified && isOwnerEmail(user.email)) return 'super_admin';
  if (!profile) return 'free';
  if (profile.role === 'super_admin') return 'super_admin';
  if (profile.subscriptionStatus === 'suspended' || profile.subscriptionStatus === 'cancelled') {
    return 'free';
  }
  if (profile.role === 'premium') {
    if (profile.subscriptionExpiresAtMs > 0 && profile.subscriptionExpiresAtMs < Date.now()) {
      return 'free';
    }
    if (profile.subscriptionStatus === 'active') return 'premium';
  }
  return 'free';
}

export function computeEffectivePlanTier(
  profile: UserWorkspaceProfile | null,
  user: User | null
): PlanTier {
  if (!user) return 'free';
  if (user.emailVerified && isOwnerEmail(user.email)) return 'business';
  if (!profile) return 'free';
  if (profile.role === 'super_admin') return 'business';
  if (
    profile.subscriptionStatus === 'suspended' ||
    profile.subscriptionStatus === 'cancelled' ||
    profile.subscriptionStatus === 'expired' ||
    profile.subscriptionStatus === 'none' ||
    profile.subscriptionStatus === 'pending'
  ) {
    return 'free';
  }
  if (profile.subscriptionExpiresAtMs > 0 && profile.subscriptionExpiresAtMs < Date.now()) {
    return 'free';
  }
  if (profile.subscriptionStatus === 'active') {
    return profile.planTier !== 'free'
      ? profile.planTier
      : inferTierFromPlanId(profile.subscriptionPlanId);
  }
  return 'free';
}

export function getEntitlementsForTier(
  tier: PlanTier,
  plans: SubscriptionPlanRecord[] = DEFAULT_SUBSCRIPTION_PLANS,
  isSuperAdmin = false
): PlanUsageLimits {
  if (isSuperAdmin) {
    return { ...DEFAULT_LIMITS_BY_TIER.business, watermarkRequired: false, monthlyExports: -1 };
  }
  const matched = plans.find((p) => p.tier === tier);
  return matched?.limits ?? DEFAULT_LIMITS_BY_TIER[tier] ?? DEFAULT_LIMITS_BY_TIER.free;
}

export function formatTierBadgeLabel(tier: PlanTier, role: UserRole): string {
  if (role === 'super_admin') return 'Owner Unlimited';
  if (tier === 'business') return 'Business Plan';
  if (tier === 'professional') return 'Professional Plan';
  if (tier === 'starter') return 'Starter Plan';
  return 'Free Plan';
}

function parsePlanLimits(raw: unknown, tier: PlanTier): PlanUsageLimits {
  const defaults = DEFAULT_LIMITS_BY_TIER[tier];
  if (!raw || typeof raw !== 'object') return defaults;
  const r = raw as Record<string, unknown>;
  const maxRes = r.maxResolution === '4k' || r.maxResolution === '1080p' || r.maxResolution === '720p'
    ? r.maxResolution
    : defaults.maxResolution;
  return {
    monthlyExports:
      typeof r.monthlyExports === 'number' && Number.isFinite(r.monthlyExports)
        ? Math.round(r.monthlyExports)
        : defaults.monthlyExports,
    maxResolution: maxRes,
    cloudStorageMb: Math.max(50, Math.round(Number(r.cloudStorageMb) || defaults.cloudStorageMb)),
    maxProjects: Math.max(1, Math.round(Number(r.maxProjects) || defaults.maxProjects)),
    watermarkRequired:
      typeof r.watermarkRequired === 'boolean' ? r.watermarkRequired : defaults.watermarkRequired,
    commercialUse:
      typeof r.commercialUse === 'boolean' ? r.commercialUse : defaults.commercialUse,
    prioritySupport:
      typeof r.prioritySupport === 'boolean' ? r.prioritySupport : defaults.prioritySupport,
    allowAdvancedGraphic:
      typeof r.allowAdvancedGraphic === 'boolean' ? r.allowAdvancedGraphic : defaults.allowAdvancedGraphic,
    allowReferencePro:
      typeof r.allowReferencePro === 'boolean' ? r.allowReferencePro : defaults.allowReferencePro,
    allowKineticType:
      typeof r.allowKineticType === 'boolean' ? r.allowKineticType : defaults.allowKineticType,
    allowMotionStudio:
      typeof r.allowMotionStudio === 'boolean' ? r.allowMotionStudio : defaults.allowMotionStudio,
    allowProVideoEditor:
      typeof r.allowProVideoEditor === 'boolean' ? r.allowProVideoEditor : defaults.allowProVideoEditor,
  };
}

function parseUserProfile(uid: string, d: Record<string, unknown>): UserWorkspaceProfile {
  const role: UserRole =
    d.role === 'super_admin' || d.role === 'premium' || d.role === 'free' ? d.role : 'free';
  const subscriptionStatus: SubscriptionStatus =
    d.subscriptionStatus === 'active' ||
    d.subscriptionStatus === 'expired' ||
    d.subscriptionStatus === 'pending' ||
    d.subscriptionStatus === 'suspended' ||
    d.subscriptionStatus === 'cancelled' ||
    d.subscriptionStatus === 'none'
      ? d.subscriptionStatus
      : 'none';
  const planId = String(d.subscriptionPlanId || '');
  const rawTier = d.planTier;
  const planTier: PlanTier =
    rawTier === 'free' || rawTier === 'starter' || rawTier === 'professional' || rawTier === 'business'
      ? rawTier
      : role === 'super_admin'
        ? 'business'
        : role === 'premium'
          ? inferTierFromPlanId(planId)
          : 'free';

  return {
    ownerId: String(d.ownerId || uid),
    displayName: String(d.displayName || 'Creator'),
    email: String(d.email || ''),
    role,
    planTier,
    subscriptionStatus,
    subscriptionPlanId: planId,
    subscriptionStartAtMs: Math.max(0, Math.round(Number(d.subscriptionStartAtMs) || 0)),
    subscriptionExpiresAtMs: Math.max(0, Math.round(Number(d.subscriptionExpiresAtMs) || 0)),
    lastPaymentStatus: String(d.lastPaymentStatus || ''),
    createdAtMs: toMillis(d.createdAt),
    updatedAtMs: toMillis(d.updatedAt),
  };
}

export async function ensureUserWorkspace(user: User): Promise<UserWorkspaceProfile | null> {
  if (!user.emailVerified) return null;
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const displayName = clampString(user.displayName || user.email?.split('@')[0], 120, 'Creator');
  const email = clampString(user.email ?? '', 160, '');
  const ownerFlag = isOwnerEmail(user.email);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const initialProfile = {
        ownerId: user.uid,
        displayName,
        email,
        role: (ownerFlag ? 'super_admin' : 'free') as UserRole,
        planTier: (ownerFlag ? 'business' : 'free') as PlanTier,
        subscriptionStatus: (ownerFlag ? 'active' : 'none') as SubscriptionStatus,
        subscriptionPlanId: ownerFlag ? 'owner_lifetime' : 'free',
        subscriptionStartAtMs: ownerFlag ? Date.now() : 0,
        subscriptionExpiresAtMs: 0,
        lastPaymentStatus: ownerFlag ? 'owner_unlimited' : 'none',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(ref, initialProfile);
      return {
        ownerId: user.uid,
        displayName,
        email,
        role: initialProfile.role,
        planTier: initialProfile.planTier,
        subscriptionStatus: initialProfile.subscriptionStatus,
        subscriptionPlanId: initialProfile.subscriptionPlanId,
        subscriptionStartAtMs: initialProfile.subscriptionStartAtMs,
        subscriptionExpiresAtMs: 0,
        lastPaymentStatus: initialProfile.lastPaymentStatus,
        createdAtMs: Date.now(),
        updatedAtMs: Date.now(),
      };
    }

    const existing = snap.data() as Record<string, unknown>;
    if (!('role' in existing)) {
      const migrated = {
        ownerId: user.uid,
        displayName,
        email,
        role: (ownerFlag ? 'super_admin' : 'free') as UserRole,
        planTier: (ownerFlag ? 'business' : 'free') as PlanTier,
        subscriptionStatus: (ownerFlag ? 'active' : 'none') as SubscriptionStatus,
        subscriptionPlanId: ownerFlag ? 'owner_lifetime' : 'free',
        subscriptionStartAtMs: ownerFlag ? Date.now() : 0,
        subscriptionExpiresAtMs: 0,
        lastPaymentStatus: ownerFlag ? 'owner_unlimited' : 'none',
        createdAt: existing.createdAt ?? serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await updateDoc(ref, migrated);
      return parseUserProfile(user.uid, migrated);
    }

    if (existing.displayName !== displayName && !existing.displayName) {
      await updateDoc(ref, {
        displayName,
        updatedAt: serverTimestamp(),
      });
    }

    const freshSnap = await getDoc(ref);
    return freshSnap.exists()
      ? parseUserProfile(user.uid, freshSnap.data() as Record<string, unknown>)
      : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadUserProfile(user: User): Promise<UserWorkspaceProfile | null> {
  const path = `users/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', user.uid));
    if (!snap.exists()) return null;
    return parseUserProfile(user.uid, snap.data() as Record<string, unknown>);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function updateUserDisplayName(user: User, nextName: string): Promise<void> {
  if (!user.emailVerified) return;
  const safeName = clampString(nextName, 120, 'Creator');
  const path = `users/${user.uid}`;
  try {
    await updateDoc(doc(db, 'users', user.uid), {
      displayName: safeName,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

function compactDesignStateForCloud(raw: Record<string, unknown>): Record<string, unknown> {
  const clone = JSON.parse(
    JSON.stringify(raw, (_k, val) => {
      if (typeof val === 'string' && val.startsWith('data:') && val.length > 24000) {
        return '';
      }
      return val;
    })
  ) as Record<string, unknown>;
  return clone;
}

export async function saveCloudProject(
  user: User,
  params: {
    id: string;
    title: string;
    category: string;
    studioTool: string;
    aspectRatio: '16:9' | '9:16' | '1:1' | 'custom';
    canvasWidth: number;
    canvasHeight: number;
    durationSec: number;
    layerCount: number;
    designState: Record<string, unknown>;
  }
): Promise<void> {
  if (!user.emailVerified) {
    throw new Error('Verify your email address before saving projects to the cloud.');
  }
  const projectId = sanitizeId(params.id, `proj-${Date.now()}`, 120);
  const path = `users/${user.uid}/projects/${projectId}`;
  const ref = doc(db, 'users', user.uid, 'projects', projectId);

  const safePayload = {
    title: clampString(params.title, 180, 'Untitled Design'),
    category: clampString(params.category, 80, 'Graphic Design'),
    studioTool: clampString(params.studioTool, 60, 'graphic-design'),
    aspectRatio: params.aspectRatio,
    canvasWidth: Math.max(100, Math.min(4096, Math.round(params.canvasWidth))),
    canvasHeight: Math.max(100, Math.min(4096, Math.round(params.canvasHeight))),
    durationSec: Math.max(0, Math.min(600, Number(params.durationSec) || 0)),
    layerCount: Math.max(0, Math.min(200, Math.round(params.layerCount))),
    designState: compactDesignStateForCloud(params.designState),
    updatedAt: serverTimestamp(),
  };

  try {
    await ensureUserWorkspace(user);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, safePayload);
    } else {
      await setDoc(ref, {
        ownerId: user.uid,
        ...safePayload,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadCloudProjects(user: User): Promise<CloudDesignProjectRecord[]> {
  const path = `users/${user.uid}/projects`;
  try {
    const q = query(
      collection(db, 'users', user.uid, 'projects'),
      where('ownerId', '==', user.uid),
      limit(60)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((docSnap) => {
        const d = docSnap.data();
        const aspect =
          d.aspectRatio === '9:16' || d.aspectRatio === '1:1' || d.aspectRatio === 'custom'
            ? d.aspectRatio
            : '16:9';
        return {
          id: docSnap.id,
          ownerId: String(d.ownerId || user.uid),
          title: String(d.title || 'Untitled Project'),
          category: String(d.category || 'Studio Project'),
          studioTool: String(d.studioTool || 'graphic-design'),
          aspectRatio: aspect,
          canvasWidth: Math.round(Number(d.canvasWidth) || 1080),
          canvasHeight: Math.round(Number(d.canvasHeight) || 1350),
          durationSec: Number(d.durationSec) || 0,
          layerCount: Math.round(Number(d.layerCount) || 0),
          designState: (d.designState && typeof d.designState === 'object'
            ? d.designState
            : {}) as Record<string, unknown>,
          updatedAtMs: toMillis(d.updatedAt),
        } satisfies CloudDesignProjectRecord;
      })
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function deleteCloudProject(user: User, projectId: string): Promise<void> {
  const safeId = sanitizeId(projectId, '');
  if (!safeId) return;
  const path = `users/${user.uid}/projects/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', user.uid, 'projects', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

const TIER_ORDER: Record<PlanTier, number> = {
  free: 0,
  starter: 1,
  professional: 2,
  business: 3,
};

export async function loadSubscriptionPlans(): Promise<SubscriptionPlanRecord[]> {
  const path = 'plans';
  try {
    const snap = await getDocs(query(collection(db, 'plans'), limit(20)));
    if (snap.empty) return DEFAULT_SUBSCRIPTION_PLANS;

    const loaded = snap.docs
      .map((docSnap) => {
        const d = docSnap.data();
        const inferredTier = inferTierFromPlanId(docSnap.id);
        const tier: PlanTier =
          d.tier === 'free' ||
          d.tier === 'starter' ||
          d.tier === 'professional' ||
          d.tier === 'business'
            ? d.tier
            : inferredTier;

        // Upgrade legacy 'premium_monthly' doc display nicely if needed while keeping id
        return {
          id: docSnap.id,
          name: String(d.name || 'TECHMAN Plan'),
          tier,
          currency: d.currency === 'USD' ? ('USD' as const) : ('LKR' as const),
          price: Number.isFinite(Number(d.price)) ? Number(d.price) : 0,
          durationDays: Math.max(1, Math.round(Number(d.durationDays) || 30)),
          active: Boolean(d.active),
          recommended:
            typeof d.recommended === 'boolean' ? d.recommended : tier === 'professional',
          features: Array.isArray(d.features) ? d.features.map(String).slice(0, 12) : [],
          limits: parsePlanLimits(d.limits, tier),
          updatedAtMs: toMillis(d.updatedAt),
        } satisfies SubscriptionPlanRecord;
      })
      // Keep legacy premium_monthly hidden from 4-tier catalog if starter_monthly exists
      .filter((p, _idx, arr) => !(p.id === 'premium_monthly' && arr.some((x) => x.id === 'starter_monthly')));

    // Merge canonical 4 tiers when Firestore only holds a partial subset
    const byId = new Map(loaded.map((p) => [p.id, p]));
    for (const def of DEFAULT_SUBSCRIPTION_PLANS) {
      if (!byId.has(def.id)) {
        byId.set(def.id, def);
      }
    }

    return Array.from(byId.values()).sort(
      (a, b) => TIER_ORDER[a.tier] - TIER_ORDER[b.tier] || a.price - b.price
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function upsertSubscriptionPlan(
  plan: Omit<SubscriptionPlanRecord, 'updatedAtMs'>
): Promise<void> {
  const planId = sanitizeId(plan.id, 'starter_monthly', 64);
  const path = `plans/${planId}`;
  const tier: PlanTier = plan.tier ?? inferTierFromPlanId(planId);
  const safeLimits = parsePlanLimits(plan.limits, tier);
  try {
    await setDoc(doc(db, 'plans', planId), {
      name: clampString(plan.name, 120, 'TECHMAN Subscription Plan'),
      tier,
      currency: plan.currency === 'USD' ? 'USD' : 'LKR',
      price: Math.max(0, Math.min(1000000, Number(plan.price) || 0)),
      durationDays: Math.max(1, Math.min(3650, Math.round(plan.durationDays || 30))),
      active: Boolean(plan.active),
      recommended: Boolean(plan.recommended),
      features: plan.features.map((f) => clampString(f, 120)).filter(Boolean).slice(0, 12),
      limits: safeLimits,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function seedDefaultPlansToFirestore(): Promise<void> {
  for (const plan of DEFAULT_SUBSCRIPTION_PLANS) {
    await upsertSubscriptionPlan(plan);
  }
}

export async function submitPaymentVerificationRequest(
  user: User,
  params: {
    plan: SubscriptionPlanRecord;
    provider: PaymentProvider;
    referenceCode: string;
  }
): Promise<SubscriptionPaymentRecord> {
  if (!user.emailVerified) {
    throw new Error('Verify your email before submitting a payment verification request.');
  }
  const paymentId = sanitizeId(
    `pay-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    `pay-${Date.now()}`
  );
  const planId = sanitizeId(params.plan.id, 'starter_monthly', 64);
  const path = `payments/${paymentId}`;

  const planSnap = await getDoc(doc(db, 'plans', planId));
  if (!planSnap.exists()) {
    throw new Error(
      'This subscription plan has not been published to Firestore yet. Ask the Super Admin to click "Publish All 4 Default Plans" in Admin Panel -> Plans.'
    );
  }

  const userEmail = clampString(user.email ?? '', 160, 'unknown@user.local');
  const userName = clampString(user.displayName || user.email?.split('@')[0], 120, 'Creator');
  const referenceCode = clampString(params.referenceCode, 120, 'REF-PENDING');
  if (referenceCode.length < 3) {
    throw new Error('Enter a valid payment reference / transaction ID (at least 3 characters).');
  }

  try {
    await ensureUserWorkspace(user);
    await setDoc(doc(db, 'payments', paymentId), {
      ownerId: user.uid,
      userEmail,
      userName,
      planId,
      planName: clampString(params.plan.name, 120, 'TECHMAN Subscription Plan'),
      amount: Math.max(0, Math.min(1000000, Number(params.plan.price) || 0)),
      currency: params.plan.currency === 'USD' ? 'USD' : 'LKR',
      provider: params.provider,
      referenceCode,
      status: 'pending_verification',
      adminNote: '',
      verifiedAtMs: 0,
      expiresAtMs: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      id: paymentId,
      ownerId: user.uid,
      userEmail,
      userName,
      planId,
      planName: params.plan.name,
      amount: params.plan.price,
      currency: params.plan.currency,
      provider: params.provider,
      referenceCode,
      status: 'pending_verification',
      adminNote: '',
      verifiedAtMs: 0,
      expiresAtMs: 0,
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

function parsePaymentDoc(id: string, d: Record<string, unknown>): SubscriptionPaymentRecord {
  const provider: PaymentProvider =
    d.provider === 'payhere_gateway' ||
    d.provider === 'visa_card' ||
    d.provider === 'mastercard' ||
    d.provider === 'stripe_gateway'
      ? d.provider
      : 'bank_transfer_manual';
  const status: PaymentStatus =
    d.status === 'verified' || d.status === 'rejected' ? d.status : 'pending_verification';

  return {
    id,
    ownerId: String(d.ownerId || ''),
    userEmail: String(d.userEmail || ''),
    userName: String(d.userName || 'User'),
    planId: String(d.planId || ''),
    planName: String(d.planName || 'TECHMAN Subscription'),
    amount: Number(d.amount) || 0,
    currency: d.currency === 'USD' ? 'USD' : 'LKR',
    provider,
    referenceCode: String(d.referenceCode || ''),
    status,
    adminNote: String(d.adminNote || ''),
    verifiedAtMs: Math.max(0, Math.round(Number(d.verifiedAtMs) || 0)),
    expiresAtMs: Math.max(0, Math.round(Number(d.expiresAtMs) || 0)),
    createdAtMs: toMillis(d.createdAt),
    updatedAtMs: toMillis(d.updatedAt),
  };
}

export async function loadUserPayments(user: User): Promise<SubscriptionPaymentRecord[]> {
  const path = 'payments';
  try {
    const q = query(collection(db, 'payments'), where('ownerId', '==', user.uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((docSnap) => parsePaymentDoc(docSnap.id, docSnap.data() as Record<string, unknown>))
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function loadAllUsersForAdmin(): Promise<UserWorkspaceProfile[]> {
  const path = 'users';
  try {
    const snap = await getDocs(query(collection(db, 'users'), limit(100)));
    return snap.docs
      .map((docSnap) => parseUserProfile(docSnap.id, docSnap.data() as Record<string, unknown>))
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function loadAllPaymentsForAdmin(): Promise<SubscriptionPaymentRecord[]> {
  const path = 'payments';
  try {
    const snap = await getDocs(query(collection(db, 'payments'), limit(100)));
    return snap.docs
      .map((docSnap) => parsePaymentDoc(docSnap.id, docSnap.data() as Record<string, unknown>))
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function recordSubscriptionHistory(entry: {
  ownerId: string;
  userEmail: string;
  planId: string;
  planName: string;
  tier: PlanTier;
  action: SubscriptionHistoryAction;
  actorEmail: string;
  amount: number;
  currency: 'LKR' | 'USD';
  expiresAtMs: number;
  note: string;
}): Promise<void> {
  const entryId = sanitizeId(
    `subh-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    `subh-${Date.now()}`
  );
  const path = `subscriptionHistory/${entryId}`;
  try {
    await setDoc(doc(db, 'subscriptionHistory', entryId), {
      ownerId: sanitizeId(entry.ownerId, 'unknown', 128),
      userEmail: clampString(entry.userEmail, 160, 'unknown@user.local'),
      planId: clampString(entry.planId, 64, 'free'),
      planName: clampString(entry.planName, 120, 'Free Plan'),
      tier: entry.tier,
      action: entry.action,
      actorEmail: clampString(entry.actorEmail, 160, SUPER_ADMIN_EMAIL),
      amount: Math.max(0, Math.min(1000000, Number(entry.amount) || 0)),
      currency: entry.currency === 'USD' ? 'USD' : 'LKR',
      expiresAtMs: Math.max(0, Math.round(entry.expiresAtMs)),
      note: clampString(entry.note, 260, ''),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function loadSubscriptionHistoryForUser(
  user: User
): Promise<SubscriptionHistoryRecord[]> {
  const path = 'subscriptionHistory';
  try {
    const q = query(
      collection(db, 'subscriptionHistory'),
      where('ownerId', '==', user.uid),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          ownerId: String(d.ownerId || user.uid),
          userEmail: String(d.userEmail || ''),
          planId: String(d.planId || 'free'),
          planName: String(d.planName || 'Subscription'),
          tier: inferTierFromPlanId(String(d.tier || d.planId || 'free')),
          action: (d.action as SubscriptionHistoryAction) || 'activated',
          actorEmail: String(d.actorEmail || ''),
          amount: Number(d.amount) || 0,
          currency: d.currency === 'USD' ? ('USD' as const) : ('LKR' as const),
          expiresAtMs: Math.max(0, Math.round(Number(d.expiresAtMs) || 0)),
          note: String(d.note || ''),
          createdAtMs: toMillis(d.createdAt),
        } satisfies SubscriptionHistoryRecord;
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function loadAllSubscriptionHistoryForAdmin(): Promise<SubscriptionHistoryRecord[]> {
  const path = 'subscriptionHistory';
  try {
    const snap = await getDocs(query(collection(db, 'subscriptionHistory'), limit(100)));
    return snap.docs
      .map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          ownerId: String(d.ownerId || ''),
          userEmail: String(d.userEmail || ''),
          planId: String(d.planId || 'free'),
          planName: String(d.planName || 'Subscription'),
          tier: inferTierFromPlanId(String(d.tier || d.planId || 'free')),
          action: (d.action as SubscriptionHistoryAction) || 'activated',
          actorEmail: String(d.actorEmail || ''),
          amount: Number(d.amount) || 0,
          currency: d.currency === 'USD' ? ('USD' as const) : ('LKR' as const),
          expiresAtMs: Math.max(0, Math.round(Number(d.expiresAtMs) || 0)),
          note: String(d.note || ''),
          createdAtMs: toMillis(d.createdAt),
        } satisfies SubscriptionHistoryRecord;
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function recordPaymentTransaction(tx: {
  ownerId: string;
  paymentId: string;
  planId: string;
  provider: PaymentProvider;
  externalTransactionId: string;
  amount: number;
  currency: 'LKR' | 'USD';
  status: 'pending_verification' | 'verified' | 'failed' | 'rejected';
  signatureVerified: boolean;
  note: string;
}): Promise<void> {
  const txId = sanitizeId(
    `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    `tx-${Date.now()}`
  );
  const path = `paymentTransactions/${txId}`;
  try {
    await setDoc(doc(db, 'paymentTransactions', txId), {
      ownerId: sanitizeId(tx.ownerId, 'unknown', 128),
      paymentId: sanitizeId(tx.paymentId, 'pay-manual', 120),
      planId: clampString(tx.planId, 64, 'starter_monthly'),
      provider: tx.provider,
      externalTransactionId: clampString(tx.externalTransactionId, 120, 'MANUAL'),
      amount: Math.max(0, Math.min(1000000, Number(tx.amount) || 0)),
      currency: tx.currency === 'USD' ? 'USD' : 'LKR',
      status: tx.status,
      signatureVerified: Boolean(tx.signatureVerified),
      note: clampString(tx.note, 260, ''),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function adminUpdateUserAccess(params: {
  targetUserId: string;
  role: UserRole;
  planTier?: PlanTier;
  subscriptionStatus: SubscriptionStatus;
  subscriptionPlanId: string;
  subscriptionStartAtMs?: number;
  subscriptionExpiresAtMs: number;
  lastPaymentStatus?: string;
}): Promise<void> {
  const safeUid = sanitizeId(params.targetUserId, '');
  if (!safeUid) return;
  const path = `users/${safeUid}`;
  const tier =
    params.planTier ??
    (params.role === 'super_admin'
      ? 'business'
      : params.role === 'free'
        ? 'free'
        : inferTierFromPlanId(params.subscriptionPlanId));
  try {
    await updateDoc(doc(db, 'users', safeUid), {
      role: params.role,
      planTier: tier,
      subscriptionStatus: params.subscriptionStatus,
      subscriptionPlanId: clampString(params.subscriptionPlanId, 64, ''),
      subscriptionStartAtMs: Math.max(
        0,
        Math.round(params.subscriptionStartAtMs ?? Date.now())
      ),
      subscriptionExpiresAtMs: Math.max(0, Math.round(params.subscriptionExpiresAtMs)),
      lastPaymentStatus: clampString(params.lastPaymentStatus ?? params.subscriptionStatus, 40, ''),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminVerifyPayment(params: {
  payment: SubscriptionPaymentRecord;
  decision: 'verified' | 'rejected';
  durationDays: number;
  adminNote: string;
  actorEmail?: string;
}): Promise<void> {
  const safePayId = sanitizeId(params.payment.id, '');
  if (!safePayId) return;
  const nowMs = Date.now();
  const expiresAtMs =
    params.decision === 'verified'
      ? nowMs + Math.max(1, params.durationDays) * 24 * 60 * 60 * 1000
      : 0;
  const payPath = `payments/${safePayId}`;
  const tier = inferTierFromPlanId(params.payment.planId);

  try {
    await updateDoc(doc(db, 'payments', safePayId), {
      status: params.decision,
      adminNote: clampString(params.adminNote, 300, ''),
      verifiedAtMs: params.decision === 'verified' ? nowMs : 0,
      expiresAtMs,
      updatedAt: serverTimestamp(),
    });

    await recordPaymentTransaction({
      ownerId: params.payment.ownerId,
      paymentId: safePayId,
      planId: params.payment.planId || 'starter_monthly',
      provider: params.payment.provider,
      externalTransactionId: params.payment.referenceCode,
      amount: params.payment.amount,
      currency: params.payment.currency,
      status: params.decision,
      signatureVerified: params.decision === 'verified',
      note: params.adminNote,
    });

    if (params.decision === 'verified' && params.payment.ownerId) {
      await adminUpdateUserAccess({
        targetUserId: params.payment.ownerId,
        role: tier === 'free' ? 'free' : 'premium',
        planTier: tier,
        subscriptionStatus: 'active',
        subscriptionPlanId: params.payment.planId || 'starter_monthly',
        subscriptionStartAtMs: nowMs,
        subscriptionExpiresAtMs: expiresAtMs,
        lastPaymentStatus: 'verified',
      });

      await recordSubscriptionHistory({
        ownerId: params.payment.ownerId,
        userEmail: params.payment.userEmail,
        planId: params.payment.planId || 'starter_monthly',
        planName: params.payment.planName || 'TECHMAN Subscription',
        tier,
        action: 'activated',
        actorEmail: params.actorEmail || SUPER_ADMIN_EMAIL,
        amount: params.payment.amount,
        currency: params.payment.currency,
        expiresAtMs,
        note: `Verified payment ${params.payment.referenceCode}`,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, payPath);
  }
}

export async function adminExtendSubscription(params: {
  target: UserWorkspaceProfile;
  extraDays: number;
  actorEmail: string;
}): Promise<void> {
  const baseMs =
    params.target.subscriptionExpiresAtMs > Date.now()
      ? params.target.subscriptionExpiresAtMs
      : Date.now();
  const nextExpires = baseMs + Math.max(1, params.extraDays) * 24 * 60 * 60 * 1000;
  const tier: PlanTier =
    params.target.planTier !== 'free'
      ? params.target.planTier
      : inferTierFromPlanId(params.target.subscriptionPlanId) || 'starter';

  await adminUpdateUserAccess({
    targetUserId: params.target.ownerId,
    role: params.target.role === 'super_admin' ? 'super_admin' : 'premium',
    planTier: tier === 'free' ? 'starter' : tier,
    subscriptionStatus: 'active',
    subscriptionPlanId: params.target.subscriptionPlanId || 'starter_monthly',
    subscriptionStartAtMs: params.target.subscriptionStartAtMs || Date.now(),
    subscriptionExpiresAtMs: nextExpires,
    lastPaymentStatus: 'extended_by_admin',
  });

  await recordSubscriptionHistory({
    ownerId: params.target.ownerId,
    userEmail: params.target.email,
    planId: params.target.subscriptionPlanId || 'starter_monthly',
    planName: formatTierBadgeLabel(tier === 'free' ? 'starter' : tier, params.target.role),
    tier: tier === 'free' ? 'starter' : tier,
    action: 'extended',
    actorEmail: params.actorEmail,
    amount: 0,
    currency: 'LKR',
    expiresAtMs: nextExpires,
    note: `Extended by +${params.extraDays} days`,
  });
}

export async function adminSuspendOrCancelSubscription(params: {
  target: UserWorkspaceProfile;
  mode: 'suspended' | 'cancelled' | 'reactivated';
  actorEmail: string;
}): Promise<void> {
  const isReactivate = params.mode === 'reactivated';
  const nextStatus: SubscriptionStatus =
    params.mode === 'reactivated' ? 'active' : params.mode;
  const tier =
    isReactivate && params.target.subscriptionPlanId
      ? inferTierFromPlanId(params.target.subscriptionPlanId)
      : 'free';

  await adminUpdateUserAccess({
    targetUserId: params.target.ownerId,
    role:
      params.target.role === 'super_admin'
        ? 'super_admin'
        : isReactivate && tier !== 'free'
          ? 'premium'
          : 'free',
    planTier: isReactivate ? (tier === 'free' ? 'starter' : tier) : 'free',
    subscriptionStatus: nextStatus,
    subscriptionPlanId: isReactivate ? params.target.subscriptionPlanId || 'starter_monthly' : 'free',
    subscriptionStartAtMs: params.target.subscriptionStartAtMs || Date.now(),
    subscriptionExpiresAtMs: isReactivate
      ? params.target.subscriptionExpiresAtMs > Date.now()
        ? params.target.subscriptionExpiresAtMs
        : Date.now() + 30 * 24 * 60 * 60 * 1000
      : 0,
    lastPaymentStatus: params.mode,
  });

  await recordSubscriptionHistory({
    ownerId: params.target.ownerId,
    userEmail: params.target.email,
    planId: params.target.subscriptionPlanId || 'free',
    planName: isReactivate ? 'Reactivated Subscription' : 'Free Plan',
    tier: isReactivate ? (tier === 'free' ? 'starter' : tier) : 'free',
    action: params.mode,
    actorEmail: params.actorEmail,
    amount: 0,
    currency: 'LKR',
    expiresAtMs: isReactivate ? Date.now() + 30 * 24 * 60 * 60 * 1000 : 0,
    note: `Account ${params.mode} by Super Admin`,
  });
}

export async function loadPlatformSettings(): Promise<PlatformSettingsRecord> {
  const path = 'platformSettings/main';
  try {
    const snap = await getDoc(doc(db, 'platformSettings', 'main'));
    if (!snap.exists()) return DEFAULT_PLATFORM_SETTINGS;
    const d = snap.data();
    return {
      supportEmail: String(d.supportEmail || DEFAULT_PLATFORM_SETTINGS.supportEmail),
      whatsappNumber: String(d.whatsappNumber || DEFAULT_PLATFORM_SETTINGS.whatsappNumber),
      platformNotice: String(d.platformNotice || DEFAULT_PLATFORM_SETTINGS.platformNotice),
      freeExportLimit: Math.max(0, Math.round(Number(d.freeExportLimit) || 5)),
      requireVerifiedSubscriptionForPro: Boolean(d.requireVerifiedSubscriptionForPro),
      updatedAtMs: toMillis(d.updatedAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function savePlatformSettings(
  settings: Omit<PlatformSettingsRecord, 'updatedAtMs'>
): Promise<void> {
  const path = 'platformSettings/main';
  try {
    await setDoc(doc(db, 'platformSettings', 'main'), {
      supportEmail: clampString(settings.supportEmail, 160, SUPER_ADMIN_EMAIL),
      whatsappNumber: clampString(settings.whatsappNumber, 40, '0710108803'),
      platformNotice: clampString(settings.platformNotice, 240, ''),
      freeExportLimit: Math.max(0, Math.min(1000, Math.round(settings.freeExportLimit))),
      requireVerifiedSubscriptionForPro: Boolean(settings.requireVerifiedSubscriptionForPro),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveDayOverrideToCloud(user: User, day: ContentDayItem): Promise<void> {
  if (!user.emailVerified) return;
  const dayId = `day-${Math.max(1, Math.min(100, Math.round(day.day)))}`;
  const path = `users/${user.uid}/dayOverrides/${dayId}`;
  const ref = doc(db, 'users', user.uid, 'dayOverrides', dayId);

  const safeStatus: PlanDayStatus =
    day.status === 'scripted' || day.status === 'vo_ready' || day.status === 'published'
      ? day.status
      : 'planned';
  const safeLang: ScriptLanguage = day.preferredLanguage === 'english' ? 'english' : 'tamil';
  const safeElements = (day.elements ?? [])
    .map((el) => String(el).trim().slice(0, 80))
    .filter(Boolean)
    .slice(0, 12);

  const mutableFields = {
    refVideoId: sanitizeId(day.refVideoId, 'ref-01-pinterest-grid', 120),
    title: clampString(day.title, 240, `Day ${day.day}`),
    ctaWord: clampString(day.ctaWord, 32, ''),
    status: safeStatus,
    preferredLanguage: safeLang,
    voiceoverTa: clampString(day.voiceoverTa, 5000, ''),
    voiceoverEn: clampString(day.voiceoverEn, 5000, ''),
    captionTa: clampString(day.captionTa, 4000, ''),
    captionEn: clampString(day.captionEn, 4000, ''),
    pinnedComment: clampString(day.pinnedComment, 600, ''),
    hashtags: clampString(day.hashtags, 800, ''),
    elements: safeElements,
    updatedAt: serverTimestamp(),
  };

  try {
    await ensureUserWorkspace(user);
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, mutableFields);
    } else {
      await setDoc(ref, {
        ownerId: user.uid,
        day: Math.max(1, Math.min(100, Math.round(day.day))),
        ...mutableFields,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export interface CloudDayPatch {
  day: number;
  refVideoId: string;
  title: string;
  ctaWord: string;
  status: PlanDayStatus;
  preferredLanguage: ScriptLanguage;
  voiceoverTa: string;
  voiceoverEn: string;
  captionTa: string;
  captionEn: string;
  pinnedComment: string;
  hashtags: string;
  elements: string[];
}

export async function loadDayOverridesFromCloud(user: User): Promise<CloudDayPatch[]> {
  const path = `users/${user.uid}/dayOverrides`;
  try {
    const q = query(
      collection(db, 'users', user.uid, 'dayOverrides'),
      where('ownerId', '==', user.uid),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((docSnap) => {
        const d = docSnap.data();
        const dayNum = Number(d.day);
        if (!Number.isInteger(dayNum) || dayNum < 1 || dayNum > 100) return null;
        return {
          day: dayNum,
          refVideoId: typeof d.refVideoId === 'string' ? d.refVideoId : 'ref-01-pinterest-grid',
          title: typeof d.title === 'string' ? d.title : `Day ${dayNum}`,
          ctaWord: typeof d.ctaWord === 'string' ? d.ctaWord : '',
          status:
            d.status === 'scripted' || d.status === 'vo_ready' || d.status === 'published'
              ? d.status
              : 'planned',
          preferredLanguage: d.preferredLanguage === 'english' ? 'english' : 'tamil',
          voiceoverTa: typeof d.voiceoverTa === 'string' ? d.voiceoverTa : '',
          voiceoverEn: typeof d.voiceoverEn === 'string' ? d.voiceoverEn : '',
          captionTa: typeof d.captionTa === 'string' ? d.captionTa : '',
          captionEn: typeof d.captionEn === 'string' ? d.captionEn : '',
          pinnedComment: typeof d.pinnedComment === 'string' ? d.pinnedComment : '',
          hashtags: typeof d.hashtags === 'string' ? d.hashtags : '',
          elements: Array.isArray(d.elements) ? d.elements.map(String).slice(0, 12) : [],
        } satisfies CloudDayPatch;
      })
      .filter((item): item is CloudDayPatch => item !== null);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveStudioNoteToCloud(
  user: User,
  params: { kind: StudioNoteKind; title: string; body: string; placeId?: string }
): Promise<StudioNoteItem> {
  const noteId = sanitizeId(
    `note-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    `note-${Date.now()}`
  );
  const path = `users/${user.uid}/studioNotes/${noteId}`;
  const ref = doc(db, 'users', user.uid, 'studioNotes', noteId);
  const title = clampString(params.title, 180, 'Saved Studio Note');
  const body = clampString(params.body, 4000, title);
  const placeId = sanitizePlaceId(params.placeId);

  try {
    await ensureUserWorkspace(user);
    await setDoc(ref, {
      ownerId: user.uid,
      kind: params.kind,
      title,
      body,
      placeId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      id: noteId,
      ownerId: user.uid,
      kind: params.kind,
      title,
      body,
      placeId,
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function loadStudioNotesFromCloud(user: User): Promise<StudioNoteItem[]> {
  const path = `users/${user.uid}/studioNotes`;
  try {
    const q = query(
      collection(db, 'users', user.uid, 'studioNotes'),
      where('ownerId', '==', user.uid),
      limit(40)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((docSnap) => {
        const d = docSnap.data();
        const ts = d.updatedAt as { toMillis?: () => number } | undefined;
        return {
          id: docSnap.id,
          ownerId: String(d.ownerId || user.uid),
          kind: (['chat', 'doc', 'decision', 'location', 'transcript'].includes(String(d.kind))
            ? d.kind
            : 'chat') as StudioNoteKind,
          title: String(d.title || 'Saved Note'),
          body: String(d.body || ''),
          placeId: String(d.placeId || ''),
          updatedAtMs: typeof ts?.toMillis === 'function' ? ts.toMillis() : Date.now(),
        };
      })
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function deleteStudioNoteFromCloud(user: User, noteId: string): Promise<void> {
  const safeId = sanitizeId(noteId, '');
  if (!safeId) return;
  const path = `users/${user.uid}/studioNotes/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', user.uid, 'studioNotes', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface CloudAiManagerRequestPayload {
  actionId: string;
  requestedTask: string;
  actionKind: string;
  analysisEngine: 'gemini-4-hydrogen' | 'anthropic-claude' | 'deterministic-policy-engine';
  whatToDo: string;
  affectedComponent: string;
  potentialRisks: string;
  requiredPermissions: string;
  approvalLevel: 1 | 2 | 3 | 4;
  expectedOutcome: string;
  proposedChanges: string;
  suggestedPatch: string;
  rollbackInfo: string;
  checkpointId: string;
  approvalStatus: 'auto_approved_l1' | 'pending_approval' | 'approved' | 'rejected';
  executionStatus: 'awaiting_approval' | 'executed' | 'failed' | 'cancelled';
  testResults: string;
  executionReport: string;
  actorEmail: string;
  decidedByEmail: string;
}

export interface CloudAiManagerAuditLogPayload {
  id: string;
  actionId: string;
  requestedTask: string;
  affectedComponent: string;
  proposedChanges: string;
  approvalLevel: 1 | 2 | 3 | 4;
  approvalStatus: 'auto_approved_l1' | 'pending_approval' | 'approved' | 'rejected';
  executionStatus: 'awaiting_approval' | 'executed' | 'failed' | 'cancelled';
  testResults: string;
  rollbackInfo: string;
  actorEmail: string;
  createdAtMs?: number;
}

export async function saveAiManagerRequestToCloud(req: CloudAiManagerRequestPayload): Promise<void> {
  const safeId = sanitizeId(req.actionId, `act-${Date.now()}`, 120);
  const path = `aiManagerRequests/${safeId}`;
  const ref = doc(db, 'aiManagerRequests', safeId);

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        approvalStatus: req.approvalStatus,
        executionStatus: req.executionStatus,
        testResults: clampString(req.testResults, 500, ''),
        executionReport: clampString(req.executionReport, 2400, ''),
        checkpointId: clampString(req.checkpointId, 120, ''),
        decidedByEmail: clampString(req.decidedByEmail, 160, ''),
        updatedAt: serverTimestamp(),
      });
      return;
    }

    await setDoc(ref, {
      actionId: safeId,
      requestedTask: clampString(req.requestedTask, 1500, 'AI Manager task'),
      actionKind: clampString(req.actionKind, 80, 'health_inspection'),
      analysisEngine: req.analysisEngine,
      whatToDo: clampString(req.whatToDo, 600, ''),
      affectedComponent: clampString(req.affectedComponent, 400, ''),
      potentialRisks: clampString(req.potentialRisks, 600, ''),
      requiredPermissions: clampString(req.requiredPermissions, 300, ''),
      approvalLevel: Math.min(4, Math.max(1, Math.round(req.approvalLevel))),
      expectedOutcome: clampString(req.expectedOutcome, 500, ''),
      proposedChanges: clampString(req.proposedChanges, 700, ''),
      suggestedPatch: clampString(req.suggestedPatch, 2400, ''),
      rollbackInfo: clampString(req.rollbackInfo, 500, ''),
      checkpointId: clampString(req.checkpointId, 120, ''),
      approvalStatus: req.approvalStatus,
      executionStatus: req.executionStatus,
      testResults: clampString(req.testResults, 500, ''),
      executionReport: clampString(req.executionReport, 2400, ''),
      actorEmail: clampString(req.actorEmail, 160, SUPER_ADMIN_EMAIL),
      decidedByEmail: clampString(req.decidedByEmail, 160, ''),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function recordAiManagerCheckpointToCloud(params: {
  checkpointId: string;
  label: string;
  actorEmail: string;
  digestsSummary: string;
}): Promise<void> {
  const safeId = sanitizeId(params.checkpointId, `ckpt-${Date.now()}`, 120);
  const path = `aiManagerCheckpoints/${safeId}`;
  try {
    await setDoc(doc(db, 'aiManagerCheckpoints', safeId), {
      checkpointId: safeId,
      label: clampString(params.label, 160, 'Pre-execution checkpoint'),
      actorEmail: clampString(params.actorEmail, 160, SUPER_ADMIN_EMAIL),
      digestsSummary: clampString(params.digestsSummary, 1200, ''),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function recordAiManagerAuditLogToCloud(
  entry: CloudAiManagerAuditLogPayload
): Promise<void> {
  const safeLogId = sanitizeId(entry.id, `aud-${Date.now()}`, 120);
  const safeActionId = sanitizeId(entry.actionId, `act-${Date.now()}`, 120);
  const path = `aiManagerAuditLogs/${safeLogId}`;
  try {
    await setDoc(doc(db, 'aiManagerAuditLogs', safeLogId), {
      actionId: safeActionId,
      requestedTask: clampString(entry.requestedTask, 1500, 'AI Manager task'),
      affectedComponent: clampString(entry.affectedComponent, 400, 'System'),
      proposedChanges: clampString(entry.proposedChanges, 700, ''),
      approvalLevel: Math.min(4, Math.max(1, Math.round(entry.approvalLevel))),
      approvalStatus: entry.approvalStatus,
      executionStatus: entry.executionStatus,
      testResults: clampString(entry.testResults, 500, ''),
      rollbackInfo: clampString(entry.rollbackInfo, 500, ''),
      actorEmail: clampString(entry.actorEmail, 160, SUPER_ADMIN_EMAIL),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function loadAiManagerAuditLogsFromCloud(): Promise<CloudAiManagerAuditLogPayload[]> {
  const path = 'aiManagerAuditLogs';
  try {
    const snap = await getDocs(query(collection(db, 'aiManagerAuditLogs'), limit(100)));
    return snap.docs
      .map((docSnap) => {
        const d = docSnap.data();
        const lvl = Number(d.approvalLevel);
        return {
          id: docSnap.id,
          actionId: String(d.actionId || docSnap.id),
          requestedTask: String(d.requestedTask || ''),
          affectedComponent: String(d.affectedComponent || ''),
          proposedChanges: String(d.proposedChanges || ''),
          approvalLevel: (lvl === 2 || lvl === 3 || lvl === 4 ? lvl : 1) as 1 | 2 | 3 | 4,
          approvalStatus: (d.approvalStatus as CloudAiManagerAuditLogPayload['approvalStatus']) || 'auto_approved_l1',
          executionStatus: (d.executionStatus as CloudAiManagerAuditLogPayload['executionStatus']) || 'executed',
          testResults: String(d.testResults || ''),
          rollbackInfo: String(d.rollbackInfo || ''),
          actorEmail: String(d.actorEmail || SUPER_ADMIN_EMAIL),
          createdAtMs: toMillis(d.createdAt),
        } satisfies CloudAiManagerAuditLogPayload;
      })
      .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export interface AiProjectContextMessage {
  role: 'user' | 'assistant';
  content: string;
  agentId: string;
  createdAtMs: number;
}

export interface AiProjectContextRecord {
  projectId: string;
  projectTitle: string;
  preferredLanguage: 'en' | 'ta';
  activeAgent: string;
  memorySummary: string;
  approvedDecisions: string[];
  recentMessages: AiProjectContextMessage[];
  updatedAtMs: number;
}

export async function loadAiProjectContext(
  user: User,
  projectId: string
): Promise<AiProjectContextRecord | null> {
  const safeId = sanitizeId(projectId, 'default-project', 120);
  const path = `users/${user.uid}/aiContexts/${safeId}`;
  try {
    const snap = await getDoc(doc(db, 'users', user.uid, 'aiContexts', safeId));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      projectId: String(d.projectId || safeId),
      projectTitle: String(d.projectTitle || 'Studio Project'),
      preferredLanguage: d.preferredLanguage === 'ta' ? 'ta' : 'en',
      activeAgent: String(d.activeAgent || 'design'),
      memorySummary: String(d.memorySummary || ''),
      approvedDecisions: Array.isArray(d.approvedDecisions)
        ? d.approvedDecisions.map(String).slice(0, 20)
        : [],
      recentMessages: Array.isArray(d.recentMessages)
        ? d.recentMessages
            .filter((m): m is Record<string, unknown> => Boolean(m && typeof m === 'object'))
            .map((m) => ({
              role: (m.role === 'assistant' ? 'assistant' : 'user') as 'user' | 'assistant',
              content: String(m.content || '').slice(0, 1200),
              agentId: String(m.agentId || 'design'),
              createdAtMs: Number(m.createdAtMs) || Date.now(),
            }))
            .slice(-24)
        : [],
      updatedAtMs: toMillis(d.updatedAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveAiProjectContext(
  user: User,
  record: Omit<AiProjectContextRecord, 'updatedAtMs'>
): Promise<void> {
  if (!user.emailVerified) return;
  const safeId = sanitizeId(record.projectId, 'default-project', 120);
  const path = `users/${user.uid}/aiContexts/${safeId}`;
  const ref = doc(db, 'users', user.uid, 'aiContexts', safeId);

  const payload = {
    projectTitle: clampString(record.projectTitle, 180, 'Studio Project'),
    preferredLanguage: record.preferredLanguage === 'ta' ? 'ta' : 'en',
    activeAgent: clampString(record.activeAgent, 64, 'design'),
    memorySummary: clampString(record.memorySummary, 2000, ''),
    approvedDecisions: record.approvedDecisions
      .map((d) => clampString(d, 160))
      .filter(Boolean)
      .slice(-20),
    recentMessages: record.recentMessages.slice(-24).map((m) => ({
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content: clampString(m.content, 1200),
      agentId: clampString(m.agentId, 64, 'design'),
      createdAtMs: Math.round(Number(m.createdAtMs) || Date.now()),
    })),
    updatedAt: serverTimestamp(),
  };

  try {
    await ensureUserWorkspace(user);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, {
        ownerId: user.uid,
        projectId: safeId,
        ...payload,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function clearAiProjectContext(user: User, projectId: string): Promise<void> {
  if (!user.emailVerified) return;
  const safeId = sanitizeId(projectId, 'default-project', 120);
  const path = `users/${user.uid}/aiContexts/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', user.uid, 'aiContexts', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
