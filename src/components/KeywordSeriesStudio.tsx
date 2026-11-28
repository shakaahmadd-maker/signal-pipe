import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileText,
  MessageSquare,
  Plus,
  Sparkles,
  Video,
} from 'lucide-react';
import { api } from '../lib/api.ts';
import type { KeywordSeriesResult } from '../shared/types.ts';

interface KeywordSeriesStudioProps {
  initialKeyword?: string;
  platformSlug?: string;
  existingKeywords?: string[];
  onAddKeywords?: (keywords: string[]) => void;
  compact?: boolean;
}

type ContentTab = 'post' | 'blog' | 'video';

export function KeywordSeriesStudio({
  initialKeyword = '',
  platformSlug,
  existingKeywords = [],
  onAddKeywords,
  compact = false,
}: KeywordSeriesStudioProps) {
  const [seedKeyword, setSeedKeyword] = useState(initialKeyword);
  const [productContext, setProductContext] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [series, setSeries] = useState<KeywordSeriesResult | null>(null);
  const [contentTab, setContentTab] = useState<ContentTab>('post');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    if (initialKeyword) {
      setSeedKeyword(initialKeyword);
    }
  }, [initialKeyword]);

  const handleExpand = async (overrideKeyword?: string) => {
    const target = (overrideKeyword ?? seedKeyword).trim();
    if (!target) {
      setErrorMsg('Enter a keyword to expand into related search questions and content ideas.');
      return;
    }
    if (overrideKeyword) {
      setSeedKeyword(overrideKeyword);
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await api.expandKeywordSeries(
        target,
        platformSlug,
        productContext.trim() || undefined
      );
      setSeries(res.series);
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const formatSeriesMarkdown = (data: KeywordSeriesResult): string => {
    return [
      `# Keyword Series & Content Plan: ${data.seedKeyword}`,
      `Platform Context: ${data.platformContext}`,
      '',
      `## Core Problem`,
      data.coreProblemSummary,
      '',
      `## Related Keywords to Hunt & Target`,
      ...data.relatedKeywords.map((kw) => `- ${kw}`),
      '',
      `## Questions People Ask`,
      ...data.askedQuestions.map(
        (q) =>
          `- **${q.question}** (${q.intentStage} · ${q.recommendedPlatform} · search: \`${q.searchKeyword}\`)`
      ),
      '',
      `## 1. Community Post (${data.contentBlueprints.communityPost.title})`,
      `Angle: ${data.contentBlueprints.communityPost.angle}`,
      ...data.contentBlueprints.communityPost.outlinePoints.map((pt, i) => `${i + 1}. ${pt}`),
      '',
      `## 2. Website SEO Blog (${data.contentBlueprints.seoBlog.title})`,
      `URL Slug: /blog/${data.contentBlueprints.seoBlog.slug}`,
      `Target Keyword: ${data.contentBlueprints.seoBlog.targetKeyword}`,
      ...data.contentBlueprints.seoBlog.h2Sections.map((h2) => `- H2: ${h2}`),
      '',
      `## 3. Short Video Script (Reels / Shorts)`,
      `Hook: ${data.contentBlueprints.shortVideo.hook}`,
      ...data.contentBlueprints.shortVideo.scriptBeats.map((b, i) => `${i + 1}. ${b}`),
      `Comment-to-DM Trigger Keyword: ${data.contentBlueprints.shortVideo.ctaCommentKeyword}`,
    ].join('\n');
  };

  const copyText = async (key: string, value: string) => {
    await navigator.clipboard.writeText(value);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  };

  const handleDownloadMd = () => {
    if (!series) return;
    const blob = new Blob([formatSeriesMarkdown(series)], {
      type: 'text/markdown;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const safeName = series.seedKeyword
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 40);
    a.download = `keyword-series-${safeName || 'plan'}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const lowerExisting = new Set(existingKeywords.map((k) => k.toLowerCase()));

  return (
    <section className="rounded-lg border border-slate-200 bg-white overflow-hidden">
      <div
        className={`px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 ${
          compact ? 'bg-white' : 'bg-slate-50/70'
        }`}
      >
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            Keyword Series &amp; Problem-to-Content Generator (Post · Blog · Video)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Expand any hunted keyword into related search terms, real audience questions, and ready-to-shoot Post, Website Blog, and Video briefs.
          </p>
        </div>

        {series && (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => copyText('all', formatSeriesMarkdown(series))}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              {copiedKey === 'all' ? (
                <Check className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copiedKey === 'all' ? 'Copied' : 'Copy Full Plan'}
            </button>
            <button
              type="button"
              onClick={handleDownloadMd}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              Export .md
            </button>
          </div>
        )}
      </div>

      <div className="p-6 space-y-6">
        {/* Input Row */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
          <div className="lg:col-span-5 space-y-1.5">
            <label className="block text-xs font-medium text-slate-700">
              Hunted Seed Keyword or Problem
            </label>
            <input
              type="text"
              value={seedKeyword}
              onChange={(e) => setSeedKeyword(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleExpand();
                }
              }}
              placeholder="e.g. best alternative to Zapier, webhook failed, pricing"
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-900"
            />
          </div>

          <div className="lg:col-span-4 space-y-1.5">
            <label className="block text-xs font-medium text-slate-700">
              Your Product / Niche Focus (optional)
            </label>
            <input
              type="text"
              value={productContext}
              onChange={(e) => setProductContext(e.target.value)}
              placeholder="e.g. Self-hosted automation & Meta lead hub"
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-900"
            />
          </div>

          <div className="lg:col-span-3">
            <button
              type="button"
              disabled={loading || !seedKeyword.trim()}
              onClick={() => handleExpand()}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-md bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {loading ? 'Expanding Series...' : 'Generate Keyword Series'}
            </button>
          </div>
        </div>

        {/* Quick-Pick from Existing Hunted Keywords */}
        {existingKeywords.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-xs border-t border-slate-100 pt-4">
            <span className="text-slate-500 font-medium">Quick-expand hunted keyword:</span>
            {existingKeywords.slice(0, 8).map((kw) => (
              <button
                key={kw}
                type="button"
                disabled={loading}
                onClick={() => handleExpand(kw)}
                className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-[11px] text-slate-700 hover:border-blue-600 hover:text-blue-700 disabled:opacity-50 transition-colors"
              >
                {kw}
              </button>
            ))}
          </div>
        )}

        {errorMsg && (
          <div className="rounded-md border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-900">
            {errorMsg}
          </div>
        )}

        {!series && !loading && (
          <div className="border-t border-slate-100 pt-5 text-xs text-slate-600 leading-relaxed">
            Enter or click any hunted keyword above. Gemini generates a series of related long-tail keywords, exact questions users ask on Reddit/Stack Exchange/Google, and a structured outline for a <strong className="text-slate-900">Community Post</strong>, <strong className="text-slate-900">Website SEO Blog</strong>, and <strong className="text-slate-900">Short Video Script</strong>.
          </div>
        )}

        {series && (
          <div className="space-y-6 border-t border-slate-200 pt-6">
            {/* Core Problem Summary */}
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <span className="font-semibold text-slate-900">
                  Seed: &ldquo;{series.seedKeyword}&rdquo;
                </span>
                <span>·</span>
                <span>{series.platformContext}</span>
                <span>·</span>
                <span className="font-mono tabular-nums">
                  {series.relatedKeywords.length} related keywords · {series.askedQuestions.length} user questions
                </span>
              </div>
              <p className="text-xs text-slate-700 leading-relaxed">
                {series.coreProblemSummary}
              </p>
            </div>

            {/* Related Keywords Series */}
            <div className="space-y-3 border-t border-slate-200 pt-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-slate-900">
                  1. Series of Related Keywords to Hunt &amp; Target
                </h3>
                <div className="flex items-center gap-3 text-xs">
                  <button
                    type="button"
                    onClick={() => copyText('keywords', series.relatedKeywords.join(', '))}
                    className="font-medium text-slate-600 hover:text-slate-900"
                  >
                    {copiedKey === 'keywords' ? 'Copied Keywords' : 'Copy All Keywords'}
                  </button>
                  {onAddKeywords && (
                    <button
                      type="button"
                      onClick={() => onAddKeywords(series.relatedKeywords)}
                      className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:text-blue-800"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add All to Hunting Rule
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {series.relatedKeywords.map((kw) => {
                  const alreadyAdded = lowerExisting.has(kw.toLowerCase());
                  return (
                    <div
                      key={kw}
                      className="flex items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs"
                    >
                      <span className="font-mono text-slate-800 truncate">{kw}</span>
                      {onAddKeywords ? (
                        <button
                          type="button"
                          disabled={alreadyAdded}
                          onClick={() => onAddKeywords([kw])}
                          className={`text-[11px] font-medium whitespace-nowrap shrink-0 ${
                            alreadyAdded
                              ? 'text-emerald-700'
                              : 'text-blue-700 hover:text-blue-800'
                          }`}
                        >
                          {alreadyAdded ? 'Added' : '+ Hunt'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => copyText(`kw_${kw}`, kw)}
                          className="text-[11px] font-medium text-slate-500 hover:text-slate-900 shrink-0"
                        >
                          {copiedKey === `kw_${kw}` ? 'Copied' : 'Copy'}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Real Questions People Ask */}
            <div className="space-y-3 border-t border-slate-200 pt-5">
              <h3 className="text-xs font-semibold text-slate-900">
                2. Questions People Ask Against This Keyword
              </h3>

              <div className="overflow-x-auto border border-slate-200 rounded-md">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-medium text-slate-500">
                      <th className="py-2.5 px-4">Question Asked</th>
                      <th className="py-2.5 px-4">Search Phrase</th>
                      <th className="py-2.5 px-4">Buyer Stage</th>
                      <th className="py-2.5 px-4">Channel</th>
                      {onAddKeywords && <th className="py-2.5 px-4 text-right">Rule</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {series.askedQuestions.map((q, idx) => {
                      const added = lowerExisting.has(q.searchKeyword.toLowerCase());
                      return (
                        <tr key={idx} className="hover:bg-slate-50/70">
                          <td className="py-2.5 px-4 font-medium text-slate-900 leading-snug">
                            {q.question}
                          </td>
                          <td className="py-2.5 px-4 font-mono text-[11px] text-slate-700">
                            {q.searchKeyword}
                          </td>
                          <td className="py-2.5 px-4 text-slate-600 whitespace-nowrap">
                            {q.intentStage}
                          </td>
                          <td className="py-2.5 px-4 text-slate-600 whitespace-nowrap">
                            {q.recommendedPlatform}
                          </td>
                          {onAddKeywords && (
                            <td className="py-2.5 px-4 text-right whitespace-nowrap">
                              <button
                                type="button"
                                disabled={added}
                                onClick={() => onAddKeywords([q.searchKeyword])}
                                className={`font-medium ${
                                  added ? 'text-emerald-700' : 'text-blue-700 hover:text-blue-800'
                                }`}
                              >
                                {added ? 'Added' : '+ Hunt'}
                              </button>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Post / Blog / Video Content Blueprints */}
            <div className="space-y-4 border-t border-slate-200 pt-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-xs font-semibold text-slate-900">
                  3. Content Blueprints Against This Problem
                </h3>

                <div className="inline-flex items-center gap-1 rounded-md bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => setContentTab('post')}
                    className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      contentTab === 'post'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <MessageSquare className="h-3.5 w-3.5" />
                    Community Post
                  </button>
                  <button
                    type="button"
                    onClick={() => setContentTab('blog')}
                    className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      contentTab === 'blog'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <FileText className="h-3.5 w-3.5" />
                    Website SEO Blog
                  </button>
                  <button
                    type="button"
                    onClick={() => setContentTab('video')}
                    className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      contentTab === 'video'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Video className="h-3.5 w-3.5" />
                    Short Video Script
                  </button>
                </div>
              </div>

              {contentTab === 'post' && (
                <div className="rounded-md border border-slate-200 bg-slate-50/50 p-5 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-[11px] font-medium text-slate-500">
                        Value-First Reddit / Discourse / Bluesky Post
                      </p>
                      <h4 className="text-sm font-semibold text-slate-900 mt-0.5">
                        {series.contentBlueprints.communityPost.title}
                      </h4>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        copyText(
                          'post',
                          `${series.contentBlueprints.communityPost.title}\n\nAngle: ${series.contentBlueprints.communityPost.angle}\n\n${series.contentBlueprints.communityPost.outlinePoints
                            .map((p, i) => `${i + 1}. ${p}`)
                            .join('\n')}`
                        )
                      }
                      className="text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap"
                    >
                      {copiedKey === 'post' ? 'Copied' : 'Copy Post Brief'}
                    </button>
                  </div>
                  <p className="text-xs text-slate-700">
                    <span className="font-medium text-slate-900">Angle: </span>
                    {series.contentBlueprints.communityPost.angle}
                  </p>
                  <ol className="list-decimal pl-5 space-y-1.5 text-xs text-slate-700 leading-relaxed">
                    {series.contentBlueprints.communityPost.outlinePoints.map((pt, i) => (
                      <li key={i}>{pt}</li>
                    ))}
                  </ol>
                </div>
              )}

              {contentTab === 'blog' && (
                <div className="rounded-md border border-slate-200 bg-slate-50/50 p-5 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-0.5">
                      <p className="text-[11px] font-mono text-slate-500">
                        /blog/{series.contentBlueprints.seoBlog.slug} · Target:{' '}
                        {series.contentBlueprints.seoBlog.targetKeyword}
                      </p>
                      <h4 className="text-sm font-semibold text-slate-900">
                        {series.contentBlueprints.seoBlog.title}
                      </h4>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        copyText(
                          'blog',
                          `# ${series.contentBlueprints.seoBlog.title}\nSlug: /blog/${series.contentBlueprints.seoBlog.slug}\nPrimary Keyword: ${series.contentBlueprints.seoBlog.targetKeyword}\n\n${series.contentBlueprints.seoBlog.h2Sections
                            .map((h) => `## ${h}`)
                            .join('\n\n')}`
                        )
                      }
                      className="text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap"
                    >
                      {copiedKey === 'blog' ? 'Copied' : 'Copy Blog Outline'}
                    </button>
                  </div>
                  <ol className="list-decimal pl-5 space-y-1.5 text-xs text-slate-700 leading-relaxed">
                    {series.contentBlueprints.seoBlog.h2Sections.map((sec, i) => (
                      <li key={i}>{sec}</li>
                    ))}
                  </ol>
                </div>
              )}

              {contentTab === 'video' && (
                <div className="rounded-md border border-slate-200 bg-slate-50/50 p-5 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-[11px] font-medium text-slate-500">
                        IG Reels / YouTube Shorts · Meta Comment-to-DM Keyword:{' '}
                        <span className="font-mono font-semibold text-blue-700">
                          {series.contentBlueprints.shortVideo.ctaCommentKeyword}
                        </span>
                      </p>
                      <h4 className="text-sm font-semibold text-slate-900 mt-0.5">
                        Hook: &ldquo;{series.contentBlueprints.shortVideo.hook}&rdquo;
                      </h4>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        copyText(
                          'video',
                          `Hook: ${series.contentBlueprints.shortVideo.hook}\n\n${series.contentBlueprints.shortVideo.scriptBeats
                            .map((b, i) => `Beat ${i + 1}: ${b}`)
                            .join('\n')}\n\nCTA: Comment "${series.contentBlueprints.shortVideo.ctaCommentKeyword}" for the full solution.`
                        )
                      }
                      className="text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap"
                    >
                      {copiedKey === 'video' ? 'Copied' : 'Copy Script'}
                    </button>
                  </div>
                  <ol className="list-decimal pl-5 space-y-1.5 text-xs text-slate-700 leading-relaxed">
                    {series.contentBlueprints.shortVideo.scriptBeats.map((beat, i) => (
                      <li key={i}>{beat}</li>
                    ))}
                  </ol>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
