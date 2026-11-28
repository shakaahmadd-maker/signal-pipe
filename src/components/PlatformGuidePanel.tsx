import { useState } from 'react';
import {
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  Rocket,
  Webhook,
} from 'lucide-react';
import { getPlatformGuide } from '../shared/platformGuides.ts';

interface PlatformGuidePanelProps {
  slug: string;
  platformShortName: string;
  onOpenMetaDrawer: () => void;
  onJumpToSubTab: (tab: 'overview' | 'schema' | 'rules' | 'inbox') => void;
}

export function PlatformGuidePanel({
  slug,
  platformShortName,
  onOpenMetaDrawer,
  onJumpToSubTab,
}: PlatformGuidePanelProps) {
  const guide = getPlatformGuide(slug);
  const [checkedSteps, setCheckedSteps] = useState<Record<string, boolean>>({});
  const [copiedEnv, setCopiedEnv] = useState(false);

  if (!guide) return null;

  const isMeta = slug === 'instagram-graph' || slug === 'facebook-pages';
  const totalChecklist = guide.goLiveChecklist.length;
  const completedCount = guide.goLiveChecklist.filter((c) => checkedSteps[c.id]).length;

  const toggleStep = (id: string) => {
    setCheckedSteps((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleCopyEnv = async () => {
    await navigator.clipboard.writeText(guide.requiredEnvSnippet);
    setCopiedEnv(true);
    setTimeout(() => setCopiedEnv(false), 1800);
  };

  return (
    <div className="space-y-6">
      {/* Intro & Quick Actions */}
      <section className="rounded-lg border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="space-y-1.5 max-w-3xl">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <BookOpen className="h-3.5 w-3.5 text-blue-700 shrink-0" />
              <span className="font-semibold text-slate-800">
                {platformShortName} Operator Guide &amp; Go-Live Playbook
              </span>
              <span aria-hidden="true">·</span>
              <span
                className={`font-semibold ${
                  guide.launchStatus === 'Connect Today (Meta)'
                    ? 'text-blue-700'
                    : guide.launchStatus === 'Works Out-of-the-Box'
                    ? 'text-emerald-700'
                    : 'text-slate-600'
                }`}
              >
                {guide.launchStatus}
              </span>
            </div>
            <p className="text-sm text-slate-700 leading-relaxed">{guide.overview}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {isMeta && (
              <button
                type="button"
                onClick={onOpenMetaDrawer}
                className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap"
              >
                <Webhook className="h-3.5 w-3.5" />
                Open Meta Webhook Drawer
              </button>
            )}
            <button
              type="button"
              onClick={() => onJumpToSubTab('rules')}
              className="rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
            >
              Configure Rules
            </button>
            <button
              type="button"
              onClick={() => onJumpToSubTab('inbox')}
              className="rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
            >
              Open Leads
            </button>
          </div>
        </div>
      </section>

      {/* 2-Column Split: How to Use + Practical Team Use Cases */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <section className="xl:col-span-7 rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 bg-slate-50/70">
            <h3 className="text-sm font-semibold text-slate-900">
              How to Use {platformShortName} Inside SignalPipe
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Follow these steps inside this tab from initial setup to live lead replies
            </p>
          </div>

          <div className="divide-y divide-slate-100">
            {guide.howToUseSteps.map((step) => (
              <div key={step.title} className="px-6 py-4 space-y-1.5">
                <h4 className="text-sm font-semibold text-slate-900">{step.title}</h4>
                <p className="text-xs text-slate-600 leading-relaxed">{step.detail}</p>
                {step.actionHint && (
                  <p className="text-xs font-medium text-blue-700">{step.actionHint}</p>
                )}
              </div>
            ))}
          </div>
        </section>

        <section className="xl:col-span-5 rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 bg-slate-50/70">
            <h3 className="text-sm font-semibold text-slate-900">
              How Your Team Can Use It (Real Workflows)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Practical campaigns and daily revenue workflows for {platformShortName}
            </p>
          </div>

          <div className="divide-y divide-slate-100">
            {guide.teamUseCases.map((uc) => (
              <div key={uc.title} className="px-6 py-4 space-y-2 text-xs">
                <h4 className="text-sm font-semibold text-slate-900">{uc.title}</h4>
                <p className="text-slate-600 leading-relaxed">
                  <span className="font-semibold text-slate-800">Scenario: </span>
                  {uc.scenario}
                </p>
                <p className="text-slate-700 leading-relaxed">
                  <span className="font-semibold text-emerald-700">Outcome: </span>
                  {uc.outcome}
                </p>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Go-Live Checklist + Dokploy .env Block */}
      <section className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Rocket className="h-4 w-4 text-blue-700 shrink-0" />
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                How to Make {platformShortName} Live on Your Dokploy VPS
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Check off each step as you complete your production connection
              </p>
            </div>
          </div>

          <span className="font-mono tabular-nums text-xs font-semibold text-slate-700">
            {completedCount} / {totalChecklist} completed
          </span>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-12 divide-y xl:divide-y-0 xl:divide-x divide-slate-200">
          {/* Interactive Checklist */}
          <div className="xl:col-span-7 divide-y divide-slate-100">
            {guide.goLiveChecklist.map((item, idx) => {
              const checked = Boolean(checkedSteps[item.id]);
              return (
                <label
                  key={item.id}
                  className="flex items-start gap-3.5 px-6 py-4 cursor-pointer hover:bg-slate-50 transition-colors"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleStep(item.id)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-700"
                  />
                  <div className="flex-1 min-w-0 space-y-1">
                    <p
                      className={`text-sm font-semibold ${
                        checked ? 'line-through text-slate-400' : 'text-slate-900'
                      }`}
                    >
                      {idx + 1}. {item.title}
                    </p>
                    <p className="text-xs text-slate-600 leading-relaxed">{item.detail}</p>
                    {item.envVars && item.envVars.length > 0 && (
                      <p className="font-mono text-[11px] text-blue-700 pt-0.5">
                        Env vars: {item.envVars.join(', ')}
                      </p>
                    )}
                  </div>
                </label>
              );
            })}
          </div>

          {/* Right: Dokploy .env Snippet + Live Verification Tests */}
          <div className="xl:col-span-5 p-6 space-y-5 bg-slate-50/40">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-semibold text-slate-900">
                  Dokploy Environment Variables
                </h4>
                <button
                  type="button"
                  onClick={handleCopyEnv}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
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
                {guide.requiredEnvSnippet}
              </pre>
            </div>

            <div className="space-y-2.5 pt-2 border-t border-slate-200">
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" />
                <h4 className="text-xs font-semibold text-slate-900">
                  Confirm Live Connection
                </h4>
              </div>
              <ol className="list-decimal pl-5 space-y-1.5 text-xs text-slate-700 leading-relaxed">
                {guide.verificationSteps.map((v, i) => (
                  <li key={i}>{v}</li>
                ))}
              </ol>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
