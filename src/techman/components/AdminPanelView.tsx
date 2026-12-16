import { useEffect, useState } from 'react';
import {
  Activity,
  Ban,
  CalendarPlus,
  CheckCircle2,
  CreditCard,
  Database,
  Download,
  FileSpreadsheet,
  History,
  Mail,
  MessageCircle,
  Plus,
  RefreshCw,
  Server,
  ShieldAlert,
  ShieldCheck,
  Users,
  XCircle,
} from 'lucide-react';
import { useFirebaseAuth } from '../../firebase/FirebaseContext';
import {
  adminExtendSubscription,
  adminSuspendOrCancelSubscription,
  adminUpdateUserAccess,
  adminVerifyPayment,
  computeEffectivePlanTier,
  DEFAULT_LIMITS_BY_TIER,
  DEFAULT_PLATFORM_SETTINGS,
  DEFAULT_SUBSCRIPTION_PLANS,
  inferTierFromPlanId,
  isSubscriptionExpired,
  loadAllPaymentsForAdmin,
  loadAllSubscriptionHistoryForAdmin,
  loadAllUsersForAdmin,
  loadPlatformSettings,
  loadSubscriptionPlans,
  savePlatformSettings,
  seedDefaultPlansToFirestore,
  SUPER_ADMIN_EMAIL,
  upsertSubscriptionPlan,
  type PlanTier,
  type PlatformSettingsRecord,
  type SubscriptionHistoryRecord,
  type SubscriptionPaymentRecord,
  type SubscriptionPlanRecord,
  type UserWorkspaceProfile,
} from '../../firebase/cloudSync';
import { TEMPLATE_CATEGORY_NAMES } from '../data';
import {
  buildWhatsappChatUrl,
  downloadTextFile,
  estimateWorkspaceStorageStats,
  storageApi,
} from '../storage';
import type {
  AdminSupportConfig,
  GenerationJobRecord,
  MediaAssetItem,
  ServerIntegrationSnapshot,
  StudioProject,
} from '../types';

interface AdminPanelViewProps {
  adminConfig: AdminSupportConfig;
  onUpdateAdminConfig: (next: AdminSupportConfig) => void;
  serverSnapshot: ServerIntegrationSnapshot;
  projects: StudioProject[];
  media: MediaAssetItem[];
  jobs: GenerationJobRecord[];
  onNotify: (msg: string, tone?: 'info' | 'error') => void;
}

type AdminTab = 'overview' | 'users' | 'payments' | 'plans' | 'support' | 'security';

interface AdminProviderStatus {
  id: string;
  name: string;
  vendor: string;
  model: string;
  category: string;
  configured: boolean;
  enabled: boolean;
  lastStatus: 'idle' | 'healthy' | 'degraded' | 'offline' | 'disabled';
  timeoutMs: number;
  estimatedUnitCostUsd: number;
  totalRequests: number;
  errorCount: number;
  lastError: string | null;
  avgLatencyMs: number;
  lastCheckedAtMs: number;
}

interface SecurityOverviewResponse {
  startedAtMs: number;
  uptimeSec: number;
  counters: {
    totalApiRequests: number;
    rateLimitBlocks: number;
    authRejections: number;
    webhookRejections: number;
    ssrfBlocks: number;
    upstreamErrors: number;
  };
  headersActive: string[];
  recentEvents: Array<{
    id: string;
    timestampMs: number;
    level: 'info' | 'warn' | 'critical';
    category: string;
    path: string;
    summary: string;
  }>;
}

interface ClaudeAdminAnalyticsResponse {
  configured: boolean;
  enabled: boolean;
  activeModel: string;
  monthlyTokenBudget: number;
  usage: {
    totalRequests: number;
    totalErrors: number;
    totalInputTokens: number;
    totalOutputTokens: number;
    totalTokens: number;
    totalCostUsd: number;
  };
  models: Array<{
    id: string;
    label: string;
    tier: string;
    inputPerMillionUsd: number;
    outputPerMillionUsd: number;
  }>;
  recentLogs: Array<{
    id: string;
    timestampMs: number;
    userEmailMasked: string;
    agentId: string;
    model: string;
    language: 'en' | 'ta';
    inputTokens: number;
    outputTokens: number;
    estimatedCostUsd: number;
    latencyMs: number;
    status: 'ok' | 'error';
    errorSummary?: string;
  }>;
}

