import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  Copy,
  Database,
  ExternalLink,
  GitBranch,
  Radio,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Webhook,
} from 'lucide-react';
import {
  api,
  formatRelativeTime,
  formatWindowCountdown,
  isSafeHttpUrl,
} from '../lib/api.ts';
import { getPlatformBySlug, PLAYBOOK_TEMPLATES } from '../shared/catalog.ts';
import { PlatformGuidePanel } from './PlatformGuidePanel.tsx';
import type {
  AutomationRuleRecord,
  CapturedItemRecord,
  PlatformConfigRecord,
} from '../shared/types.ts';

interface PlatformWorkspaceTabProps {
  slug: string;
  config?: PlatformConfigRecord;
  onOpenMetaDrawer: () => void;
  onRefreshGlobal: () => Promise<void>;
}

type SubTab = 'guide' | 'overview' | 'schema' | 'rules' | 'inbox';

export function PlatformWorkspaceTab({
  slug,
  config,
  onOpenMetaDrawer,
  onRefreshGlobal,
}: PlatformWorkspaceTabProps) {
  const platform = getPlatformBySlug(slug);
  const [subTab, setSubTab] = useState<SubTab>('guide');
  const [rules, setRules] = useState<AutomationRuleRecord[]>([]);
  const [items, setItems] = useState<CapturedItemRecord[]>([]);
  const [selectedFields, setSelectedFields] = useState<string[]>([]);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);

  // Live poll inputs for HN & Reddit
  const [hnQuery, setHnQuery] = useState('webhook OR self-hosted OR n8n OR social listening');
  const [redditSub, setRedditSub] = useState('SaaS');
  const [redditQuery, setRedditQuery] = useState('alternative OR recommendations OR webhook');

  // Inline quick reply state
  const [replyDraft, setReplyDraft] = useState('');
  const [privateDmDraft, setPrivateDmDraft] = useState('');

  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: 'info' | 'success' | 'error'; text: string } | null>(
    null
  );
  const [copiedJson, setCopiedJson] = useState(false);

  const loadPlatformWorkspace = async () => {
    try {
      const [rulesRes, itemsRes] = await Promise.all([api.getRules(slug), api.getItems()]);
      setRules(rulesRes.rules);
      const platformItems = itemsRes.items
        .filter((i) => i.platformSlug === slug)
        .sort((a, b) => b.intentScore - a.intentScore);
      setItems(platformItems);
      if (platformItems.length > 0) {
        setSelectedItemId((prev) =>
          prev && platformItems.some((i) => i.id === prev) ? prev : platformItems[0].id
        );
      } else {
        setSelectedItemId(null);
      }
    } catch {
      // Ignore transient load errors
    }
  };

  useEffect(() => {
    if (!platform) return;
    const defaults = platform.schemaGroups.flatMap((g) =>
      g.fields.filter((f) => f.defaultEnabled).map((f) => f.key)
    );
    setSelectedFields(
      config?.selectedFields && config.selectedFields.length > 0 ? config.selectedFields : defaults
    );
    setNotice(null);
    loadPlatformWorkspace();
  }, [slug]);

  useEffect(() => {
    if (config?.selectedFields && config.selectedFields.length > 0) {
      setSelectedFields(config.selectedFields);
    }
  }, [config?.selectedFields]);

  const selectedItem = useMemo(
    () => items.find((i) => i.id === selectedItemId) ?? items[0] ?? null,
    [items, selectedItemId]
  );

  useEffect(() => {
    if (!selectedItem) {
      setReplyDraft('');
      setPrivateDmDraft('');
      return;
    }
    const pub = selectedItem.suggestedReplies.find((r) => r.style === 'Public Comment Reply');
    const dm = selectedItem.suggestedReplies.find(
      (r) => r.style === 'Private DM Reply' || r.style === 'Direct DM Reply'
    );
    const peer = selectedItem.suggestedReplies[0];
    setReplyDraft(
      selectedItem.eventType === 'FORUM_POST'
        ? peer?.text ?? ''
        : pub?.text ?? `Sent details to your DMs, @${selectedItem.authorUsername}!`
    );
    setPrivateDmDraft(
      dm?.text ??
        `Hi @${selectedItem.authorUsername}, thanks for reaching out! Happy to share the walkthrough.`
    );
  }, [selectedItem?.id]);

  if (!platform) return null;

  const isMeta = slug === 'instagram-graph' || slug === 'facebook-pages';
  const remaining = config?.rateLimitRemaining ?? null;
  const max = config?.rateLimitMax ?? null;
  const pct =
    remaining !== null && max && max > 0 ? Math.min(100, Math.round((remaining / max) * 100)) : 100;

  const matchingPlaybooks = PLAYBOOK_TEMPLATES.filter((pb) =>
    pb.recommendedPlatforms.includes(slug)
  );

  const handleToggleField = async (key: string, required?: boolean) => {
    if (required) return;
    const next = selectedFields.includes(key)
      ? selectedFields.filter((k) => k !== key)
      : [...selectedFields, key];
    setSelectedFields(next);
    try {
      await api.updatePlatformFields(slug, next);
      await onRefreshGlobal();
      setNotice({ tone: 'success', text: `Saved ${next.length} active schema fields for ${platform.shortName}.` });
    } catch (err) {
      setNotice({ tone: 'error', text: (err as Error).message });
    }
  };

  const handlePollPlatform = async () => {
    setBusy('poll');
    setNotice(null);
    try {
      if (slug === 'hacker-news') {
        const res = await api.pollHackerNews(hnQuery, 5);
        await loadPlatformWorkspace();
        await onRefreshGlobal();
        setSubTab('inbox');
        setNotice({
          tone: 'success',
          text: `Pulled ${res.polledCount} live stories from Hacker News Algolia API.`,
        });
      } else if (slug === 'reddit') {
        const res = await api.pollReddit(redditSub, redditQuery, 5);
        await loadPlatformWorkspace();
        await onRefreshGlobal();
        setSubTab('inbox');
        setNotice({
          tone: 'success',
          text: `Pulled ${res.polledCount} threads from r/${redditSub} (${res.authMode}).`,
        });
      }
    } catch (err) {
      setNotice({ tone: 'error', text: (err as Error).message });
    } finally {
      setBusy(null);
    }
  };

  const handleSimulateMeta = async (scenario: 'ig_comment' | 'fb_comment' | 'ig_dm' | 'fb_dm') => {
    setBusy('sim_meta');
    setNotice(null);
    try {
      const res = await api.testMetaSignature({
        scenario,
        tamperSignature: false,
        ingestEvent: true,
      });
      await loadPlatformWorkspace();
      await onRefreshGlobal();
      setSubTab('inbox');
      setNotice({
        tone: 'success',
        text: `Verified signed webhook (${scenario}) · Ran ${res.autoActions?.length ?? 0} compliant automation action(s).`,
      });
    } catch (err) {
      setNotice({ tone: 'error', text: (err as Error).message });
    } finally {
      setBusy(null);
    }
  };

  const handleActivatePlaybook = async (pbId: string) => {
    const pb = PLAYBOOK_TEMPLATES.find((p) => p.id === pbId);
    if (!pb) return;
    setBusy(`pb_${pbId}`);
    setNotice(null);
    try {
      await api.createRule({
        name: `${platform.shortName}: ${pb.title}`,
        platformSlug: slug,
        useCaseType: pb.useCaseType,
        triggerEvent: pb.triggerEvent,
        matchMode: pb.matchMode,
        targetScope: pb.targetScope,
        includeKeywords: pb.includeKeywords,
        excludeKeywords: pb.excludeKeywords,
        publicReplyTemplates: pb.publicReplyTemplates,
        privateDmTemplate: pb.privateDmTemplate,
        forwardToN8nWebhook: pb.forwardToN8nWebhook,
        n8nMinIntentScore: pb.n8nMinIntentScore,
        n8nWebhookUrl: null,
        isActive: true,
      });
      await loadPlatformWorkspace();
      setNotice({ tone: 'success', text: `Activated "${pb.title}" for ${platform.shortName}.` });
    } catch (err) {
      setNotice({ tone: 'error', text: (err as Error).message });
    } finally {
      setBusy(null);
    }
  };

  const handleAnalyzeSelected = async () => {
    if (!selectedItem) return;
    setBusy('analyze');
    try {
      const res = await api.analyzeLead(selectedItem.id);
      setItems((prev) => prev.map((i) => (i.id === res.item.id ? res.item : i)));
      setNotice({
        tone: 'success',
        text: `Gemini scored lead ${res.item.intentScore}/100 (${res.item.intentCategory}).`,
      });
    } catch (err) {
      setNotice({ tone: 'error', text: (err as Error).message });
    } finally {
      setBusy(null);
    }
  };

  const handleSendReply = async (
    actionType: 'PUBLIC_COMMENT_REPLY' | 'PRIVATE_DM_REPLY' | 'STANDARD_DM_REPLY' | 'COPIED',
    text: string
  ) => {
    if (!selectedItem || !text.trim()) return;
    setBusy(actionType);
    try {
      const res = await api.sendReply(selectedItem.id, actionType, text);
      setItems((prev) => prev.map((i) => (i.id === res.item.id ? res.item : i)));
      setNotice({ tone: 'success', text: `Sent ${actionType.replace(/_/g, ' ').toLowerCase()}.` });
    } catch (err) {
      setNotice({ tone: 'error', text: (err as Error).message });
    } finally {
      setBusy(null);
    }
  };

  const handleForwardN8n = async () => {
    if (!selectedItem) return;
    setBusy('n8n');
    try {
      const res = await api.forwardItemToN8n(selectedItem.id);
      setItems((prev) => prev.map((i) => (i.id === res.item.id ? res.item : i)));
      setNotice({ tone: 'success', text: `Forwarded lead to n8n (${res.targetHost}).` });
    } catch (err) {
      setNotice({ tone: 'error', text: (err as Error).message });
    } finally {
      setBusy(null);
    }
  };

  const sampleJson = JSON.stringify(platform.samplePayload, null, 2);

  return (
    <div className="space-y-6">
      {/* Platform Header Summary */}
      <div className="rounded-lg border border-slate-200 bg-white p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-semibold text-slate-800">{platform.connectionMode}</span>
              <span aria-hidden="true">·</span>
              <span className="text-emerald-700 font-medium">
                {config?.isActive || platform.connectionMode === 'No Key Needed'
                  ? 'Active'
                  : 'Ready to Configure'}
              </span>
              <span aria-hidden="true">·</span>
              <span>{platform.windowSummary}</span>
            </div>
            <h2 className="text-xl font-bold text-slate-900">{platform.name}</h2>
            <p className="text-sm text-slate-600 leading-relaxed">{platform.description}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {isMeta && (
              <>
                <button
                  type="button"
                  onClick={onOpenMetaDrawer}
                  className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap"
                >
                  <Webhook className="h-3.5 w-3.5" />
                  Webhook &amp; Token Drawer
                </button>
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() =>
                    handleSimulateMeta(slug === 'instagram-graph' ? 'ig_comment' : 'fb_comment')
                  }
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
                >
                  <Radio className="h-3.5 w-3.5" />
                  {busy === 'sim_meta' ? 'Testing...' : 'Test Signed Comment Event'}
                </button>
              </>
            )}

            {slug === 'hacker-news' && (
              <button
                type="button"
                disabled={busy !== null}
                onClick={handlePollPlatform}
                className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${busy === 'poll' ? 'animate-spin' : ''}`} />
                {busy === 'poll' ? 'Polling HN...' : 'Poll Hacker News Live'}
              </button>
            )}

            {slug === 'reddit' && (
              <button
                type="button"
                disabled={busy !== null}
                onClick={handlePollPlatform}
                className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${busy === 'poll' ? 'animate-spin' : ''}`} />
                {busy === 'poll' ? 'Polling Reddit...' : `Poll r/${redditSub} Live`}
              </button>
            )}

            <Link
              to={`/platforms/${slug}/data-schema`}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
            >
              Open Full 4-Step Wizard
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        {/* Dedicated Sub-Tabs for this Platform's Functionality */}
        <div className="border-t border-slate-200 pt-4 flex flex-wrap items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label={`${platform.shortName} functional tabs`}
            className="inline-flex items-center gap-1 rounded-md bg-slate-100 p-1 overflow-x-auto max-w-full"
          >
            {(
              [
                ['guide', 'Guide & Go Live'],
                ['overview', 'Setup & Compliance'],
                ['schema', `Data Schema (${selectedFields.length})`],
                ['rules', `Automation Rules (${rules.length})`],
                ['inbox', `Platform Leads (${items.length})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={subTab === key}
                onClick={() => setSubTab(key)}
                className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  subTab === key
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {remaining !== null && max !== null && (
            <div className="flex items-center gap-3 text-xs text-slate-600">
              <span className="font-mono tabular-nums">
                Quota: {remaining.toLocaleString()} / {max.toLocaleString()}
              </span>
              <div className="w-24 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                <div className="h-full bg-slate-800" style={{ width: `${pct}%` }} />
              </div>
            </div>
          )}
        </div>
      </div>

      {notice && (
        <div
          className={`flex items-center justify-between rounded-md border px-4 py-2.5 text-xs ${
            notice.tone === 'error'
              ? 'border-red-200 bg-red-50 text-red-900'
              : notice.tone === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-slate-200 bg-white text-slate-800'
          }`}
        >
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)} className="opacity-70 hover:opacity-100">
            Dismiss
          </button>
        </div>
      )}

      {/* SUB-TAB 0: Per-Platform Usage Guide & Dokploy Go-Live Checklist */}
      {subTab === 'guide' && (
        <PlatformGuidePanel
          slug={slug}
          platformShortName={platform.shortName}
          onOpenMetaDrawer={onOpenMetaDrawer}
          onJumpToSubTab={(nextTab) => setSubTab(nextTab)}
        />
      )}

      {/* SUB-TAB 1: Overview, Live Poller Controls & Compliance */}
      {subTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 rounded-lg border border-slate-200 bg-white p-6 space-y-5">
            <h3 className="text-sm font-semibold text-slate-900">
              Connector Configuration &amp; Live Query Controls
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="border-b border-slate-100 pb-2.5">
                <p className="text-slate-500">Authentication</p>
                <p className="mt-1 font-medium text-slate-900">{platform.authType}</p>
              </div>
              <div className="border-b border-slate-100 pb-2.5">
                <p className="text-slate-500">Rate-Limit Policy</p>
                <p className="mt-1 font-medium text-slate-900">{platform.rateLimitNote}</p>
              </div>
              <div className="border-b border-slate-100 pb-2.5">
                <p className="text-slate-500">Supported Events / Objects</p>
                <p className="mt-1 font-mono text-slate-800">
                  {platform.supportedEvents.join(', ')}
                </p>
              </div>
              <div className="border-b border-slate-100 pb-2.5">
                <p className="text-slate-500">Messaging / Capture Window</p>
                <p className="mt-1 font-medium text-slate-900">{platform.windowSummary}</p>
              </div>
            </div>

            {slug === 'hacker-news' && (
              <div className="pt-2 space-y-3">
                <label className="block text-xs font-medium text-slate-700">
                  Live Hacker News Algolia Search Query (Zero Auth Needed)
                </label>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    type="text"
                    value={hnQuery}
                    onChange={(e) => setHnQuery(e.target.value)}
                    className="flex-1 rounded-md border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900"
                  />
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={handlePollPlatform}
                    className="inline-flex items-center justify-center gap-1.5 rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${busy === 'poll' ? 'animate-spin' : ''}`} />
                    Fetch Live Stories
                  </button>
                </div>
              </div>
            )}

            {slug === 'reddit' && (
              <div className="pt-2 space-y-3">
                <p className="text-xs font-medium text-slate-700">
                  Live Reddit Subreddit Search (OAuth2 / Public JSON with Backoff)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="text"
                    value={redditSub}
                    onChange={(e) => setRedditSub(e.target.value)}
                    placeholder="Subreddit (e.g. SaaS)"
                    className="rounded-md border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900"
                  />
                  <input
                    type="text"
                    value={redditQuery}
                    onChange={(e) => setRedditQuery(e.target.value)}
                    placeholder="Search query"
                    className="sm:col-span-2 rounded-md border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900"
                  />
                </div>
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={handlePollPlatform}
                  className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${busy === 'poll' ? 'animate-spin' : ''}`} />
                  Poll r/{redditSub} Live
                </button>
              </div>
            )}

            {isMeta && (
              <div className="pt-2 flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() =>
                    handleSimulateMeta(slug === 'instagram-graph' ? 'ig_comment' : 'fb_comment')
                  }
                  className="rounded-md bg-blue-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap"
                >
                  Simulate Signed Comment Webhook
                </button>
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() =>
                    handleSimulateMeta(slug === 'instagram-graph' ? 'ig_dm' : 'fb_dm')
                  }
                  className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
                >
                  Simulate Signed DM Webhook
                </button>
              </div>
            )}

            <div className="pt-2 flex flex-wrap items-center gap-4 text-xs">
              <Link
                to={`/platforms/${slug}/data-schema`}
                className="inline-flex items-center gap-1.5 font-semibold text-blue-700 hover:text-blue-800"
              >
                <Database className="h-3.5 w-3.5" />
                Step 2: Data Schema Explorer →
              </Link>
              <Link
                to={`/platforms/${slug}/use-cases`}
                className="inline-flex items-center gap-1.5 font-semibold text-blue-700 hover:text-blue-800"
              >
                <GitBranch className="h-3.5 w-3.5" />
                Step 3: Full Rule Builder →
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5 rounded-lg border border-slate-200 bg-white p-6 space-y-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-700 shrink-0" />
              <h3 className="text-sm font-semibold text-slate-900">
                Platform Compliance &amp; Guardrails
              </h3>
            </div>
            <ul className="space-y-2.5 text-xs text-slate-700 leading-relaxed list-disc pl-5">
              {platform.complianceRules.map((rule, idx) => (
                <li key={idx}>{rule}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* SUB-TAB 2: Data Schema & Payload Preview */}
      {subTab === 'schema' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          <div className="xl:col-span-7 space-y-4">
            {platform.schemaGroups.map((group) => (
              <div
                key={group.id}
                className="rounded-lg border border-slate-200 bg-white overflow-hidden"
              >
                <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50/70 flex items-baseline justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900">{group.name}</span>
                  <span className="font-mono text-xs text-slate-500">{group.objectPath}</span>
                </div>
                <div className="divide-y divide-slate-100">
                  {group.fields.map((field) => (
                    <label
                      key={field.key}
                      className="flex items-start gap-3 px-5 py-3 text-xs cursor-pointer hover:bg-slate-50"
                    >
                      <input
                        type="checkbox"
                        checked={selectedFields.includes(field.key)}
                        disabled={field.required}
                        onChange={() => handleToggleField(field.key, field.required)}
                        className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-700"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-semibold text-slate-900">
                            {field.label}
                          </span>
                          <span className="font-mono text-[11px] text-blue-700">
                            {field.prismaColumn}
                          </span>
                        </div>
                        <p className="mt-0.5 text-slate-600">{field.description}</p>
                      </div>
                    </label>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div className="xl:col-span-5 rounded-lg border border-slate-200 bg-slate-950 overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800">
              <span className="text-xs font-semibold text-white">Sample Payload Preview</span>
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard.writeText(sampleJson);
                  setCopiedJson(true);
                  setTimeout(() => setCopiedJson(false), 1600);
                }}
                className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-slate-200 hover:bg-slate-800"
              >
                {copiedJson ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                {copiedJson ? 'Copied' : 'Copy'}
              </button>
            </div>
            <pre className="p-4 font-mono text-xs text-slate-200 overflow-x-auto max-h-[460px]">
              {sampleJson}
            </pre>
          </div>
        </div>
      )}

      {/* SUB-TAB 3: Automation Rules & 1-Click Playbooks for this Platform */}
      {subTab === 'rules' && (
        <div className="space-y-6">
          {matchingPlaybooks.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {matchingPlaybooks.map((pb) => (
                <div
                  key={pb.id}
                  className="rounded-lg border border-slate-200 bg-white p-5 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <h3 className="text-sm font-semibold text-slate-900">{pb.title}</h3>
                    <p className="text-xs text-slate-600 leading-relaxed">{pb.summary}</p>
                    <p className="text-[11px] font-mono text-slate-500">
                      Keywords: {pb.includeKeywords.join(', ')}
                    </p>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      disabled={busy !== null}
                      onClick={() => handleActivatePlaybook(pb.id)}
                      className="rounded-md bg-blue-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-50"
                    >
                      {busy === `pb_${pb.id}` ? 'Activating...' : '1-Click Activate for ' + platform.shortName}
                    </button>
                    <Link
                      to={`/platforms/${slug}/use-cases`}
                      className="text-xs font-medium text-slate-600 hover:text-slate-900"
                    >
                      Customize →
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                Active {platform.shortName} Rules ({rules.length})
              </h3>
              <Link
                to={`/platforms/${slug}/use-cases`}
                className="text-xs font-semibold text-blue-700 hover:text-blue-800"
              >
                + Build Custom Rule
              </Link>
            </div>
            {rules.length === 0 ? (
              <div className="p-6 text-xs text-slate-500">
                No rules configured specifically for {platform.shortName} yet. Use a 1-click playbook above or open the custom rule builder.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {rules.map((r) => (
                  <div
                    key={r.id}
                    className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-slate-900">{r.name}</p>
                      <p className="text-slate-500 font-mono mt-0.5">
                        {r.triggerEvent} · Keywords: {r.includeKeywords.join(', ') || 'All'}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={async () => {
                          await api.toggleRule(r.id, !r.isActive);
                          await loadPlatformWorkspace();
                        }}
                        className={`font-medium ${r.isActive ? 'text-emerald-700' : 'text-slate-400'}`}
                      >
                        {r.isActive ? 'Active' : 'Paused'}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await api.deleteRule(r.id);
                          await loadPlatformWorkspace();
                        }}
                        className="text-slate-400 hover:text-red-600"
                        aria-label={`Delete ${r.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB 4: Platform-Specific Live Leads & Reply Studio */}
      {subTab === 'inbox' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-5 rounded-lg border border-slate-200 bg-white overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-800">
              {platform.shortName} Captured Signals ({items.length})
            </div>
            {items.length === 0 ? (
              <div className="p-6 text-xs text-slate-500 space-y-2">
                <p>No captured items for {platform.shortName} yet.</p>
                <p>
                  {slug === 'hacker-news' || slug === 'reddit'
                    ? 'Click the live poll button above to pull real threads into this tab.'
                    : isMeta
                    ? 'Click "Test Signed Comment Event" above to ingest a signed webhook.'
                    : 'Configure an automation rule or forward leads from other channels.'}
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-200 max-h-[540px] overflow-y-auto">
                {items.map((item) => {
                  const win = formatWindowCountdown(item);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedItemId(item.id)}
                      className={`w-full text-left p-4 block transition-colors ${
                        selectedItem?.id === item.id ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-900">{item.authorUsername}</span>
                        <span className="font-mono tabular-nums font-semibold text-emerald-700">
                          {item.intentScore}/100
                        </span>
                      </div>
                      {item.title && (
                        <p className="mt-1 text-xs font-medium text-slate-800 truncate">
                          {item.title}
                        </p>
                      )}
                      <p className="mt-1 text-xs text-slate-600 line-clamp-2">{item.body}</p>
                      <p className="mt-2 font-mono text-[11px] text-slate-500">
                        {win.label} · {formatRelativeTime(item.publishedAt)}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="lg:col-span-7 rounded-lg border border-slate-200 bg-white p-6 space-y-4">
            {!selectedItem ? (
              <p className="text-xs text-slate-500">
                Select a captured item on the left to score with Gemini AI and reply.
              </p>
            ) : (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs text-slate-500">
                      {selectedItem.authorUsername} · {selectedItem.intentCategory}
                    </p>
                    <h3 className="text-base font-semibold text-slate-900 mt-0.5">
                      {selectedItem.title || platform.shortName}
                    </h3>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busy !== null}
                      onClick={handleAnalyzeSelected}
                      className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-blue-700" />
                      {busy === 'analyze' ? 'Scoring...' : 'Gemini Brief'}
                    </button>
                    {isSafeHttpUrl(selectedItem.permalink) && (
                      <a
                        href={selectedItem.permalink!}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline"
                      >
                        Open
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                  </div>
                </div>

                <div className="rounded-md bg-slate-50 border border-slate-200 p-3.5 text-xs text-slate-800 leading-relaxed">
                  {selectedItem.body}
                </div>

                <div className="space-y-1.5 text-xs text-slate-700">
                  <p className="font-semibold text-slate-900">AI Lead Summary</p>
                  <p>{selectedItem.aiSummary}</p>
                </div>

                {(selectedItem.eventType === 'IG_COMMENT' ||
                  selectedItem.eventType === 'FB_COMMENT') && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                    <div className="space-y-2">
                      <label className="block text-xs font-medium text-slate-700">
                        Public Comment Reply
                      </label>
                      <textarea
                        rows={3}
                        value={replyDraft}
                        onChange={(e) => setReplyDraft(e.target.value)}
                        className="w-full rounded-md border border-slate-300 p-2.5 text-xs"
                      />
                      <button
                        type="button"
                        disabled={busy !== null || !replyDraft.trim()}
                        onClick={() => handleSendReply('PUBLIC_COMMENT_REPLY', replyDraft)}
                        className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                      >
                        <Send className="h-3 w-3" />
                        Post Public Reply
                      </button>
                    </div>
                    <div className="space-y-2">
                      <label className="block text-xs font-medium text-slate-700">
                        1-Time Private DM (7-Day Window)
                      </label>
                      <textarea
                        rows={3}
                        value={privateDmDraft}
                        disabled={selectedItem.privateReplySent}
                        onChange={(e) => setPrivateDmDraft(e.target.value)}
                        className="w-full rounded-md border border-slate-300 p-2.5 text-xs disabled:bg-slate-50"
                      />
                      <button
                        type="button"
                        disabled={
                          busy !== null || !privateDmDraft.trim() || selectedItem.privateReplySent
                        }
                        onClick={() => handleSendReply('PRIVATE_DM_REPLY', privateDmDraft)}
                        className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-50"
                      >
                        <Send className="h-3 w-3" />
                        {selectedItem.privateReplySent ? 'Private DM Sent' : 'Send Private DM'}
                      </button>
                    </div>
                  </div>
                )}

                {(selectedItem.eventType === 'IG_DM' || selectedItem.eventType === 'FB_DM') && (
                  <div className="space-y-2 pt-2">
                    <label className="block text-xs font-medium text-slate-700">
                      Direct Message Reply (24h Window)
                    </label>
                    <textarea
                      rows={3}
                      value={privateDmDraft}
                      onChange={(e) => setPrivateDmDraft(e.target.value)}
                      className="w-full rounded-md border border-slate-300 p-2.5 text-xs"
                    />
                    <button
                      type="button"
                      disabled={busy !== null || !privateDmDraft.trim()}
                      onClick={() => handleSendReply('STANDARD_DM_REPLY', privateDmDraft)}
                      className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-50"
                    >
                      <Send className="h-3 w-3" />
                      Send DM Reply
                    </button>
                  </div>
                )}

                {selectedItem.eventType === 'FORUM_POST' && (
                  <div className="space-y-2 pt-2">
                    <label className="block text-xs font-medium text-slate-700">
                      Peer Reply Draft
                    </label>
                    <textarea
                      rows={3}
                      value={replyDraft}
                      onChange={(e) => setReplyDraft(e.target.value)}
                      className="w-full rounded-md border border-slate-300 p-2.5 text-xs"
                    />
                    <button
                      type="button"
                      disabled={busy !== null || !replyDraft.trim()}
                      onClick={async () => {
                        await navigator.clipboard.writeText(replyDraft);
                        await handleSendReply('COPIED', replyDraft);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-50"
                    >
                      <Copy className="h-3 w-3" />
                      Copy Reply
                    </button>
                  </div>
                )}

                <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={handleForwardN8n}
                    className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-800 disabled:opacity-50"
                  >
                    <Webhook className="h-3.5 w-3.5" />
                    Send to n8n / WhatsApp Intake
                  </button>
                  <Link
                    to="/workspace/live"
                    className="text-xs font-medium text-slate-600 hover:text-slate-900"
                  >
                    Open Full Unified Action Desk →
                  </Link>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
