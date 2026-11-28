import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowRight, Globe, RefreshCw, ShieldCheck } from 'lucide-react';
import { PlatformTabBar } from '../components/PlatformTabBar.tsx';
import { PlatformWorkspaceTab } from '../components/PlatformWorkspaceTab.tsx';
import { api } from '../lib/api.ts';
import { getPlatformBySlug, PLATFORM_CATALOG } from '../shared/catalog.ts';
import type { PlatformConfigRecord } from '../shared/types.ts';

export function PlatformsPage() {
  const navigate = useNavigate();
  const { slug } = useParams<{ slug?: string }>();
  const activePlatformSlug = slug && getPlatformBySlug(slug) ? slug : 'all';

  const [configs, setConfigs] = useState<Record<string, PlatformConfigRecord>>({});
  const [loading, setLoading] = useState(true);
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

  const handleQuickPoll = async (targetSlug: string) => {
    setPollingSlug(targetSlug);
    setPollStatus(null);
    try {
      if (targetSlug === 'hacker-news') {
        const res = await api.pollHackerNews('alternative OR recommend OR workflow', 5, 'ask_hn');
        setPollStatus(
          `Pulled ${res.polledCount} live Ask HN threads from Hacker News. Open the Hacker News tab or Live Desk to engage.`
        );
      } else if (targetSlug === 'reddit') {
        const res = await api.pollReddit('SaaS', 'alternative OR recommendations OR workflow', 5);
        setPollStatus(
          `Pulled ${res.polledCount} threads from r/SaaS (${res.authMode}). Remaining rate limit: ${
            res.rateLimitRemaining ?? 'tracked'
          }.`
        );
      } else if (targetSlug === 'stack-exchange') {
        const res = await api.pollStackExchange('webmasters', 'indexing', 5);
        setPollStatus(`Pulled ${res.polledCount} live questions from ${res.siteLabel}.`);
      } else if (targetSlug === 'open-lms') {
        const res = await api.pollOpenLms('mslearn', 'automate', 5);
        setPollStatus(`Pulled ${res.polledCount} live courses from ${res.sourceLabel}.`);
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
            Step 1 of 4 · Community, Open LMS &amp; Search Listening Hub
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Platform Tabs &amp; Listening Workspaces
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            Operate each community and Open LMS channel inside its own dedicated tab—with live search, Gemini reply drafting, data schema toggles, and automation rules.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <Link
            to="/search-keywords"
            className="inline-flex items-center gap-2 rounded-md bg-blue-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
          >
            <Globe className="h-4 w-4" />
            Search Engine Keywords
          </Link>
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
          onRefreshGlobal={loadPlatforms}
        />
      ) : (
        <>
          {/* Search Engine Keyword Finder Quick-Launch Banner */}
          <section className="rounded-lg border border-slate-200 bg-white p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1 max-w-3xl">
              <p className="text-xs font-semibold text-blue-700">
                Dedicated Section · Google, Yahoo, Bing / DuckDuckGo &amp; YouTube
              </p>
              <h2 className="text-base font-semibold text-slate-900">
                Mine real search engine keywords &amp; buyer questions directly
              </h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                Compare live autocomplete demand across Google, Yahoo, Bing/DuckDuckGo, and YouTube in one view, then expand top phrases into SEO blogs, community posts, and short videos with Gemini.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Link
                to="/search-keywords"
                className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap"
              >
                Open Search Engine Keywords
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </section>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs font-semibold text-slate-700">
              Active Community &amp; Open LMS Channels ({PLATFORM_CATALOG.length})
            </p>
            <div className="text-xs text-slate-500 flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
              <span>Official public APIs &amp; open catalogs only · Rate limits tracked</span>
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

          {/* Unified Platform Cards Grid */}
          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-64 rounded-lg border border-slate-200 bg-white p-5 animate-pulse"
                />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {PLATFORM_CATALOG.map((platform) => {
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

                const canQuickPoll =
                  platform.slug === 'hacker-news' ||
                  platform.slug === 'reddit' ||
                  platform.slug === 'stack-exchange' ||
                  platform.slug === 'open-lms';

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
                          <span className="text-slate-500 shrink-0">Policy</span>
                          <span className="text-slate-800 text-right truncate">
                            {platform.windowSummary}
                          </span>
                        </div>
                        <div className="flex items-baseline justify-between gap-3">
                          <span className="text-slate-500 shrink-0">Objects</span>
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

                      {canQuickPoll && (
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
    </div>
  );
}
