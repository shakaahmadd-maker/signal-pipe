import { useEffect, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Check,
  Copy,
  Database,
  FileCode2,
  GitBranch,
  Globe,
  Layers,
  Menu,
  Radio,
  Server,
  X,
} from 'lucide-react';
import { api } from '../lib/api.ts';
import { PLATFORM_CATALOG } from '../shared/catalog.ts';

interface AppShellProps {
  children: ReactNode;
}

const SEQUENCE_STEPS = [
  {
    step: 1,
    shortLabel: 'Platforms',
    fullLabel: '01. Platforms & Channels',
    subtitle: 'Which Platform',
    match: (path: string) => path === '/platforms',
    to: () => '/platforms',
    icon: Layers,
  },
  {
    step: 2,
    shortLabel: 'Data Schema',
    fullLabel: '02. Data Schema Explorer',
    subtitle: 'Extractable Data',
    match: (path: string) => path.includes('/data-schema'),
    to: (slug: string) => `/platforms/${slug}/data-schema`,
    icon: Database,
  },
  {
    step: 3,
    shortLabel: 'Playbooks',
    fullLabel: '03. Playbooks & Rules',
    subtitle: 'Where & Why',
    match: (path: string) => path.includes('/use-cases'),
    to: (slug: string) => `/platforms/${slug}/use-cases`,
    icon: GitBranch,
  },
  {
    step: 4,
    shortLabel: 'Live Desk',
    fullLabel: '04. Live Action Desk',
    subtitle: 'Deal in Real Time',
    match: (path: string) => path === '/workspace/live',
    to: () => '/workspace/live',
    icon: Radio,
  },
];

