import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Cloud,
  CreditCard,
  Crown,
  FolderOpen,
  History,
  LogOut,
  Mail,
  MailCheck,
  MessageCircle,
  RefreshCw,
  Shield,
  Sparkles,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { useFirebaseAuth } from '../../firebase/FirebaseContext';
import {
  DEFAULT_ADMIN_SUPPORT,
} from '../data';
import {
  buildWhatsappChatUrl,
  storageApi,
} from '../storage';
import {
  DEFAULT_SUBSCRIPTION_PLANS,
  deleteCloudProject,
  formatTierBadgeLabel,
  isSubscriptionExpired,
  loadCloudProjects,
  loadSubscriptionHistoryForUser,
  loadUserPayments,
  submitPaymentVerificationRequest,
  updateUserDisplayName,
  type CloudDesignProjectRecord,
  type PaymentProvider,
  type SubscriptionHistoryRecord,
  type SubscriptionPaymentRecord,
  type SubscriptionPlanRecord,
} from '../../firebase/cloudSync';
import type { GraphicDocument, StudioSectionId } from '../types';

interface AccountBillingViewProps {
  onOpenGraphicDoc: (doc: GraphicDocument) => void;
  onNavigate: (section: StudioSectionId) => void;
  onNotify: (msg: string, tone?: 'info' | 'error') => void;
}

const COMPARISON_ROWS: Array<{
  label: string;
  free: string | boolean;
  starter: string | boolean;
  professional: string | boolean;
  business: string | boolean;
}> = [
  { label: 'Monthly Price (30 Days)', free: 'LKR 0', starter: 'LKR 5,000', professional: 'LKR 10,000', business: 'LKR 20,000' },
  { label: 'Monthly Exports', free: '5 / month', starter: '50 / month', professional: '200 / month', business: 'Unlimited' },
  { label: 'Max Export Resolution', free: '720p HD', starter: '1080p Full HD', professional: '1080p / 2K', business: '4K UHD' },
  { label: 'Watermark-Free Exports', free: false, starter: true, professional: true, business: true },
  { label: 'Graphic Design & Poster Editor', free: 'Basic tools', starter: true, professional: 'Advanced', business: 'All Pro Tools' },
  { label: 'Templates & Asset Library', free: 'Limited', starter: 'Premium Templates', professional: 'Full Library', business: 'Full + Priority' },
  { label: 'Reference-to-Editable Design', free: false, starter: 'Standard', professional: 'Advanced', business: 'Advanced' },
  { label: 'Kinetic Typography & Motion Graphics', free: false, starter: 'Basic Motion', professional: true, business: true },
  { label: 'Professional Multi-Track Video Editor', free: false, starter: false, professional: true, business: true },
  { label: 'Cloud Project Storage', free: '250 MB · 5 proj', starter: '2 GB · 50 proj', professional: '10 GB · 250 proj', business: '50 GB · 1,000 proj' },
  { label: 'Commercial-Use License', free: false, starter: false, professional: true, business: true },
  { label: 'Priority Support (Email & WhatsApp)', free: false, starter: false, professional: false, business: true },
];

