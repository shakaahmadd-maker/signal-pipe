import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  RefreshCw,
  Search,
  Sparkles,
} from 'lucide-react';
import { api, formatRelativeTime, isSafeHttpUrl } from '../lib/api.ts';
import { KeywordSeriesStudio } from './KeywordSeriesStudio.tsx';
import type { CapturedItemRecord } from '../shared/types.ts';

export type OutboundWorkbenchSlug =
  | 'hacker-news'
  | 'reddit'
  | 'lemmy-discourse'
  | 'stack-exchange'
  | 'open-lms';

interface OutboundPlatformWorkbenchProps {
  slug: OutboundWorkbenchSlug;
  items: CapturedItemRecord[];
  onItemsUpdated: () => Promise<void>;
}

interface PresetOption {
  label: string;
  query: string;
  mode?: string;
  subTarget?: string;
}

interface PlatformWorkbenchConfig {
  explainerTitle: string;
  explainerIntro: string;
  step1Title: string;
  step1Text: string;
  step2Text: string;
  step3Text: string;
  searchHeading: string;
  searchSubheading: string;
  searchPlaceholder: string;
  searchButtonLabel: string;
  listTitle: string;
  openLinkLabel: string;
  pasteLinkLabel: string;
  defaultQuery: string;
  defaultMode: string;
  defaultSubTarget: string;
  modes?: Array<{ key: string; label: string }>;
  subTargets?: Array<{ key: string; label: string }>;
  subTargetLabel?: string;
  allowCustomSubTarget?: boolean;
  presets: PresetOption[];
}

