import { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  Webhook,
  X,
} from 'lucide-react';
import {
  api,
  exportItemsToCsv,
  formatRelativeTime,
  formatWindowCountdown,
  isSafeHttpUrl,
} from '../lib/api.ts';
import { KeywordSeriesStudio } from '../components/KeywordSeriesStudio.tsx';
import { PlatformTabBar } from '../components/PlatformTabBar.tsx';
import { PLATFORM_CATALOG } from '../shared/catalog.ts';
import type {
  CapturedEventType,
  CapturedItemRecord,
  EngagementLogRecord,
} from '../shared/types.ts';

type ChannelFilter = 'all' | string;
type SortMode = 'intent' | 'newest' | 'window';

function eventLabel(eventType: CapturedEventType, platformSlug: string): string {
  if (eventType === 'IG_COMMENT') return 'IG Comment';
  if (eventType === 'IG_DM') return 'IG DM';
  if (eventType === 'FB_COMMENT') return 'FB Comment';
  if (eventType === 'FB_DM') return 'FB Page DM';
  if (platformSlug === 'hacker-news') return 'Hacker News';
  if (platformSlug === 'reddit') return 'Reddit Thread';
  return platformSlug;
}

function statusLabel(status: CapturedItemRecord['status']): {
  text: string;
  className: string;
} {
  switch (status) {
    case 'SENT_TO_N8N':
      return { text: 'Sent to n8n', className: 'text-blue-700' };
    case 'AUTO_REPLIED':
      return { text: 'Auto-Replied', className: 'text-emerald-700' };
    case 'MANUAL_REPLIED':
      return { text: 'Replied', className: 'text-emerald-700' };
    case 'ARCHIVED':
      return { text: 'Archived', className: 'text-slate-400' };
    default:
      return { text: 'New Lead', className: 'text-amber-700' };
  }
}