export function AccountBillingView({
  onOpenGraphicDoc,
  onNavigate,
  onNotify,
}: AccountBillingViewProps) {
  const {
    user,
    profile,
    effectiveRole,
    effectivePlanTier,
    entitlements,
    subscriptionPlans,
    authReady,
    isSigningIn,
    authError,
    signInWithGoogle,
    signUpWithEmail,
    signInWithEmail,
    resendVerificationEmail,
    refreshProfile,
    refreshPlans,
    signOutUser,
    clearAuthError,
  } = useFirebaseAuth();

  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [displayNameDraft, setDisplayNameDraft] = useState('');

  const plans = subscriptionPlans.length > 0 ? subscriptionPlans : DEFAULT_SUBSCRIPTION_PLANS;
  const [selectedPlanId, setSelectedPlanId] = useState<string>('professional_monthly');
  const [paymentProvider, setPaymentProvider] = useState<PaymentProvider>('payhere_gateway');
  const [referenceCode, setReferenceCode] = useState('');
  const [isSubmittingPayment, setIsSubmittingPayment] = useState(false);
  const [pendingPayherePayload, setPendingPayherePayload] = useState<{
    checkoutUrl: string;
    orderId: string;
    fields: Record<string, string>;
  } | null>(null);

  const [gatewayStatus, setGatewayStatus] = useState({
    payhereConfigured: false,
    stripeConfigured: false,
    manualTransferSupported: true,
  });

  const [payments, setPayments] = useState<SubscriptionPaymentRecord[]>([]);
  const [subHistory, setSubHistory] = useState<SubscriptionHistoryRecord[]>([]);
  const [cloudProjects, setCloudProjects] = useState<CloudDesignProjectRecord[]>([]);
  const [isLoadingCloud, setIsLoadingCloud] = useState(false);

  const checkoutSectionRef = useRef<HTMLDivElement | null>(null);
  const monthlyExportUsage = storageApi.loadMonthlyExportCount().count;

  useEffect(() => {
    if (profile?.displayName) {
      setDisplayNameDraft(profile.displayName);
    }
  }, [profile?.displayName]);

  const loadBillingAndProjects = async () => {
    setIsLoadingCloud(true);
    try {
      const [, gwResp] = await Promise.all([
        refreshPlans(),
        fetch('/api/payments/status')
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
      ]);
      if (gwResp) {
        setGatewayStatus({
          payhereConfigured: Boolean(gwResp.payhereConfigured),
          stripeConfigured: Boolean(gwResp.stripeConfigured),
          manualTransferSupported: true,
        });
      }

      if (user && user.emailVerified) {
        const [userPays, userProjs, userHist] = await Promise.all([
          loadUserPayments(user).catch(() => []),
          loadCloudProjects(user).catch(() => []),
          loadSubscriptionHistoryForUser(user).catch(() => []),
        ]);
        setPayments(userPays);
        setCloudProjects(userProjs);
        setSubHistory(userHist);
      } else {
        setPayments([]);
        setCloudProjects([]);
        setSubHistory([]);
      }
    } finally {
      setIsLoadingCloud(false);
    }
  };

  useEffect(() => {
    if (!authReady) return;
    void loadBillingAndProjects();
  }, [authReady, user?.uid, user?.emailVerified]);

  const activeSelectedPlan: SubscriptionPlanRecord =
    plans.find((p) => p.id === selectedPlanId) ??
    plans.find((p) => p.tier === 'professional') ??
    plans[0];

  const expired = isSubscriptionExpired(profile);
  const suspended = profile?.subscriptionStatus === 'suspended';
  const cancelled = profile?.subscriptionStatus === 'cancelled';

  const daysRemaining = useMemo(() => {
    if (!profile?.subscriptionExpiresAtMs || effectiveRole === 'super_admin') return null;
    const diff = profile.subscriptionExpiresAtMs - Date.now();
    return Math.ceil(diff / (24 * 60 * 60 * 1000));
  }, [profile?.subscriptionExpiresAtMs, effectiveRole]);

  const showRenewalReminder =
    effectiveRole !== 'super_admin' &&
    (expired || (daysRemaining !== null && daysRemaining <= 5 && daysRemaining >= 0));

  const remainingExportsText =
    entitlements.monthlyExports < 0
      ? 'Unlimited'
      : `${Math.max(0, entitlements.monthlyExports - monthlyExportUsage)} of ${entitlements.monthlyExports} left`;

  const availableToolsSummary = useMemo(() => {
    const tools = ['Graphic Design Studio', 'Templates Library'];
    if (entitlements.allowReferencePro) tools.push('Reference-to-Editable');
    if (entitlements.allowMotionStudio) tools.push('Motion Graphics');
    if (entitlements.allowKineticType) tools.push('Kinetic Typography');
    if (entitlements.allowProVideoEditor) tools.push('Pro Video Editor');
    if (entitlements.maxResolution === '4k') tools.push('4K UHD Export');
    return tools;
  }, [entitlements]);

  const handleSelectPlanForCheckout = (plan: SubscriptionPlanRecord) => {
    setSelectedPlanId(plan.id);
    setPendingPayherePayload(null);
    if (plan.price === 0) {
      onNotify('Free Plan is active automatically whenever no paid plan is active.');
      return;
    }
    checkoutSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    clearAuthError();
    if (authMode === 'register') {
      const u = await signUpWithEmail(emailInput, passwordInput, nameInput);
      if (u) {
        onNotify('Account created! Verify your email address before activating paid plans or cloud sync.');
      }
    } else {
      const u = await signInWithEmail(emailInput, passwordInput);
      if (u) {
        onNotify(
          u.emailVerified
            ? `Signed in as ${u.email}.`
            : 'Signed in, please verify your email address to unlock cloud sync.'
        );
      }
    }
  };

  const handleSaveDisplayName = async () => {
    if (!user || !displayNameDraft.trim()) return;
    try {
      await updateUserDisplayName(user, displayNameDraft);
      await refreshProfile();
      onNotify('Profile name updated.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to update profile.', 'error');
    }
  };

  const handleSubmitSubscription = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !user.emailVerified) {
      onNotify('Sign in with a verified account before proceeding to checkout.', 'error');
      return;
    }
    if (activeSelectedPlan.price <= 0) {
      onNotify('Free Plan does not require checkout.');
      return;
    }

    setIsSubmittingPayment(true);
    setPendingPayherePayload(null);
    try {
      const checkResp = await fetch('/api/payments/create-checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: paymentProvider,
          planId: activeSelectedPlan.id,
          amount: activeSelectedPlan.price,
          currency: activeSelectedPlan.currency,
          userEmail: user.email,
          userName: profile?.displayName || user.displayName || 'Creator',
        }),
      });
      const checkData = (await checkResp.json()) as {
        error?: string;
        message?: string;
        orderId?: string;
        requiresGatewayRedirect?: boolean;
        checkoutUrl?: string;
        payhereFields?: Record<string, string>;
      };

      if (!checkResp.ok) {
        onNotify(
          checkData.error || 'Selected online gateway credentials are not configured on the server.',
          'error'
        );
        return;
      }

      if (checkData.requiresGatewayRedirect && checkData.checkoutUrl && checkData.payhereFields) {
        setPendingPayherePayload({
          checkoutUrl: checkData.checkoutUrl,
          orderId: checkData.orderId || referenceCode,
          fields: checkData.payhereFields,
        });
      }

      const finalRef = referenceCode.trim() || checkData.orderId || `ORD-${Date.now()}`;
      const created = await submitPaymentVerificationRequest(user, {
        plan: activeSelectedPlan,
        provider: paymentProvider,
        referenceCode: finalRef,
      });
      setPayments((prev) => [created, ...prev]);
      setReferenceCode('');
      onNotify(
        'Checkout recorded! Status is Pending Verification — membership activates once backend webhook or Super Admin verifies the payment.'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Checkout submission failed.', 'error');
    } finally {
      setIsSubmittingPayment(false);
    }
  };

  const handleCheckOrderVerification = async (orderId: string) => {
    try {
      const res = await fetch(`/api/payments/verify-order/${encodeURIComponent(orderId)}`);
      const data = (await res.json()) as { verified?: boolean; status?: string; message?: string; note?: string };
      if (data.verified) {
        onNotify(`Order ${orderId} verified on server! Refreshing profile...`);
        await refreshProfile();
        await loadBillingAndProjects();
      } else {
        onNotify(data.note || data.message || `Order ${orderId} status: ${data.status || 'pending_verification'}`);
      }
    } catch {
      onNotify('Unable to check order status right now.', 'error');
    }
  };

  const handleReopenCloudProject = (proj: CloudDesignProjectRecord) => {
    const state = proj.designState as unknown as GraphicDocument;
    if (proj.studioTool === 'graphic-design' && Array.isArray(state?.layers)) {
      onOpenGraphicDoc(state);
      return;
    }
    onNavigate('my-projects');
  };

  const handleDeleteCloudProj = async (projectId: string) => {
    if (!user) return;
    try {
      await deleteCloudProject(user, projectId);
      setCloudProjects((prev) => prev.filter((p) => p.id !== projectId));
      onNotify('Deleted cloud project.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Delete failed.', 'error');
    }
  };

  const supportWhatsappUrl = buildWhatsappChatUrl(
    DEFAULT_ADMIN_SUPPORT.whatsappNumber,
    `Hello TECHMAN PRO STUDIO Priority Support, I need assistance with my ${formatTierBadgeLabel(effectivePlanTier, effectiveRole)} subscription.`
  );

  return (
    <div className="space-y-8" data-testid="account-billing-view">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#3B82F6]">
            Subscriptions, Billing &amp; Cloud Membership
          </p>
          <h1 className="text-2xl font-bold text-white">Plans, Pricing &amp; Account</h1>
          <p className="text-xs text-white/60">
            Choose Free, Starter (LKR 5,000), Professional (LKR 10,000), or Business (LKR 20,000) · 30-day verified billing cycles.
          </p>
        </div>

        {user && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadBillingAndProjects()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/6 px-3 py-2 text-xs text-white hover:bg-white/12 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isLoadingCloud ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={() => void signOutUser()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-200 hover:bg-red-500/20 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        )}
      </div>

      {/* User Subscription Dashboard Summary */}
      <section
        data-testid="user-subscription-dashboard"
        className="techman-glass rounded-2xl p-5 sm:p-6 space-y-4 border border-white/10"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-white/8 pb-4">
          <div className="space-y-1">
            <p className="text-xs text-white/55">Active Membership</p>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-lg font-bold text-white" data-testid="active-plan-heading">
                {formatTierBadgeLabel(effectivePlanTier, effectiveRole)}
              </h2>
              <span
                className={`rounded-md px-2 py-0.5 text-[11px] font-bold uppercase ${
                  effectiveRole === 'super_admin'
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                    : suspended
                      ? 'bg-red-500/20 text-red-300 border border-red-500/40'
                      : effectivePlanTier !== 'free'
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                        : 'bg-white/10 text-white/75 border border-white/15'
                }`}
              >
                {effectiveRole === 'super_admin'
                  ? 'Owner Unlimited'
                  : suspended
                    ? 'Suspended'
                    : cancelled
                      ? 'Cancelled'
                      : expired
                        ? 'Expired (Free fallback)'
                        : profile?.subscriptionStatus === 'active'
                          ? 'Active'
                          : 'Free Tier'}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {effectiveRole !== 'super_admin' && effectivePlanTier !== 'business' && (
              <button
                type="button"
                onClick={() => {
                  const proOrBiz =
                    plans.find((p) => p.tier === (effectivePlanTier === 'professional' ? 'business' : 'professional')) ??
                    plans[2];
                  if (proOrBiz) handleSelectPlanForCheckout(proOrBiz);
                }}
                className="rounded-lg bg-[#3B82F6] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#2563EB] cursor-pointer"
              >
                {expired ? 'Renew Subscription' : 'Upgrade Plan'}
              </button>
            )}
            {(entitlements.prioritySupport || effectiveRole === 'super_admin') && (
              <a
                href={supportWhatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/12 px-3 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                Priority WhatsApp ({DEFAULT_ADMIN_SUPPORT.whatsappNumber})
              </a>
            )}
          </div>
        </div>

        {/* Alerts for Expired / Suspended / Expiring Soon */}
        {suspended && (
          <div className="rounded-xl border border-red-500/45 bg-red-950/35 p-3 text-xs text-red-200 flex items-start gap-2">
            <AlertTriangle className="h-4 w-4 text-red-400 shrink-0 mt-0.5" />
            <span>
              Your paid subscription is currently suspended by administration. Paid features have been restricted to Free limits. Contact {DEFAULT_ADMIN_SUPPORT.adminEmail}.
            </span>
          </div>
        )}
        {showRenewalReminder && (
          <div className="rounded-xl border border-amber-500/40 bg-amber-500/12 p-3 text-xs text-amber-100 flex items-start gap-2">
            <Clock className="h-4 w-4 text-amber-300 shrink-0 mt-0.5" />
            <span>
              {expired
                ? `Your subscription expired on ${new Date(profile!.subscriptionExpiresAtMs).toLocaleDateString()}. Paid tools are downgraded to Free until renewed.`
                : `Renewal reminder: your ${formatTierBadgeLabel(effectivePlanTier, effectiveRole)} renews in ${daysRemaining} day(s) on ${new Date(profile!.subscriptionExpiresAtMs).toLocaleDateString()}.`}
            </span>
          </div>
        )}

        {/* Usage Metrics & Dates */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 text-xs">
          <div className="rounded-xl border border-white/10 bg-[#101114] p-3">
            <p className="text-white/50">Monthly Exports Left</p>
            <p className="mt-1 font-mono text-sm font-bold text-white">{remainingExportsText}</p>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#101114] p-3">
            <p className="text-white/50">Max Export Quality</p>
            <p className="mt-1 font-mono text-sm font-bold text-[#A78BFA]">
              {entitlements.maxResolution.toUpperCase()} {entitlements.watermarkRequired ? '· Watermark' : '· Clean'}
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#101114] p-3">
            <p className="text-white/50">Cloud Storage Allowance</p>
            <p className="mt-1 font-mono text-sm font-bold text-white">
              {entitlements.cloudStorageMb >= 1000
                ? `${(entitlements.cloudStorageMb / 1000).toFixed(0)} GB`
                : `${entitlements.cloudStorageMb} MB`}{' '}
              ({entitlements.maxProjects} proj)
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#101114] p-3">
            <p className="text-white/50">Cycle Dates</p>
            <p className="mt-1 font-mono text-[11px] font-semibold text-white/85">
              {effectiveRole === 'super_admin'
                ? 'Lifetime Owner Access'
                : profile?.subscriptionExpiresAtMs
                  ? `${profile.subscriptionStartAtMs ? new Date(profile.subscriptionStartAtMs).toLocaleDateString() : 'Active'} → ${new Date(profile.subscriptionExpiresAtMs).toLocaleDateString()}`
                  : 'No paid cycle active'}
            </p>
          </div>
        </div>

        <div className="text-[11px] text-white/65">
          <span className="font-semibold text-white/85">Unlocked Studio Tools: </span>
          {availableToolsSummary.join(' · ')}
        </div>
      </section>

      {/* 4-Plan Pricing Cards */}
      <section className="space-y-4" data-testid="plans-pricing-grid">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-lg font-bold text-white">Choose Your Studio Plan</h2>
            <p className="text-xs text-white/55">
              All paid memberships unlock 30 days of verified access across Web and Desktop.
            </p>
          </div>
          <p className="text-[11px] font-mono text-white/55">
            Select Plan → Checkout → Payment → Backend Verification → Activate
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {plans.map((plan) => {
            const isCurrent =
              effectiveRole === 'super_admin'
                ? plan.tier === 'business'
                : effectivePlanTier === plan.tier;
            const isSelected = selectedPlanId === plan.id;

            return (
              <div
                key={plan.id}
                data-testid={`plan-card-${plan.tier}`}
                className={`relative flex flex-col justify-between rounded-2xl border p-5 transition-colors ${
                  plan.recommended
                    ? 'border-[#3B82F6] bg-gradient-to-b from-[#3B82F6]/12 via-[#17181C] to-[#0B0C12]'
                    : isSelected
                      ? 'border-[#7C3AED] bg-[#11121A]'
                      : 'border-white/10 bg-[#0B0C12]'
                }`}
              >
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-base font-bold text-white">{plan.name}</p>
                      <p className="text-[11px] text-white/50">
                        {plan.price === 0 ? 'Forever Free' : `${plan.durationDays} Days Access Cycle`}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      {plan.recommended && (
                        <span className="inline-flex items-center gap-1 rounded bg-[#3B82F6] px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                          <Sparkles className="h-3 w-3" />
                          Recommended
                        </span>
                      )}
                      {isCurrent && (
                        <span className="rounded bg-emerald-500/20 border border-emerald-500/40 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-300">
                          Current Plan
                        </span>
                      )}
                    </div>
                  </div>

                  <div>
                    <p className="font-mono text-2xl font-extrabold text-white">
                      {plan.currency} {plan.price.toLocaleString()}
                      {plan.price > 0 && (
                        <span className="text-xs font-normal text-white/50"> / Month</span>
                      )}
                    </p>
                  </div>

                  <ul className="space-y-2 text-xs text-white/75">
                    {plan.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2">
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0 mt-0.5" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="pt-5">
                  <button
                    type="button"
                    data-testid={`choose-plan-${plan.tier}`}
                    onClick={() => handleSelectPlanForCheckout(plan)}
                    className={`w-full rounded-xl py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                      isCurrent && !expired
                        ? 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                        : plan.recommended
                          ? 'bg-[#3B82F6] text-white hover:bg-[#2563EB]'
                          : 'border border-white/15 bg-white/8 text-white hover:bg-white/15'
                    }`}
                  >
                    {isCurrent
                      ? expired
                        ? 'Renew Subscription'
                        : effectiveRole === 'super_admin'
                          ? 'Owner Unlimited Active'
                          : 'Renew / Extend'
                      : plan.price === 0
                        ? 'Free Baseline'
                        : effectivePlanTier === 'free'
                          ? 'Choose Plan'
                          : 'Upgrade Plan'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Plan Comparison Matrix */}
      <section className="techman-surface rounded-2xl p-5 space-y-3" data-testid="plan-comparison-table">
        <h2 className="text-sm font-bold text-white">Feature &amp; Usage Limit Comparison</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-white/10 text-white/55">
                <th className="py-2.5 pr-4">Capability</th>
                <th className="py-2.5 px-3">Free</th>
                <th className="py-2.5 px-3">Starter</th>
                <th className="py-2.5 px-3 text-[#3B82F6]">Professional</th>
                <th className="py-2.5 px-3">Business</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/8">
              {COMPARISON_ROWS.map((row) => (
                <tr key={row.label}>
                  <td className="py-2.5 pr-4 font-medium text-white/85">{row.label}</td>
                  {(['free', 'starter', 'professional', 'business'] as const).map((col) => {
                    const val = row[col];
                    return (
                      <td key={col} className="py-2.5 px-3 font-mono text-[11px] text-white/75">
                        {typeof val === 'boolean' ? (
                          val ? (
                            <Check className="h-4 w-4 text-emerald-400" aria-label="Included" />
                          ) : (
                            <X className="h-4 w-4 text-white/25" aria-label="Not included" />
                          )
                        ) : (
                          val
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Account Auth + Payment Checkout Split */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12" ref={checkoutSectionRef}>
        {/* Left: Auth / Profile */}
        <section className="lg:col-span-5 techman-surface rounded-2xl p-5 space-y-4">
          {!user ? (
            <>
              <div className="flex items-center justify-between border-b border-white/8 pb-3">
                <h2 className="text-sm font-bold text-white flex items-center gap-2">
                  <UserCheck className="h-4 w-4 text-[#3B82F6]" />
                  Sign In or Create Account
                </h2>
                <div className="inline-flex rounded-lg border border-white/10 bg-[#17181C] p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setAuthMode('login')}
                    className={`rounded-md px-2.5 py-1 cursor-pointer ${
                      authMode === 'login' ? 'bg-[#3B82F6] text-white font-semibold' : 'text-white/60'
                    }`}
                  >
                    Login
                  </button>
                  <button
                    type="button"
                    onClick={() => setAuthMode('register')}
                    className={`rounded-md px-2.5 py-1 cursor-pointer ${
                      authMode === 'register' ? 'bg-[#3B82F6] text-white font-semibold' : 'text-white/60'
                    }`}
                  >
                    Register
                  </button>
                </div>
              </div>

              <button
                type="button"
                disabled={isSigningIn}
                onClick={() => void signInWithGoogle()}
                data-testid="google-signin-btn"
                className="w-full rounded-xl bg-white px-4 py-2.5 text-xs font-bold text-slate-900 hover:bg-slate-200 disabled:opacity-60 cursor-pointer"
              >
                {isSigningIn ? 'Signing in...' : 'Continue with Google (Instant)'}
              </button>

              <div className="relative flex py-1 items-center">
                <div className="flex-grow border-t border-white/10" />
                <span className="flex-shrink mx-3 text-[10px] uppercase text-white/40">or Email</span>
                <div className="flex-grow border-t border-white/10" />
              </div>

              <form onSubmit={handleEmailAuth} className="space-y-3">
                {authMode === 'register' && (
                  <div>
                    <label className="block text-[11px] text-white/60 mb-1">Full Name</label>
                    <input
                      type="text"
                      required
                      value={nameInput}
                      onChange={(e) => setNameInput(e.target.value)}
                      placeholder="Your Name"
                      className="w-full rounded-lg border border-white/12 bg-[#101114] px-3 py-2 text-xs text-white"
                    />
                  </div>
                )}
                <div>
                  <label className="block text-[11px] text-white/60 mb-1">Email Address</label>
                  <input
                    type="email"
                    required
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-lg border border-white/12 bg-[#101114] px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-white/60 mb-1">Password</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="w-full rounded-lg border border-white/12 bg-[#101114] px-3 py-2 text-xs text-white"
                  />
                </div>
                <button
                  type="submit"
                  disabled={isSigningIn}
                  className="w-full rounded-xl bg-[#3B82F6] py-2.5 text-xs font-semibold text-white hover:bg-[#2563EB] disabled:opacity-60 cursor-pointer"
                >
                  {authMode === 'register' ? 'Create Account' : 'Sign In with Email'}
                </button>
              </form>

              {authError && (
                <div className="rounded-xl border border-red-500/40 bg-red-950/35 p-3 text-xs text-red-200">
                  {authError}
                </div>
              )}
            </>
          ) : (
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-3 border-b border-white/8 pb-3">
                <div className="min-w-0">
                  <p className="text-xs text-white/55">Signed In Account</p>
                  <p className="truncate text-base font-bold text-white">
                    {profile?.displayName || user.displayName || user.email}
                  </p>
                  <p className="truncate text-xs text-white/60">{user.email}</p>
                </div>
                <span
                  data-testid="account-role-badge"
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold uppercase shrink-0 ${
                    effectiveRole === 'super_admin'
                      ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                      : effectiveRole === 'premium'
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                        : 'bg-white/10 text-white/80 border border-white/15'
                  }`}
                >
                  {effectiveRole === 'super_admin' ? (
                    <Shield className="h-3 w-3" />
                  ) : effectiveRole === 'premium' ? (
                    <Crown className="h-3 w-3" />
                  ) : null}
                  {effectiveRole === 'super_admin' ? 'owner admin' : effectivePlanTier}
                </span>
              </div>

              {!user.emailVerified && (
                <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 space-y-2 text-xs text-amber-100">
                  <p className="font-semibold flex items-center gap-1.5">
                    <MailCheck className="h-4 w-4 text-amber-300" />
                    Email Verification Required
                  </p>
                  <p>Verify your email link to enable Cloud Sync &amp; Subscription activation.</p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void resendVerificationEmail().then((ok) => ok && onNotify('Verification email sent.'))}
                      className="rounded-lg bg-amber-500/25 px-3 py-1.5 text-[11px] font-semibold text-white cursor-pointer"
                    >
                      Resend Email
                    </button>
                    <button
                      type="button"
                      onClick={() => void refreshProfile()}
                      className="rounded-lg border border-white/20 px-3 py-1.5 text-[11px] text-white cursor-pointer"
                    >
                      I Verified — Refresh
                    </button>
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <label className="block text-[11px] text-white/60">Profile Display Name</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={displayNameDraft}
                    onChange={(e) => setDisplayNameDraft(e.target.value)}
                    className="flex-1 rounded-lg border border-white/12 bg-[#101114] px-3 py-2 text-xs text-white"
                  />
                  <button
                    type="button"
                    onClick={() => void handleSaveDisplayName()}
                    className="rounded-lg bg-white/10 px-3 py-2 text-xs font-semibold text-white hover:bg-white/20 cursor-pointer"
                  >
                    Save
                  </button>
                </div>
              </div>

              {effectiveRole === 'super_admin' && (
                <button
                  type="button"
                  onClick={() => onNavigate('admin-panel')}
                  className="w-full rounded-xl bg-[#7C3AED] py-2.5 text-xs font-semibold text-white hover:bg-[#6D28D9] cursor-pointer"
                >
                  Open Super Admin Subscription Dashboard
                </button>
              )}

              <div className="rounded-xl border border-white/10 bg-[#101114] p-3.5 text-xs space-y-1.5">
                <p className="font-semibold text-white/85">Billing &amp; Priority Support</p>
                <div className="flex flex-wrap gap-3 text-[11px]">
                  <a
                    href={`mailto:${DEFAULT_ADMIN_SUPPORT.adminEmail}`}
                    className="inline-flex items-center gap-1 text-white/75 hover:text-white underline"
                  >
                    <Mail className="h-3 w-3 text-[#3B82F6]" />
                    {DEFAULT_ADMIN_SUPPORT.adminEmail}
                  </a>
                  <a
                    href={supportWhatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-emerald-300 hover:text-emerald-200 underline"
                  >
                    <MessageCircle className="h-3 w-3" />
                    WhatsApp {DEFAULT_ADMIN_SUPPORT.whatsappNumber}
                  </a>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Right: Checkout & Backend Verification */}
        <section className="lg:col-span-7 techman-glass rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/8 pb-3">
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <CreditCard className="h-4 w-4 text-[#A78BFA]" />
              Checkout &amp; Payment Verification
            </h2>
            <span className="font-mono text-sm font-bold text-emerald-300">
              {activeSelectedPlan.name} · {activeSelectedPlan.currency}{' '}
              {activeSelectedPlan.price.toLocaleString()}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
            <div className="rounded-xl border border-white/10 bg-[#101114] p-3">
              <p className="text-white/50">Selected Plan</p>
              <p className="mt-0.5 font-semibold text-white">{activeSelectedPlan.name}</p>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#101114] p-3">
              <p className="text-white/50">Billing Cycle</p>
              <p className="mt-0.5 font-mono font-semibold text-white">
                {activeSelectedPlan.durationDays} Days
              </p>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#101114] p-3">
              <p className="text-white/50">Total Due</p>
              <p className="mt-0.5 font-mono font-bold text-[#3B82F6]">
                {activeSelectedPlan.currency} {activeSelectedPlan.price.toLocaleString()}
              </p>
            </div>
          </div>

          {/* Gateway Readiness Status */}
          <div className="rounded-xl border border-white/10 bg-[#101114] p-3.5 text-xs space-y-1.5">
            <p className="font-semibold text-white/85">Server Payment Verification Readiness</p>
            <div className="flex flex-wrap gap-4 text-[11px] text-white/60">
              <span>
                PayHere / Visa / Mastercard:{' '}
                <strong className={gatewayStatus.payhereConfigured ? 'text-emerald-400' : 'text-amber-300'}>
                  {gatewayStatus.payhereConfigured ? 'Signed Checkout Ready' : 'Server Keys Needed'}
                </strong>
              </span>
              <span>
                Stripe Cards:{' '}
                <strong className={gatewayStatus.stripeConfigured ? 'text-emerald-400' : 'text-amber-300'}>
                  {gatewayStatus.stripeConfigured ? 'Configured' : 'Server Keys Needed'}
                </strong>
              </span>
              <span>
                Bank Transfer + Manual Admin Verification:{' '}
                <strong className="text-emerald-400">Active</strong>
              </span>
            </div>
          </div>

          <form onSubmit={handleSubmitSubscription} className="space-y-3" data-testid="checkout-form">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-[11px] text-white/60 mb-1">Select Plan</label>
                <select
                  value={selectedPlanId}
                  onChange={(e) => {
                    setSelectedPlanId(e.target.value);
                    setPendingPayherePayload(null);
                  }}
                  className="w-full rounded-lg border border-white/12 bg-[#101114] px-3 py-2 text-xs text-white"
                >
                  {plans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} — {p.currency} {p.price.toLocaleString()}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-white/60 mb-1">Payment Method</label>
                <select
                  value={paymentProvider}
                  data-testid="payment-method-select"
                  onChange={(e) => {
                    setPaymentProvider(e.target.value as PaymentProvider);
                    setPendingPayherePayload(null);
                  }}
                  className="w-full rounded-lg border border-white/12 bg-[#101114] px-3 py-2 text-xs text-white"
                >
                  <option value="payhere_gateway">
                    PayHere LKR Gateway {gatewayStatus.payhereConfigured ? '(Ready)' : '(Server Keys Needed)'}
                  </option>
                  <option value="visa_card">
                    Visa Card Checkout {gatewayStatus.payhereConfigured || gatewayStatus.stripeConfigured ? '' : '(Server Keys Needed)'}
                  </option>
                  <option value="mastercard">
                    Mastercard Checkout {gatewayStatus.payhereConfigured || gatewayStatus.stripeConfigured ? '' : '(Server Keys Needed)'}
                  </option>
                  <option value="bank_transfer_manual">
                    Bank Transfer / Manual Admin Verification (WhatsApp Slip)
                  </option>
                  <option value="stripe_gateway">
                    Stripe Gateway {gatewayStatus.stripeConfigured ? '(Ready)' : '(Server Keys Needed)'}
                  </option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[11px] text-white/60 mb-1">
                Transaction / Bank Reference Code (required for manual &amp; receipt audit)
              </label>
              <input
                type="text"
                required
                minLength={3}
                value={referenceCode}
                onChange={(e) => setReferenceCode(e.target.value)}
                placeholder="e.g. BOC-2026-99412 or PayHere Order Reference"
                className="w-full rounded-lg border border-white/12 bg-[#101114] px-3 py-2 text-xs font-mono text-white"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                disabled={
                  isSubmittingPayment ||
                  !user ||
                  !user.emailVerified ||
                  activeSelectedPlan.price <= 0
                }
                data-testid="submit-checkout-btn"
                className="rounded-xl bg-[#3B82F6] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#2563EB] disabled:opacity-50 cursor-pointer"
              >
                {isSubmittingPayment
                  ? 'Validating on server...'
                  : activeSelectedPlan.price <= 0
                    ? 'Free Plan Requires No Payment'
                    : `Proceed to Checkout · ${activeSelectedPlan.currency} ${activeSelectedPlan.price.toLocaleString()}`}
              </button>
              <span className="text-[11px] text-white/50">
                Paid features unlock strictly after backend webhook or Super Admin confirmation.
              </span>
            </div>
          </form>

          {pendingPayherePayload && (
            <form
              method="post"
              action={pendingPayherePayload.checkoutUrl}
              className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 space-y-2 text-xs"
            >
              <p className="font-semibold text-emerald-200">
                Signed PayHere Checkout Form Ready (Order {pendingPayherePayload.orderId})
              </p>
              {Object.entries(pendingPayherePayload.fields).map(([k, v]) => (
                <input key={k} type="hidden" name={k} value={v} />
              ))}
              <div className="flex flex-wrap gap-2">
                <button
                  type="submit"
                  className="rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400 cursor-pointer"
                >
                  Open Secure PayHere Checkout
                </button>
                <button
                  type="button"
                  onClick={() => void handleCheckOrderVerification(pendingPayherePayload.orderId)}
                  className="rounded-lg border border-white/20 bg-white/8 px-3 py-2 text-xs text-white hover:bg-white/15 cursor-pointer"
                >
                  Verify Payment Status
                </button>
              </div>
            </form>
          )}
        </section>
      </div>

      {/* Cloud Projects + Payment & Renewal History */}
      {user && user.emailVerified && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <section className="techman-surface rounded-2xl p-5 space-y-3">
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <Cloud className="h-4 w-4 text-[#A78BFA]" />
              Cloud Saved Designs ({cloudProjects.length})
            </h2>
            {cloudProjects.length === 0 ? (
              <p className="text-xs text-white/50">
                No cloud-synced designs yet. Save a design inside Graphic Design Studio while signed in.
              </p>
            ) : (
              <div className="divide-y divide-white/8">
                {cloudProjects.map((proj) => (
                  <div key={proj.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-white">{proj.title}</p>
                      <p className="text-[11px] text-white/50 font-mono">
                        {proj.category} · {proj.canvasWidth}×{proj.canvasHeight} · {proj.layerCount} layers
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleReopenCloudProject(proj)}
                        className="inline-flex items-center gap-1 rounded border border-white/15 bg-white/6 px-2.5 py-1 text-[11px] text-white hover:bg-white/15 cursor-pointer"
                      >
                        <FolderOpen className="h-3 w-3" />
                        Open
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteCloudProj(proj.id)}
                        className="rounded p-1 text-white/50 hover:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="techman-glass rounded-2xl p-5 space-y-4">
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <History className="h-4 w-4 text-[#3B82F6]" />
              Payment &amp; Renewal History ({payments.length + subHistory.length})
            </h2>

            {payments.length === 0 && subHistory.length === 0 ? (
              <p className="text-xs text-white/50">No subscription payment or renewal entries yet.</p>
            ) : (
              <div className="divide-y divide-white/8">
                {payments.map((pay) => (
                  <div key={pay.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                    <div>
                      <p className="font-semibold text-white">
                        {pay.planName} · {pay.currency} {pay.amount.toLocaleString()}
                      </p>
                      <p className="text-[11px] text-white/55 font-mono">
                        {pay.provider.replace(/_/g, ' ')} · Ref: {pay.referenceCode} ·{' '}
                        {new Date(pay.createdAtMs).toLocaleDateString()}
                      </p>
                      {pay.adminNote && <p className="text-[11px] text-white/60 mt-0.5">{pay.adminNote}</p>}
                    </div>
                    <span
                      className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                        pay.status === 'verified'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : pay.status === 'rejected'
                            ? 'bg-red-500/20 text-red-300'
                            : 'bg-amber-500/20 text-amber-300'
                      }`}
                    >
                      {pay.status.replace('_', ' ')}
                    </span>
                  </div>
                ))}
                {subHistory.map((h) => (
                  <div key={h.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                    <div>
                      <p className="font-semibold text-white capitalize">
                        {h.action} · {h.planName}
                      </p>
                      <p className="text-[11px] text-white/55">
                        {h.note} · {new Date(h.createdAtMs).toLocaleDateString()}
                      </p>
                    </div>
                    <span className="font-mono text-[10px] uppercase text-[#A78BFA]">
                      {h.expiresAtMs ? `Until ${new Date(h.expiresAtMs).toLocaleDateString()}` : h.action}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