const WORKBENCH_CONFIGS: Record<OutboundWorkbenchSlug, PlatformWorkbenchConfig> = {
  'hacker-news': {
    explainerTitle: 'How Hacker News Works (No API Key Needed)',
    explainerIntro:
      'Hacker News (news.ycombinator.com) is a free forum where startup founders and developers post questions like "Ask HN: What tool should I use for X?". Search those questions here, let Gemini write a helpful reply, and turn repeated problems into SEO blog posts.',
    step1Title: '01. Search a Problem',
    step1Text:
      'Type a keyword below or click a 1-click starter topic. Keep Questions Only (Ask HN) selected to find people actively asking for help.',
    step2Text:
      'Click any thread, then click Analyze with Gemini to score buyer intent (0–100) and generate 3 helpful, non-spammy replies.',
    step3Text:
      'Copy the reply and click Paste on Hacker News to respond manually, or expand the thread into a Website Blog & Video plan.',
    searchHeading: 'Step 1 — Find People Asking Questions on Hacker News',
    searchSubheading: 'Searches live threads directly from Hacker News right now (zero API keys needed).',
    searchPlaceholder: 'Type a topic (e.g. CRM, marketing, automation, alternative)',
    searchButtonLabel: 'Search Hacker News Live',
    listTitle: 'Live Hacker News Threads',
    openLinkLabel: 'Open on Hacker News',
    pasteLinkLabel: 'Paste on Hacker News',
    defaultQuery: 'looking for OR recommend OR alternative',
    defaultMode: 'ask_hn',
    defaultSubTarget: '',
    modes: [
      { key: 'ask_hn', label: 'Questions Only (Ask HN)' },
      { key: 'show_hn', label: 'New Tools (Show HN)' },
      { key: 'all', label: 'All Discussions' },
    ],
    presets: [
      { label: 'People Asking for Tools', query: 'looking for OR recommend OR best tool', mode: 'ask_hn' },
      { label: 'Competitor Alternatives', query: 'alternative OR switching OR replace', mode: 'ask_hn' },
      { label: 'CRM & Lead Automation', query: 'crm OR leads OR automation OR workflow', mode: 'ask_hn' },
      { label: 'Marketing & SEO Help', query: 'marketing OR seo OR traffic OR content', mode: 'ask_hn' },
      { label: 'Self-Hosted & VPS', query: 'self-hosted OR docker OR postgres', mode: 'ask_hn' },
    ],
  },

  reddit: {
    explainerTitle: 'How Reddit Works (Find Buyers & SEO Topics)',
    explainerIntro:
      'Reddit communities (called subreddits like r/SaaS or r/marketing) are where buyers ask "What is the best alternative to X?". Search live threads here, answer helpfully to build authority, and turn real questions into Google-ranking SEO articles.',
    step1Title: '01. Pick a Subreddit & Keyword',
    step1Text:
      'Choose a community (like r/SaaS or r/marketing) and type a buyer keyword or click a 1-click preset below.',
    step2Text:
      'Click any captured thread and press Analyze with Gemini to see the buyer pain point and generate 3 peer-style replies.',
    step3Text:
      'Click Copy Reply + Paste on Reddit to answer manually (staying 100% spam-safe), or generate a Post / Blog / Video keyword series.',
    searchHeading: 'Step 1 — Search Live Buyer Threads on Reddit',
    searchSubheading:
      'Works with public JSON right away; add REDDIT_CLIENT_ID & REDDIT_CLIENT_SECRET in Dokploy for 100 req/min OAuth2 limits.',
    searchPlaceholder: 'Search keywords (e.g. alternative OR recommendations OR pricing)',
    searchButtonLabel: 'Search Reddit Live',
    listTitle: 'Live Reddit Threads',
    openLinkLabel: 'Open on Reddit',
    pasteLinkLabel: 'Paste on Reddit',
    defaultQuery: 'alternative OR recommendations OR looking for',
    defaultMode: 'subreddit',
    defaultSubTarget: 'SaaS',
    subTargetLabel: 'Subreddit (without r/)',
    allowCustomSubTarget: true,
    subTargets: [
      { key: 'SaaS', label: 'r/SaaS' },
      { key: 'marketing', label: 'r/marketing' },
      { key: 'entrepreneur', label: 'r/entrepreneur' },
      { key: 'SEO', label: 'r/SEO' },
      { key: 'smallbusiness', label: 'r/smallbusiness' },
    ],
    presets: [
      { label: 'r/SaaS · Tool Alternatives', query: 'alternative OR switching OR recommend', subTarget: 'SaaS' },
      { label: 'r/marketing · Lead Gen & SEO', query: 'leads OR seo OR content OR analytics', subTarget: 'marketing' },
      { label: 'r/SEO · Ranking & Keywords', query: 'keyword OR google OR traffic OR blog', subTarget: 'SEO' },
      { label: 'r/entrepreneur · Growth Problems', query: 'struggling OR how do you get leads', subTarget: 'entrepreneur' },
      { label: 'r/smallbusiness · CRM & Tools', query: 'crm OR automation OR software recommendation', subTarget: 'smallbusiness' },
    ],
  },

  'lemmy-discourse': {
    explainerTitle: 'How Lemmy & Discourse Forums Work (No API Key Needed)',
    explainerIntro:
      'Discourse powers major official product support forums (like the n8n Community, Cloudflare, and Hugging Face), and Lemmy is an open-source alternative to Reddit. People post detailed real-world problems here every day—search them live with zero API keys.',
    step1Title: '01. Choose a Forum & Topic',
    step1Text:
      'Switch between Public Discourse Forums or Lemmy, then click a 1-click preset or enter your problem keyword.',
    step2Text:
      'Select any discussion on the left and click Analyze with Gemini to summarize their issue and draft 3 helpful replies.',
    step3Text:
      'Copy your solution, open the forum thread to help directly, and click Turn Into Post / Blog / Video to capture SEO traffic.',
    searchHeading: 'Step 1 — Search Live Discourse Forums & Lemmy Posts',
    searchSubheading: 'Connects directly to public Discourse & Lemmy JSON search APIs with zero setup.',
    searchPlaceholder: 'Type a problem or topic (e.g. automation, self-hosted, analytics, alternative)',
    searchButtonLabel: 'Search Forum Live',
    listTitle: 'Live Forum Discussions',
    openLinkLabel: 'Open Forum Thread',
    pasteLinkLabel: 'Paste on Forum',
    defaultQuery: 'automation',
    defaultMode: 'discourse',
    defaultSubTarget: 'community.n8n.io',
    modes: [
      { key: 'discourse', label: 'Discourse Forums' },
      { key: 'lemmy', label: 'Lemmy Communities' },
    ],
    subTargetLabel: 'Discourse Community',
    subTargets: [
      { key: 'community.n8n.io', label: 'n8n Community' },
      { key: 'meta.discourse.org', label: 'Discourse Meta' },
      { key: 'discuss.huggingface.co', label: 'Hugging Face' },
      { key: 'community.cloudflare.com', label: 'Cloudflare' },
    ],
    presets: [
      { label: 'n8n · Lead & CRM Workflows', query: 'crm leads automation', mode: 'discourse', subTarget: 'community.n8n.io' },
      { label: 'n8n · API & Data Pipelines', query: 'api postgres sync', mode: 'discourse', subTarget: 'community.n8n.io' },
      { label: 'Lemmy · Self-Hosted Tools', query: 'selfhosted alternative', mode: 'lemmy' },
      { label: 'Lemmy · Marketing & SaaS', query: 'marketing automation', mode: 'lemmy' },
      { label: 'Cloudflare · SSL & Proxy Help', query: 'ssl proxy dns', mode: 'discourse', subTarget: 'community.cloudflare.com' },
    ],
  },

  'stack-exchange': {
    explainerTitle: 'How Stack Exchange Works (No API Key Needed)',
    explainerIntro:
      'Stack Exchange runs the world’s largest Q&A sites—including Webmasters (Google SEO & websites), Stack Overflow (coding/APIs), WordPress, and Web Apps. Search live unanswered questions here, answer cleanly to build authority, and turn tough questions into high-ranking SEO tutorials.',
    step1Title: '01. Pick a Q&A Site & Question Topic',
    step1Text:
      'Choose Webmasters (SEO), Stack Overflow, WordPress, or Web Apps, then search a problem keyword or click a 1-click preset.',
    step2Text:
      'Click any question and press Analyze with Gemini to understand the technical blocker and draft a clean, rule-compliant answer.',
    step3Text:
      'Copy the answer to post on Stack Exchange (no spammy links!), or click Turn Into Post / Blog / Video to publish the full fix on your website.',
    searchHeading: 'Step 1 — Find Real Questions on Stack Exchange',
    searchSubheading: 'Connects live to the official Stack Exchange v2.3 API (zero API key needed).',
    searchPlaceholder: 'Type a problem (e.g. indexing, ranking, api, crm, docker)',
    searchButtonLabel: 'Search Questions Live',
    listTitle: 'Live Stack Exchange Questions',
    openLinkLabel: 'Open Question',
    pasteLinkLabel: 'Paste Answer on Site',
    defaultQuery: 'indexing',
    defaultMode: 'webmasters',
    defaultSubTarget: '',
    modes: [
      { key: 'webmasters', label: 'Webmasters (SEO)' },
      { key: 'stackoverflow', label: 'Stack Overflow' },
      { key: 'webapps', label: 'Web Apps' },
      { key: 'wordpress', label: 'WordPress' },
      { key: 'softwareengineering', label: 'Software Eng' },
    ],
    presets: [
      { label: 'SEO · Google Indexing Issues', query: 'indexing ranking', mode: 'webmasters' },
      { label: 'SEO · Blog & Content Traffic', query: 'organic traffic content', mode: 'webmasters' },
      { label: 'Stack Overflow · REST APIs & Cron', query: 'rest api rate limit', mode: 'stackoverflow' },
      { label: 'WordPress · Lead Forms & CRM', query: 'lead form crm', mode: 'wordpress' },
      { label: 'Web Apps · Automation Workflows', query: 'automation integration', mode: 'webapps' },
    ],
  },

  'open-lms': {
    explainerTitle: 'How Open LMS Course Catalogs Work (No API Key Needed)',
    explainerIntro:
      'Search live public course catalogs from Microsoft Learn and Open edX with zero API keys to discover what institutions and professionals are actively learning—perfect for spotting B2B training demand, curriculum gaps, and high-converting tutorial blog & YouTube video topics.',
    step1Title: '01. Search Public LMS Courses',
    step1Text:
      'Choose Microsoft Learn LMS or Open edX Courses (both live right now with zero keys), type a topic, or click a 1-click preset.',
    step2Text:
      'Click any course and press Analyze with Gemini to uncover syllabus gaps, learner pain points, and B2B outreach angles.',
    step3Text:
      'Copy a tailored outreach note or click Turn Into Post / Blog / Video to create faster real-world companion tutorials.',
    searchHeading: 'Step 1 — Search Live Open LMS Course Catalogs',
    searchSubheading:
      'Microsoft Learn & Open edX public catalogs work live right now with zero API keys required.',
    searchPlaceholder: 'Type a course topic (e.g. marketing, automation, AI, analytics, CRM)',
    searchButtonLabel: 'Search LMS Catalog Live',
    listTitle: 'Live Open LMS Courses',
    openLinkLabel: 'Open Course Page',
    pasteLinkLabel: 'Open Course Source',
    defaultQuery: 'automate',
    defaultMode: 'mslearn',
    defaultSubTarget: '',
    modes: [
      { key: 'mslearn', label: 'Microsoft Learn LMS (Live)' },
      { key: 'edx', label: 'Open edX Courses (Live)' },
    ],
    presets: [
      { label: 'MS Learn · Workflow Automation', query: 'automate workflow', mode: 'mslearn' },
      { label: 'MS Learn · AI & Cloud Agents', query: 'ai agent', mode: 'mslearn' },
      { label: 'MS Learn · Data & Power BI', query: 'analytics data', mode: 'mslearn' },
      { label: 'Open edX · Digital Marketing', query: 'marketing', mode: 'edx' },
      { label: 'Open edX · Business & Strategy', query: 'business', mode: 'edx' },
    ],
  },
};

