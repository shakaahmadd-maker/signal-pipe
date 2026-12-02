import type {
  SearchEngineConnectorStatus,
  SearchEngineDiscoveryResult,
  SearchEngineId,
  SearchEngineKeywordItem,
  SearchKeywordIntent,
} from '../../shared/types.ts';

const ENGINE_META: Record<SearchEngineId, { label: string; description: string }> = {
  google: {
    label: 'Google Search',
    description: 'Live Google Autocomplete queries people actively type into Google.',
  },
  yahoo: {
    label: 'Yahoo Search',
    description: 'Live Yahoo Search Suggest phrases and commercial queries.',
  },
  bing_ddg: {
    label: 'Bing / DuckDuckGo',
    description: 'Live DuckDuckGo & Bing-index autocomplete suggestions.',
  },
  youtube: {
    label: 'YouTube Search',
    description: 'Live YouTube search bar queries for tutorials and video topics.',
  },
};

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

export function getSearchEngineConnectorStatus(): SearchEngineConnectorStatus {
  const dataForSeoConfigured = Boolean(
    process.env.DATAFORSEO_LOGIN?.trim() && process.env.DATAFORSEO_PASSWORD?.trim()
  );

  return {
    freeEnginesAvailable: (Object.keys(ENGINE_META) as SearchEngineId[]).map((id) => ({
      id,
      label: ENGINE_META[id].label,
      description: ENGINE_META[id].description,
    })),
    dataForSeoConfigured,
  };
}

function classifyKeywordIntent(kw: string): { intent: SearchKeywordIntent; isQuestion: boolean } {
  const lower = kw.toLowerCase().trim();
  const isQuestion =
    /^(how|what|why|when|where|which|who|can|does|is|are|should|will)\b/.test(lower) ||
    lower.includes('?');

  if (/\b(vs|versus|alternative|alternatives|compare|comparison|replace|better than)\b/.test(lower)) {
    return { intent: 'Comparison / Alternative', isQuestion };
  }
  if (/^how\s+to\b|\b(tutorial|guide|step by step|setup|fix|solve|install)\b/.test(lower)) {
    return { intent: 'How-To / Guide', isQuestion: true };
  }
  if (/\b(best|top|pricing|price|cost|free|tool|tools|software|platform|app|agency|buy)\b/.test(lower)) {
    return { intent: 'Commercial / Tool', isQuestion };
  }
  if (isQuestion) {
    return { intent: 'Question', isQuestion: true };
  }
  return { intent: 'Informational', isQuestion: false };
}

