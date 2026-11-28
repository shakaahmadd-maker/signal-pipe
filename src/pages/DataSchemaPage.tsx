import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check, Copy, ShieldCheck } from 'lucide-react';
import { PlatformTabBar } from '../components/PlatformTabBar.tsx';
import { api } from '../lib/api.ts';
import { getPlatformBySlug, PLATFORM_CATALOG } from '../shared/catalog.ts';

function filterSamplePayload(
  payload: Record<string, unknown>,
  enabledFields: Set<string>,
  allFieldKeys: string[]
): Record<string, unknown> {
  // Show a clean, truthful representation of captured fields alongside metadata
  const disabled = allFieldKeys.filter((k) => !enabledFields.has(k));
  if (disabled.length === 0) {
    return payload;
  }

  const prune = (obj: unknown, pathPrefix = ''): unknown => {
    if (Array.isArray(obj)) {
      return obj.map((el) => prune(el, pathPrefix));
    }
    if (obj && typeof obj === 'object') {
      const out: Record<string, unknown> = {};
      for (const [key, val] of Object.entries(obj as Record<string, unknown>)) {
        const isDisabledDirect = disabled.some((d) => {
          const leaf = d.split('.').pop();
          return d === key || leaf === key || `${pathPrefix}${key}` === d;
        });
        if (isDisabledDirect) {
          continue;
        }
        out[key] = prune(val, pathPrefix ? `${pathPrefix}.${key}` : key);
      }
      return out;
    }
    return obj;
  };

  return prune(payload) as Record<string, unknown>;
}