function csvEscape(val: unknown): string {
  const s = String(val ?? '').replace(/"/g, '""');
  return `"${s}"`;
}

export function AdminPanelView({
  adminConfig,
  onUpdateAdminConfig,
  serverSnapshot,
  projects,
  media,
  jobs,
  onNotify,
}: AdminPanelViewProps) {
  const { user, effectiveRole, signInWithGoogle, refreshPlans } = useFirebaseAuth();
  const isSuperAdmin = effectiveRole === 'super_admin';

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [adminDraft, setAdminDraft] = useState<AdminSupportConfig>(adminConfig);
  const [savedFlag, setSavedFlag] = useState(false);

  const [usersList, setUsersList] = useState<UserWorkspaceProfile[]>([]);
  const [paymentsList, setPaymentsList] = useState<SubscriptionPaymentRecord[]>([]);
  const [historyList, setHistoryList] = useState<SubscriptionHistoryRecord[]>([]);
  const [plansList, setPlansList] = useState<SubscriptionPlanRecord[]>(DEFAULT_SUBSCRIPTION_PLANS);
  const [editingPlanId, setEditingPlanId] = useState<string>('professional_monthly');
  const [planDraft, setPlanDraft] = useState<Omit<SubscriptionPlanRecord, 'updatedAtMs'>>(() => {
    const p = DEFAULT_SUBSCRIPTION_PLANS[2];
    return {
      id: p.id,
      name: p.name,
      tier: p.tier,
      currency: p.currency,
      price: p.price,
      durationDays: p.durationDays,
      active: p.active,
      recommended: p.recommended,
      features: p.features,
      limits: p.limits,
    };
  });
  const [featuresTextDraft, setFeaturesTextDraft] = useState(() =>
    DEFAULT_SUBSCRIPTION_PLANS[2].features.join('\n')
  );
  const [platformDraft, setPlatformDraft] = useState<Omit<PlatformSettingsRecord, 'updatedAtMs'>>(
    DEFAULT_PLATFORM_SETTINGS
  );
  const [loadingCloudAdmin, setLoadingCloudAdmin] = useState(false);
  const [storageStats, setStorageStats] = useState({
    localStorageBytes: 0,
    indexedDbCount: 0,
    indexedDbBytes: 0,
  });
  const [monthlyExportsCount, setMonthlyExportsCount] = useState<number>(
    () => storageApi.loadMonthlyExportCount().count
  );
  const [hiddenTemplateCats, setHiddenTemplateCats] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('techman_hidden_template_cats_v1');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [securityOverview, setSecurityOverview] = useState<SecurityOverviewResponse | null>(null);
  const [adminProviders, setAdminProviders] = useState<AdminProviderStatus[]>([]);
  const [claudeAnalytics, setClaudeAnalytics] = useState<ClaudeAdminAnalyticsResponse | null>(null);
  const [claudeBudgetDraft, setClaudeBudgetDraft] = useState<number>(2_000_000);
  const [busyClaudeAdmin, setBusyClaudeAdmin] = useState(false);
  const [loadingSecurity, setLoadingSecurity] = useState(false);
  const [securityError, setSecurityError] = useState<string | null>(null);
  const [busyProviderId, setBusyProviderId] = useState<string | null>(null);

  const loadSecurityAndProviders = async () => {
    if (!isSuperAdmin || !user) return;
    setLoadingSecurity(true);
    setSecurityError(null);
    try {
      const token = await user.getIdToken();
      const headers = { Authorization: `Bearer ${token}` };
      const [secRes, provRes, claudeRes] = await Promise.all([
        fetch('/api/admin/security-overview', { headers }),
        fetch('/api/admin/providers', { headers }),
        fetch('/api/claude/admin/analytics', { headers }),
      ]);
      if (!secRes.ok || !provRes.ok) {
        throw new Error('Unable to load server security telemetry (check Super Admin sign-in).');
      }
      const secData = (await secRes.json()) as SecurityOverviewResponse;
      const provData = (await provRes.json()) as { providers: AdminProviderStatus[] };
      setSecurityOverview(secData);
      setAdminProviders(Array.isArray(provData.providers) ? provData.providers : []);
      if (claudeRes.ok) {
        const claudeData = (await claudeRes.json()) as ClaudeAdminAnalyticsResponse;
        setClaudeAnalytics(claudeData);
        setClaudeBudgetDraft(claudeData.monthlyTokenBudget);
      }
    } catch (err) {
      setSecurityError(err instanceof Error ? err.message : 'Failed to load server security overview.');
    } finally {
      setLoadingSecurity(false);
    }
  };

  const handleUpdateClaudeConfig = async (patch: {
    activeModel?: string;
    enabled?: boolean;
    monthlyTokenBudget?: number;
  }) => {
    if (!user || !isSuperAdmin) return;
    setBusyClaudeAdmin(true);
    try {
      const token = await user.getIdToken();
      const resp = await fetch('/api/claude/admin/config', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(patch),
      });
      const data = (await resp.json()) as ClaudeAdminAnalyticsResponse & { error?: string };
      if (!resp.ok || !data.activeModel) {
        throw new Error(data.error || 'Failed to update Claude configuration.');
      }
      setClaudeAnalytics(data);
      setClaudeBudgetDraft(data.monthlyTokenBudget);
      onNotify(`Claude AI settings updated (${data.activeModel}).`);
      void loadSecurityAndProviders();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Claude config update failed.', 'error');
    } finally {
      setBusyClaudeAdmin(false);
    }
  };

  const handleProbeClaude = async () => {
    if (!user || !isSuperAdmin) return;
    setBusyClaudeAdmin(true);
    try {
      const token = await user.getIdToken();
      const resp = await fetch('/api/claude/admin/health-check', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await resp.json()) as { provider?: AdminProviderStatus; error?: string };
      if (!resp.ok || !data.provider) {
        throw new Error(data.error || 'Claude probe failed.');
      }
      onNotify(
        `Claude API Health Check: ${data.provider.lastStatus}${
          data.provider.lastError ? ` — ${data.provider.lastError}` : ''
        }`,
        data.provider.lastStatus === 'healthy' ? 'info' : 'error'
      );
      await loadSecurityAndProviders();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Claude health check error.', 'error');
    } finally {
      setBusyClaudeAdmin(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'security' && isSuperAdmin && user) {
      void loadSecurityAndProviders();
    }
  }, [activeTab, isSuperAdmin, user?.uid]);

  const handleToggleProvider = async (provider: AdminProviderStatus) => {
    if (!user || !isSuperAdmin) return;
    setBusyProviderId(provider.id);
    try {
      const token = await user.getIdToken();
      const resp = await fetch(`/api/admin/providers/${encodeURIComponent(provider.id)}/toggle`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ enabled: !provider.enabled }),
      });
      const data = (await resp.json()) as { error?: string; provider?: AdminProviderStatus };
      if (!resp.ok || !data.provider) {
        throw new Error(data.error || 'Provider toggle failed.');
      }
      setAdminProviders((prev) => prev.map((p) => (p.id === provider.id ? data.provider! : p)));
      onNotify(`${provider.name} ${data.provider.enabled ? 'enabled' : 'disabled'}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to toggle provider.', 'error');
    } finally {
      setBusyProviderId(null);
    }
  };

  const handleHealthCheckProvider = async (providerId: string) => {
    if (!user || !isSuperAdmin) return;
    setBusyProviderId(providerId);
    try {
      const token = await user.getIdToken();
      const resp = await fetch(`/api/admin/providers/${encodeURIComponent(providerId)}/health-check`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await resp.json()) as { error?: string; provider?: AdminProviderStatus };
      if (!resp.ok || !data.provider) {
        throw new Error(data.error || 'Health check failed.');
      }
      setAdminProviders((prev) => prev.map((p) => (p.id === providerId ? data.provider! : p)));
      onNotify(`Checked ${data.provider.name}: ${data.provider.lastStatus}`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Health check error.', 'error');
    } finally {
      setBusyProviderId(null);
    }
  };

  const selectPlanIntoEditor = (p: SubscriptionPlanRecord) => {
    setEditingPlanId(p.id);
    setPlanDraft({
      id: p.id,
      name: p.name,
      tier: p.tier,
      currency: p.currency,
      price: p.price,
      durationDays: p.durationDays,
      active: p.active,
      recommended: p.recommended,
      features: p.features,
      limits: p.limits,
    });
    setFeaturesTextDraft(p.features.join('\n'));
  };

  const refreshLocalDiagnostics = () => {
    setMonthlyExportsCount(storageApi.loadMonthlyExportCount().count);
    void estimateWorkspaceStorageStats().then(setStorageStats);
  };

  const toggleTemplateCategoryVisibility = (category: string) => {
    setHiddenTemplateCats((prev) => {
      const next = prev.includes(category)
        ? prev.filter((c) => c !== category)
        : [...prev, category];
      try {
        localStorage.setItem('techman_hidden_template_cats_v1', JSON.stringify(next));
      } catch {
        // Ignore storage error
      }
      onNotify(
        next.includes(category)
          ? `Hidden "${category}" category in Template Library.`
          : `Enabled "${category}" category in Template Library.`
      );
      return next;
    });
  };

  const loadSuperAdminData = async () => {
    setLoadingCloudAdmin(true);
    try {
      const [plans, settings] = await Promise.all([
        loadSubscriptionPlans().catch(() => DEFAULT_SUBSCRIPTION_PLANS),
        loadPlatformSettings().catch(() => DEFAULT_PLATFORM_SETTINGS),
      ]);
      if (plans.length > 0) {
        setPlansList(plans);
        const match = plans.find((p) => p.id === editingPlanId) ?? plans[2] ?? plans[0];
        if (match) selectPlanIntoEditor(match);
      }
      setPlatformDraft({
        supportEmail: settings.supportEmail,
        whatsappNumber: settings.whatsappNumber,
        platformNotice: settings.platformNotice,
        freeExportLimit: settings.freeExportLimit,
        requireVerifiedSubscriptionForPro: settings.requireVerifiedSubscriptionForPro,
      });

      if (isSuperAdmin) {
        const [allUsers, allPayments, allHistory] = await Promise.all([
          loadAllUsersForAdmin().catch(() => []),
          loadAllPaymentsForAdmin().catch(() => []),
          loadAllSubscriptionHistoryForAdmin().catch(() => []),
        ]);
        setUsersList(allUsers);
        setPaymentsList(allPayments);
        setHistoryList(allHistory);
      }
    } finally {
      setLoadingCloudAdmin(false);
    }
  };

  useEffect(() => {
    void loadSuperAdminData();
    refreshLocalDiagnostics();
  }, [isSuperAdmin, user?.uid]);

  const handleSaveAdmin = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateAdminConfig({
      ...adminDraft,
      adminEmail: adminDraft.adminEmail.trim() || 'mrashadh64@gmail.com',
      whatsappNumber: adminDraft.whatsappNumber.trim() || '0710108803',
    });
    setSavedFlag(true);
    setTimeout(() => setSavedFlag(false), 2500);
    onNotify('Administrator contact settings saved.');
  };

  const whatsappUrl = buildWhatsappChatUrl(
    adminDraft.whatsappNumber,
    'Hello TECHMAN PRO STUDIO support, I need assistance with studio administration.'
  );

  const handleExportWorkspaceBackup = () => {
    const bundle = {
      exportedAt: new Date().toISOString(),
      adminConfig,
      projectCount: projects.length,
      mediaCount: media.length,
      jobCount: jobs.length,
      users: usersList,
      payments: paymentsList,
      subscriptionHistory: historyList,
      projects,
    };
    downloadTextFile(
      `techman-studio-backup-${Date.now()}.json`,
      JSON.stringify(bundle, null, 2),
      'application/json'
    );
    onNotify('Downloaded full studio & subscription backup JSON.');
  };

  const handleExportSubscriptionCsv = () => {
    const header = [
      'Type',
      'User Email',
      'User Name',
      'Plan',
      'Amount',
      'Currency',
      'Method / Action',
      'Reference',
      'Status',
      'Date',
    ].join(',');
    const paymentRows = paymentsList.map((p) =>
      [
        'Payment',
        p.userEmail,
        p.userName,
        p.planName,
        p.amount,
        p.currency,
        p.provider,
        p.referenceCode,
        p.status,
        new Date(p.createdAtMs).toISOString(),
      ]
        .map(csvEscape)
        .join(',')
    );
    const histRows = historyList.map((h) =>
      [
        'Renewal/Event',
        h.userEmail,
        '',
        h.planName,
        h.amount,
        h.currency,
        h.action,
        h.note,
        h.expiresAtMs ? `Expires ${new Date(h.expiresAtMs).toLocaleDateString()}` : h.action,
        new Date(h.createdAtMs).toISOString(),
      ]
        .map(csvEscape)
        .join(',')
    );
    downloadTextFile(
      `techman-subscription-report-${Date.now()}.csv`,
      [header, ...paymentRows, ...histRows].join('\n'),
      'text/csv'
    );
    onNotify('Exported payments & subscription renewal CSV report.');
  };

  const handleAssignTier = async (target: UserWorkspaceProfile, tier: PlanTier) => {
    const matchingPlan = plansList.find((p) => p.tier === tier);
    const planId = matchingPlan?.id ?? (tier === 'free' ? 'free' : `${tier}_monthly`);
    const durationDays = matchingPlan?.durationDays ?? 30;
    const expiresAtMs =
      tier === 'free' ? 0 : Date.now() + Math.max(1, durationDays) * 24 * 60 * 60 * 1000;
    try {
      await adminUpdateUserAccess({
        targetUserId: target.ownerId,
        role: target.role === 'super_admin' ? 'super_admin' : tier === 'free' ? 'free' : 'premium',
        planTier: tier,
        subscriptionStatus: tier === 'free' ? 'none' : 'active',
        subscriptionPlanId: planId,
        subscriptionStartAtMs: Date.now(),
        subscriptionExpiresAtMs: expiresAtMs,
        lastPaymentStatus: tier === 'free' ? 'downgraded_by_admin' : 'granted_by_admin',
      });
      onNotify(`Assigned ${tier.toUpperCase()} plan to ${target.email}.`);
      await loadSuperAdminData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Role update failed.', 'error');
    }
  };

  const handleExtendUser = async (target: UserWorkspaceProfile, days = 30) => {
    try {
      await adminExtendSubscription({
        target,
        extraDays: days,
        actorEmail: user?.email || SUPER_ADMIN_EMAIL,
      });
      onNotify(`Extended ${target.email} subscription by +${days} days.`);
      await loadSuperAdminData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Extend failed.', 'error');
    }
  };

  const handleSuspendOrCancel = async (
    target: UserWorkspaceProfile,
    mode: 'suspended' | 'cancelled' | 'reactivated'
  ) => {
    try {
      await adminSuspendOrCancelSubscription({
        target,
        mode,
        actorEmail: user?.email || SUPER_ADMIN_EMAIL,
      });
      onNotify(`Updated ${target.email} account status to ${mode}.`);
      await loadSuperAdminData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Status update failed.', 'error');
    }
  };

  const handlePaymentDecision = async (
    payment: SubscriptionPaymentRecord,
    decision: 'verified' | 'rejected'
  ) => {
    const matchedPlan = plansList.find((p) => p.id === payment.planId);
    const durationDays = matchedPlan?.durationDays ?? 30;
    try {
      await adminVerifyPayment({
        payment,
        decision,
        durationDays,
        actorEmail: user?.email || SUPER_ADMIN_EMAIL,
        adminNote:
          decision === 'verified'
            ? `Approved by Super Admin (${durationDays} days active)`
            : 'Rejected — payment reference could not be matched',
      });
      onNotify(
        decision === 'verified'
          ? `Verified ${payment.referenceCode} & activated ${payment.planName} for ${payment.userEmail}.`
          : `Rejected payment ${payment.referenceCode}.`
      );
      await loadSuperAdminData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Verification failed.', 'error');
    }
  };

  const handleSeedAllFourPlans = async () => {
    try {
      await seedDefaultPlansToFirestore();
      await refreshPlans();
      await loadSuperAdminData();
      onNotify('Published all 4 default plans (Free, Starter, Professional, Business) to Firestore.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to publish plans.', 'error');
    }
  };

  const handleCreateCustomPlan = () => {
    const newId = `custom_plan_${Date.now().toString(36)}`;
    setEditingPlanId(newId);
    setPlanDraft({
      id: newId,
      name: 'Agency Custom Plan',
      tier: 'professional',
      currency: 'LKR',
      price: 15000,
      durationDays: 30,
      active: true,
      recommended: false,
      features: ['Custom export limits', 'Full Creative Suite', 'Cloud Sync'],
      limits: { ...DEFAULT_LIMITS_BY_TIER.professional },
    });
    setFeaturesTextDraft('Custom export limits\nFull Creative Suite\nCloud Sync');
  };

  const handleSavePlanAndPlatform = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const parsedFeatures = featuresTextDraft
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .slice(0, 12);
      await Promise.all([
        upsertSubscriptionPlan({
          ...planDraft,
          features: parsedFeatures.length > 0 ? parsedFeatures : planDraft.features,
        }),
        savePlatformSettings(platformDraft),
      ]);
      await refreshPlans();
      await loadSuperAdminData();
      onNotify(`Saved "${planDraft.name}" (${planDraft.currency} ${planDraft.price.toLocaleString()}) & platform settings.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save plan settings.', 'error');
    }
  };

  // Subscription Breakdown KPIs
  const tierCounts = usersList.reduce(
    (acc, u) => {
      const effTier =
        u.role === 'super_admin'
          ? 'business'
          : u.subscriptionStatus === 'active' && !isSubscriptionExpired(u)
            ? u.planTier !== 'free'
              ? u.planTier
              : inferTierFromPlanId(u.subscriptionPlanId)
            : 'free';
      acc[effTier] += 1;
      return acc;
    },
    { free: 0, starter: 0, professional: 0, business: 0 } as Record<PlanTier, number>
  );

  const activeSubscribersCount = usersList.filter(
    (u) =>
      u.role !== 'super_admin' &&
      u.subscriptionStatus === 'active' &&
      !isSubscriptionExpired(u) &&
      computeEffectivePlanTier(u, null) !== 'free'
  ).length;
  const expiredSubscribersCount = usersList.filter((u) => isSubscriptionExpired(u)).length;
  const confirmedPaymentsCount = paymentsList.filter((p) => p.status === 'verified').length;
  const pendingPaymentsCount = paymentsList.filter((p) => p.status === 'pending_verification').length;
  const verifiedRevenueLkr = paymentsList
    .filter((p) => p.status === 'verified' && p.currency === 'LKR')
    .reduce((sum, p) => sum + p.amount, 0);

  return (
    <div className="space-y-6" data-testid="admin-panel-view">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold text-[#3B82F6]">Super Admin · Subscriptions &amp; Operations</p>
          <h1 className="text-2xl font-bold text-white">Admin Subscription Dashboard</h1>
          <p className="text-sm text-white/60">
            Manage 4-tier plans, verify payments, extend/suspend accounts, inspect revenue (LKR), and export reports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isSuperAdmin && (
            <>
              <button
                type="button"
                onClick={() => void loadSuperAdminData()}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-white/12 bg-white/6 px-3.5 py-2 text-xs text-white hover:bg-white/12 cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loadingCloudAdmin ? 'animate-spin' : ''}`} />
                Refresh Cloud
              </button>
              <button
                type="button"
                data-testid="admin-export-csv-btn"
                onClick={handleExportSubscriptionCsv}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/12 px-3.5 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20 cursor-pointer"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                Export CSV Report
              </button>
            </>
          )}
          <button
            type="button"
            onClick={handleExportWorkspaceBackup}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-white/12 bg-white/6 px-4 py-2 text-xs font-semibold text-white hover:bg-white/12 cursor-pointer whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export JSON Backup</span>
          </button>
        </div>
      </div>

      {/* Super Admin Auth Banner */}
      {!isSuperAdmin && (
        <div className="rounded-xl border border-[#7C3AED]/40 bg-[#7C3AED]/12 p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="text-xs text-white/85 space-y-1">
            <p className="font-bold text-white">Super Admin Cloud Verification Required for User &amp; Payment Tables</p>
            <p className="text-white/65">
              Sign in with the verified Owner account (<span className="font-mono">{SUPER_ADMIN_EMAIL}</span>) for unlimited access, payment approvals, and plan controls.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            className="rounded-lg bg-[#3B82F6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2563EB] shrink-0 cursor-pointer"
          >
            Sign In as Owner Admin
          </button>
        </div>
      )}

      {/* Admin Control Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-white/10 pb-3">
        {[
          { id: 'overview' as const, label: 'Revenue & KPIs', Icon: ShieldCheck },
          { id: 'users' as const, label: `Subscribers (${usersList.length})`, Icon: Users },
          { id: 'payments' as const, label: `Payments & Renewals (${pendingPaymentsCount} pending)`, Icon: CreditCard },
          { id: 'plans' as const, label: `Plan Pricing (${plansList.length})`, Icon: Database },
          { id: 'support' as const, label: 'Contact & Health', Icon: Server },
          { id: 'security' as const, label: 'Security & AI Health', Icon: ShieldAlert },
        ].map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            data-testid={`admin-tab-${id}`}
            onClick={() => setActiveTab(id)}
            className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer border ${
              activeTab === id
                ? 'border-[#3B82F6] bg-[#3B82F6]/18 text-white'
                : 'border-white/10 bg-[#17181C] text-white/65 hover:text-white'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
          </button>
        ))}
      </div>

      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* Primary Financial & Subscriber KPIs */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="techman-surface rounded-xl p-4">
              <p className="text-xs text-white/55">Total Registered Users</p>
              <p className="mt-1 font-mono text-2xl font-bold text-white">{usersList.length}</p>
            </div>
            <div className="techman-surface rounded-xl p-4">
              <p className="text-xs text-white/55">Active Paid Subscribers</p>
              <p className="mt-1 font-mono text-2xl font-bold text-emerald-400">{activeSubscribersCount}</p>
            </div>
            <div className="techman-surface rounded-xl p-4">
              <p className="text-xs text-white/55">Expired / Pending Payments</p>
              <p className="mt-1 font-mono text-2xl font-bold text-amber-300">
                {expiredSubscribersCount} / {pendingPaymentsCount}
              </p>
            </div>
            <div className="techman-surface rounded-xl p-4">
              <p className="text-xs text-white/55">Monthly Verified Revenue</p>
              <p className="mt-1 font-mono text-2xl font-bold text-[#3B82F6]">
                LKR {verifiedRevenueLkr.toLocaleString()}
              </p>
            </div>
          </div>

          {/* Plan Tier Breakdown KPIs */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-6">
            <div className="techman-glass rounded-xl p-4">
              <p className="text-[11px] text-white/55">Free Users</p>
              <p className="mt-1 font-mono text-xl font-bold text-white/85">{tierCounts.free}</p>
            </div>
            <div className="techman-glass rounded-xl p-4">
              <p className="text-[11px] text-white/55">Starter (5,000)</p>
              <p className="mt-1 font-mono text-xl font-bold text-sky-300">{tierCounts.starter}</p>
            </div>
            <div className="techman-glass rounded-xl p-4">
              <p className="text-[11px] text-white/55">Professional (10,000)</p>
              <p className="mt-1 font-mono text-xl font-bold text-[#3B82F6]">{tierCounts.professional}</p>
            </div>
            <div className="techman-glass rounded-xl p-4">
              <p className="text-[11px] text-white/55">Business (20,000)</p>
              <p className="mt-1 font-mono text-xl font-bold text-amber-300">{tierCounts.business}</p>
            </div>
            <div className="techman-glass rounded-xl p-4">
              <p className="text-[11px] text-white/55">Confirmed Payments</p>
              <p className="mt-1 font-mono text-xl font-bold text-emerald-400">{confirmedPaymentsCount}</p>
            </div>
            <div className="techman-glass rounded-xl p-4">
              <p className="text-[11px] text-white/55">Renewal Audit Logs</p>
              <p className="mt-1 font-mono text-xl font-bold text-[#A78BFA]">{historyList.length}</p>
            </div>
          </div>

          <section className="techman-glass rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-white">Template Categories Visibility (11 Categories)</h2>
              <span className="text-[11px] text-white/55">
                {TEMPLATE_CATEGORY_NAMES.length - hiddenTemplateCats.length} of {TEMPLATE_CATEGORY_NAMES.length} active
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {TEMPLATE_CATEGORY_NAMES.map((cat) => {
                const isHidden = hiddenTemplateCats.includes(cat);
                return (
                  <button
                    key={cat}
                    type="button"
                    data-testid={`admin-toggle-cat-${cat.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
                    onClick={() => toggleTemplateCategoryVisibility(cat)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                      isHidden
                        ? 'border-white/10 bg-[#101114] text-white/40 line-through'
                        : 'border-emerald-500/40 bg-emerald-500/12 text-emerald-300'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {activeTab === 'users' && (
        <section className="techman-surface rounded-2xl p-5 space-y-4">
          <h2 className="text-sm font-bold text-white">Registered Accounts &amp; Subscription Controls</h2>
          {!isSuperAdmin ? (
            <p className="text-xs text-white/55">Sign in as {SUPER_ADMIN_EMAIL} to view and manage all users.</p>
          ) : usersList.length === 0 ? (
            <p className="text-xs text-white/55">No user profiles synced yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/10 text-white/50">
                    <th className="py-2 pr-4">User</th>
                    <th className="py-2 pr-4">Tier / Role</th>
                    <th className="py-2 pr-4">Cycle Status</th>
                    <th className="py-2">Admin Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/8">
                  {usersList.map((u) => (
                    <tr key={u.ownerId}>
                      <td className="py-3 pr-4">
                        <p className="font-semibold text-white">{u.displayName}</p>
                        <p className="text-[11px] text-white/50">{u.email}</p>
                      </td>
                      <td className="py-3 pr-4 font-mono uppercase text-[11px] text-white/85">
                        {u.role === 'super_admin' ? 'OWNER ADMIN' : u.planTier || u.role}
                      </td>
                      <td className="py-3 pr-4 text-[11px] text-white/65">
                        <span className="capitalize">{u.subscriptionStatus}</span>
                        {u.subscriptionExpiresAtMs > 0
                          ? ` · Until ${new Date(u.subscriptionExpiresAtMs).toLocaleDateString()}`
                          : ''}
                      </td>
                      <td className="py-3 flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleAssignTier(u, 'starter')}
                          className="rounded bg-sky-500/20 px-2 py-1 text-[11px] font-semibold text-sky-300 hover:bg-sky-500/30 cursor-pointer"
                        >
                          Starter
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleAssignTier(u, 'professional')}
                          className="rounded bg-[#3B82F6]/20 px-2 py-1 text-[11px] font-semibold text-red-200 hover:bg-[#3B82F6]/35 cursor-pointer"
                        >
                          Pro
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleAssignTier(u, 'business')}
                          className="rounded bg-amber-500/20 px-2 py-1 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/35 cursor-pointer"
                        >
                          Business
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleExtendUser(u, 30)}
                          className="inline-flex items-center gap-1 rounded bg-emerald-500/20 px-2 py-1 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/30 cursor-pointer"
                        >
                          <CalendarPlus className="h-3 w-3" />
                          +30d
                        </button>
                        {u.role !== 'super_admin' && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                void handleSuspendOrCancel(
                                  u,
                                  u.subscriptionStatus === 'suspended' ? 'reactivated' : 'suspended'
                                )
                              }
                              className="inline-flex items-center gap-1 rounded bg-white/8 px-2 py-1 text-[11px] text-white/75 hover:bg-white/15 cursor-pointer"
                            >
                              <Ban className="h-3 w-3" />
                              {u.subscriptionStatus === 'suspended' ? 'Reactivate' : 'Suspend'}
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleSuspendOrCancel(u, 'cancelled')}
                              className="rounded bg-red-500/15 px-2 py-1 text-[11px] text-red-300 hover:bg-red-500/25 cursor-pointer"
                            >
                              Cancel
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {activeTab === 'payments' && (
        <div className="space-y-6">
          <section className="techman-glass rounded-2xl p-5 space-y-4">
            <h2 className="text-sm font-bold text-white">Subscription Payment Verification Queue</h2>
            {!isSuperAdmin ? (
              <p className="text-xs text-white/55">Sign in as {SUPER_ADMIN_EMAIL} to verify payments.</p>
            ) : paymentsList.length === 0 ? (
              <p className="text-xs text-white/55">No payment records submitted yet.</p>
            ) : (
              <div className="divide-y divide-white/8">
                {paymentsList.map((p) => (
                  <div key={p.id} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between text-xs">
                    <div>
                      <p className="font-semibold text-white">
                        {p.userName} ({p.userEmail}) — {p.planName} · {p.currency} {p.amount.toLocaleString()}
                      </p>
                      <p className="text-[11px] text-white/55 font-mono">
                        Ref: {p.referenceCode} · Method: {p.provider} · Status: {p.status}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {p.status === 'pending_verification' && (
                        <>
                          <button
                            type="button"
                            onClick={() => void handlePaymentDecision(p, 'verified')}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/20 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/35 cursor-pointer"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Approve &amp; Activate
                          </button>
                          <button
                            type="button"
                            onClick={() => void handlePaymentDecision(p, 'rejected')}
                            className="inline-flex items-center gap-1 rounded-lg bg-red-500/20 px-3 py-1.5 text-xs font-semibold text-red-300 hover:bg-red-500/35 cursor-pointer"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Reject
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="techman-surface rounded-2xl p-5 space-y-3">
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <History className="h-4 w-4 text-[#A78BFA]" />
              Subscription Renewal &amp; Audit Records ({historyList.length})
            </h2>
            {!isSuperAdmin ? (
              <p className="text-xs text-white/55">Sign in as {SUPER_ADMIN_EMAIL} to inspect renewal history.</p>
            ) : historyList.length === 0 ? (
              <p className="text-xs text-white/55">No renewal or status change records yet.</p>
            ) : (
              <div className="divide-y divide-white/8 text-xs">
                {historyList.map((item) => (
                  <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                    <div>
                      <p className="font-semibold text-white capitalize">
                        {item.action} · {item.userEmail} ({item.planName})
                      </p>
                      <p className="text-[11px] text-white/55">{item.note}</p>
                    </div>
                    <span className="font-mono text-[11px] text-white/60">
                      {new Date(item.createdAtMs).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {activeTab === 'plans' && (
        <form onSubmit={handleSavePlanAndPlatform} className="techman-surface rounded-2xl p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
            <div>
              <h2 className="text-sm font-bold text-white">4-Tier Subscription Plans &amp; Usage Limits</h2>
              <p className="text-[11px] text-white/55">
                Create or update plans, prices (LKR), export limits, resolution ceilings, and cloud storage quotas.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={!isSuperAdmin}
                onClick={handleCreateCustomPlan}
                className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/8 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/15 disabled:opacity-45 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Create Plan
              </button>
              <button
                type="button"
                disabled={!isSuperAdmin}
                onClick={() => void handleSeedAllFourPlans()}
                className="rounded-lg bg-[#7C3AED] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#6D28D9] disabled:opacity-45 cursor-pointer"
              >
                Publish All 4 Default Plans
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {plansList.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => selectPlanIntoEditor(p)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                  editingPlanId === p.id
                    ? 'border-[#3B82F6] bg-[#3B82F6]/18 text-white'
                    : 'border-white/10 bg-[#101114] text-white/70 hover:text-white'
                }`}
              >
                {p.name} ({p.currency} {p.price.toLocaleString()})
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-5 text-xs">
            <div>
              <label className="block text-white/60 mb-1">Plan Name</label>
              <input
                type="text"
                value={planDraft.name}
                onChange={(e) => setPlanDraft({ ...planDraft, name: e.target.value })}
                className="w-full rounded-lg border border-white/12 bg-[#101114] px-3 py-2 text-white"
              />
            </div>
            <div>
              <label className="block text-white/60 mb-1">Tier</label>
              <select
                value={planDraft.tier}
                onChange={(e) => setPlanDraft({ ...planDraft, tier: e.target.value as PlanTier })}
                className="w-full rounded-lg border border-white/12 bg-[#101114] px-3 py-2 text-white"
              >
                <option value="free">Free</option>
                <option value="starter">Starter</option>
                <option value="professional">Professional</option>
                <option value="business">Business</option>
              </select>
            </div>
            <div>
              <label className="block text-white/60 mb-1">Currency</label>
              <select
                value={planDraft.currency}
                onChange={(e) =>
                  setPlanDraft({ ...planDraft, currency: e.target.value as 'LKR' | 'USD' })
                }
                className="w-full rounded-lg border border-white/12 bg-[#101114] px-3 py-2 text-white"
              >
                <option value="LKR">LKR</option>
                <option value="USD">USD</option>
              </select>
            </div>
            <div>
              <label className="block text-white/60 mb-1">Price</label>
              <input
                type="number"
                value={planDraft.price}
                onChange={(e) => setPlanDraft({ ...planDraft, price: Math.max(0, Number(e.target.value) || 0) })}
                className="w-full rounded-lg border border-white/12 bg-[#101114] px-3 py-2 font-mono text-white"
              />
            </div>
            <div>
              <label className="block text-white/60 mb-1">Cycle (Days)</label>
              <input
                type="number"
                value={planDraft.durationDays}
                onChange={(e) =>
                  setPlanDraft({ ...planDraft, durationDays: Math.max(1, Number(e.target.value) || 30) })
                }
                className="w-full rounded-lg border border-white/12 bg-[#101114] px-3 py-2 font-mono text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 text-xs">
            <div>
              <label className="block text-white/60 mb-1">Monthly Exports (-1 = Unlimited)</label>
              <input
                type="number"
                value={planDraft.limits.monthlyExports}
                onChange={(e) =>
                  setPlanDraft({
                    ...planDraft,
                    limits: { ...planDraft.limits, monthlyExports: Number(e.target.value) },
                  })
                }
                className="w-full rounded-lg border border-white/12 bg-[#101114] px-3 py-2 font-mono text-white"
              />
            </div>
            <div>
              <label className="block text-white/60 mb-1">Max Resolution</label>
              <select
                value={planDraft.limits.maxResolution}
                onChange={(e) =>
                  setPlanDraft({
                    ...planDraft,
                    limits: {
                      ...planDraft.limits,
                      maxResolution: e.target.value as '720p' | '1080p' | '4k',
                    },
                  })
                }
                className="w-full rounded-lg border border-white/12 bg-[#101114] px-3 py-2 text-white"
              >
                <option value="720p">720p HD</option>
                <option value="1080p">1080p Full HD</option>
                <option value="4k">4K UHD</option>
              </select>
            </div>
            <div>
              <label className="block text-white/60 mb-1">Cloud Storage (MB)</label>
              <input
                type="number"
                value={planDraft.limits.cloudStorageMb}
                onChange={(e) =>
                  setPlanDraft({
                    ...planDraft,
                    limits: {
                      ...planDraft.limits,
                      cloudStorageMb: Math.max(50, Number(e.target.value) || 250),
                    },
                  })
                }
                className="w-full rounded-lg border border-white/12 bg-[#101114] px-3 py-2 font-mono text-white"
              />
            </div>
            <div>
              <label className="block text-white/60 mb-1">Max Cloud Projects</label>
              <input
                type="number"
                value={planDraft.limits.maxProjects}
                onChange={(e) =>
                  setPlanDraft({
                    ...planDraft,
                    limits: {
                      ...planDraft.limits,
                      maxProjects: Math.max(1, Number(e.target.value) || 5),
                    },
                  })
                }
                className="w-full rounded-lg border border-white/12 bg-[#101114] px-3 py-2 font-mono text-white"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-4 text-xs text-white/80">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={planDraft.recommended}
                onChange={(e) => setPlanDraft({ ...planDraft, recommended: e.target.checked })}
                className="accent-[#3B82F6]"
              />
              <span>Highlight as Recommended</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={planDraft.limits.watermarkRequired}
                onChange={(e) =>
                  setPlanDraft({
                    ...planDraft,
                    limits: { ...planDraft.limits, watermarkRequired: e.target.checked },
                  })
                }
                className="accent-[#3B82F6]"
              />
              <span>Require Watermark</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={planDraft.limits.commercialUse}
                onChange={(e) =>
                  setPlanDraft({
                    ...planDraft,
                    limits: { ...planDraft.limits, commercialUse: e.target.checked },
                  })
                }
                className="accent-[#3B82F6]"
              />
              <span>Commercial License</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={planDraft.limits.prioritySupport}
                onChange={(e) =>
                  setPlanDraft({
                    ...planDraft,
                    limits: { ...planDraft.limits, prioritySupport: e.target.checked },
                  })
                }
                className="accent-[#3B82F6]"
              />
              <span>Priority Support</span>
            </label>
          </div>

          <div className="text-xs">
            <label className="block text-white/60 mb-1">Plan Feature List (one per line)</label>
            <textarea
              rows={4}
              value={featuresTextDraft}
              onChange={(e) => setFeaturesTextDraft(e.target.value)}
              className="w-full rounded-lg border border-white/12 bg-[#101114] px-3 py-2 text-white"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 text-xs border-t border-white/8 pt-4">
            <div>
              <label className="block text-white/60 mb-1">Free Plan Default Monthly Exports</label>
              <input
                type="number"
                value={platformDraft.freeExportLimit}
                onChange={(e) =>
                  setPlatformDraft({
                    ...platformDraft,
                    freeExportLimit: Math.max(0, Number(e.target.value) || 0),
                  })
                }
                className="w-full rounded-lg border border-white/12 bg-[#101114] px-3 py-2 font-mono text-white"
              />
            </div>
            <div>
              <label className="block text-white/60 mb-1">Platform Notice Banner</label>
              <input
                type="text"
                value={platformDraft.platformNotice}
                onChange={(e) =>
                  setPlatformDraft({ ...platformDraft, platformNotice: e.target.value })
                }
                className="w-full rounded-lg border border-white/12 bg-[#101114] px-3 py-2 text-white"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={!isSuperAdmin}
            className="rounded-lg bg-[#3B82F6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2563EB] disabled:opacity-45 cursor-pointer"
          >
            Save Plan &amp; Platform Settings to Cloud
          </button>
        </form>
      )}

      {(activeTab === 'overview' || activeTab === 'support') && (
        <>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <form
              onSubmit={handleSaveAdmin}
              className="techman-glass rounded-2xl p-5 sm:p-6 lg:col-span-7 space-y-4"
            >
              <div className="flex items-center gap-2 border-b border-white/8 pb-3">
                <ShieldCheck className="h-4 w-4 text-[#3B82F6]" />
                <h2 className="text-base font-semibold text-white">
                  Administrator Contact Configuration
                </h2>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label htmlFor="admin-name" className="block text-xs font-medium text-white/80">
                    Administrator Name
                  </label>
                  <input
                    id="admin-name"
                    type="text"
                    value={adminDraft.adminName}
                    onChange={(e) => setAdminDraft({ ...adminDraft, adminName: e.target.value })}
                    className="w-full rounded-lg border border-white/12 bg-[#101114] px-3 py-2 text-xs text-white"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="admin-email" className="block text-xs font-medium text-white/80">
                    Admin Email
                  </label>
                  <input
                    id="admin-email"
                    data-testid="admin-email-input"
                    type="email"
                    value={adminDraft.adminEmail}
                    onChange={(e) => setAdminDraft({ ...adminDraft, adminEmail: e.target.value })}
                    className="w-full rounded-lg border border-white/12 bg-[#101114] px-3 py-2 text-xs text-white"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="admin-whatsapp" className="block text-xs font-medium text-white/80">
                    WhatsApp Number
                  </label>
                  <input
                    id="admin-whatsapp"
                    data-testid="admin-whatsapp-input"
                    type="text"
                    value={adminDraft.whatsappNumber}
                    onChange={(e) =>
                      setAdminDraft({ ...adminDraft, whatsappNumber: e.target.value })
                    }
                    className="w-full rounded-lg border border-white/12 bg-[#101114] px-3 py-2 font-mono text-xs text-white"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="admin-hours" className="block text-xs font-medium text-white/80">
                    Support Hours
                  </label>
                  <input
                    id="admin-hours"
                    type="text"
                    value={adminDraft.supportHours}
                    onChange={(e) => setAdminDraft({ ...adminDraft, supportHours: e.target.value })}
                    className="w-full rounded-lg border border-white/12 bg-[#101114] px-3 py-2 text-xs text-white"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="admin-footer" className="block text-xs font-medium text-white/80">
                  Footer Notice
                </label>
                <input
                  id="admin-footer"
                  type="text"
                  value={adminDraft.footerNotice}
                  onChange={(e) => setAdminDraft({ ...adminDraft, footerNotice: e.target.value })}
                  className="w-full rounded-lg border border-white/12 bg-[#101114] px-3 py-2 text-xs text-white"
                />
              </div>

              <div className="flex items-center gap-3 pt-2">
                <button
                  type="submit"
                  data-testid="admin-save-btn"
                  className="rounded-lg bg-[#3B82F6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2563EB] cursor-pointer"
                >
                  Save Admin Settings
                </button>
                {savedFlag && (
                  <span className="inline-flex items-center gap-1 text-xs text-emerald-400">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Saved
                  </span>
                )}
              </div>
            </form>

            <section
              data-testid="contact-support-panel"
              className="techman-surface rounded-2xl p-5 sm:p-6 lg:col-span-5 space-y-5 flex flex-col justify-between"
            >
              <div className="space-y-3">
                <p className="text-xs font-semibold text-[#A78BFA]">Contact &amp; Support</p>
                <h2 className="text-base font-semibold text-white">Direct Studio Helpdesk</h2>
                <div className="space-y-2 rounded-xl border border-white/10 bg-[#101114] p-4 text-xs">
                  <p className="text-white/85">
                    <span className="text-white/50">Contact:</span> {adminDraft.adminName}
                  </p>
                  <p>
                    <span className="text-white/50">Email:</span>{' '}
                    <a
                      href={`mailto:${adminDraft.adminEmail}`}
                      data-testid="support-email-link"
                      className="text-white underline decoration-white/30 underline-offset-2 hover:text-[#3B82F6]"
                    >
                      {adminDraft.adminEmail}
                    </a>
                  </p>
                  <p>
                    <span className="text-white/50">WhatsApp:</span>{' '}
                    <span className="font-mono text-white tabular-nums">
                      {adminDraft.whatsappNumber}
                    </span>
                  </p>
                  <p className="text-white/50">{adminDraft.supportHours}</p>
                </div>
              </div>

              <div className="flex flex-wrap gap-3">
                <a
                  href={`mailto:${adminDraft.adminEmail}`}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-white/15 bg-white/6 px-4 py-2 text-xs font-semibold text-white hover:bg-white/12"
                >
                  <Mail className="h-3.5 w-3.5" />
                  <span>Send Email</span>
                </a>
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="support-whatsapp-btn"
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#3B82F6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2563EB]"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  <span>Chat on WhatsApp</span>
                </a>
              </div>
            </section>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <section className="techman-glass rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="flex items-center gap-2 border-b border-white/8 pb-3">
                <Server className="h-4 w-4 text-[#A78BFA]" />
                <h2 className="text-sm font-semibold text-white">Server Proxy &amp; Integration Health</h2>
              </div>
              <div className="divide-y divide-white/8 text-xs">
                {[
                  { label: 'Google Gemini / Veo Server Proxy', active: serverSnapshot.geminiConfigured, activeText: 'Configured', idleText: 'Key not set' },
                  { label: 'ElevenLabs Voice Synthesis Proxy', active: serverSnapshot.elevenlabsConfigured, activeText: 'Configured', idleText: 'Standby' },
                  { label: 'FFmpeg MP4 H.264 Transcoder', active: serverSnapshot.ffmpegAvailable, activeText: 'Ready', idleText: 'WebM fallback' },
                  { label: 'Instagram Connected Account', active: serverSnapshot.instagramConnected, activeText: 'Connected', idleText: 'Not connected' },
                  { label: 'WhatsApp Business Relay', active: serverSnapshot.whatsappConnected, activeText: 'Connected', idleText: 'Not connected' },
                  { label: 'GitHub Repository Sync', active: serverSnapshot.githubConnected, activeText: 'Connected', idleText: 'Not connected' },
                ].map((row) => (
                  <div key={row.label} className="flex items-center justify-between py-2.5">
                    <span className="text-white/75">{row.label}</span>
                    <span className={`font-mono ${row.active ? 'text-emerald-400' : 'text-white/50'}`}>
                      {row.active ? row.activeText : row.idleText}
                    </span>
                  </div>
                ))}
              </div>
            </section>

            <section
              data-testid="admin-storage-diagnostics"
              className="techman-surface rounded-2xl p-5 sm:p-6 space-y-4"
            >
              <div className="flex items-center justify-between gap-2 border-b border-white/8 pb-3">
                <div className="flex items-center gap-2">
                  <Database className="h-4 w-4 text-[#3B82F6]" />
                  <h2 className="text-sm font-semibold text-white">Workspace Storage Monitor &amp; Diagnostics</h2>
                </div>
                <button
                  type="button"
                  onClick={refreshLocalDiagnostics}
                  className="rounded-lg border border-white/12 bg-white/6 px-2.5 py-1 text-[11px] text-white/80 hover:bg-white/12 cursor-pointer"
                >
                  Refresh Stats
                </button>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 text-xs">
                <div className="rounded-xl border border-white/10 bg-[#101114] p-3.5">
                  <p className="text-white/50">Projects</p>
                  <p className="mt-1 font-mono text-xl font-bold tabular-nums text-white">{projects.length}</p>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#101114] p-3.5">
                  <p className="text-white/50">Media Items</p>
                  <p className="mt-1 font-mono text-xl font-bold tabular-nums text-white">{media.length}</p>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#101114] p-3.5">
                  <p className="text-white/50">History Jobs</p>
                  <p className="mt-1 font-mono text-xl font-bold tabular-nums text-white">{jobs.length}</p>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#101114] p-3.5">
                  <p className="text-white/50">Monthly Exports</p>
                  <p className="mt-1 font-mono text-xl font-bold tabular-nums text-emerald-400">
                    {monthlyExportsCount}
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#101114] p-3.5">
                  <p className="text-white/50">Local Storage</p>
                  <p className="mt-1 font-mono text-lg font-bold tabular-nums text-white">
                    {Math.max(1, Math.round(storageStats.localStorageBytes / 1024))} KB
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#101114] p-3.5">
                  <p className="text-white/50">IndexedDB Blobs</p>
                  <p className="mt-1 font-mono text-lg font-bold tabular-nums text-[#A78BFA]">
                    {storageStats.indexedDbCount} · {(storageStats.indexedDbBytes / (1024 * 1024)).toFixed(2)} MB
                  </p>
                </div>
              </div>
            </section>
          </div>
        </>
      )}
      {activeTab === 'security' && (
        <div className="space-y-6" data-testid="admin-security-health-panel">
          {!isSuperAdmin ? (
            <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-5 text-xs text-amber-200">
              Sign in as verified Super Admin ({SUPER_ADMIN_EMAIL}) to inspect security telemetry and toggle live server AI/payment providers.
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-white">Security Guardrails &amp; Live Provider Registry</h2>
                  <p className="text-xs text-white/55">
                    Server-enforced RBAC, RS256 Firebase token checks, rate-limiting telemetry, and AI/payment circuit breakers.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void loadSecurityAndProviders()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/6 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/12 cursor-pointer"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loadingSecurity ? 'animate-spin' : ''}`} />
                  Refresh Security Feed
                </button>
              </div>

              {securityError && (
                <div className="rounded-xl border border-red-500/35 bg-red-950/35 p-3 text-xs text-red-200">
                  {securityError}
                </div>
              )}

              <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
                <div className="techman-surface rounded-xl p-4">
                  <p className="text-xs text-white/55">Tracked API Calls</p>
                  <p className="mt-1 font-mono text-2xl font-bold text-white">
                    {securityOverview?.counters.totalApiRequests ?? 0}
                  </p>
                </div>
                <div className="techman-surface rounded-xl p-4">
                  <p className="text-xs text-white/55">Rate-Limit Blocks</p>
                  <p className="mt-1 font-mono text-2xl font-bold text-amber-300">
                    {securityOverview?.counters.rateLimitBlocks ?? 0}
                  </p>
                </div>
                <div className="techman-surface rounded-xl p-4">
                  <p className="text-xs text-white/55">Auth Rejections</p>
                  <p className="mt-1 font-mono text-2xl font-bold text-[#3B82F6]">
                    {securityOverview?.counters.authRejections ?? 0}
                  </p>
                </div>
                <div className="techman-surface rounded-xl p-4">
                  <p className="text-xs text-white/55">Webhook Anomalies</p>
                  <p className="mt-1 font-mono text-2xl font-bold text-[#A78BFA]">
                    {securityOverview?.counters.webhookRejections ?? 0}
                  </p>
                </div>
                <div className="techman-surface rounded-xl p-4">
                  <p className="text-xs text-white/55">Server Uptime</p>
                  <p className="mt-1 font-mono text-2xl font-bold text-emerald-400">
                    {securityOverview ? `${Math.floor(securityOverview.uptimeSec / 60)}m` : '—'}
                  </p>
                </div>
              </div>

              {securityOverview && securityOverview.headersActive.length > 0 && (
                <div className="techman-glass rounded-2xl p-4 flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="font-semibold text-white/80 mr-2">Active Defenses:</span>
                  {securityOverview.headersActive.map((hdr) => (
                    <span
                      key={hdr}
                      className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 font-mono text-emerald-300"
                    >
                      {hdr}
                    </span>
                  ))}
                </div>
              )}

              <section className="techman-glass rounded-2xl p-5 space-y-4">
                <div className="flex items-center gap-2 border-b border-white/8 pb-3">
                  <Activity className="h-4 w-4 text-[#3B82F6]" />
                  <h3 className="text-sm font-semibold text-white">Centralized AI &amp; Gateway Registry ({adminProviders.length})</h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-white/10 text-white/55">
                        <th className="py-2 pr-3">Provider</th>
                        <th className="py-2 pr-3">Model / Engine</th>
                        <th className="py-2 pr-3">Config</th>
                        <th className="py-2 pr-3">Health</th>
                        <th className="py-2 pr-3">Calls / Err</th>
                        <th className="py-2 pr-3">Latency</th>
                        <th className="py-2 text-right">Controls</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/8">
                      {adminProviders.map((prov) => (
                        <tr key={prov.id} className="hover:bg-white/[0.02]">
                          <td className="py-2.5 pr-3">
                            <p className="font-semibold text-white">{prov.name}</p>
                            <p className="font-mono text-[10px] text-white/45">{prov.category}</p>
                          </td>
                          <td className="py-2.5 pr-3 font-mono text-[11px] text-white/75">{prov.model}</td>
                          <td className="py-2.5 pr-3">
                            <span className={prov.configured ? 'text-emerald-400' : 'text-amber-300'}>
                              {prov.configured ? 'Configured' : 'Missing Secret'}
                            </span>
                          </td>
                          <td className="py-2.5 pr-3">
                            <span
                              className={`font-mono text-[11px] ${
                                prov.lastStatus === 'healthy'
                                  ? 'text-emerald-400'
                                  : prov.lastStatus === 'disabled'
                                    ? 'text-white/45'
                                    : prov.lastStatus === 'degraded'
                                      ? 'text-amber-300'
                                      : prov.lastStatus === 'idle'
                                        ? 'text-sky-300'
                                        : 'text-red-300'
                              }`}
                            >
                              {prov.lastStatus}
                            </span>
                          </td>
                          <td className="py-2.5 pr-3 font-mono tabular-nums text-white/75">
                            {prov.totalRequests} / {prov.errorCount}
                          </td>
                          <td className="py-2.5 pr-3 font-mono tabular-nums text-white/60">
                            {prov.avgLatencyMs > 0 ? `${prov.avgLatencyMs}ms` : '—'}
                          </td>
                          <td className="py-2.5 text-right space-x-2 whitespace-nowrap">
                            <button
                              type="button"
                              disabled={busyProviderId === prov.id}
                              onClick={() => void handleHealthCheckProvider(prov.id)}
                              className="rounded-lg border border-white/12 bg-white/6 px-2.5 py-1 text-[11px] text-white/85 hover:bg-white/12 disabled:opacity-45 cursor-pointer"
                            >
                              Probe
                            </button>
                            <button
                              type="button"
                              disabled={busyProviderId === prov.id}
                              onClick={() => void handleToggleProvider(prov)}
                              className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer disabled:opacity-45 ${
                                prov.enabled
                                  ? 'border border-amber-500/35 bg-amber-500/12 text-amber-200 hover:bg-amber-500/20'
                                  : 'border border-emerald-500/35 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                              }`}
                            >
                              {prov.enabled ? 'Disable' : 'Enable'}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              {claudeAnalytics && (
                <section
                  data-testid="admin-claude-analytics-panel"
                  className="techman-glass rounded-2xl border border-[#7C3AED]/35 p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/8 pb-3">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-[#A78BFA]">
                        Central Intelligence Control
                      </p>
                      <h3 className="text-sm font-bold text-white">
                        Claude AI Analytics, Model &amp; Cost Control
                      </h3>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                          claudeAnalytics.configured && claudeAnalytics.enabled
                            ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                            : 'bg-amber-500/15 text-amber-200 border border-amber-500/30'
                        }`}
                      >
                        {claudeAnalytics.configured
                          ? claudeAnalytics.enabled
                            ? 'ANTHROPIC_API_KEY Active'
                            : 'Paused by Admin'
                          : 'Missing ANTHROPIC_API_KEY'}
                      </span>
                      <button
                        type="button"
                        disabled={busyClaudeAdmin}
                        onClick={() => void handleProbeClaude()}
                        className="rounded-lg border border-white/15 bg-white/8 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-white/15 disabled:opacity-45 cursor-pointer"
                      >
                        Probe Claude API
                      </button>
                      <button
                        type="button"
                        disabled={busyClaudeAdmin}
                        onClick={() => void handleUpdateClaudeConfig({ enabled: !claudeAnalytics.enabled })}
                        className={`rounded-lg px-3 py-1.5 text-[11px] font-semibold cursor-pointer disabled:opacity-45 ${
                          claudeAnalytics.enabled
                            ? 'border border-amber-500/35 bg-amber-500/12 text-amber-200 hover:bg-amber-500/20'
                            : 'border border-emerald-500/35 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                        }`}
                      >
                        {claudeAnalytics.enabled ? 'Disable Claude' : 'Enable Claude'}
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 text-xs">
                    <div className="rounded-xl border border-white/10 bg-[#101114] p-3.5">
                      <p className="text-white/55">Claude Requests</p>
                      <p className="mt-1 font-mono text-xl font-bold text-white">
                        {claudeAnalytics.usage.totalRequests}
                      </p>
                    </div>
                    <div className="rounded-xl border border-white/10 bg-[#101114] p-3.5">
                      <p className="text-white/55">Total Tokens</p>
                      <p className="mt-1 font-mono text-xl font-bold text-[#A78BFA]">
                        {claudeAnalytics.usage.totalTokens.toLocaleString()}
                      </p>
                    </div>
                    <div className="rounded-xl border border-white/10 bg-[#101114] p-3.5">
                      <p className="text-white/55">Estimated Spend</p>
                      <p className="mt-1 font-mono text-xl font-bold text-emerald-400">
                        ${claudeAnalytics.usage.totalCostUsd.toFixed(4)}
                      </p>
                    </div>
                    <div className="rounded-xl border border-white/10 bg-[#101114] p-3.5">
                      <p className="text-white/55">Failed Calls</p>
                      <p className="mt-1 font-mono text-xl font-bold text-[#3B82F6]">
                        {claudeAnalytics.usage.totalErrors}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2 text-xs">
                    <div className="space-y-1.5">
                      <label className="block text-white/65">Active Default Claude Model</label>
                      <select
                        disabled={busyClaudeAdmin}
                        value={claudeAnalytics.activeModel}
                        onChange={(e) => void handleUpdateClaudeConfig({ activeModel: e.target.value })}
                        className="w-full rounded-lg border border-white/12 bg-[#101114] px-3 py-2 font-mono text-xs text-white"
                      >
                        {claudeAnalytics.models.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.label} (${m.inputPerMillionUsd}/${m.outputPerMillionUsd} per 1M)
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <label className="block text-white/65">Monthly Token Guardrail Budget</label>
                      <div className="flex gap-2">
                        <input
                          type="number"
                          min={50000}
                          max={50000000}
                          step={50000}
                          value={claudeBudgetDraft}
                          onChange={(e) => setClaudeBudgetDraft(Number(e.target.value) || 2000000)}
                          className="flex-1 rounded-lg border border-white/12 bg-[#101114] px-3 py-2 font-mono text-xs text-white"
                        />
                        <button
                          type="button"
                          disabled={busyClaudeAdmin}
                          onClick={() => void handleUpdateClaudeConfig({ monthlyTokenBudget: claudeBudgetDraft })}
                          className="rounded-lg bg-[#3B82F6] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#2563EB] disabled:opacity-45 cursor-pointer"
                        >
                          Save Budget
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-white/85">
                      Recent Sanitized Claude Requests ({claudeAnalytics.recentLogs.length})
                    </p>
                    {claudeAnalytics.recentLogs.length === 0 ? (
                      <p className="text-xs text-white/50">No Claude API requests logged in this server session yet.</p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-[11px]">
                          <thead>
                            <tr className="border-b border-white/10 text-white/50">
                              <th className="py-1.5 pr-3">User</th>
                              <th className="py-1.5 pr-3">Agent</th>
                              <th className="py-1.5 pr-3">Model</th>
                              <th className="py-1.5 pr-3">Tokens</th>
                              <th className="py-1.5 pr-3">Cost</th>
                              <th className="py-1.5 pr-3">Latency</th>
                              <th className="py-1.5">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-white/8">
                            {claudeAnalytics.recentLogs.slice(0, 15).map((log) => (
                              <tr key={log.id}>
                                <td className="py-2 pr-3 font-mono text-white/75">{log.userEmailMasked}</td>
                                <td className="py-2 pr-3 text-white">{log.agentId} ({log.language})</td>
                                <td className="py-2 pr-3 font-mono text-white/70">{log.model}</td>
                                <td className="py-2 pr-3 font-mono tabular-nums text-white/80">
                                  {(log.inputTokens + log.outputTokens).toLocaleString()}
                                </td>
                                <td className="py-2 pr-3 font-mono tabular-nums text-emerald-300">
                                  ${log.estimatedCostUsd.toFixed(5)}
                                </td>
                                <td className="py-2 pr-3 font-mono tabular-nums text-white/60">
                                  {log.latencyMs}ms
                                </td>
                                <td className="py-2">
                                  {log.status === 'ok' ? (
                                    <span className="text-emerald-400">ok</span>
                                  ) : (
                                    <span className="text-red-300">{log.errorSummary || 'error'}</span>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </section>
              )}

              <section className="techman-surface rounded-2xl p-5 space-y-3">
                <h3 className="text-sm font-semibold text-white">Recent Sanitized Security Events</h3>
                {securityOverview && securityOverview.recentEvents.length > 0 ? (
                  <div className="divide-y divide-white/8 text-xs">
                    {securityOverview.recentEvents.map((ev) => (
                      <div key={ev.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                        <div className="space-y-0.5">
                          <span className="font-mono text-[11px] text-[#3B82F6] mr-2">[{ev.category}]</span>
                          <span className="font-mono text-[11px] text-white/65 mr-2">{ev.path}</span>
                          <span className="text-white/85">{ev.summary}</span>
                        </div>
                        <span className="font-mono text-[10px] text-white/45">
                          {new Date(ev.timestampMs).toLocaleTimeString()}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-white/55">No security anomalies recorded during this server session.</p>
                )}
              </section>
            </>
          )}
        </div>
      )}
    </div>
  );
}