export function AppShell({ children }: AppShellProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const params = useParams<{ slug?: string }>();
  const activeSlug = params.slug || 'reddit';

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [blueprintOpen, setBlueprintOpen] = useState(false);
  const [blueprintTab, setBlueprintTab] = useState<'prisma' | 'dockerfile' | 'env' | 'dokploy'>(
    'prisma'
  );
  const [blueprintData, setBlueprintData] = useState<{
    prismaSchema: string;
    dockerfile: string;
    envExample: string;
    dokployGuide: string;
  } | null>(null);
  const [copiedBlueprint, setCopiedBlueprint] = useState(false);

  useEffect(() => {
    setMobileNavOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!blueprintOpen || blueprintData) return;
    api
      .getBlueprint()
      .then(setBlueprintData)
      .catch(() => {});
  }, [blueprintOpen, blueprintData]);

  const currentStep =
    SEQUENCE_STEPS.find((s) => s.match(location.pathname))?.step ??
    (location.pathname === '/analytics' ? 5 : location.pathname === '/search-keywords' ? 0 : 1);

  const breadcrumbTitle =
    location.pathname === '/search-keywords'
      ? 'Search Engine Keywords'
      : location.pathname === '/analytics'
      ? 'Analytics & Content Copy'
      : SEQUENCE_STEPS.find((s) => s.step === currentStep)?.shortLabel ?? 'Platforms';

  const currentBlueprintText =
    blueprintTab === 'prisma'
      ? blueprintData?.prismaSchema ?? ''
      : blueprintTab === 'dockerfile'
      ? blueprintData?.dockerfile ?? ''
      : blueprintTab === 'env'
      ? blueprintData?.envExample ?? ''
      : blueprintData?.dokployGuide ?? '';

  const copyBlueprint = async () => {
    if (!currentBlueprintText) return;
    await navigator.clipboard.writeText(currentBlueprintText);
    setCopiedBlueprint(true);
    setTimeout(() => setCopiedBlueprint(false), 1800);
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white border-r border-slate-200">
      <div className="flex h-14 items-center justify-between px-5 border-b border-slate-200">
        <Link
          to="/platforms"
          className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap"
        >
          SignalPipe
        </Link>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          className="lg:hidden p-1.5 text-slate-500 hover:text-slate-900"
          aria-label="Close navigation"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-5 space-y-6">
        {/* Dedicated Search Engine Keywords Section */}
        <div>
          <p className="px-2.5 text-xs font-medium text-slate-500 mb-2">
            Search Engine Research
          </p>
          <Link
            to="/search-keywords"
            className={`flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium transition-colors ${
              location.pathname === '/search-keywords'
                ? 'bg-blue-700 text-white'
                : 'text-slate-800 hover:bg-blue-50 hover:text-blue-800'
            }`}
          >
            <Globe
              className={`h-4 w-4 shrink-0 ${
                location.pathname === '/search-keywords' ? 'text-white' : 'text-blue-700'
              }`}
            />
            <span className="truncate">Search Engine Keywords</span>
          </Link>
        </div>

        <div className="border-t border-slate-200 pt-5">
          <p className="px-2.5 text-xs font-medium text-slate-500 mb-2">
            Workflow Sequence
          </p>
          <nav className="space-y-1" aria-label="Sequence workflow">
            {SEQUENCE_STEPS.map((item) => {
              const Icon = item.icon;
              const active = item.match(location.pathname);
              return (
                <Link
                  key={item.step}
                  to={item.to(activeSlug)}
                  className={`flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium transition-colors ${
                    active
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${active ? 'text-white' : 'text-slate-500'}`}
                  />
                  <span className="truncate">{item.fullLabel}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="border-t border-slate-200 pt-5">
          <p className="px-2.5 text-xs font-medium text-slate-500 mb-2">
            Community &amp; LMS Tabs
          </p>
          <nav className="space-y-0.5" aria-label="Platform tabs navigation">
            {PLATFORM_CATALOG.map((p) => {
              const active =
                location.pathname === `/platforms/${p.slug}` ||
                location.pathname.startsWith(`/platforms/${p.slug}/`);
              return (
                <Link
                  key={p.slug}
                  to={`/platforms/${p.slug}`}
                  className={`flex items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? 'bg-blue-50 text-blue-800'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <span className="truncate">{p.shortName}</span>
                  <span className="font-mono text-[10px] text-slate-400 shrink-0">
                    {p.connectionMode === 'No Key Needed' ? 'OPEN' : 'API'}
                  </span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="border-t border-slate-200 pt-5">
          <p className="px-2.5 text-xs font-medium text-slate-500 mb-2">
            Intelligence &amp; Output
          </p>
          <Link
            to="/analytics"
            className={`flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium transition-colors ${
              location.pathname === '/analytics'
                ? 'bg-slate-900 text-white'
                : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <BarChart3
              className={`h-4 w-4 shrink-0 ${
                location.pathname === '/analytics' ? 'text-white' : 'text-slate-500'
              }`}
            />
            <span className="truncate">05. Analytics &amp; Content Copy</span>
          </Link>
        </div>

        <div className="border-t border-slate-200 pt-5">
          <p className="px-2.5 text-xs font-medium text-slate-500 mb-2">
            Self-Hosted Infrastructure
          </p>
          <button
            type="button"
            onClick={() => setBlueprintOpen(true)}
            className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-900 transition-colors text-left"
          >
            <Server className="h-4 w-4 shrink-0 text-slate-500" />
            <span className="truncate">Dokploy &amp; Prisma Blueprint</span>
          </button>
        </div>
      </div>

      <div className="border-t border-slate-200 px-5 py-3.5 text-xs text-slate-500">
        <p className="font-medium text-slate-700">Official Public APIs Only</p>
        <p className="mt-0.5 leading-relaxed">
          Community · Open LMS · Search Engines · Rate-limit safe
        </p>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Persistent Sidebar */}
      <aside className="hidden lg:block lg:w-[252px] lg:shrink-0 lg:sticky lg:top-0 lg:h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Sidebar Overlay */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="w-[264px] max-w-[85vw]">{sidebarContent}</div>
          <div
            className="flex-1 bg-slate-900/40"
            onClick={() => setMobileNavOpen(false)}
          />
        </div>
      )}

      {/* Main Content Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Sticky Top Header */}
        <header className="sticky top-0 z-30 h-14 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-1.5 -ml-1.5 text-slate-600 hover:text-slate-900 rounded-md"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-500 hidden sm:inline whitespace-nowrap">
                SignalPipe
              </span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <span className="font-semibold text-slate-900 truncate">
                {breadcrumbTitle}
              </span>
            </div>
          </div>

          {/* Compact 4-Step Sequence Progress Bar */}
          <nav
            aria-label="4-step setup progress"
            className="hidden xl:flex items-center gap-1"
          >
            {SEQUENCE_STEPS.map((s, idx) => {
              const active = s.match(location.pathname);
              const completed = currentStep > s.step && currentStep <= 5;
              return (
                <div key={s.step} className="flex items-center">
                  <Link
                    to={s.to(activeSlug)}
                    className={`inline-flex items-center gap-2 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-blue-50 text-blue-800'
                        : completed
                        ? 'text-slate-700 hover:bg-slate-100'
                        : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800'
                    }`}
                  >
                    <span
                      className={`inline-flex h-5 w-5 items-center justify-center rounded-full font-mono text-[11px] font-semibold ${
                        active
                          ? 'bg-blue-700 text-white'
                          : completed
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {s.step}
                    </span>
                    <span>{s.shortLabel}</span>
                  </Link>
                  {idx < SEQUENCE_STEPS.length - 1 && (
                    <span className="mx-1 h-px w-4 bg-slate-200" aria-hidden="true" />
                  )}
                </div>
              );
            })}
          </nav>

          {/* Right Single Primary Action */}
          <div className="flex items-center shrink-0">
            {location.pathname === '/workspace/live' ? (
              <button
                type="button"
                onClick={() => navigate('/analytics')}
                className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              >
                <Activity className="h-3.5 w-3.5" />
                View Funnel Analytics
              </button>
            ) : (
              <button
                type="button"
                onClick={() => navigate('/workspace/live')}
                className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
              >
                <Radio className="h-3.5 w-3.5" />
                Open Live Desk
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 w-full max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-7">
          {children}
        </main>
      </div>

      {/* Dokploy & Prisma Blueprint Inspector Modal */}
      {blueprintOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Dokploy VPS and Prisma PostgreSQL Blueprint"
        >
          <div className="flex max-h-[85vh] w-full max-w-4xl flex-col rounded-lg border border-slate-200 bg-white shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <div className="flex items-center gap-2.5">
                <FileCode2 className="h-5 w-5 text-slate-700" />
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Self-Hosted Dokploy VPS &amp; Prisma PostgreSQL Blueprint
                  </h2>
                  <p className="text-xs text-slate-500">
                    Production schema, Dockerfile, environment variables, and VPS rollout steps
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setBlueprintOpen(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md hover:bg-slate-100"
                aria-label="Close modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex items-center justify-between px-6 py-3 bg-slate-50 border-b border-slate-200 gap-3 flex-wrap">
              <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-md">
                {(
                  [
                    ['prisma', 'prisma/schema.prisma'],
                    ['dockerfile', 'Dockerfile'],
                    ['env', '.env.example'],
                    ['dokploy', 'Dokploy Guide'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setBlueprintTab(key)}
                    className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                      blueprintTab === key
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={copyBlueprint}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                {copiedBlueprint ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copiedBlueprint ? 'Copied' : 'Copy File'}
              </button>
            </div>

            <div className="flex-1 overflow-auto bg-slate-950 p-5">
              <pre className="font-mono text-xs leading-relaxed text-slate-200 whitespace-pre-wrap">
                {currentBlueprintText || 'Loading deployment files...'}
              </pre>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
