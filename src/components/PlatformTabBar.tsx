import { Link } from 'react-router-dom';
import { PLATFORM_CATALOG } from '../shared/catalog.ts';

interface PlatformTabBarProps {
  activeSlug: string | 'all';
  includeAllTab?: boolean;
  allLabel?: string;
  buildHref?: (slug: string) => string;
  onSelect?: (slug: string) => void;
  countsBySlug?: Record<string, number>;
}

export function PlatformTabBar({
  activeSlug,
  includeAllTab = false,
  allLabel = 'All Platforms',
  buildHref,
  onSelect,
  countsBySlug,
}: PlatformTabBarProps) {
  const tabClass = (isActive: boolean) =>
    `inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
      isActive
        ? 'bg-white text-slate-900 shadow-xs'
        : 'text-slate-600 hover:text-slate-900'
    }`;

  return (
    <div
      role="tablist"
      aria-label="Platform tabs"
      className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-1 overflow-x-auto max-w-full"
    >
      {includeAllTab &&
        (buildHref ? (
          <Link
            to={buildHref('all')}
            role="tab"
            aria-selected={activeSlug === 'all'}
            className={tabClass(activeSlug === 'all')}
          >
            <span>{allLabel}</span>
            {countsBySlug && (
              <span className="font-mono tabular-nums text-[11px] text-slate-500">
                {Object.values(countsBySlug).reduce((a, b) => a + b, 0)}
              </span>
            )}
          </Link>
        ) : (
          <button
            type="button"
            role="tab"
            aria-selected={activeSlug === 'all'}
            onClick={() => onSelect?.('all')}
            className={tabClass(activeSlug === 'all')}
          >
            <span>{allLabel}</span>
            {countsBySlug && (
              <span className="font-mono tabular-nums text-[11px] text-slate-500">
                {Object.values(countsBySlug).reduce((a, b) => a + b, 0)}
              </span>
            )}
          </button>
        ))}

      {PLATFORM_CATALOG.map((p) => {
        const isActive = activeSlug === p.slug;
        const count = countsBySlug?.[p.slug];
        if (buildHref) {
          return (
            <Link
              key={p.slug}
              to={buildHref(p.slug)}
              role="tab"
              aria-selected={isActive}
              className={tabClass(isActive)}
            >
              <span>{p.shortName}</span>
              {typeof count === 'number' && (
                <span className="font-mono tabular-nums text-[11px] text-slate-500">
                  {count}
                </span>
              )}
            </Link>
          );
        }

        return (
          <button
            key={p.slug}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onSelect?.(p.slug)}
            className={tabClass(isActive)}
          >
            <span>{p.shortName}</span>
            {typeof count === 'number' && (
              <span className="font-mono tabular-nums text-[11px] text-slate-500">
                {count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
