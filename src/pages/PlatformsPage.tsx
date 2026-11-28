import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowRight,
  RefreshCw,
  ShieldCheck,
  Webhook,
} from 'lucide-react';
import { MetaWebhookDrawer } from '../components/MetaWebhookDrawer.tsx';
import { PlatformTabBar } from '../components/PlatformTabBar.tsx';
import { PlatformWorkspaceTab } from '../components/PlatformWorkspaceTab.tsx';
import { api } from '../lib/api.ts';
import { getPlatformBySlug, PLATFORM_CATALOG } from '../shared/catalog.ts';
import type { PlatformConfigRecord } from '../shared/types.ts';

export function PlatformsPage() {
  const navigate = useNavigate();
  const { slug } = useParams<{ slug?: string }>();
  const activePlatformSlug = slug && getPlatformBySlug(slug) ? slug : 'all';

  const [categoryTab, setCategoryTab] = useState<'inbound' | 'outbound'>('inbound');
  const [configs, setConfigs] = useState<Record<string, PlatformConfigRecord>>({});
  const [loading, setLoading] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [pollStatus, setPollStatus] = useState<string | null>(null);
  const [pollingSlug, setPollingSlug] = useState<string | null>(null);

  const loadPlatforms = async () => {
    try {
      const res = await api.getPlatforms();
      const map: Record<string, PlatformConfigRecord> = {};
      for (const p of res.platforms) {
        map[p.slug] = p;
      }
      setConfigs(map);
    } catch {
      // Keep catalog defaults if request fails transiently
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPlatforms();
  }, []);

  const visiblePlatforms = PLATFORM_CATALOG.filter((p) => p.tab === categoryTab);
  const inboundCount = PLATFORM_CATALOG.filter((p) => p.tab === 'inbound').length;
  const outboundCount = PLATFORM_CATALOG.filter((p) => p.tab === 'outbound').length;

  const handleQuickPoll = async (targetSlug: string) => {
    setPollingSlug(targetSlug);
    setPollStatus(null);
    try {
      if (targetSlug === 'hacker-news') {
        const res = await api.pollHackerNews('webhook OR self-hosted OR n8n OR social listening', 5);
        setPollStatus(
          `Pulled ${res.polledCount} live stories from Hacker News Algolia API. Open the Hacker News tab or Live Desk to engage.`
        );
      } else if (targetSlug === 'reddit') {
        const res = await api.pollReddit('SaaS', 'alternative OR recommendations OR webhook', 5);
        setPollStatus(
          `Pulled ${res.polledCount} threads from r/SaaS (${res.authMode}). Remaining rate limit: ${
            res.rateLimitRemaining ?? 'tracked'
          }.`
        );
      }
      await loadPlatforms();
    } catch (err) {
      setPollStatus(`Poll notice: ${(err as Error).message}`);
    } finally {
      setPollingSlug(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 pb-6">
        <div className="space-y-1.5 max-w-2xl">
          <p className="text-xs font-medium text-blue-700">
            Step 1 of 4 · Platform Directory, API &amp; Webhook Connector Hub
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Platform Tabs &amp; Connector Workspaces
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            Operate each platform inside its own dedicated tab—with isolated setup, data schema toggles, automation rules, and live lead engagement—or browse the directory overview.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="inline-flex items-center gap-2 rounded-md bg-slate-900 px-4 py-2.5 text-xs font-medium text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            <Webhook className="h-4 w-4" />
            Meta Webhook &amp; Credential Drawer
          </button>
        </div>
      </div>

      {/* Separate Platform Tabs Strip */}
      <PlatformTabBar
        activeSlug={activePlatformSlug}
        includeAllTab
        allLabel="Directory Overview"
        buildHref={(target) => (target === 'all' ? '/platforms' : `/platforms/${target}`)}
      />

      {activePlatformSlug !== 'all' ? (
        <PlatformWorkspaceTab
          slug={activePlatformSlug}
          config={configs[activePlatformSlug]}
          onOpenMetaDrawer={() => setDrawerOpen(true)}
          onRefreshGlobal={loadPlatforms}
        />
      ) : (
        <>
          {/* Today's Focus: Connect Meta Only Launch Strip */}
          <section className="rounded-lg border border-slate-200 bg-white p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1 max-w-3xl">
              <p className="text-xs font-semibold text-blue-700">
                Launch Plan · Connect Meta Only Today
              </p>
              <h2 className="text-base font-semibold text-slate-900">
                Go live with Instagram Graph API &amp; Facebook Pages first
              </h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                Open the Instagram or Facebook Pages tab to follow the interactive 6-step Dokploy HTTPS + Meta Developer Console go-live checklist. All other listening tabs remain optional and ready whenever you want to expand.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Link
                to="/platforms/instagram-graph"
                className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap"
              >
                Instagram Go-Live Guide
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Link
                to="/platforms/facebook-pages"
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
              >
                Facebook Pages Guide
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </section>

          {/* Inbound vs Outbound Directory Sub-Tabs */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div
              role="tablist"
              aria-label="Platform connection categories"
              className="inline-flex items-center gap-1 rounded-lg bg-slate-200/70 p-1 self-start"
            >
              <button
                type="button"
                role="tab"
                aria-selected={categoryTab === 'inbound'}
                onClick={() => setCategoryTab('inbound')}
                className={`rounded-md px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                  categoryTab === 'inbound'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Inbound Webhooks &amp; Lead Capture ({inboundCount})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={categoryTab === 'outbound'}
                onClick={() => setCategoryTab('outbound')}
                className={`rounded-md px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                  categoryTab === 'outbound'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Outbound Social Listening APIs ({outboundCount})
              </button>
            </div>

            <div className="text-xs text-slate-500 flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
              <span>Public posts &amp; authorized Meta Business assets only · Rate limits tracked</span>
            </div>
          </div>

          {pollStatus && (
            <div className="flex items-center justify-between gap-4 rounded-lg border border-blue-200 bg-blue-50/70 px-4 py-3 text-xs text-blue-900">
              <span>{pollStatus}</span>
              <button
                type="button"
                onClick={() => navigate('/workspace/live')}
                className="font-semibold text-blue-800 hover:underline whitespace-nowrap shrink-0"
              >
                Open Live Desk →
              </button>
            </div>
          )}

          {/* Platform Cards Grid */}
          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {Array.from({ length: 3 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-64 rounded-lg border border-slate-200 bg-white p-5 animate-pulse"
                />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {visiblePlatforms.map((platform) => {
                const cfg = configs[platform.slug];
                const remaining = cfg?.rateLimitRemaining ?? null;
                const max = cfg?.rateLimitMax ?? null;
                const pct =
                  remaining !== null && max && max > 0
                    ? Math.min(100, Math.round((remaining / max) * 100))
                    : 100;
                const isConnected = cfg ? cfg.isActive : false;
                const statusLabel =
                  platform.connectionMode === 'No Key Needed'
                    ? 'Ready (Open API)'
                    : isConnected
                    ? 'Active'
                    : 'Ready to Configure';

                return (
                  <article
                    key={platform.slug}
                    className="flex flex-col justify-between rounded-lg border border-slate-200 bg-white p-5 transition-colors hover:border-slate-300"
                  >
                    <div className="space-y-3.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-1.5 text-slate-500 min-w-0">
                          <span className="font-medium text-slate-700 whitespace-nowrap">
                            {platform.connectionMode}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={`font-medium whitespace-nowrap ${
                              isConnected || platform.connectionMode === 'No Key Needed'
                                ? 'text-emerald-700'
                                : 'text-amber-700'
                            }`}
                          >
                            {statusLabel}
                          </span>
                        </div>
                        {remaining !== null && max !== null && (
                          <span className="font-mono tabular-nums text-[11px] text-slate-500 whitespace-nowrap shrink-0">
                            {remaining.toLocaleString()}/{max.toLocaleString()}
                          </span>
                        )}
                      </div>

                      <div>
                        <h2 className="text-base font-semibold text-slate-900">
                          {platform.name}
                        </h2>
                        <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                          {platform.description}
                        </p>
                      </div>

                      <div className="border-t border-slate-100 pt-3 space-y-2 text-xs">
                        <div className="flex items-baseline justify-between gap-3">
                          <span className="text-slate-500 shrink-0">Auth</span>
                          <span className="text-slate-800 text-right truncate">
                            {platform.authType}
                          </span>
                        </div>
                        <div className="flex items-baseline justify-between gap-3">
                          <span className="text-slate-500 shrink-0">Window / Policy</span>
                          <span className="text-slate-800 text-right truncate">
                            {platform.windowSummary}
                          </span>
                        </div>
                        <div className="flex items-baseline justify-between gap-3">
                          <span className="text-slate-500 shrink-0">Events / Objects</span>
                          <span className="font-mono text-[11px] text-slate-700 text-right truncate">
                            {platform.supportedEvents.join(', ')}
                          </span>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              pct > 25 ? 'bg-slate-800' : 'bg-amber-600'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <p className="text-[11px] text-slate-500 truncate">
                          {platform.rateLimitNote}
                        </p>
                      </div>
                    </div>

                    <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between gap-2">
                      <Link
                        to={`/platforms/${platform.slug}`}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:text-blue-800 transition-colors whitespace-nowrap"
                      >
                        Open {platform.shortName} Tab
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>

                      <Link
                        to={`/platforms/${platform.slug}/data-schema`}
                        className="text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap"
                      >
                        Schema
                      </Link>

                      {(platform.slug === 'hacker-news' || platform.slug === 'reddit') && (
                        <button
                          type="button"
                          onClick={() => handleQuickPoll(platform.slug)}
                          disabled={pollingSlug === platform.slug}
                          className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 hover:text-slate-900 disabled:opacity-50 whitespace-nowrap"
                        >
                          <RefreshCw
                            className={`h-3 w-3 ${
                              pollingSlug === platform.slug ? 'animate-spin' : ''
                            }`}
                          />
                          {pollingSlug === platform.slug ? 'Polling...' : 'Poll Live'}
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      <MetaWebhookDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        onWebhookSimulated={() => {
          setPollStatus(
            'Verified Meta webhook event ingested and processed against active automation rules.'
          );
          loadPlatforms();
        }}
      />
    </div>
  );
}