export function LiveWorkspacePage() {
  const [items, setItems] = useState<CapturedItemRecord[]>([]);
  const [logs, setLogs] = useState<EngagementLogRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [channelFilter, setChannelFilter] = useState<ChannelFilter>('all');
  const [sortMode, setSortMode] = useState<SortMode>('intent');
  const [searchQuery, setSearchQuery] = useState('');

  // Reply studio drafts
  const [publicReplyDraft, setPublicReplyDraft] = useState('');
  const [privateDmDraft, setPrivateDmDraft] = useState('');
  const [communityReplyDraft, setCommunityReplyDraft] = useState('');
  const [activeReplyStyle, setActiveReplyStyle] = useState<string>('Helpful Peer Answer');

  // Action states
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [toast, setToast] = useState<{ tone: 'info' | 'error' | 'success'; text: string } | null>(
    null
  );
  const [copiedId, setCopiedId] = useState(false);
  const [keywordStudioOpen, setKeywordStudioOpen] = useState(false);

  const loadWorkspace = async (preserveSelected = true) => {
    try {
      const res = await api.getItems();
      setItems(res.items);
      setLogs(res.logs);
      if (!preserveSelected || !selectedId) {
        if (res.items.length > 0) setSelectedId(res.items[0].id);
      }
    } catch (err) {
      setToast({ tone: 'error', text: (err as Error).message });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadWorkspace(false);
  }, []);

  const countsBySlug = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const p of PLATFORM_CATALOG) {
      counts[p.slug] = 0;
    }
    for (const item of items) {
      counts[item.platformSlug] = (counts[item.platformSlug] ?? 0) + 1;
    }
    return counts;
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items
      .filter((item) => {
        if (channelFilter !== 'all' && item.platformSlug !== channelFilter) {
          return false;
        }
        if (q) {
          const hay = `${item.authorUsername} ${item.title ?? ''} ${item.body} ${
            item.matchedKeyword ?? ''
          } ${item.platformSlug}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortMode === 'intent') return b.intentScore - a.intentScore;
        if (sortMode === 'window') {
          const aExp = a.messagingWindowExpiresAt
            ? new Date(a.messagingWindowExpiresAt).getTime()
            : Number.MAX_SAFE_INTEGER;
          const bExp = b.messagingWindowExpiresAt
            ? new Date(b.messagingWindowExpiresAt).getTime()
            : Number.MAX_SAFE_INTEGER;
          return aExp - bExp;
        }
        return new Date(b.capturedAt).getTime() - new Date(a.capturedAt).getTime();
      });
  }, [items, channelFilter, sortMode, searchQuery]);

  const selectedItem = useMemo(
    () => items.find((i) => i.id === selectedId) ?? filteredItems[0] ?? null,
    [items, selectedId, filteredItems]
  );

  const selectedLogs = useMemo(
    () => (selectedItem ? logs.filter((l) => l.itemId === selectedItem.id) : []),
    [logs, selectedItem]
  );

  // Sync reply studio drafts when selecting a different item
  useEffect(() => {
    if (!selectedItem) return;
    const pub = selectedItem.suggestedReplies.find((r) => r.style === 'Public Comment Reply');
    const priv = selectedItem.suggestedReplies.find(
      (r) => r.style === 'Private DM Reply' || r.style === 'Direct DM Reply'
    );
    const peer = selectedItem.suggestedReplies[0];

    setPublicReplyDraft(
      pub?.text ?? `Just sent the details over to your DMs, @${selectedItem.authorUsername}!`
    );
    setPrivateDmDraft(
      priv?.text ??
        `Hi @${selectedItem.authorUsername}, thanks for reaching out! Happy to share the walkthrough and answer any questions.`
    );
    setCommunityReplyDraft(peer?.text ?? '');
    setActiveReplyStyle(peer?.style ?? 'Helpful Peer Answer');
  }, [selectedItem?.id]);

  const showNotice = (tone: 'info' | 'error' | 'success', text: string) => {
    setToast({ tone, text });
  };

  const handlePollHackerNews = async () => {
    setBusyAction('poll_hn');
    try {
      const res = await api.pollHackerNews('webhook OR self-hosted OR n8n OR social listening', 5);
      await loadWorkspace(true);
      if (res.items[0]) setSelectedId(res.items[0].id);
      showNotice(
        'success',
        `Ingested ${res.polledCount} live stories from Hacker News Algolia API.`
      );
    } catch (err) {
      showNotice('error', (err as Error).message);
    } finally {
      setBusyAction(null);
    }
  };

  const handlePollReddit = async () => {
    setBusyAction('poll_reddit');
    try {
      const res = await api.pollReddit('SaaS', 'alternative OR recommendations OR webhook', 5);
      await loadWorkspace(true);
      if (res.items[0]) setSelectedId(res.items[0].id);
      showNotice(
        'success',
        `Ingested ${res.polledCount} threads from Reddit r/SaaS (${res.authMode}).`
      );
    } catch (err) {
      showNotice('error', (err as Error).message);
    } finally {
      setBusyAction(null);
    }
  };

  const handleSimulateMetaWebhook = async () => {
    setBusyAction('sim_meta');
    try {
      const scenarios: Array<'ig_comment' | 'fb_comment' | 'ig_dm'> = [
        'ig_comment',
        'ig_dm',
        'fb_comment',
      ];
      const pick = scenarios[Math.floor(Math.random() * scenarios.length)];
      const res = await api.testMetaSignature({
        scenario: pick,
        tamperSignature: false,
        ingestEvent: true,
      });
      await loadWorkspace(true);
      if (res.createdItems?.[0]) {
        setSelectedId(res.createdItems[0].id);
      }
      showNotice(
        'success',
        `Verified signed Meta webhook (${pick}) · Ran ${res.autoActions?.length ?? 0} compliant automation action(s).`
      );
    } catch (err) {
      showNotice('error', (err as Error).message);
    } finally {
      setBusyAction(null);
    }
  };

  const handleAnalyzeWithGemini = async () => {
    if (!selectedItem) return;
    setBusyAction('ai_analyze');
    try {
      const res = await api.analyzeLead(selectedItem.id);
      setItems((prev) => prev.map((i) => (i.id === res.item.id ? res.item : i)));
      const firstReply = res.item.suggestedReplies[0];
      if (firstReply) {
        if (selectedItem.eventType === 'FORUM_POST') {
          setCommunityReplyDraft(firstReply.text);
          setActiveReplyStyle(firstReply.style);
        } else {
          const pub = res.item.suggestedReplies.find((r) => r.style === 'Public Comment Reply');
          const dm = res.item.suggestedReplies.find(
            (r) => r.style === 'Private DM Reply' || r.style === 'Direct DM Reply'
          );
          if (pub) setPublicReplyDraft(pub.text);
          if (dm) setPrivateDmDraft(dm.text);
        }
      }
      showNotice(
        'success',
        `Gemini AI scored lead at ${res.item.intentScore}/100 (${res.item.intentCategory}) and updated reply drafts.`
      );
    } catch (err) {
      showNotice('error', (err as Error).message);
    } finally {
      setBusyAction(null);
    }
  };

  const handleSendReply = async (
    actionType: 'PUBLIC_COMMENT_REPLY' | 'PRIVATE_DM_REPLY' | 'STANDARD_DM_REPLY' | 'COPIED',
    text: string
  ) => {
    if (!selectedItem || !text.trim()) return;
    setBusyAction(actionType);
    try {
      const res = await api.sendReply(selectedItem.id, actionType, text);
      setItems((prev) => prev.map((i) => (i.id === res.item.id ? res.item : i)));
      setLogs((prev) => [res.log, ...prev]);
      showNotice('success', `Logged ${actionType.replace(/_/g, ' ').toLowerCase()} cleanly.`);
    } catch (err) {
      showNotice('error', (err as Error).message);
    } finally {
      setBusyAction(null);
    }
  };

  const handleCopyReply = async () => {
    if (!selectedItem || !communityReplyDraft.trim()) return;
    await navigator.clipboard.writeText(communityReplyDraft);
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 1800);
    await handleSendReply('COPIED', communityReplyDraft);
  };

  const handleForwardN8n = async () => {
    if (!selectedItem) return;
    setBusyAction('n8n');
    try {
      const res = await api.forwardItemToN8n(selectedItem.id);
      setItems((prev) => prev.map((i) => (i.id === res.item.id ? res.item : i)));
      await loadWorkspace(true);
      showNotice(
        'success',
        `Dispatched lead to n8n / WhatsApp intake (${res.targetHost}).`
      );
    } catch (err) {
      showNotice('error', (err as Error).message);
    } finally {
      setBusyAction(null);
    }
  };

  const handleStatusUpdate = async (status: CapturedItemRecord['status'], label: string) => {
    if (!selectedItem) return;
    setBusyAction(status);
    try {
      const res = await api.updateItemStatus(selectedItem.id, status);
      setItems((prev) => prev.map((i) => (i.id === res.item.id ? res.item : i)));
      showNotice('info', `Updated status to ${label}.`);
    } catch (err) {
      showNotice('error', (err as Error).message);
    } finally {
      setBusyAction(null);
    }
  };

  const selectedWindow = selectedItem ? formatWindowCountdown(selectedItem) : null;
  const isMetaComment =
    selectedItem?.eventType === 'IG_COMMENT' || selectedItem?.eventType === 'FB_COMMENT';
  const isMetaDm =
    selectedItem?.eventType === 'IG_DM' || selectedItem?.eventType === 'FB_DM';

  return (
    <div className="space-y-5">
      {/* Header + Live Ingestion Toolbar */}
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div className="space-y-1">
          <p className="text-xs font-medium text-blue-700">
            Step 4 of 4 · Unified Real-Time Inbox, Comment-to-DM &amp; Lead Action Desk
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Live Multi-Channel Action Desk
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={handleSimulateMetaWebhook}
            className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
          >
            <Webhook className="h-3.5 w-3.5" />
            {busyAction === 'sim_meta' ? 'Simulating...' : 'Simulate Meta Webhook'}
          </button>

          <button
            type="button"
            disabled={busyAction !== null}
            onClick={handlePollHackerNews}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${busyAction === 'poll_hn' ? 'animate-spin' : ''}`}
            />
            Poll Hacker News Live
          </button>

          <button
            type="button"
            disabled={busyAction !== null}
            onClick={handlePollReddit}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${busyAction === 'poll_reddit' ? 'animate-spin' : ''}`}
            />
            Poll Reddit Live
          </button>

          <button
            type="button"
            onClick={() => exportItemsToCsv(filteredItems)}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      {/* Per-Platform Tabs + Search & Sort */}
      <div className="space-y-3">
        <PlatformTabBar
          activeSlug={channelFilter}
          includeAllTab
          allLabel="All Platforms"
          countsBySlug={countsBySlug}
          onSelect={(slug) => setChannelFilter(slug)}
        />

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search handle, keyword, text..."
              className="w-full rounded-md border border-slate-300 bg-white pl-8 pr-3 py-1.5 text-xs text-slate-900"
            />
          </div>

          <select
            aria-label="Sort leads"
            value={sortMode}
            onChange={(e) => setSortMode(e.target.value as SortMode)}
            className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
          >
            <option value="intent">Sort: AI Intent Score (High → Low)</option>
            <option value="window">Sort: Window Expiring Soon</option>
            <option value="newest">Sort: Newest Captured</option>
          </select>
        </div>
      </div>

      {toast && (
        <div
          className={`flex items-center justify-between rounded-md border px-4 py-2.5 text-xs ${
            toast.tone === 'error'
              ? 'border-red-200 bg-red-50 text-red-900'
              : toast.tone === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-slate-200 bg-white text-slate-800'
          }`}
        >
          <span>{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="font-medium opacity-70 hover:opacity-100 ml-4"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Split-Pane Deal & Reply Desk */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Pane: Unified Live Stream */}
        <div className="lg:col-span-5 rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-800">
              Live Signal Queue ({filteredItems.length})
            </span>
            <span className="text-slate-500 font-mono tabular-nums">
              Sorted by {sortMode}
            </span>
          </div>

          {loading ? (
            <div className="divide-y divide-slate-100">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="p-4 h-28 animate-pulse bg-white" />
              ))}
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="p-8 text-center space-y-3">
              <p className="text-sm font-medium text-slate-900">
                No captured items match your current filter.
              </p>
              <p className="text-xs text-slate-500">
                Try switching to All Channels, or poll Hacker News / simulate a Meta webhook above.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200 max-h-[760px] overflow-y-auto">
              {filteredItems.map((item) => {
                const isSelected = selectedItem?.id === item.id;
                const win = formatWindowCountdown(item);
                const st = statusLabel(item.status);
                const winColor =
                  win.tone === 'emerald'
                    ? 'text-emerald-700'
                    : win.tone === 'amber'
                    ? 'text-amber-700'
                    : win.tone === 'crimson'
                    ? 'text-red-700'
                    : 'text-slate-500';

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedId(item.id)}
                    className={`w-full text-left px-4 py-3.5 transition-colors block ${
                      isSelected ? 'bg-blue-50/70' : 'bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-semibold text-slate-900 whitespace-nowrap">
                          {eventLabel(item.eventType, item.platformSlug)}
                        </span>
                        <span className="text-slate-300">·</span>
                        <span className="text-slate-600 truncate">{item.authorUsername}</span>
                        {item.matchedKeyword && (
                          <>
                            <span className="text-slate-300">·</span>
                            <span className="font-mono text-[11px] text-blue-700 truncate">
                              {item.matchedKeyword}
                            </span>
                          </>
                        )}
                      </div>
                      <span
                        className={`font-mono tabular-nums font-semibold whitespace-nowrap shrink-0 ${
                          item.intentScore >= 80
                            ? 'text-emerald-700'
                            : item.intentScore >= 65
                            ? 'text-amber-700'
                            : 'text-slate-600'
                        }`}
                      >
                        {item.intentScore}/100
                      </span>
                    </div>

                    {item.title && (
                      <p className="mt-1 text-xs font-medium text-slate-800 truncate">
                        {item.title}
                      </p>
                    )}

                    <p className="mt-1 text-xs text-slate-600 line-clamp-2 leading-relaxed">
                      {item.body}
                    </p>

                    <div className="mt-2 flex items-center justify-between gap-2 text-[11px]">
                      <span className={`font-mono tabular-nums truncate ${winColor}`}>
                        {win.label}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className={`font-medium ${st.className}`}>{st.text}</span>
                        <span className="text-slate-300">·</span>
                        <span className="text-slate-400 tabular-nums">
                          {formatRelativeTime(item.publishedAt)}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Pane: Interactive Engagement & Automation Drawer */}
        <div className="lg:col-span-7 rounded-lg border border-slate-200 bg-white overflow-hidden">
          {!selectedItem ? (
            <div className="p-12 text-center text-sm text-slate-500">
              Select an incoming comment, direct message, or community thread from the queue to inspect AI analysis and reply.
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {/* Item Header + Original Content */}
              <div className="p-6 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-semibold text-slate-900">
                        {eventLabel(selectedItem.eventType, selectedItem.platformSlug)}
                      </span>
                      <span>·</span>
                      <span className="font-mono text-slate-700">
                        {selectedItem.authorUsername}
                      </span>
                      {selectedItem.parentExternalId && (
                        <>
                          <span>·</span>
                          <span className="font-mono text-[11px] text-slate-500">
                            Scope: {selectedItem.parentExternalId}
                          </span>
                        </>
                      )}
                      <span>·</span>
                      <span>{selectedItem.intentCategory}</span>
                    </div>
                    {selectedItem.title && (
                      <h2 className="text-lg font-semibold text-slate-900">
                        {selectedItem.title}
                      </h2>
                    )}
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right">
                      <p className="text-[11px] text-slate-500">AI Intent Score</p>
                      <p className="font-mono tabular-nums text-lg font-bold text-slate-900">
                        {selectedItem.intentScore} / 100
                      </p>
                    </div>
                  </div>
                </div>

                <div className="rounded-md bg-slate-50 border border-slate-200 p-4 text-sm text-slate-800 leading-relaxed whitespace-pre-wrap">
                  {selectedItem.body}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                  {selectedWindow && (
                    <span
                      className={`font-mono tabular-nums font-medium ${
                        selectedWindow.tone === 'emerald'
                          ? 'text-emerald-700'
                          : selectedWindow.tone === 'amber'
                          ? 'text-amber-700'
                          : selectedWindow.tone === 'crimson'
                          ? 'text-red-700'
                          : 'text-slate-600'
                      }`}
                    >
                      Compliance Window: {selectedWindow.label}
                    </span>
                  )}

                  {isSafeHttpUrl(selectedItem.permalink) && (
                    <a
                      href={selectedItem.permalink!}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-blue-700 hover:text-blue-800"
                    >
                      Open Original Thread
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>
              </div>

              {/* AI Lead Brief */}
              <div className="p-6 space-y-3 bg-slate-50/40">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-blue-700" />
                    <h3 className="text-sm font-semibold text-slate-900">AI Lead Brief</h3>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => setKeywordStudioOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-md border border-blue-200 bg-blue-50/60 px-3 py-1.5 text-xs font-medium text-blue-800 hover:bg-blue-50 whitespace-nowrap"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      Keyword Series (Post / Blog / Video)
                    </button>
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={handleAnalyzeWithGemini}
                      className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${
                          busyAction === 'ai_analyze' ? 'animate-spin' : ''
                        }`}
                      />
                      {busyAction === 'ai_analyze'
                        ? 'Scoring with Gemini...'
                        : 'Refresh AI Analysis'}
                    </button>
                  </div>
                </div>

                <p className="text-xs text-slate-700 leading-relaxed">
                  {selectedItem.aiSummary}
                </p>

                {selectedItem.aiBullets.length > 0 && (
                  <ul className="space-y-1.5 text-xs text-slate-700 list-disc pl-5 leading-relaxed">
                    {selectedItem.aiBullets.map((b, idx) => (
                      <li key={idx}>{b}</li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Dual Reply Studio */}
              <div className="p-6 space-y-5">
                <h3 className="text-sm font-semibold text-slate-900">
                  {isMetaComment
                    ? 'Dual Reply Studio — Public Comment + 1-Time Private DM'
                    : isMetaDm
                    ? 'Direct Message Reply Studio (24-Hour Window)'
                    : 'Community Reply Studio (3 AI Styles)'}
                </h3>

                {isMetaComment && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    {/* Public Comment Reply */}
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between text-xs">
                        <label className="font-medium text-slate-700">
                          Public Comment Reply
                        </label>
                        <span className="font-mono text-[11px] text-slate-500">
                          Graph /{selectedItem.externalId.slice(-6)}/replies
                        </span>
                      </div>
                      <textarea
                        rows={4}
                        value={publicReplyDraft}
                        onChange={(e) => setPublicReplyDraft(e.target.value)}
                        className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-900 leading-relaxed"
                      />
                      <button
                        type="button"
                        disabled={busyAction !== null || !publicReplyDraft.trim()}
                        onClick={() =>
                          handleSendReply('PUBLIC_COMMENT_REPLY', publicReplyDraft)
                        }
                        className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
                      >
                        <Send className="h-3.5 w-3.5" />
                        Post Public Reply
                      </button>
                    </div>

                    {/* Private DM Reply (7-day / 1-time compliance) */}
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between text-xs">
                        <label className="font-medium text-slate-700">
                          Private DM Reply (1-Time / 7-Day)
                        </label>
                        <span
                          className={`text-[11px] font-medium ${
                            selectedItem.privateReplySent
                              ? 'text-slate-500'
                              : selectedWindow?.expired
                              ? 'text-red-700'
                              : 'text-emerald-700'
                          }`}
                        >
                          {selectedItem.privateReplySent
                            ? 'Already Sent'
                            : selectedWindow?.expired
                            ? 'Window Expired'
                            : 'Eligible'}
                        </span>
                      </div>
                      <textarea
                        rows={4}
                        value={privateDmDraft}
                        onChange={(e) => setPrivateDmDraft(e.target.value)}
                        disabled={selectedItem.privateReplySent || selectedWindow?.expired}
                        className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-900 leading-relaxed disabled:bg-slate-50 disabled:text-slate-500"
                      />
                      <button
                        type="button"
                        disabled={
                          busyAction !== null ||
                          !privateDmDraft.trim() ||
                          selectedItem.privateReplySent ||
                          selectedWindow?.expired
                        }
                        onClick={() =>
                          handleSendReply('PRIVATE_DM_REPLY', privateDmDraft)
                        }
                        className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap"
                      >
                        <Send className="h-3.5 w-3.5" />
                        {selectedItem.privateReplySent
                          ? 'Private Reply Already Dispatched'
                          : 'Send Private DM Reply'}
                      </button>
                    </div>
                  </div>
                )}

                {isMetaDm && (
                  <div className="space-y-3">
                    <textarea
                      rows={4}
                      value={privateDmDraft}
                      onChange={(e) => setPrivateDmDraft(e.target.value)}
                      disabled={selectedWindow?.expired}
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-900 leading-relaxed disabled:bg-slate-50"
                    />
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs text-slate-500">
                        Strictly enforced inside Meta&apos;s 24-hour customer-initiated window.
                      </span>
                      <button
                        type="button"
                        disabled={
                          busyAction !== null ||
                          !privateDmDraft.trim() ||
                          selectedWindow?.expired
                        }
                        onClick={() =>
                          handleSendReply('STANDARD_DM_REPLY', privateDmDraft)
                        }
                        className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap"
                      >
                        <Send className="h-3.5 w-3.5" />
                        Send Live DM Reply
                      </button>
                    </div>
                  </div>
                )}

                {!isMetaComment && !isMetaDm && (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(
                        [
                          'Helpful Peer Answer',
                          'Soft Resource Mention',
                          'Clarifying Question',
                        ] as const
                      ).map((style) => {
                        const match = selectedItem.suggestedReplies.find(
                          (r) => r.style === style
                        );
                        return (
                          <button
                            key={style}
                            type="button"
                            onClick={() => {
                              setActiveReplyStyle(style);
                              if (match) setCommunityReplyDraft(match.text);
                            }}
                            className={`rounded-md px-3 py-1.5 text-xs font-medium border transition-colors whitespace-nowrap ${
                              activeReplyStyle === style
                                ? 'border-slate-900 bg-slate-900 text-white'
                                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            {style}
                          </button>
                        );
                      })}
                    </div>

                    <textarea
                      rows={4}
                      value={communityReplyDraft}
                      onChange={(e) => setCommunityReplyDraft(e.target.value)}
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-900 leading-relaxed"
                    />

                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        onClick={handleCopyReply}
                        disabled={!communityReplyDraft.trim()}
                        className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap"
                      >
                        {copiedId ? (
                          <Check className="h-3.5 w-3.5" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        {copiedId ? 'Reply Copied' : 'Copy Reply'}
                      </button>

                      {isSafeHttpUrl(selectedItem.permalink) && (
                        <a
                          href={selectedItem.permalink!}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          Open Thread
                        </a>
                      )}

                      <button
                        type="button"
                        disabled={busyAction !== null || !communityReplyDraft.trim()}
                        onClick={() =>
                          handleSendReply('PUBLIC_COMMENT_REPLY', communityReplyDraft)
                        }
                        className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
                      >
                        <Send className="h-3.5 w-3.5" />
                        Post via OAuth
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* 1-Click Pipeline Actions */}
              <div className="px-6 py-4 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={handleForwardN8n}
                    className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50 whitespace-nowrap"
                  >
                    <Webhook className="h-3.5 w-3.5" />
                    {busyAction === 'n8n'
                      ? 'Forwarding...'
                      : 'Send to n8n / WhatsApp Intake'}
                  </button>

                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => handleStatusUpdate('MANUAL_REPLIED', 'Qualified')}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
                    Mark Qualified
                  </button>

                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => handleStatusUpdate('NEW', 'Follow-Up Needed')}
                    className="rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                  >
                    Follow-Up Needed
                  </button>
                </div>

                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => handleStatusUpdate('ARCHIVED', 'Archived')}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900 whitespace-nowrap"
                >
                  <Archive className="h-3.5 w-3.5" />
                  Archive
                </button>
              </div>

              {/* Engagement Audit Log */}
              <div className="p-6 space-y-3">
                <h3 className="text-xs font-semibold text-slate-900">
                  Engagement &amp; Automation Audit Log ({selectedLogs.length})
                </h3>
                {selectedLogs.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No outbound replies or n8n dispatches logged for this item yet.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-md">
                    {selectedLogs.map((log) => (
                      <div key={log.id} className="px-3.5 py-2.5 text-xs space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-semibold text-slate-800">
                            {log.actionType}
                          </span>
                          <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                            {formatRelativeTime(log.performedAt)}
                            {log.externalResponseId ? ` · ${log.externalResponseId}` : ''}
                          </span>
                        </div>
                        <p className="text-slate-600 leading-relaxed">{log.payloadText}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Keyword Series Modal */}
      {keywordStudioOpen && selectedItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Keyword Series and Content Generator"
        >
          <div className="relative flex max-h-[88vh] w-full max-w-5xl flex-col rounded-lg border border-slate-200 bg-white shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-3.5 border-b border-slate-200 bg-slate-50">
              <span className="text-xs font-medium text-slate-700">
                Expanding hunted signal from <strong className="text-slate-900">{selectedItem.platformSlug}</strong>
              </span>
              <button
                type="button"
                onClick={() => setKeywordStudioOpen(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md hover:bg-slate-200/70"
                aria-label="Close Keyword Series Studio"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5">
              <KeywordSeriesStudio
                compact
                platformSlug={selectedItem.platformSlug}
                initialKeyword={
                  selectedItem.matchedKeyword ||
                  selectedItem.painPoints[0] ||
                  selectedItem.title ||
                  selectedItem.body.slice(0, 60)
                }
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