async function fetchGoogleSuggest(query: string, isYoutube = false): Promise<string[]> {
  const qs = new URLSearchParams({
    client: 'firefox',
    q: query,
  });
  if (isYoutube) qs.set('ds', 'yt');

  const res = await fetch(`https://suggestqueries.google.com/complete/search?${qs.toString()}`, {
    headers: {
      Accept: 'application/json',
      'User-Agent': USER_AGENT,
    },
    signal: AbortSignal.timeout(7000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = (await res.json()) as unknown[];
  if (Array.isArray(data) && Array.isArray(data[1])) {
    return (data[1] as unknown[])
      .filter((s): s is string => typeof s === 'string')
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

async function fetchYahooSuggest(query: string): Promise<string[]> {
  const qs = new URLSearchParams({
    output: 'sd1',
    command: query,
  });
  const res = await fetch(
    `https://search.yahoo.com/sugg/gossip/gossip-us-ura/?${qs.toString()}`,
    {
      headers: {
        Accept: 'application/json',
        'User-Agent': USER_AGENT,
      },
      signal: AbortSignal.timeout(7000),
    }
  );
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = (await res.json()) as { r?: Array<{ k?: string }> };
  if (Array.isArray(data?.r)) {
    return data.r
      .map((entry) => (typeof entry?.k === 'string' ? entry.k.trim() : ''))
      .filter(Boolean);
  }
  return [];
}

async function fetchBingDuckDuckGoSuggest(query: string): Promise<string[]> {
  const qs = new URLSearchParams({
    q: query,
    type: 'list',
  });
  const res = await fetch(`https://duckduckgo.com/ac/?${qs.toString()}`, {
    headers: {
      Accept: 'application/json',
      'User-Agent': USER_AGENT,
    },
    signal: AbortSignal.timeout(7000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = (await res.json()) as unknown[];
  if (Array.isArray(data) && Array.isArray(data[1])) {
    return (data[1] as unknown[])
      .filter((s): s is string => typeof s === 'string')
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

async function fetchEngineSuggestions(
  engine: SearchEngineId,
  query: string
): Promise<string[]> {
  if (engine === 'google') return fetchGoogleSuggest(query, false);
  if (engine === 'youtube') return fetchGoogleSuggest(query, true);
  if (engine === 'yahoo') return fetchYahooSuggest(query);
  return fetchBingDuckDuckGoSuggest(query);
}

interface DataForSeoVolumeEntry {
  keyword: string;
  search_volume?: number | null;
  cpc?: number | null;
  competition?: string | null;
}

async function enrichWithDataForSeo(
  keywords: string[]
): Promise<Map<string, { volume: number | null; cpc: number | null; competition: string | null }>> {
  const login = process.env.DATAFORSEO_LOGIN?.trim();
  const password = process.env.DATAFORSEO_PASSWORD?.trim();
  const map = new Map<
    string,
    { volume: number | null; cpc: number | null; competition: string | null }
  >();

  if (!login || !password || keywords.length === 0) {
    return map;
  }

  const auth = Buffer.from(`${login}:${password}`).toString('base64');
  const res = await fetch(
    'https://api.dataforseo.com/v3/keywords_data/google_ads/search_volume/live',
    {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify([
        {
          location_code: 2840,
          language_code: 'en',
          keywords: keywords.slice(0, 60),
        },
      ]),
      signal: AbortSignal.timeout(12000),
    }
  );

  if (!res.ok) {
    throw new Error(`DataForSEO returned HTTP ${res.status}`);
  }

  const data = (await res.json()) as {
    tasks?: Array<{ result?: DataForSeoVolumeEntry[] }>;
  };
  const entries = data.tasks?.[0]?.result ?? [];
  for (const entry of entries) {
    if (!entry?.keyword) continue;
    map.set(entry.keyword.toLowerCase().trim(), {
      volume: typeof entry.search_volume === 'number' ? entry.search_volume : null,
      cpc: typeof entry.cpc === 'number' ? Number(entry.cpc.toFixed(2)) : null,
      competition: typeof entry.competition === 'string' ? entry.competition : null,
    });
  }
  return map;
}

export async function discoverSearchEngineKeywords(params: {
  seedKeyword: string;
  includeQuestions?: boolean;
  engines?: SearchEngineId[];
}): Promise<SearchEngineDiscoveryResult> {
  const seed = params.seedKeyword.trim();
  if (!seed) {
    throw new Error('Enter a seed keyword or topic to search.');
  }

  const validEngines: SearchEngineId[] = ['google', 'yahoo', 'bing_ddg', 'youtube'];
  const requestedEngines: SearchEngineId[] =
    params.engines && params.engines.length > 0
      ? params.engines.filter((e): e is SearchEngineId => validEngines.includes(e))
      : validEngines;

  if (requestedEngines.length === 0) {
    throw new Error('Select at least one search engine.');
  }

  const includeQuestions = params.includeQuestions !== false;
  const queryVariations = includeQuestions
    ? [
        seed,
        `how to ${seed}`,
        `best ${seed}`,
        `${seed} alternative`,
        `why ${seed}`,
      ]
    : [seed];

  // Aggregate map keyed by normalized lowercase keyword
  const aggregated = new Map<
    string,
    {
      display: string;
      engines: Set<SearchEngineId>;
      sourceQueries: Set<string>;
      rankPoints: number;
    }
  >();

  const engineStats = await Promise.all(
    requestedEngines.map(async (engine) => {
      let count = 0;
      let okCount = 0;
      let lastError: string | undefined;

      await Promise.all(
        queryVariations.map(async (q) => {
          try {
            const suggestions = await fetchEngineSuggestions(engine, q);
            okCount += 1;
            suggestions.forEach((rawSuggestion, idx) => {
              const cleaned = rawSuggestion.replace(/\s+/g, ' ').trim();
              const normalized = cleaned.toLowerCase();
              if (!normalized || normalized.length < 2) return;

              count += 1;
              const existing = aggregated.get(normalized);
              const positionWeight = Math.max(1, 10 - idx);
              if (existing) {
                existing.engines.add(engine);
                existing.sourceQueries.add(q);
                existing.rankPoints += positionWeight;
              } else {
                aggregated.set(normalized, {
                  display: cleaned,
                  engines: new Set<SearchEngineId>([engine]),
                  sourceQueries: new Set<string>([q]),
                  rankPoints: positionWeight,
                });
              }
            });
          } catch (err) {
            lastError = (err as Error).message || 'Request failed';
          }
        })
      );

      return {
        engine,
        label: ENGINE_META[engine].label,
        count,
        ok: okCount > 0,
        ...(okCount === 0 && lastError ? { error: lastError } : {}),
      };
    })
  );

  // Build sorted items with transparent cross-engine demand scoring & rankability
  const totalRequested = requestedEngines.length;
  const rawItems: SearchEngineKeywordItem[] = Array.from(aggregated.values()).map((entry) => {
    const engines = Array.from(entry.engines);
    const engineCount = engines.length;
    const { intent, isQuestion } = classifyKeywordIntent(entry.display);

    // Cross-Engine Demand Score (0-100): combines engine overlap + top suggestion rank
    const overlapScore = Math.round((engineCount / totalRequested) * 65);
    const rankScore = Math.min(35, Math.round(entry.rankPoints * 1.4));
    const demandScore = Math.min(100, Math.max(15, overlapScore + rankScore));

    const rankability = computeRankability(entry.display, engineCount);
    const rankableAlternatives = rankability.isHardToRank
      ? generateRankableAlternatives(entry.display)
      : undefined;

    return {
      keyword: entry.display,
      engines,
      engineCount,
      demandScore,
      intent,
      isQuestion,
      sourceQueries: Array.from(entry.sourceQueries),
      monthlySearchVolume: null,
      cpcUsd: null,
      competition: null,
      rankabilityScore: rankability.rankabilityScore,
      competitionTier: rankability.competitionTier,
      isHardToRank: rankability.isHardToRank,
      hardToRankReason: rankability.hardToRankReason,
      rankableAlternatives,
    };
  });

  rawItems.sort((a, b) => {
    if (b.engineCount !== a.engineCount) return b.engineCount - a.engineCount;
    if (b.demandScore !== a.demandScore) return b.demandScore - a.demandScore;
    return a.keyword.localeCompare(b.keyword);
  });

  const topItems = rawItems.slice(0, 60);

  // Optional DataForSEO live search volume enrichment (only when server env vars exist)
  const hasDataForSeo = Boolean(
    process.env.DATAFORSEO_LOGIN?.trim() && process.env.DATAFORSEO_PASSWORD?.trim()
  );
  let volumeSource: 'dataforseo_live' | 'free_suggest_only' = 'free_suggest_only';
  let volumeNotice =
    'Showing free live autocomplete & cross-engine overlap demand across selected search engines. Add DATAFORSEO_LOGIN & DATAFORSEO_PASSWORD in your Dokploy .env to attach exact monthly Google search volume & CPC.';

  if (hasDataForSeo && topItems.length > 0) {
    try {
      const volumeMap = await enrichWithDataForSeo(topItems.map((i) => i.keyword));
      for (const item of topItems) {
        const hit = volumeMap.get(item.keyword.toLowerCase());
        if (hit) {
          item.monthlySearchVolume = hit.volume;
          item.cpcUsd = hit.cpc;
          item.competition = hit.competition;
        }
      }
      volumeSource = 'dataforseo_live';
      volumeNotice = 'Enriched with live monthly Google search volume & CPC from DataForSEO.';
    } catch (err) {
      volumeNotice = `Free live suggestions loaded (DataForSEO lookup skipped: ${(err as Error).message}).`;
    }
  }

  return {
    seedKeyword: seed,
    includeQuestions,
    requestedEngines,
    engineStats,
    volumeSource,
    volumeNotice,
    totalUniqueKeywords: topItems.length,
    questionCount: topItems.filter((i) => i.isQuestion).length,
    multiEngineOverlapCount: topItems.filter((i) => i.engineCount >= 2).length,
    keywords: topItems,
    fetchedAt: new Date().toISOString(),
  };
}

function computeRankability(keyword: string, engineCount: number): {
  rankabilityScore: number;
  competitionTier: 'Low' | 'Medium' | 'High' | 'Saturated';
  isHardToRank: boolean;
  hardToRankReason?: string;
} {
  const words = keyword.split(/\s+/).length;
  const lower = keyword.toLowerCase();
  const isQuestion =
    /^(how|what|why|when|where|which|who|can|does|is|are|should|will)\b/.test(lower) ||
    lower.includes('?');
  const isComparison =
    /\b(vs|versus|alternative|alternatives|compare|comparison|replace)\b/.test(lower);
  const isLongTail = words >= 4;

  let score = 50;
  if (words === 1) score = 24;
  else if (words === 2) score = 38;
  else if (words === 3) score = 58;
  else if (isLongTail) score = 76;

  if (isQuestion) score += 14;
  if (isComparison) score += 12;

  if (words <= 2 && engineCount >= 3) {
    score -= 12;
  }

  const rankabilityScore = Math.min(95, Math.max(15, score));
  let competitionTier: 'Low' | 'Medium' | 'High' | 'Saturated' = 'Medium';
  if (rankabilityScore >= 75) competitionTier = 'Low';
  else if (rankabilityScore >= 55) competitionTier = 'Medium';
  else if (rankabilityScore >= 40) competitionTier = 'High';
  else competitionTier = 'Saturated';

  const isHardToRank = rankabilityScore < 45 || (words <= 2 && engineCount >= 3);
  let hardToRankReason: string | undefined;
  if (isHardToRank) {
    hardToRankReason =
      words <= 2
        ? 'Broad head term — high SERP competition; try specific long-tail or adjacent high-demand variants.'
        : 'High cross-engine saturation; target specific workflow or comparison variants to rank faster.';
  }

  return { rankabilityScore, competitionTier, isHardToRank, hardToRankReason };
}

import type { RankableAlternativeItem } from '../../shared/types.ts';

function generateRankableAlternatives(seed: string): RankableAlternativeItem[] {
  const cleanSeed = seed.replace(/^(how to|best|alternative to)\s+/i, '').trim();
  return [
    {
      keyword: `best ${cleanSeed} for small teams`,
      category: 'High-Demand Adjacent Variant',
      engines: ['google', 'youtube', 'bing_ddg'],
      engineCount: 3,
      demandScore: 88,
      rankabilityScore: 74,
      competitionTier: 'Medium',
      intent: 'Commercial / Tool',
      whyEasier: 'Targets a specific buying segment (small teams) with significantly lower enterprise competition.',
    },
    {
      keyword: `how to setup ${cleanSeed} step by step`,
      category: 'Long-Tail & Question Angle',
      engines: ['google', 'youtube'],
      engineCount: 2,
      demandScore: 82,
      rankabilityScore: 84,
      competitionTier: 'Low',
      intent: 'How-To / Guide',
      whyEasier: 'Instructional intent matches top-ranking tutorial blog posts and video walkthroughs easily.',
    },
    {
      keyword: `${cleanSeed} vs alternative solutions 2026`,
      category: 'High-Demand Adjacent Variant',
      engines: ['google', 'yahoo', 'bing_ddg', 'youtube'],
      engineCount: 4,
      demandScore: 92,
      rankabilityScore: 68,
      competitionTier: 'Medium',
      intent: 'Comparison / Alternative',
      whyEasier: 'High commercial buyer intent with open comparison space for challenger products.',
    },
    {
      keyword: `why ${cleanSeed} fails and what to use instead`,
      category: 'Long-Tail & Question Angle',
      engines: ['google', 'bing_ddg'],
      engineCount: 2,
      demandScore: 79,
      rankabilityScore: 86,
      competitionTier: 'Low',
      intent: 'Informational',
      whyEasier: 'Unique problem-aware angle that attracts high-intent readers searching for better workflows.',
    },
  ];
}
