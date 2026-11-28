import { useEffect, useState } from 'react';
import { Check, Copy, Download, RefreshCw, Sparkles } from 'lucide-react';
import { KeywordSeriesStudio } from '../components/KeywordSeriesStudio.tsx';
import { api } from '../lib/api.ts';
import type { GeneratedAdCopy, PainPointCluster } from '../shared/types.ts';

export function AnalyticsPage() {
  const [loading, setLoading] = useState(true);
  const [metrics, setMetrics] = useState({
    totalCaptured: 0,
    highIntentLeads: 0,
    replyRate: 0,
    activePainClusters: 0,
    avgIntentScore: 0,
  });
  const [channelBreakdown, setChannelBreakdown] = useState<
    Array<{
      slug: string;
      name: string;
      connectionMode: string;
      capturedCount: number;
      avgIntentScore: number;
      repliedCount: number;
      highIntentCount: number;
      rateLimitRemaining: number | null;
      rateLimitMax: number | null;
    }>
  >([]);
  const [clusters, setClusters] = useState<PainPointCluster[]>([]);
  const [selectedClusterId, setSelectedClusterId] = useState<string | null>(null);
  const [generatedCopy, setGeneratedCopy] = useState<GeneratedAdCopy | null>(null);

  const [reclustering, setReclustering] = useState(false);
  const [generatingCopy, setGeneratingCopy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedCopy, setCopiedCopy] = useState(false);

  useEffect(() => {
    api
      .getAnalytics()
      .then((res) => {
        setMetrics(res.metrics);
        setChannelBreakdown(res.channelBreakdown);
        setClusters(res.painPointClusters);
        if (res.painPointClusters[0]) {
          setSelectedClusterId(res.painPointClusters[0].id);
        }
      })
      .catch((err) => setErrorMsg((err as Error).message))
      .finally(() => setLoading(false));
  }, []);

  const selectedCluster =
    clusters.find((c) => c.id === selectedClusterId) ?? clusters[0] ?? null;

  const handleRecluster = async () => {
    setReclustering(true);
    setErrorMsg(null);
    try {
      const res = await api.reclusterPainPoints();
      setClusters(res.painPointClusters);
      if (res.painPointClusters[0]) {
        setSelectedClusterId(res.painPointClusters[0].id);
      }
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setReclustering(false);
    }
  };

  const handleGenerateCopy = async () => {
    if (!selectedCluster) return;
    setGeneratingCopy(true);
    setErrorMsg(null);
    try {
      const res = await api.generateAdCopy(
        selectedCluster.theme,
        selectedCluster.sampleQuotes
      );
      setGeneratedCopy(res.copy);
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setGeneratingCopy(false);
    }
  };

  const formatCopyAsMarkdown = (copy: GeneratedAdCopy): string => {
    return [
      `# Marketing Assets — ${copy.clusterTheme}`,
      '',
      '## Google Search Ads',
      '### Headlines (<= 30 chars)',
      ...copy.googleSearchAds.headlines.map((h) => `- ${h}`),
      '',
      '### Descriptions (<= 90 chars)',
      ...copy.googleSearchAds.descriptions.map((d) => `- ${d}`),
      '',
      '## Social Video & Post Campaign (YouTube / LinkedIn / X)',
      '### Hooks',
      ...copy.socialCampaign.hooks.map((h) => `- ${h}`),
      '',
      '### Primary Copy',
      ...copy.socialCampaign.primaryTexts.map((t, i) => `${i + 1}. ${t}`),
      '',
      `CTA: ${copy.socialCampaign.callToAction}`,
      '',
      '## SEO Article Outline',
      `Title: ${copy.seoOutline.title}`,
      `Target Keywords: ${copy.seoOutline.targetKeywords.join(', ')}`,
      '### H2 Sections',
      ...copy.seoOutline.h2Sections.map((s) => `- ${s}`),
    ].join('\n');
  };

  const handleCopyMarkdown = async () => {
    if (!generatedCopy) return;
    await navigator.clipboard.writeText(formatCopyAsMarkdown(generatedCopy));
    setCopiedCopy(true);
    setTimeout(() => setCopiedCopy(false), 1800);
  };

  const handleDownloadMarkdown = () => {
    if (!generatedCopy) return;
    const blob = new Blob([formatCopyAsMarkdown(generatedCopy)], {
      type: 'text/markdown;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `signalpipe-campaign-copy-${new Date().toISOString().slice(0, 10)}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 pb-6">
        <div className="space-y-1.5 max-w-2xl">
          <p className="text-xs font-medium text-blue-700">
            Step 5 · Cross-Platform Funnel &amp; Content Intelligence
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Community, LMS &amp; Search Funnel Intelligence
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            Track high-intent buying signals across Reddit, Hacker News, Stack Exchange, Lemmy/Discourse, and Open LMS, then convert clustered audience pain points into Google Search Ads, YouTube/LinkedIn hooks, and SEO outlines.
          </p>
        </div>

        <button
          type="button"
          disabled={reclustering}
          onClick={handleRecluster}
          className="inline-flex items-center gap-2 rounded-md border border-slate-300 bg-white px-4 py-2.5 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${reclustering ? 'animate-spin' : ''}`} />
          {reclustering ? 'Clustering with Gemini...' : 'Re-Cluster Pain Points with Gemini'}
        </button>
      </div>

      {errorMsg && (
        <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-900">
          {errorMsg}
        </div>
      )}

      {/* 4-Column Full-Width KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 rounded-lg border border-slate-200 bg-white divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        <div className="p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500">High-Intent Leads (&gt;= 80)</p>
          <p className="font-mono tabular-nums text-3xl font-bold text-slate-900">
            {loading ? '—' : metrics.highIntentLeads}
          </p>
          <p className="text-xs text-slate-500">
            Active buying &amp; tool-switching discussions
          </p>
        </div>

        <div className="p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500">Community Reply Rate</p>
          <p className="font-mono tabular-nums text-3xl font-bold text-slate-900">
            {loading ? '—' : `${metrics.replyRate}%`}
          </p>
          <p className="text-xs text-slate-500">
            Threads answered or logged in Action Desk
          </p>
        </div>

        <div className="p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500">Recurring Pain Clusters</p>
          <p className="font-mono tabular-nums text-3xl font-bold text-emerald-700">
            {loading ? '—' : metrics.activePainClusters}
          </p>
          <p className="text-xs text-slate-500">
            Themes ready for Google Ads, blogs &amp; video
          </p>
        </div>

        <div className="p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500">Avg. AI Intent Score</p>
          <p className="font-mono tabular-nums text-3xl font-bold text-blue-700">
            {loading ? '—' : `${metrics.avgIntentScore}/100`}
          </p>
          <p className="text-xs text-slate-500">
            Across {metrics.totalCaptured} total captured signals
          </p>
        </div>
      </section>

      {/* Channel Funnel & Rate Limit Table */}
      <section className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">
            Channel Signal Volume &amp; Rate-Limit Health
          </h2>
          <span className="text-xs text-slate-500">Active Community &amp; Open LMS Connectors</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="py-3 px-6">Channel</th>
                <th className="py-3 px-4">Connection</th>
                <th className="py-3 px-4 text-right">Captured</th>
                <th className="py-3 px-4 text-right">Avg. Intent</th>
                <th className="py-3 px-4 text-right">High-Intent</th>
                <th className="py-3 px-4 text-right">Replied</th>
                <th className="py-3 px-6 text-right">Rate-Limit Headroom</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {channelBreakdown.map((row) => (
                <tr key={row.slug} className="hover:bg-slate-50/70">
                  <td className="py-3.5 px-6 font-medium text-slate-900">{row.name}</td>
                  <td className="py-3.5 px-4 text-slate-600 whitespace-nowrap">
                    {row.connectionMode}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-900">
                    {row.capturedCount}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-900">
                    {row.avgIntentScore}/100
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums text-emerald-700 font-medium">
                    {row.highIntentCount}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700">
                    {row.repliedCount}
                  </td>
                  <td className="py-3.5 px-6 text-right font-mono tabular-nums text-slate-600">
                    {row.rateLimitRemaining !== null && row.rateLimitMax !== null
                      ? `${row.rateLimitRemaining.toLocaleString()} / ${row.rateLimitMax.toLocaleString()}`
                      : 'Open API'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Pain Point Clusters + 1-Click Ad & SEO Copy Exporter */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Clustered Audience Pain Points */}
        <section className="xl:col-span-5 rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 bg-slate-50/70">
            <h2 className="text-sm font-semibold text-slate-900">
              Top Recurring Audience Pain Points
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Select a cluster to convert verbatim buyer language into ads &amp; SEO briefs
            </p>
          </div>

          <div className="divide-y divide-slate-200">
            {clusters.map((cluster) => {
              const selected = selectedCluster?.id === cluster.id;
              return (
                <button
                  key={cluster.id}
                  type="button"
                  onClick={() => setSelectedClusterId(cluster.id)}
                  className={`w-full text-left p-5 transition-colors space-y-2 ${
                    selected ? 'bg-blue-50/60' : 'bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                    <span>{cluster.channels.join(' · ')}</span>
                    <span className="font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                      {cluster.frequency} mentions · {cluster.avgIntentScore}/100
                    </span>
                  </div>
                  <h3 className="text-sm font-semibold text-slate-900">{cluster.theme}</h3>
                  <p className="text-xs text-slate-600 leading-relaxed">{cluster.summary}</p>
                  <div className="pt-1 space-y-1">
                    {cluster.sampleQuotes.slice(0, 2).map((q, idx) => (
                      <p key={idx} className="text-xs italic text-slate-500">
                        &ldquo;{q}&rdquo;
                      </p>
                    ))}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Right: 1-Click Ad & Content Exporter */}
        <section className="xl:col-span-7 rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                1-Click Ad &amp; SEO Content Exporter
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {selectedCluster
                  ? `Active theme: ${selectedCluster.theme}`
                  : 'Select a pain-point cluster'}
              </p>
            </div>

            <div className="flex items-center gap-2">
              {generatedCopy && (
                <>
                  <button
                    type="button"
                    onClick={handleCopyMarkdown}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                  >
                    {copiedCopy ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    {copiedCopy ? 'Copied' : 'Copy All'}
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadMarkdown}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Export .md
                  </button>
                </>
              )}

              <button
                type="button"
                disabled={generatingCopy || !selectedCluster}
                onClick={handleGenerateCopy}
                className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {generatingCopy ? 'Generating with Gemini...' : 'Generate Ads & SEO Outline'}
              </button>
            </div>
          </div>

          {!generatedCopy ? (
            <div className="p-10 text-center space-y-3">
              <p className="text-sm font-semibold text-slate-900">
                Turn real audience phrasing into launch-ready campaigns
              </p>
              <p className="text-xs text-slate-600 max-w-md mx-auto leading-relaxed">
                Click &ldquo;Generate Ads &amp; SEO Outline&rdquo; above to synthesize the selected cluster&apos;s verbatim quotes into character-counted Google Search Ads, YouTube/LinkedIn/X hooks, and a structured SEO article brief.
              </p>
            </div>
          ) : (
            <div className="p-6 space-y-6 divide-y divide-slate-200">
              {/* Google Search Ads */}
              <div className="space-y-3">
                <h3 className="text-xs font-semibold text-slate-900">
                  Google Search Ads (Headlines &amp; Descriptions)
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-medium text-slate-500">
                      Headlines (target &lt;= 30 chars)
                    </p>
                    <ul className="space-y-1.5 text-xs">
                      {generatedCopy.googleSearchAds.headlines.map((h, i) => (
                        <li
                          key={i}
                          className="flex items-center justify-between gap-2 border-b border-slate-100 pb-1.5"
                        >
                          <span className="text-slate-900 font-medium">{h}</span>
                          <span className="font-mono tabular-nums text-[11px] text-slate-400">
                            {h.length}c
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="space-y-1.5">
                    <p className="text-[11px] font-medium text-slate-500">
                      Descriptions (target &lt;= 90 chars)
                    </p>
                    <ul className="space-y-2 text-xs">
                      {generatedCopy.googleSearchAds.descriptions.map((d, i) => (
                        <li
                          key={i}
                          className="flex items-start justify-between gap-2 border-b border-slate-100 pb-2"
                        >
                          <span className="text-slate-700 leading-relaxed">{d}</span>
                          <span className="font-mono tabular-nums text-[11px] text-slate-400 shrink-0">
                            {d.length}c
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>

              {/* YouTube / LinkedIn / X Social Hooks & Copy */}
              <div className="pt-6 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-slate-900">
                    YouTube / LinkedIn / X Social Hooks &amp; Copy
                  </h3>
                  <span className="text-xs font-medium text-blue-700">
                    CTA: {generatedCopy.socialCampaign.callToAction}
                  </span>
                </div>
                <div className="space-y-2">
                  <p className="text-[11px] font-medium text-slate-500">Opening Hooks</p>
                  <ul className="list-disc pl-5 space-y-1 text-xs text-slate-800">
                    {generatedCopy.socialCampaign.hooks.map((hook, i) => (
                      <li key={i}>{hook}</li>
                    ))}
                  </ul>
                </div>
                <div className="space-y-2">
                  <p className="text-[11px] font-medium text-slate-500">
                    Primary Copy Variations
                  </p>
                  {generatedCopy.socialCampaign.primaryTexts.map((txt, i) => (
                    <p
                      key={i}
                      className="rounded-md bg-slate-50 border border-slate-200 p-3 text-xs text-slate-700 leading-relaxed"
                    >
                      {txt}
                    </p>
                  ))}
                </div>
              </div>

              {/* SEO Outline */}
              <div className="pt-6 space-y-3">
                <h3 className="text-xs font-semibold text-slate-900">
                  SEO Landing Page / Article Outline
                </h3>
                <p className="text-sm font-semibold text-slate-900">
                  {generatedCopy.seoOutline.title}
                </p>
                <p className="text-xs text-slate-600">
                  <span className="font-medium text-slate-800">Target Keywords: </span>
                  {generatedCopy.seoOutline.targetKeywords.join(' · ')}
                </p>
                <ol className="list-decimal pl-5 space-y-1.5 text-xs text-slate-700">
                  {generatedCopy.seoOutline.h2Sections.map((sec, i) => (
                    <li key={i}>{sec}</li>
                  ))}
                </ol>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Keyword Series & Post / Blog / Video Generator */}
      <KeywordSeriesStudio
        initialKeyword={selectedCluster?.theme ?? 'self-hosted analytics alternative'}
      />
    </div>
  );
}