export function OutboundPlatformWorkbench({
  slug,
  items,
  onItemsUpdated,
}: OutboundPlatformWorkbenchProps) {
  const cfg = WORKBENCH_CONFIGS[slug];

  const [query, setQuery] = useState(cfg.defaultQuery);
  const [mode, setMode] = useState(cfg.defaultMode);
  const [subTarget, setSubTarget] = useState(cfg.defaultSubTarget);
  const [selectedId, setSelectedId] = useState<string | null>(items[0]?.id ?? null);

  const [activeReplyIndex, setActiveReplyIndex] = useState(0);
  const [replyDraft, setReplyDraft] = useState('');
  const [showKeywordStudio, setShowKeywordStudio] = useState(false);

  const [busy, setBusy] = useState<'search' | 'analyze' | 'status' | null>(null);
  const [copiedReply, setCopiedReply] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'success' | 'error' | 'info'; text: string } | null>(
    null
  );

  useEffect(() => {
    setQuery(cfg.defaultQuery);
    setMode(cfg.defaultMode);
    setSubTarget(cfg.defaultSubTarget);
    setShowKeywordStudio(false);
    setNotice(null);
    setSelectedId(items[0]?.id ?? null);
  }, [slug]);

  const selectedItem = useMemo(
    () => items.find((i) => i.id === selectedId) ?? items[0] ?? null,
    [items, selectedId]
  );

  useEffect(() => {
    if (!selectedId && items[0]) {
      setSelectedId(items[0].id);
    }
  }, [items, selectedId]);

  useEffect(() => {
    if (!selectedItem) {
      setReplyDraft('');
      return;
    }
    setActiveReplyIndex(0);
    setReplyDraft(selectedItem.suggestedReplies[0]?.text ?? '');
  }, [selectedItem?.id]);

  const runSearch = async (
    overrideQuery?: string,
    overrideMode?: string,
    overrideSubTarget?: string
  ) => {
    const q = (overrideQuery ?? query).trim();
    const activeMode = overrideMode ?? mode;
    const activeSub = overrideSubTarget ?? subTarget;

    if (!q) {
      setNotice({
        tone: 'error',
        text: 'Enter a topic or keyword first, or click one of the 1-click starter presets below.',
      });
      return;
    }
    if (overrideQuery !== undefined) setQuery(overrideQuery);
    if (overrideMode !== undefined) setMode(overrideMode);
    if (overrideSubTarget !== undefined) setSubTarget(overrideSubTarget);

    setBusy('search');
    setNotice(null);
    try {
      let polledCount = 0;
      let firstId: string | undefined;
      let sourceDesc = '';

      if (slug === 'hacker-news') {
        const res = await api.pollHackerNews(
          q,
          6,
          activeMode as 'ask_hn' | 'show_hn' | 'all'
        );
        polledCount = res.polledCount;
        firstId = res.items[0]?.id;
        sourceDesc =
          activeMode === 'ask_hn'
            ? 'Hacker News Ask HN questions'
            : activeMode === 'show_hn'
            ? 'Hacker News Show HN launches'
            : 'Hacker News discussions';
      } else if (slug === 'reddit') {
        const cleanSub = activeSub.replace(/^r\//i, '').trim() || 'SaaS';
        const res = await api.pollReddit(cleanSub, q, 6);
        polledCount = res.polledCount;
        firstId = res.items[0]?.id;
        sourceDesc = `r/${cleanSub} threads (${res.authMode})`;
      } else if (slug === 'lemmy-discourse') {
        const res = await api.pollLemmyDiscourse(
          activeMode === 'lemmy' ? 'lemmy' : 'discourse',
          q,
          activeSub || 'community.n8n.io',
          6
        );
        polledCount = res.polledCount;
        firstId = res.items[0]?.id;
        sourceDesc = res.sourceLabel;
      } else if (slug === 'stack-exchange') {
        const res = await api.pollStackExchange(activeMode || 'webmasters', q, 6);
        polledCount = res.polledCount;
        firstId = res.items[0]?.id;
        sourceDesc = res.siteLabel;
      } else if (slug === 'open-lms') {
        const res = await api.pollOpenLms(activeMode === 'edx' ? 'edx' : 'mslearn', q, 6);
        polledCount = res.polledCount;
        firstId = res.items[0]?.id;
        sourceDesc = res.sourceLabel;
      }

      await onItemsUpdated();
      if (firstId) {
        setSelectedId(firstId);
      }

      setNotice({
        tone: polledCount > 0 ? 'success' : 'info',
        text:
          polledCount > 0
            ? `Found ${polledCount} live results from ${sourceDesc} for "${q}". Click any item below to analyze with Gemini.`
            : `No live results matched "${q}" on ${sourceDesc}. Try a shorter single keyword or click one of the starter presets.`,
      });
    } catch (err) {
      setNotice({ tone: 'error', text: (err as Error).message });
    } finally {
      setBusy(null);
    }
  };

  const handleAnalyzeWithGemini = async () => {
    if (!selectedItem) return;
    setBusy('analyze');
    setNotice(null);
    try {
      const res = await api.analyzeLead(selectedItem.id);
      await onItemsUpdated();
      setActiveReplyIndex(0);
      setReplyDraft(res.item.suggestedReplies[0]?.text ?? '');
      setNotice({
        tone: 'success',
        text: `Gemini analyzed this item (Intent Score: ${res.item.intentScore}/100) and drafted ${res.item.suggestedReplies.length} tailored replies.`,
      });
    } catch (err) {
      setNotice({ tone: 'error', text: (err as Error).message });
    } finally {
      setBusy(null);
    }
  };

  const handleCopyReply = async () => {
    if (!selectedItem || !replyDraft.trim()) return;
    await navigator.clipboard.writeText(replyDraft);
    setCopiedReply(true);
    setTimeout(() => setCopiedReply(false), 1800);
    try {
      await api.sendReply(selectedItem.id, 'COPIED', replyDraft);
      await onItemsUpdated();
    } catch {
      // Clipboard copy already succeeded
    }
  };

  const handleMarkReplied = async () => {
    if (!selectedItem) return;
    setBusy('status');
    try {
      await api.updateItemStatus(selectedItem.id, 'MANUAL_REPLIED');
      await onItemsUpdated();
      setNotice({ tone: 'success', text: 'Marked item as Replied / Qualified.' });
    } catch (err) {
      setNotice({ tone: 'error', text: (err as Error).message });
    } finally {
      setBusy(null);
    }
  };

  const showSubTargetBar =
    cfg.subTargets && (slug !== 'lemmy-discourse' || mode === 'discourse');

  return (
    <div className="space-y-6">
      {/* Plain-English 3-Step Explainer */}
      <section className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 bg-slate-50/70">
          <h3 className="text-sm font-semibold text-slate-900">{cfg.explainerTitle}</h3>
          <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">{cfg.explainerIntro}</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-slate-200 text-xs">
          <div className="p-4 space-y-1">
            <p className="font-semibold text-slate-900">{cfg.step1Title}</p>
            <p className="text-slate-600 leading-relaxed">{cfg.step1Text}</p>
          </div>
          <div className="p-4 space-y-1">
            <p className="font-semibold text-slate-900">02. Let Gemini Draft the Solution</p>
            <p className="text-slate-600 leading-relaxed">{cfg.step2Text}</p>
          </div>
          <div className="p-4 space-y-1">
            <p className="font-semibold text-slate-900">03. Reply &amp; Reuse for SEO</p>
            <p className="text-slate-600 leading-relaxed">{cfg.step3Text}</p>
          </div>
        </div>
      </section>

      {/* Step 1: Guided Live Search Box */}
      <section className="rounded-lg border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">{cfg.searchHeading}</h3>
            <p className="text-xs text-slate-500 mt-0.5">{cfg.searchSubheading}</p>
          </div>

          {cfg.modes && (
            <div
              role="group"
              aria-label="Filter source or category"
              className="inline-flex items-center gap-1 rounded-md bg-slate-100 p-1 overflow-x-auto max-w-full"
            >
              {cfg.modes.map((m) => (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => setMode(m.key)}
                  className={`rounded px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    mode === m.key
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Optional Community / Subreddit Picker */}
        {showSubTargetBar && cfg.subTargets && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-slate-500 font-medium">{cfg.subTargetLabel}:</span>
            {cfg.subTargets.map((st) => (
              <button
                key={st.key}
                type="button"
                onClick={() => setSubTarget(st.key)}
                className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  subTarget === st.key
                    ? 'border-blue-700 bg-blue-50 text-blue-800'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                }`}
              >
                {st.label}
              </button>
            ))}
            {cfg.allowCustomSubTarget && (
              <input
                type="text"
                value={subTarget}
                onChange={(e) => setSubTarget(e.target.value)}
                placeholder="Or type subreddit"
                className="w-36 rounded-md border border-slate-300 px-2.5 py-1 font-mono text-xs text-slate-900"
              />
            )}
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  runSearch();
                }
              }}
              placeholder={cfg.searchPlaceholder}
              className="w-full rounded-md border border-slate-300 pl-9 pr-3 py-2.5 text-xs text-slate-900"
            />
          </div>
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => runSearch()}
            className="inline-flex items-center justify-center gap-1.5 rounded-md bg-blue-700 px-5 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${busy === 'search' ? 'animate-spin' : ''}`} />
            {busy === 'search' ? 'Searching Live...' : cfg.searchButtonLabel}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
          <span className="text-slate-500">Try a 1-click search:</span>
          {cfg.presets.map((preset) => (
            <button
              key={preset.label}
              type="button"
              disabled={busy !== null}
              onClick={() => runSearch(preset.query, preset.mode, preset.subTarget)}
              className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-blue-600 hover:text-blue-700 disabled:opacity-50 transition-colors"
            >
              {preset.label}
            </button>
          ))}
        </div>

        {notice && (
          <div
            className={`flex items-center justify-between rounded-md border px-4 py-2.5 text-xs ${
              notice.tone === 'error'
                ? 'border-red-200 bg-red-50 text-red-900'
                : notice.tone === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-slate-200 bg-slate-50 text-slate-800'
            }`}
          >
            <span>{notice.text}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="ml-4 font-medium opacity-70 hover:opacity-100"
            >
              Dismiss
            </button>
          </div>
        )}
      </section>

      {/* Step 2 & 3: Live Results + Gemini Assistant */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <section className="lg:col-span-5 rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-900">
              {cfg.listTitle} ({items.length})
            </span>
            <span className="text-slate-500">Click one to analyze</span>
          </div>

          {items.length === 0 ? (
            <div className="p-6 text-xs text-slate-600 space-y-2">
              <p className="font-medium text-slate-900">No live results loaded yet.</p>
              <p>
                Click any <strong>1-click search preset</strong> above (or type a topic and click{' '}
                <strong>{cfg.searchButtonLabel}</strong>) to pull live entries right now.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200 max-h-[640px] overflow-y-auto">
              {items.map((item) => {
                const isSelected = selectedItem?.id === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedId(item.id)}
                    className={`w-full text-left p-4 block transition-colors ${
                      isSelected ? 'bg-blue-50/70' : 'bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-slate-500 truncate">
                        <strong className="text-slate-800">
                          {item.parentExternalId || item.platformSlug}
                        </strong>{' '}
                        · {item.authorUsername}
                      </span>
                      <span
                        className={`font-mono tabular-nums font-semibold shrink-0 ${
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
                    <p className="mt-1 text-xs font-semibold text-slate-900 leading-snug">
                      {item.title || 'Captured Thread'}
                    </p>
                    <p className="mt-1 text-xs text-slate-600 line-clamp-2 leading-relaxed">
                      {item.body}
                    </p>
                    <p className="mt-2 text-[11px] text-slate-400 font-mono tabular-nums">
                      {item.intentCategory} · {formatRelativeTime(item.publishedAt)}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <section className="lg:col-span-7 rounded-lg border border-slate-200 bg-white overflow-hidden">
          {!selectedItem ? (
            <div className="p-10 text-center text-xs text-slate-500">
              Click any 1-click search preset above, then select an item on the left to analyze with Gemini, draft a reply, or build a Post / Blog / Video plan.
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              <div className="p-6 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0 flex-1">
                    <p className="text-xs text-slate-500">
                      <span className="font-mono text-slate-700">{selectedItem.authorUsername}</span>
                      {selectedItem.parentExternalId ? ` · ${selectedItem.parentExternalId}` : ''} ·{' '}
                      {selectedItem.intentCategory} ·{' '}
                      <span className="font-mono tabular-nums">
                        Intent {selectedItem.intentScore}/100
                      </span>
                    </p>
                    <h4 className="text-base font-semibold text-slate-900 leading-snug">
                      {selectedItem.title}
                    </h4>
                  </div>

                  {isSafeHttpUrl(selectedItem.permalink) && (
                    <a
                      href={selectedItem.permalink!}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
                    >
                      {cfg.openLinkLabel}
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>

                <div className="rounded-md bg-slate-50 border border-slate-200 p-4 text-xs text-slate-800 leading-relaxed whitespace-pre-wrap">
                  {selectedItem.body}
                </div>
              </div>

              {/* Step 2: Gemini AI Summary & Pain Points */}
              <div className="p-6 space-y-3 bg-slate-50/40">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-blue-700" />
                    <h4 className="text-sm font-semibold text-slate-900">
                      Step 2 — Gemini AI Analysis
                    </h4>
                  </div>
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={handleAnalyzeWithGemini}
                    className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    {busy === 'analyze' ? 'Analyzing with Gemini...' : 'Analyze with Gemini'}
                  </button>
                </div>

                <p className="text-xs text-slate-700 leading-relaxed">{selectedItem.aiSummary}</p>

                {selectedItem.aiBullets.length > 0 && (
                  <ul className="list-disc pl-5 space-y-1 text-xs text-slate-700 leading-relaxed">
                    {selectedItem.aiBullets.map((bullet, idx) => (
                      <li key={idx}>{bullet}</li>
                    ))}
                  </ul>
                )}

                {selectedItem.painPoints.length > 0 && (
                  <p className="text-xs text-slate-600 pt-1">
                    <span className="font-medium text-slate-900">Detected Topic / Problem: </span>
                    {selectedItem.painPoints.join(' · ')}
                  </p>
                )}
              </div>

              {/* Step 3: Reply & Post / Blog / Video */}
              <div className="p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-sm font-semibold text-slate-900">
                    Step 3 — Choose a Reply / Outreach Style
                  </h4>

                  {selectedItem.suggestedReplies.length > 1 && (
                    <div className="inline-flex items-center gap-1 rounded-md bg-slate-100 p-1 flex-wrap">
                      {selectedItem.suggestedReplies.map((opt, idx) => (
                        <button
                          key={`${opt.style}-${idx}`}
                          type="button"
                          onClick={() => {
                            setActiveReplyIndex(idx);
                            setReplyDraft(opt.text);
                          }}
                          className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                            activeReplyIndex === idx
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {opt.style}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <textarea
                  rows={4}
                  value={replyDraft}
                  onChange={(e) => setReplyDraft(e.target.value)}
                  placeholder="Click Analyze with Gemini above to generate tailored replies..."
                  className="w-full rounded-md border border-slate-300 px-3 py-2.5 text-xs text-slate-900 leading-relaxed"
                />

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={!replyDraft.trim()}
                      onClick={handleCopyReply}
                      className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap"
                    >
                      {copiedReply ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      {copiedReply ? 'Reply Copied!' : 'Copy Reply'}
                    </button>

                    {isSafeHttpUrl(selectedItem.permalink) && (
                      <a
                        href={selectedItem.permalink!}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                      >
                        {cfg.pasteLinkLabel}
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowKeywordStudio((prev) => !prev)}
                      className="inline-flex items-center gap-1.5 rounded-md border border-blue-200 bg-blue-50/60 px-3 py-2 text-xs font-medium text-blue-800 hover:bg-blue-50 whitespace-nowrap"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      {showKeywordStudio
                        ? 'Hide Post / Blog / Video Plan'
                        : 'Turn Into Post / Blog / Video'}
                    </button>

                    <button
                      type="button"
                      disabled={busy !== null}
                      onClick={handleMarkReplied}
                      className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
                      Mark Replied
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Inline Keyword Series & Post / Blog / Video Expander */}
      {showKeywordStudio && selectedItem && (
        <KeywordSeriesStudio
          platformSlug={slug}
          initialKeyword={
            selectedItem.painPoints[0] ||
            selectedItem.title?.replace(/^Ask HN:\s*/i, '').slice(0, 80) ||
            query
          }
        />
      )}
    </div>
  );
}
