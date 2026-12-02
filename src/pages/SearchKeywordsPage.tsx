import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Globe,
  RefreshCw,
  Search,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { KeywordSeriesStudio } from '../components/KeywordSeriesStudio.tsx';
import { api } from '../lib/api.ts';
import type {
  RankableAlternativeItem,
  SearchEngineConnectorStatus,
  SearchEngineDiscoveryResult,
  SearchEngineId,
  SearchEngineKeywordItem,
} from '../shared/types.ts';

const ENGINE_OPTIONS: Array<{ id: SearchEngineId; label: string; short: string }> = [
  { id: 'google', label: 'Google Search', short: 'Google' },
  { id: 'yahoo', label: 'Yahoo Search', short: 'Yahoo' },
  { id: 'bing_ddg', label: 'Bing / DuckDuckGo', short: 'Bing/DDG' },
  { id: 'youtube', label: 'YouTube Search', short: 'YouTube' },
];

const STARTER_TOPICS = [
  'crm for small business',
  'lead generation automation',
  'seo keyword research',
  'project management software',
  'online course platform',
];

type ResultFilter = 'all' | 'questions' | 'overlap' | 'comparison' | 'commercial' | 'hard_to_rank';
type AlternativeTab = 'all' | 'adjacent' | 'questions';

function formatEngineNames(engines: SearchEngineId[]): string {
  return engines
    .map((e) => ENGINE_OPTIONS.find((opt) => opt.id === e)?.short ?? e)
    .join(' · ');
}

function exportKeywordsToCsv(result: SearchEngineDiscoveryResult, rows: SearchEngineKeywordItem[]) {
  const headers = [
    'keyword',
    'engines',
    'engineCount',
    'demandScore',
    'intent',
    'isQuestion',
    'rankabilityScore',
    'competitionTier',
    'isHardToRank',
    'monthlySearchVolume',
    'cpcUsd',
    'competition',
  ];
  const escape = (val: unknown) => `"${String(val ?? '').replace(/"/g, '""')}"`;
  const lines = [
    headers.join(','),
    ...rows.map((r) =>
      [
        r.keyword,
        r.engines.join('; '),
        r.engineCount,
        r.demandScore,
        r.intent,
        r.isQuestion ? 'yes' : 'no',
        r.rankabilityScore,
        r.competitionTier,
        r.isHardToRank ? 'yes' : 'no',
        r.monthlySearchVolume ?? '',
        r.cpcUsd ?? '',
        r.competition ?? '',
      ]
        .map(escape)
        .join(',')
    ),
  ];

  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const slug = result.seedKeyword
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);
  a.download = `search-keywords-${slug || 'export'}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function SearchKeywordsPage() {
  const [seedKeyword, setSeedKeyword] = useState('crm for small business');
  const [selectedEngines, setSelectedEngines] = useState<SearchEngineId[]>([
    'google',
    'yahoo',
    'bing_ddg',
    'youtube',
  ]);
  const [includeQuestions, setIncludeQuestions] = useState(true);
  const [connectorStatus, setConnectorStatus] = useState<SearchEngineConnectorStatus | null>(null);

  const [result, setResult] = useState<SearchEngineDiscoveryResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [filterTab, setFilterTab] = useState<ResultFilter>('all');
  const [tableFilter, setTableFilter] = useState('');
  const [copiedKw, setCopiedKw] = useState<string | null>(null);
  const [studioKeyword, setStudioKeyword] = useState<string>('');
  const [selectedHardKeyword, setSelectedHardKeyword] = useState<SearchEngineKeywordItem | null>(null);
  const [alternativeTab, setAlternativeTab] = useState<AlternativeTab>('all');

  const [showVolumeDocs, setShowVolumeDocs] = useState(false);
  const [copiedEnv, setCopiedEnv] = useState(false);

  const studioRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    api
      .getSearchEngineStatus()
      .then(setConnectorStatus)
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (result && result.keywords.length > 0) {
      const hard = result.keywords.find((k) => k.isHardToRank) || result.keywords[0];
      setSelectedHardKeyword(hard);
    }
  }, [result]);

  const toggleEngine = (id: SearchEngineId) => {
    setSelectedEngines((prev) => {
      if (prev.includes(id)) {
        if (prev.length === 1) return prev;
        return prev.filter((e) => e !== id);
      }
      return [...prev, id];
    });
  };

  const runDiscovery = async (overrideSeed?: string) => {
    const target = (overrideSeed ?? seedKeyword).trim();
    if (!target) {
      setErrorMsg('Type a topic or keyword first, or click one of the starter topics below.');
      return;
    }
    if (overrideSeed !== undefined) setSeedKeyword(overrideSeed);

    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await api.discoverSearchKeywords({
        seedKeyword: target,
        includeQuestions,
        engines: selectedEngines,
      });
      setResult(data);
      setFilterTab('all');
      setTableFilter('');
      if (!studioKeyword) {
        setStudioKeyword(data.keywords[0]?.keyword || target);
      }
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const filteredKeywords = useMemo(() => {
    if (!result) return [];
    const q = tableFilter.trim().toLowerCase();
    return result.keywords.filter((item) => {
      if (filterTab === 'questions' && !item.isQuestion) return false;
      if (filterTab === 'overlap' && item.engineCount < 2) return false;
      if (filterTab === 'comparison' && item.intent !== 'Comparison / Alternative') return false;
      if (filterTab === 'commercial' && item.intent !== 'Commercial / Tool') return false;
      if (filterTab === 'hard_to_rank' && !item.isHardToRank) return false;
      if (q && !item.keyword.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [result, filterTab, tableFilter]);

  const handleCopyKeyword = async (kw: string) => {
    await navigator.clipboard.writeText(kw);
    setCopiedKw(kw);
    setTimeout(() => setCopiedKw(null), 1600);
  };

  const handleSendToStudio = (kw: string) => {
    setSeedKeyword(kw);
    setStudioKeyword(kw);
    studioRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleUseAlternative = (altKw: string) => {
    setSeedKeyword(altKw);
    setStudioKeyword(altKw);
    studioRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const dataForSeoEnvSnippet = `# Optional — add to Dokploy .env to attach exact monthly Search Volume & CPC:
DATAFORSEO_LOGIN="your_dataforseo_email"
DATAFORSEO_PASSWORD="your_dataforseo_api_password"`;

  const hasLiveVolume = result?.volumeSource === 'dataforseo_live';

  const filteredAlternatives = useMemo(() => {
    if (!selectedHardKeyword?.rankableAlternatives) return [];
    return selectedHardKeyword.rankableAlternatives.filter((alt) => {
      if (alternativeTab === 'adjacent' && alt.category !== 'High-Demand Adjacent Variant') return false;
      if (alternativeTab === 'questions' && alt.category !== 'Long-Tail & Question Angle') return false;
      return true;
    });
  }, [selectedHardKeyword, alternativeTab]);

  return (
    <div className="space-y-7">
      {/* Page Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-200 pb-6">
        <div className="space-y-1.5 max-w-3xl">
          <p className="text-xs font-medium text-blue-700">
            Search Engine Intelligence · Rankability &amp; High-Volume Alternative Finder
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Search Engine Keyword &amp; Question Intelligence
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            Discover live search suggestions across Google, Yahoo, Bing/DuckDuckGo, and YouTube. SignalPipe automatically evaluates keyword rankability, flags hard-to-rank head terms, and surfaces easier-to-win high-volume alternatives.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0 text-xs">
          <span className="font-mono text-slate-500">
            Volume Source:{' '}
            <strong
              className={
                connectorStatus?.dataForSeoConfigured ? 'text-emerald-700' : 'text-slate-900'
              }
            >
              {connectorStatus?.dataForSeoConfigured
                ? 'DataForSEO Live Volume'
                : 'Free Multi-Engine Suggest'}
            </strong>
          </span>
        </div>
      </div>

      {/* Plain-English 3-Step Strip */}
      <section className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-slate-200 text-xs">
          <div className="p-4 space-y-1">
            <p className="font-semibold text-slate-900">01. Discover &amp; Estimate Rankability</p>
            <p className="text-slate-600 leading-relaxed">
              Every keyword is evaluated for cross-engine overlap and rankability score (0–100). Hard-to-rank head terms are flagged instantly.
            </p>
          </div>
          <div className="p-4 space-y-1">
            <p className="font-semibold text-slate-900">02. Find Rankable Alternatives</p>
            <p className="text-slate-600 leading-relaxed">
              Click &ldquo;Find Rankable Alternatives&rdquo; on any hard keyword to load adjacent high-demand variants and long-tail question angles.
            </p>
          </div>
          <div className="p-4 space-y-1">
            <p className="font-semibold text-slate-900">03. 1-Click Content Generator</p>
            <p className="text-slate-600 leading-relaxed">
              Click <strong>Use This Keyword</strong> to instantly populate the search input and generate Community Post, SEO Blog, and Short Video briefs.
            </p>
          </div>
        </div>
      </section>

      {/* Live Search Controls */}
      <section className="rounded-lg border border-slate-200 bg-white p-6 space-y-5">
        <div className="flex flex-col lg:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={seedKeyword}
              onChange={(e) => setSeedKeyword(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  runDiscovery();
                }
              }}
              placeholder="Enter any topic, product, or problem (e.g. crm for small business, online course platform)"
              className="w-full rounded-md border border-slate-300 pl-10 pr-3 py-2.5 text-sm text-slate-900"
            />
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={() => runDiscovery()}
            className="inline-flex items-center justify-center gap-2 rounded-md bg-blue-700 px-5 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            {loading ? 'Querying Search Engines...' : 'Discover Live Keywords'}
          </button>
        </div>

        {/* Engine Checkboxes + Question Mining Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-4 text-xs">
          <div className="flex flex-wrap items-center gap-4">
            <span className="font-medium text-slate-600">Search Engines:</span>
            {ENGINE_OPTIONS.map((eng) => {
              const checked = selectedEngines.includes(eng.id);
              return (
                <label
                  key={eng.id}
                  className="inline-flex items-center gap-2 cursor-pointer text-slate-800"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleEngine(eng.id)}
                    className="h-4 w-4 rounded border-slate-300 text-blue-700"
                  />
                  <span className="font-medium">{eng.label}</span>
                </label>
              );
            })}
          </div>

          <label className="inline-flex items-center gap-2 cursor-pointer text-slate-800">
            <input
              type="checkbox"
              checked={includeQuestions}
              onChange={(e) => setIncludeQuestions(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-blue-700"
            />
            <span>
              Mine real questions (<span className="font-mono text-[11px]">how to · best · alternative · why</span>)
            </span>
          </label>
        </div>

        {/* 1-Click Starter Topics */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-slate-500">Try a 1-click search:</span>
          {STARTER_TOPICS.map((topic) => (
            <button
              key={topic}
              type="button"
              disabled={loading}
              onClick={() => runDiscovery(topic)}
              className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-blue-600 hover:text-blue-700 disabled:opacity-50 transition-colors"
            >
              {topic}
            </button>
          ))}
        </div>

        {errorMsg && (
          <div className="rounded-md border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-900">
            {errorMsg}
          </div>
        )}
      </section>

      {/* Results Area */}
      {result && (
        <>
          {/* 4-Column Summary KPI Strip */}
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 rounded-lg border border-slate-200 bg-white divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
            <div className="p-5 space-y-1">
              <p className="text-xs font-medium text-slate-500">Unique Keywords Found</p>
              <p className="font-mono tabular-nums text-3xl font-bold text-slate-900">
                {result.totalUniqueKeywords}
              </p>
              <p className="text-xs text-slate-500 truncate">
                Seed: &ldquo;{result.seedKeyword}&rdquo;
              </p>
            </div>

            <div className="p-5 space-y-1">
              <p className="text-xs font-medium text-slate-500">Multi-Engine Overlap Hits</p>
              <p className="font-mono tabular-nums text-3xl font-bold text-blue-700">
                {result.multiEngineOverlapCount}
              </p>
              <p className="text-xs text-slate-500">
                Returned by 2+ search engines simultaneously
              </p>
            </div>

            <div className="p-5 space-y-1">
              <p className="text-xs font-medium text-slate-500">Hard-to-Rank Flagged</p>
              <p className="font-mono tabular-nums text-3xl font-bold text-amber-700">
                {result.keywords.filter((k) => k.isHardToRank).length}
              </p>
              <p className="text-xs text-slate-500">
                Broad terms with active alternatives
              </p>
            </div>

            <div className="p-5 space-y-1">
              <p className="text-xs font-medium text-slate-500">Question Queries Mined</p>
              <p className="font-mono tabular-nums text-3xl font-bold text-emerald-700">
                {result.questionCount}
              </p>
              <p className="text-xs text-slate-500">
                Ready for problem-solving content
              </p>
            </div>
          </section>

          {/* Keyword Discovery Table with Rankability */}
          <section className="rounded-lg border border-slate-200 bg-white overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1 rounded-md bg-slate-200/70 p-1">
                {(
                  [
                    ['all', `All (${result.keywords.length})`],
                    ['overlap', `2+ Engines (${result.multiEngineOverlapCount})`],
                    ['questions', `Questions (${result.questionCount})`],
                    ['hard_to_rank', `Hard to Rank (${result.keywords.filter((k) => k.isHardToRank).length})`],
                    [
                      'comparison',
                      `Comparisons (${
                        result.keywords.filter((k) => k.intent === 'Comparison / Alternative')
                          .length
                      })`,
                    ],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setFilterTab(key)}
                    className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                      filterTab === key
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <input
                  type="search"
                  value={tableFilter}
                  onChange={(e) => setTableFilter(e.target.value)}
                  placeholder="Filter results..."
                  className="w-44 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                />
                <button
                  type="button"
                  onClick={() => exportKeywordsToCsv(result, filteredKeywords)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export CSV
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                    <th className="py-3 px-6">Discovered Search Keyword</th>
                    <th className="py-3 px-4">Search Engines</th>
                    <th className="py-3 px-4">Intent</th>
                    <th className="py-3 px-4">Rankability Score</th>
                    <th className="py-3 px-4 text-right">
                      {hasLiveVolume ? 'Monthly Vol / CPC' : 'Cross-Engine Demand'}
                    </th>
                    <th className="py-3 px-6 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredKeywords.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 px-6 text-center text-slate-500">
                        No discovered keywords match this filter. Try switching back to All.
                      </td>
                    </tr>
                  ) : (
                    filteredKeywords.map((row) => {
                      const isSelectedAlt = selectedHardKeyword?.keyword === row.keyword;
                      return (
                        <tr
                          key={row.keyword}
                          className={`transition-colors ${
                            isSelectedAlt ? 'bg-blue-50/60' : 'hover:bg-slate-50/70'
                          }`}
                        >
                          <td className="py-3 px-6">
                            <div className="space-y-1">
                              <span className="font-medium text-slate-900">{row.keyword}</span>
                              {row.isHardToRank && (
                                <div className="flex items-center gap-1.5 text-[11px] text-amber-800">
                                  <ShieldAlert className="h-3 w-3 text-amber-700 shrink-0" />
                                  <span className="font-medium">Hard to Rank</span>
                                  <span className="text-slate-400">·</span>
                                  <span className="text-slate-500 truncate max-w-xs" title={row.hardToRankReason}>
                                    {row.hardToRankReason}
                                  </span>
                                </div>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                            <span className="font-mono text-[11px]">
                              {formatEngineNames(row.engines)}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-slate-600 whitespace-nowrap">{row.intent}</td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <div className="inline-flex items-center gap-2">
                              <span
                                className={`font-mono tabular-nums font-semibold px-2 py-0.5 rounded text-[11px] ${
                                  row.rankabilityScore >= 70
                                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                    : row.rankabilityScore >= 45
                                    ? 'bg-blue-50 text-blue-800 border border-blue-200'
                                    : 'bg-amber-50 text-amber-900 border border-amber-200'
                                }`}
                              >
                                {row.rankabilityScore}/100
                              </span>
                              <span className="text-slate-500 text-[11px]">
                                {row.competitionTier}
                              </span>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                            {hasLiveVolume && row.monthlySearchVolume !== null ? (
                              <span className="text-slate-900 font-semibold">
                                {row.monthlySearchVolume.toLocaleString()}/mo
                                {row.cpcUsd !== null ? ` · $${row.cpcUsd.toFixed(2)}` : ''}
                              </span>
                            ) : (
                              <span
                                className={`font-semibold ${
                                  row.engineCount >= 3
                                    ? 'text-emerald-700'
                                    : row.engineCount === 2
                                    ? 'text-blue-700'
                                    : 'text-slate-600'
                                }`}
                              >
                                {row.demandScore}/100 · {row.engineCount}/
                                {result.requestedEngines.length}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-6 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-3">
                              {row.rankableAlternatives && row.rankableAlternatives.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => setSelectedHardKeyword(row)}
                                  className={`text-xs font-semibold ${
                                    isSelectedAlt ? 'text-blue-800 underline' : 'text-slate-700 hover:text-blue-700'
                                  }`}
                                >
                                  Find Alternatives
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleSendToStudio(row.keyword)}
                                className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:text-blue-800"
                              >
                                <Sparkles className="h-3 w-3" />
                                Expand
                              </button>
                              <button
                                type="button"
                                onClick={() => handleCopyKeyword(row.keyword)}
                                className="text-slate-500 hover:text-slate-900"
                              >
                                {copiedKw === row.keyword ? 'Copied' : 'Copy'}
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <div className="px-6 py-3 border-t border-slate-200 bg-slate-50/50 text-[11px] text-slate-500 flex flex-wrap items-center justify-between gap-2">
              <span>{result.volumeNotice}</span>
              <span className="font-mono tabular-nums">
                Showing {filteredKeywords.length} of {result.keywords.length}
              </span>
            </div>
          </section>

          {/* Similar High-Volume & Rankable Alternatives Panel */}
          {selectedHardKeyword && selectedHardKeyword.rankableAlternatives && (
            <section className="rounded-lg border border-blue-200 bg-white overflow-hidden shadow-xs">
              <div className="px-6 py-4 border-b border-blue-100 bg-blue-50/40 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2 text-xs text-blue-800 font-medium">
                    <span>Rankability &amp; Alternative Matcher</span>
                    <span>·</span>
                    <span className="font-mono">
                      Selected: &ldquo;{selectedHardKeyword.keyword}&rdquo; (Rankability Score:{' '}
                      {selectedHardKeyword.rankabilityScore}/100)
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-slate-950">
                    Similar High-Volume &amp; Rankable Alternatives
                  </h3>
                  <p className="text-xs text-slate-600">
                    {selectedHardKeyword.hardToRankReason ||
                      'Switch to these easier-to-win long-tail and question variants to rank faster with high buyer intent.'}
                  </p>
                </div>

                <div className="inline-flex items-center gap-1 rounded-md bg-slate-200/70 p-1 text-xs">
                  {(
                    [
                      ['all', 'All Alternatives'],
                      ['adjacent', 'High-Demand Adjacent'],
                      ['questions', 'Long-Tail Questions'],
                    ] as const
                  ).map(([tabKey, label]) => (
                    <button
                      key={tabKey}
                      type="button"
                      onClick={() => setAlternativeTab(tabKey)}
                      className={`rounded px-3 py-1 font-medium transition-colors whitespace-nowrap ${
                        alternativeTab === tabKey
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredAlternatives.map((alt: RankableAlternativeItem) => (
                  <div
                    key={alt.keyword}
                    className="rounded-lg border border-slate-200 bg-slate-50/60 p-4 space-y-3 flex flex-col justify-between"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-[11px] font-semibold tracking-wider text-blue-700 uppercase">
                          {alt.category}
                        </span>
                        <span className="font-mono tabular-nums text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                          Rankability: {alt.rankabilityScore}/100
                        </span>
                      </div>

                      <h4 className="text-sm font-bold text-slate-900 leading-snug">
                        {alt.keyword}
                      </h4>

                      <p className="text-xs text-slate-600 leading-relaxed">
                        <strong className="text-slate-800">Why easier to win: </strong>
                        {alt.whyEasier}
                      </p>
                    </div>

                    <div className="border-t border-slate-200 pt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 text-slate-500">
                        <span className="font-mono">Demand: {alt.demandScore}/100</span>
                        <span>·</span>
                        <span>{alt.intent}</span>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleUseAlternative(alt.keyword)}
                        className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap"
                      >
                        <Sparkles className="h-3 w-3" />
                        Use This Keyword
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}

      {/* Empty-State Guidance Before First Search */}
      {!result && !loading && (
        <section className="rounded-lg border border-slate-200 bg-white p-8 text-center space-y-2">
          <Globe className="h-6 w-6 text-blue-700 mx-auto" />
          <h2 className="text-sm font-semibold text-slate-900">
            Ready to mine Google, Yahoo, Bing/DuckDuckGo, and YouTube live
          </h2>
          <p className="text-xs text-slate-600 max-w-xl mx-auto leading-relaxed">
            Click <strong>Discover Live Keywords</strong> or pick any 1-click starter topic above. SignalPipe evaluates live rankability and surfaces rankable alternatives automatically.
          </p>
        </section>
      )}

      {/* Inline Gemini Keyword Series & Content Blueprint Studio */}
      <div ref={studioRef}>
        <KeywordSeriesStudio
          initialKeyword={studioKeyword || seedKeyword}
          platformSlug="search-engines"
          existingKeywords={
            result ? result.keywords.slice(0, 8).map((k) => k.keyword) : []
          }
        />
      </div>

      {/* Collapsible Optional Exact Search Volume Connector Guide */}
      <section className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <button
          type="button"
          onClick={() => setShowVolumeDocs((prev) => !prev)}
          className="w-full px-6 py-4 flex items-center justify-between text-left hover:bg-slate-50/70 transition-colors"
        >
          <div>
            <h2 className="text-xs font-semibold text-slate-900">
              Optional: Unlock Exact Monthly Search Volume &amp; CPC on Your Dokploy VPS
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Free rankability analysis and cross-engine demand work automatically today. Add DataForSEO credentials in server-side .env when you want exact monthly search volumes.
            </p>
          </div>
          {showVolumeDocs ? (
            <ChevronUp className="h-4 w-4 text-slate-500 shrink-0" />
          ) : (
            <ChevronDown className="h-4 w-4 text-slate-500 shrink-0" />
          )}
        </button>

        {showVolumeDocs && (
          <div className="border-t border-slate-200 p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 text-xs">
            <div className="lg:col-span-6 space-y-2.5 text-slate-700 leading-relaxed">
              <p className="font-semibold text-slate-900">How Monthly Volume Works</p>
              <p>
                Search engines provide live autocomplete suggestions for free, while exact monthly search counts and Cost-Per-Click (CPC) are supplied by paid keyword databases like <strong>DataForSEO</strong> (pay-as-you-go, pennies per query) or your own site&apos;s <strong>Google Search Console</strong> impressions.
              </p>
              <p>
                Once <span className="font-mono">DATAFORSEO_LOGIN</span> and{' '}
                <span className="font-mono">DATAFORSEO_PASSWORD</span> are added to your Dokploy environment variables, SignalPipe automatically enriches every discovered keyword table with real monthly Google volume &amp; CPC.
              </p>
            </div>

            <div className="lg:col-span-6 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-900">Dokploy .env Variables</span>
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard.writeText(dataForSeoEnvSnippet);
                    setCopiedEnv(true);
                    setTimeout(() => setCopiedEnv(false), 1800);
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  {copiedEnv ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copiedEnv ? 'Copied' : 'Copy .env'}
                </button>
              </div>
              <pre className="rounded-md bg-slate-950 p-4 font-mono text-xs text-slate-200 overflow-x-auto leading-relaxed">
                {dataForSeoEnvSnippet}
              </pre>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
