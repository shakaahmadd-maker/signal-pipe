import { useEffect, useState } from 'react';
import { Check, Copy, Download, RefreshCw, Sparkles } from 'lucide-react';
import { KeywordSeriesStudio } from '../components/KeywordSeriesStudio.tsx';
import { api } from '../lib/api.ts';
import type { GeneratedAdCopy, PainPointCluster } from '../shared/types.ts';

export function AnalyticsPage() {
  const [loading, setLoading] = useState(true);
  const [metrics, setMetrics] = useState({
    totalCaptured: 0,
    commentToDmTriggers: 0,
    replyRate: 0,
    n8nForwarded: 0,
    avgIntentScore: 0,
  });
  const [channelBreakdown, setChannelBreakdown] = useState<
    Array<{
      slug: string;
      name: string;
      channelType: string;
      capturedCount: number;
      avgIntentScore: number;
      autoRepliedCount: number;
      sentToN8nCount: number;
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
      '## Meta Ads',
      '### Hooks',
      ...copy.metaAds.hooks.map((h) => `- ${h}`),
      '',
      '### Primary Text',
      ...copy.metaAds.primaryTexts.map((t, i) => `${i + 1}. ${t}`),
      '',
      `CTA: ${copy.metaAds.callToAction}`,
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
    a.download = `signalpipe-ad-copy-${new Date().toISOString().slice(0, 10)}.md`;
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
            Step 5 · Cross-Platform Funnel &amp; Ad Copy Generator
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Inbound + Outbound Funnel Intelligence
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            Measure Comment-to-DM conversion velocity, track leads routed into n8n/WhatsApp, and transform clustered audience pain points into ready-to-launch Google Ads, Meta Ads, and SEO outlines.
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
          <p className="text-xs font-medium text-slate-500">Comment-to-DM Triggers</p>
          <p className="font-mono tabular-nums text-3xl font-bold text-slate-900">
            {loading ? '—' : metrics.commentToDmTriggers}
          </p>
          <p className="text-xs text-slate-500">
            IG &amp; Facebook Page comment webhooks
          </p>
        </div>

        <div className="p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500">DM &amp; Lead Reply Rate</p>
          <p className="font-mono tabular-nums text-3xl font-bold text-slate-900">
            {loading ? '—' : `${metrics.replyRate}%`}
          </p>
          <p className="text-xs text-slate-500">
            Within 7-day Private Reply &amp; 24h DM windows
          </p>
        </div>

        <div className="p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500">Sent to n8n / WhatsApp</p>
          <p className="font-mono tabular-nums text-3xl font-bold text-emerald-700">
            {loading ? '—' : metrics.n8nForwarded}
          </p>
          <p className="text-xs text-slate-500">
            Qualified webhook dispatches &amp; escalations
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
            Channel Conversion &amp; Rate-Limit Health
          </h2>
          <span className="text-xs text-slate-500">Active Inbound &amp; Outbound Connectors</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="py-3 px-6">Channel</th>
                <th className="py-3 px-4">Mode</th>
                <th className="py-3 px-4 text-right">Captured</th>
                <th className="py-3 px-4 text-right">Avg. Intent</th>
                <th className="py-3 px-4 text-right">Auto-Replied</th>
                <th className="py-3 px-4 text-right">n8n Routed</th>
                <th className="py-3 px-6 text-right">Rate-Limit Headroom</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {channelBreakdown.map((row) => (
                <tr key={row.slug} className="hover:bg-slate-50/70">
                  <td className="py-3.5 px-6 font-medium text-slate-900">{row.name}</td>
                  <td className="py-3.5 px-4 text-slate-600 whitespace-nowrap">
                    {row.channelType === 'INBOUND_WEBHOOK' ? 'Inbound Webhook' : 'Outbound API'}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-900">
                    {row.capturedCount}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-900">
                    {row.avgIntentScore}/100
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700">
                    {row.autoRepliedCount}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums text-emerald-700 font-medium">
                    {row.sentToN8nCount}
                  </td>
                  <td className="py-3.5 px-6 text-right font-mono tabular-nums text-slate-600">
                    {row.rateLimitRemaining !== null && row.rateLimitMax !== null
                      ? `${row.rateLimitRemaining.toLocaleString()} / ${row.rateLimitMax.toLocaleString()}`
                      : 'Nominal'}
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
                Click &ldquo;Generate Ads &amp; SEO Outline&rdquo; above to synthesize the selected cluster&apos;s verbatim quotes into character-counted Google Search Ads, Meta Ads primary copy, and a structured SEO article brief.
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

              {/* Meta Ads */}
              <div className="pt-6 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-slate-900">
                    Meta Ads (Hooks &amp; Primary Text)
                  </h3>
                  <span className="text-xs font-medium text-blue-700">
                    CTA: {generatedCopy.metaAds.callToAction}
                  </span>
                </div>
                <div className="space-y-2">
                  <p className="text-[11px] font-medium text-slate-500">Opening Hooks</p>
                  <ul className="list-disc pl-5 space-y-1 text-xs text-slate-800">
                    {generatedCopy.metaAds.hooks.map((hook, i) => (
                      <li key={i}>{hook}</li>
                    ))}
                  </ul>
                </div>
                <div className="space-y-2">
                  <p className="text-[11px] font-medium text-slate-500">
                    Primary Text Variations
                  </p>
                  {generatedCopy.metaAds.primaryTexts.map((txt, i) => (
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
        initialKeyword={selectedCluster?.theme ?? 'webhook automation alternative'}
      />
    </div>
  );
}
