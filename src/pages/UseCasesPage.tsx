import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Plus, Trash2, Zap } from 'lucide-react';
import { KeywordSeriesStudio } from '../components/KeywordSeriesStudio.tsx';
import { PlatformTabBar } from '../components/PlatformTabBar.tsx';
import { api } from '../lib/api.ts';
import {
  getPlatformBySlug,
  PLATFORM_CATALOG,
  PLAYBOOK_TEMPLATES,
} from '../shared/catalog.ts';
import type {
  AutomationRuleRecord,
  MatchMode,
  PlaybookTemplate,
} from '../shared/types.ts';

export function UseCasesPage() {
  const { slug = 'reddit' } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const platform = getPlatformBySlug(slug) ?? PLATFORM_CATALOG[0];

  const [rules, setRules] = useState<AutomationRuleRecord[]>([]);
  const [selectedPlaybookId, setSelectedPlaybookId] = useState<string>(
    PLAYBOOK_TEMPLATES[0]?.id ?? 'pb-outbound-buyer'
  );

  // Builder state
  const [ruleName, setRuleName] = useState(`${platform.shortName} High-Intent Buyer Listener`);
  const [useCaseType, setUseCaseType] = useState('OUTBOUND_BUYER_DISCOVERY');
  const [matchMode, setMatchMode] = useState<MatchMode>('CONTAINS_ANY');
  const [scopeText, setScopeText] = useState('r/SaaS, r/marketing, ask_hn');
  const [includeKeywords, setIncludeKeywords] = useState<string[]>([
    'looking for recommendations',
    'best alternative to',
    'need help with',
  ]);
  const [excludeKeywords, setExcludeKeywords] = useState<string[]>(['hiring', 'spam', 'promo']);
  const [newIncludeKw, setNewIncludeKw] = useState('');
  const [newExcludeKw, setNewExcludeKw] = useState('');
  const [minIntentScore, setMinIntentScore] = useState(75);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const loadRules = async () => {
    try {
      const res = await api.getRules();
      setRules(res.rules);
    } catch {
      // Ignore transient error
    }
  };

  useEffect(() => {
    loadRules();
  }, []);

  const loadPlaybook = (pb: PlaybookTemplate) => {
    setSelectedPlaybookId(pb.id);
    setRuleName(pb.title);
    setUseCaseType(pb.useCaseType);
    setMatchMode(pb.matchMode);
    setScopeText(pb.targetScope.join(', '));
    setIncludeKeywords([...pb.includeKeywords]);
    setExcludeKeywords([...pb.excludeKeywords]);
    setMinIntentScore(pb.minIntentScore);
    setStatusMsg(`Loaded "${pb.title}" template into the rule builder.`);
    setErrorMsg(null);
  };

  const addIncludeKeyword = () => {
    const val = newIncludeKw.trim();
    if (!val || includeKeywords.includes(val)) return;
    setIncludeKeywords([...includeKeywords, val]);
    setNewIncludeKw('');
  };

  const addExcludeKeyword = () => {
    const val = newExcludeKw.trim();
    if (!val || excludeKeywords.includes(val)) return;
    setExcludeKeywords([...excludeKeywords, val]);
    setNewExcludeKw('');
  };

  const handleSaveRule = async (openLiveAfter: boolean) => {
    setErrorMsg(null);
    setStatusMsg(null);
    if (!ruleName.trim()) {
      setErrorMsg('Please enter a rule name.');
      return;
    }

    setSubmitting(true);
    try {
      await api.createRule({
        name: ruleName.trim(),
        platformSlug: platform.slug,
        useCaseType,
        triggerEvent: 'POST_SEARCH',
        matchMode,
        targetScope: scopeText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        includeKeywords,
        excludeKeywords,
        minIntentScore,
        isActive: true,
      });

      await loadRules();
      if (openLiveAfter) {
        navigate('/workspace/live');
      } else {
        setStatusMsg(`Rule "${ruleName.trim()}" saved and activated.`);
      }
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleRule = async (rule: AutomationRuleRecord) => {
    await api.toggleRule(rule.id, !rule.isActive);
    await loadRules();
  };

  const handleDeleteRule = async (id: string) => {
    await api.deleteRule(id);
    await loadRules();
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-200 pb-6">
        <div className="space-y-1.5 max-w-2xl">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Link
              to={`/platforms/${platform.slug}/data-schema`}
              className="inline-flex items-center gap-1 hover:text-slate-900"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Step 2: Data Schema
            </Link>
            <span>/</span>
            <span className="font-medium text-blue-700">
              Step 3 of 4 · Keyword Hunting Playbooks &amp; Rules
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Playbooks &amp; Keyword Hunting Rules
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            Load a 1-click listening playbook or define custom subreddits, tags, include/exclude keywords, and minimum Gemini AI intent thresholds.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <Link
            to={`/platforms/${platform.slug}`}
            className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
          >
            Open {platform.shortName} Tab
          </Link>
        </div>
      </div>

      <PlatformTabBar
        activeSlug={platform.slug}
        buildHref={(target) => `/platforms/${target}/use-cases`}
      />

      {/* Section 1: Pre-Built 1-Click Playbook Templates */}
      <section className="space-y-3">
        <div className="flex items-baseline justify-between">
          <h2 className="text-sm font-semibold text-slate-900">
            Pre-Built Playbook Templates (1-Click Load)
          </h2>
          <span className="text-xs text-slate-500">
            Click any template to populate the rule builder below
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5">
          {PLAYBOOK_TEMPLATES.map((pb, idx) => {
            const selected = selectedPlaybookId === pb.id;
            return (
              <button
                key={pb.id}
                type="button"
                onClick={() => loadPlaybook(pb)}
                className={`text-left rounded-lg border p-4 transition-colors flex flex-col justify-between gap-3 ${
                  selected
                    ? 'border-blue-700 bg-blue-50/40'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span className="font-mono">0{idx + 1}</span>
                    <span className="font-medium text-slate-700 font-mono tabular-nums">
                      Min Score {pb.minIntentScore}
                    </span>
                  </div>
                  <h3 className="text-xs font-semibold text-slate-900 leading-snug">
                    {pb.title}
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed line-clamp-3">
                    {pb.summary}
                  </p>
                </div>
                <span className="text-xs font-semibold text-blue-700">
                  {selected ? 'Loaded in Builder' : 'Load Template →'}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Section 2: Visual Keyword Hunting Rule Builder */}
      <section className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Keyword Hunting Rule Builder
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Target platform: <strong className="text-slate-800">{platform.name}</strong> · Scheduled REST API Polling
            </p>
          </div>
          <span className="font-mono text-xs text-slate-500">POST_SEARCH</span>
        </div>

        <div className="p-6 space-y-6">
          {errorMsg && (
            <div className="rounded-md border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-800">
              {errorMsg}
            </div>
          )}
          {statusMsg && (
            <div className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-900">
              {statusMsg}
            </div>
          )}

          {/* Row 1: Rule Name, Scope, Match Mode */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700">Rule Name</label>
              <input
                type="text"
                value={ruleName}
                onChange={(e) => setRuleName(e.target.value)}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700">
                Target Communities / Tags (comma-separated)
              </label>
              <input
                type="text"
                value={scopeText}
                onChange={(e) => setScopeText(e.target.value)}
                placeholder="r/SaaS, r/marketing, ask_hn, webmasters"
                className="w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700">
                Keyword Match Logic
              </label>
              <select
                value={matchMode}
                onChange={(e) => setMatchMode(e.target.value as MatchMode)}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                <option value="CONTAINS_ANY">Contains ANY keyword</option>
                <option value="EXACT_MATCH">Exact Match</option>
                <option value="CONTAINS_ALL">Contains ALL keywords</option>
              </select>
            </div>
          </div>

          {/* Row 2: Include & Exclude Keywords */}
          <div className="border-t border-slate-200 pt-6 grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-700">
                Include Hunt Keywords
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newIncludeKw}
                  onChange={(e) => setNewIncludeKw(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addIncludeKeyword();
                    }
                  }}
                  placeholder="Add keyword (e.g. best alternative to)"
                  className="flex-1 rounded-md border border-slate-300 px-3 py-1.5 text-xs text-slate-900"
                />
                <button
                  type="button"
                  onClick={addIncludeKeyword}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add
                </button>
              </div>
              <div className="flex flex-wrap gap-x-3 gap-y-1.5 pt-1 text-xs">
                {includeKeywords.map((kw) => (
                  <span key={kw} className="inline-flex items-center gap-1 font-mono text-slate-800">
                    {kw}
                    <button
                      type="button"
                      onClick={() =>
                        setIncludeKeywords(includeKeywords.filter((item) => item !== kw))
                      }
                      className="text-slate-400 hover:text-red-600"
                      aria-label={`Remove ${kw}`}
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-700">
                Exclude Words (Noise Filter)
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newExcludeKw}
                  onChange={(e) => setNewExcludeKw(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addExcludeKeyword();
                    }
                  }}
                  placeholder="Add word to skip"
                  className="flex-1 rounded-md border border-slate-300 px-3 py-1.5 text-xs text-slate-900"
                />
                <button
                  type="button"
                  onClick={addExcludeKeyword}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add
                </button>
              </div>
              <div className="flex flex-wrap gap-x-3 gap-y-1.5 pt-1 text-xs">
                {excludeKeywords.map((kw) => (
                  <span key={kw} className="inline-flex items-center gap-1 font-mono text-slate-600">
                    -{kw}
                    <button
                      type="button"
                      onClick={() =>
                        setExcludeKeywords(excludeKeywords.filter((item) => item !== kw))
                      }
                      className="text-slate-400 hover:text-red-600"
                      aria-label={`Remove exclude ${kw}`}
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Row 3: Intent Threshold + Save */}
          <div className="border-t border-slate-200 pt-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="space-y-1.5 flex-1 max-w-md">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-700">
                  Minimum Gemini AI Intent Score to Prioritize
                </span>
                <span className="font-mono tabular-nums font-semibold text-slate-900">
                  {minIntentScore} / 100
                </span>
              </div>
              <input
                type="range"
                min={40}
                max={95}
                step={5}
                value={minIntentScore}
                onChange={(e) => setMinIntentScore(Number(e.target.value))}
                className="w-full accent-blue-700"
              />
              <p className="text-[11px] text-slate-500">
                Posts scoring at or above this threshold are highlighted as high-intent leads in the Live Action Desk.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleSaveRule(false)}
                className="rounded-md border border-slate-300 bg-white px-4 py-2.5 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
              >
                Save Rule Only
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleSaveRule(true)}
                className="inline-flex items-center gap-2 rounded-md bg-blue-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 transition-colors whitespace-nowrap"
              >
                <Zap className="h-3.5 w-3.5" />
                {submitting ? 'Activating...' : 'Activate Rule & Open Live Action Desk'}
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Section 2b: Keyword Series & Post/Blog/Video Expander */}
      <KeywordSeriesStudio
        initialKeyword={includeKeywords[0] ?? ''}
        platformSlug={platform.slug}
        existingKeywords={includeKeywords}
        onAddKeywords={(newKws) => {
          const existingLower = new Set(includeKeywords.map((k) => k.toLowerCase()));
          const merged = [...includeKeywords];
          let addedCount = 0;
          for (const kw of newKws) {
            const clean = kw.trim();
            if (clean && !existingLower.has(clean.toLowerCase())) {
              existingLower.add(clean.toLowerCase());
              merged.push(clean);
              addedCount += 1;
            }
          }
          setIncludeKeywords(merged);
          if (addedCount > 0) {
            setStatusMsg(
              `Added ${addedCount} expanded keyword${addedCount > 1 ? 's' : ''} to Include Hunt Keywords.`
            );
          }
        }}
      />

      {/* Section 3: Active Rules Table */}
      <section className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">
            Configured Listening Rules ({rules.length})
          </h2>
          <span className="text-xs text-slate-500">
            Active rules filter and score incoming community &amp; LMS polls
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="py-3 px-6">Rule Name</th>
                <th className="py-3 px-4">Platform · Scope</th>
                <th className="py-3 px-4">Keywords</th>
                <th className="py-3 px-4">Min AI Score</th>
                <th className="py-3 px-4 text-right">Status &amp; Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {rules.map((rule) => (
                <tr key={rule.id} className="hover:bg-slate-50/70">
                  <td className="py-3.5 px-6 font-medium text-slate-900">{rule.name}</td>
                  <td className="py-3.5 px-4 text-slate-600 whitespace-nowrap">
                    {rule.platformSlug} ·{' '}
                    <span className="font-mono text-slate-500">
                      {rule.targetScope.slice(0, 2).join(', ') || 'All'}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 font-mono text-slate-700 max-w-xs truncate">
                    {rule.includeKeywords.join(', ') || 'All'}
                  </td>
                  <td className="py-3.5 px-4 text-slate-600 whitespace-nowrap font-mono tabular-nums">
                    &gt;= {rule.minIntentScore}/100
                  </td>
                  <td className="py-3.5 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => handleToggleRule(rule)}
                        className={`font-medium ${
                          rule.isActive ? 'text-emerald-700' : 'text-slate-500'
                        }`}
                      >
                        {rule.isActive ? 'Active' : 'Paused'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteRule(rule.id)}
                        className="text-slate-400 hover:text-red-600"
                        aria-label={`Delete ${rule.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