export function DataSchemaPage() {
  const { slug = 'instagram-graph' } = useParams<{ slug: string }>();
  const navigate = useNavigate();

  const platform = getPlatformBySlug(slug) ?? PLATFORM_CATALOG[0];
  const allFields = useMemo(
    () => platform.schemaGroups.flatMap((g) => g.fields),
    [platform]
  );

  const [selectedFields, setSelectedFields] = useState<string[]>(() =>
    allFields.filter((f) => f.defaultEnabled).map((f) => f.key)
  );
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [copiedJson, setCopiedJson] = useState(false);

  useEffect(() => {
    let active = true;
    setSelectedFields(allFields.filter((f) => f.defaultEnabled).map((f) => f.key));
    setSavedNotice(null);

    api
      .getPlatforms()
      .then((res) => {
        if (!active) return;
        const match = res.platforms.find((p) => p.slug === platform.slug);
        if (match && match.selectedFields.length > 0) {
          setSelectedFields(match.selectedFields);
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [platform.slug, allFields]);

  const toggleField = async (key: string, required?: boolean) => {
    if (required) return;
    const next = selectedFields.includes(key)
      ? selectedFields.filter((k) => k !== key)
      : [...selectedFields, key];

    setSelectedFields(next);
    setSaving(true);
    try {
      await api.updatePlatformFields(platform.slug, next);
      setSavedNotice('Schema field preferences synced to PostgreSQL configuration.');
    } catch {
      setSavedNotice('Updated locally.');
    } finally {
      setSaving(false);
    }
  };

  const filteredPayload = useMemo(() => {
    return filterSamplePayload(
      platform.samplePayload,
      new Set(selectedFields),
      allFields.map((f) => f.key)
    );
  }, [platform.samplePayload, selectedFields, allFields]);

  const jsonPreview = useMemo(
    () => JSON.stringify(filteredPayload, null, 2),
    [filteredPayload]
  );

  const handleCopyJson = async () => {
    await navigator.clipboard.writeText(jsonPreview);
    setCopiedJson(true);
    setTimeout(() => setCopiedJson(false), 1800);
  };

  return (
    <div className="space-y-7">
      {/* Header with Platform Switcher */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-200 pb-6">
        <div className="space-y-1.5 max-w-2xl">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Link to="/platforms" className="inline-flex items-center gap-1 hover:text-slate-900">
              <ArrowLeft className="h-3.5 w-3.5" />
              All Platforms
            </Link>
            <span>/</span>
            <span className="font-medium text-blue-700">
              Step 2 of 4 · Extractable Data &amp; Webhook Payload Explorer
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            {platform.name} — Data Schema
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            Toggle which structured webhook or API fields are persisted into PostgreSQL (<span className="font-mono text-xs">CapturedItem</span>). The live JSON preview updates immediately.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <select
            aria-label="Switch platform schema"
            value={platform.slug}
            onChange={(e) => navigate(`/platforms/${e.target.value}/data-schema`)}
            className="rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800"
          >
            {PLATFORM_CATALOG.map((p) => (
              <option key={p.slug} value={p.slug}>
                {p.name}
              </option>
            ))}
          </select>

          <Link
            to={`/platforms/${platform.slug}/use-cases`}
            className="inline-flex items-center gap-2 rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
          >
            Next: Choose Marketing Playbooks &amp; Triggers
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>

      <PlatformTabBar
        activeSlug={platform.slug}
        buildHref={(target) => `/platforms/${target}/data-schema`}
      />

      {/* Main 2-Column Interactive Split */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Visual Data Schema Matrix + Field Toggle Checklist */}
        <div className="xl:col-span-7 space-y-5">
          <div className="flex items-center justify-between text-xs text-slate-600">
            <span>
              Capturing{' '}
              <strong className="font-mono tabular-nums text-slate-900">
                {selectedFields.length} / {allFields.length}
              </strong>{' '}
              extractable fields
            </span>
            <span className="text-slate-500">
              {saving ? 'Syncing...' : savedNotice ?? 'Toggle fields to customize storage'}
            </span>
          </div>

          {platform.schemaGroups.map((group) => (
            <section
              key={group.id}
              className="rounded-lg border border-slate-200 bg-white overflow-hidden"
            >
              <div className="px-5 py-4 border-b border-slate-200 bg-slate-50/70">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="text-sm font-semibold text-slate-900">{group.name}</h2>
                  <span className="font-mono text-xs text-slate-600">{group.objectPath}</span>
                </div>
                <p className="mt-1 text-xs text-slate-600">{group.description}</p>
              </div>

              <div className="divide-y divide-slate-100">
                {group.fields.map((field) => {
                  const checked = selectedFields.includes(field.key);
                  return (
                    <label
                      key={field.key}
                      className={`flex items-start gap-3.5 px-5 py-3.5 transition-colors ${
                        field.required ? 'cursor-default' : 'cursor-pointer hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={field.required}
                        onChange={() => toggleField(field.key, field.required)}
                        className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-700 disabled:opacity-60"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-xs">
                            <span className="font-mono font-semibold text-slate-900">
                              {field.label}
                            </span>
                            <span className="text-slate-400">·</span>
                            <span className="font-mono text-slate-500">{field.type}</span>
                            {field.required && (
                              <>
                                <span className="text-slate-400">·</span>
                                <span className="text-slate-600 font-medium">Required</span>
                              </>
                            )}
                          </div>
                          <span className="font-mono text-[11px] text-blue-700">
                            {field.prismaColumn}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                          {field.description}
                        </p>
                      </div>
                    </label>
                  );
                })}
              </div>
            </section>
          ))}

          {/* Compliance & Window Rules Box */}
          <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-700 shrink-0" />
              <h2 className="text-sm font-semibold text-slate-900">
                Compliance &amp; Messaging Window Rules ({platform.shortName})
              </h2>
            </div>
            <ul className="space-y-2 text-xs text-slate-700 leading-relaxed list-disc pl-5">
              {platform.complianceRules.map((rule, idx) => (
                <li key={idx}>{rule}</li>
              ))}
            </ul>
          </section>
        </div>

        {/* Right: Live JSON Payload Preview */}
        <div className="xl:col-span-5 xl:sticky xl:top-20 space-y-4">
          <div className="rounded-lg border border-slate-200 bg-slate-950 overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800">
              <div>
                <p className="text-xs font-semibold text-white">
                  Live JSON Payload Preview
                </p>
                <p className="text-[11px] text-slate-400 font-mono">
                  {platform.channelType === 'INBOUND_WEBHOOK'
                    ? 'POST /api/webhooks/meta'
                    : `GET ${platform.shortName} REST API`}
                </p>
              </div>
              <button
                type="button"
                onClick={handleCopyJson}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap"
              >
                {copiedJson ? (
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copiedJson ? 'Copied' : 'Copy JSON'}
              </button>
            </div>
            <pre className="p-4 text-xs font-mono leading-relaxed text-slate-200 overflow-x-auto max-h-[540px]">
              {jsonPreview}
            </pre>
          </div>

          <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-4 py-3.5">
            <div className="text-xs">
              <p className="font-semibold text-slate-900">Ready to build keyword rules?</p>
              <p className="text-slate-500 mt-0.5">
                Configure triggers, reply variants, and n8n forwarding next.
              </p>
            </div>
            <Link
              to={`/platforms/${platform.slug}/use-cases`}
              className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              Step 3: Playbooks
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
