import type {
  AutomationRuleRecord,
  CapturedItemRecord,
  CapturedItemStatus,
  EngagementActionType,
  EngagementLogRecord,
  GeneratedAdCopy,
  KeywordSeriesResult,
  PainPointCluster,
  PlatformConfigRecord,
  SearchEngineConnectorStatus,
  SearchEngineDiscoveryResult,
  SearchEngineId,
} from '../shared/types.ts';

async function requestJson<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers ?? {}),
    },
  });

  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { error: text };
  }

  if (!res.ok) {
    const errMsg =
      data &&
      typeof data === 'object' &&
      'error' in data &&
      typeof (data as { error?: unknown }).error === 'string'
        ? (data as { error: string }).error
        : `Request failed with status ${res.status}`;
    throw new Error(errMsg);
  }
  return data as T;
}

export function isSafeHttpUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function formatRelativeTime(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

export function exportItemsToCsv(items: CapturedItemRecord[]): void {
  const headers = [
    'id',
    'platformSlug',
    'authorUsername',
    'intentScore',
    'intentCategory',
    'status',
    'matchedKeyword',
    'title',
    'body',
    'permalink',
    'publishedAt',
  ];
  const escapeCsv = (val: unknown) => {
    const str = String(val ?? '').replace(/\r?\n/g, ' ');
    return `"${str.replace(/"/g, '""')}"`;
  };
  const rows = [
    headers.join(','),
    ...items.map((item) =>
      [
        item.id,
        item.platformSlug,
        item.authorUsername,
        item.intentScore,
        item.intentCategory,
        item.status,
        item.matchedKeyword ?? '',
        item.title ?? '',
        item.body,
        item.permalink ?? '',
        item.publishedAt,
      ]
        .map(escapeCsv)
        .join(',')
    ),
  ];

  const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `signalpipe-leads-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export const api = {
  getPlatforms: () => requestJson<{ platforms: PlatformConfigRecord[] }>('/api/platforms'),

  updatePlatformFields: (slug: string, selectedFields: string[]) =>
    requestJson<{ platform: PlatformConfigRecord }>(
      `/api/platforms/${encodeURIComponent(slug)}/fields`,
      {
        method: 'PATCH',
        body: JSON.stringify({ selectedFields }),
      }
    ),

  getSearchEngineStatus: () =>
    requestJson<SearchEngineConnectorStatus>('/api/connectors/search-engines/status'),

  discoverSearchKeywords: (params: {
    seedKeyword: string;
    includeQuestions: boolean;
    engines: SearchEngineId[];
  }) =>
    requestJson<SearchEngineDiscoveryResult>('/api/connectors/search-engines/discover', {
      method: 'POST',
      body: JSON.stringify(params),
    }),

  getRules: (platformSlug?: string) =>
    requestJson<{ rules: AutomationRuleRecord[] }>(
      platformSlug ? `/api/rules?platformSlug=${encodeURIComponent(platformSlug)}` : '/api/rules'
    ),

  createRule: (payload: Omit<AutomationRuleRecord, 'id' | 'createdAt'>) =>
    requestJson<{ rule: AutomationRuleRecord }>('/api/rules', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  toggleRule: (id: string, isActive: boolean) =>
    requestJson<{ rule: AutomationRuleRecord }>(`/api/rules/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive }),
    }),

  deleteRule: (id: string) =>
    requestJson<{ deleted: boolean }>(`/api/rules/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  getItems: () =>
    requestJson<{ items: CapturedItemRecord[]; logs: EngagementLogRecord[] }>('/api/items'),

  sendReply: (itemId: string, actionType: EngagementActionType, payloadText: string) =>
    requestJson<{ item: CapturedItemRecord; log: EngagementLogRecord }>(
      `/api/items/${encodeURIComponent(itemId)}/reply`,
      {
        method: 'POST',
        body: JSON.stringify({ actionType, payloadText }),
      }
    ),

  updateItemStatus: (itemId: string, status: CapturedItemStatus) =>
    requestJson<{ item: CapturedItemRecord }>(`/api/items/${encodeURIComponent(itemId)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),

  pollHackerNews: (
    query?: string,
    limit = 6,
    postType: 'ask_hn' | 'show_hn' | 'all' = 'all'
  ) =>
    requestJson<{ polledCount: number; items: CapturedItemRecord[]; sourceUrl: string }>(
      '/api/connectors/hacker-news/poll',
      {
        method: 'POST',
        body: JSON.stringify({ query, limit, postType }),
      }
    ),

  pollReddit: (subreddit = 'SaaS', query?: string, limit = 6) =>
    requestJson<{
      polledCount: number;
      authMode: string;
      rateLimitRemaining: number | null;
      items: CapturedItemRecord[];
    }>('/api/connectors/reddit/poll', {
      method: 'POST',
      body: JSON.stringify({ subreddit, query, limit }),
    }),

  pollStackExchange: (site = 'webmasters', query?: string, limit = 6) =>
    requestJson<{
      polledCount: number;
      siteLabel: string;
      rateLimitRemaining: number | null;
      items: CapturedItemRecord[];
    }>('/api/connectors/stack-exchange/poll', {
      method: 'POST',
      body: JSON.stringify({ site, query, limit }),
    }),

  pollLemmyDiscourse: (
    source: 'discourse' | 'lemmy',
    query: string,
    discourseHost?: string,
    limit = 6
  ) =>
    requestJson<{
      polledCount: number;
      sourceLabel: string;
      items: CapturedItemRecord[];
    }>('/api/connectors/lemmy-discourse/poll', {
      method: 'POST',
      body: JSON.stringify({ source, query, discourseHost, limit }),
    }),

  pollOpenLms: (source: 'edx' | 'mslearn', query: string, limit = 6) =>
    requestJson<{
      polledCount: number;
      sourceLabel: string;
      items: CapturedItemRecord[];
    }>('/api/connectors/open-lms/poll', {
      method: 'POST',
      body: JSON.stringify({ source, query, limit }),
    }),

  analyzeLead: (itemId: string) =>
    requestJson<{ item: CapturedItemRecord }>('/api/ai/analyze-lead', {
      method: 'POST',
      body: JSON.stringify({ itemId }),
    }),

  getAnalytics: () =>
    requestJson<{
      metrics: {
        totalCaptured: number;
        highIntentLeads: number;
        replyRate: number;
        activePainClusters: number;
        avgIntentScore: number;
      };
      channelBreakdown: Array<{
        slug: string;
        name: string;
        connectionMode: string;
        capturedCount: number;
        avgIntentScore: number;
        repliedCount: number;
        highIntentCount: number;
        rateLimitRemaining: number | null;
        rateLimitMax: number | null;
      }>;
      painPointClusters: PainPointCluster[];
    }>('/api/analytics'),

  reclusterPainPoints: () =>
    requestJson<{ painPointClusters: PainPointCluster[] }>('/api/ai/cluster-pain-points', {
      method: 'POST',
    }),

  generateAdCopy: (clusterTheme: string, sampleQuotes: string[]) =>
    requestJson<{ copy: GeneratedAdCopy }>('/api/ai/generate-copy', {
      method: 'POST',
      body: JSON.stringify({ clusterTheme, sampleQuotes }),
    }),

  expandKeywordSeries: (seedKeyword: string, platformSlug?: string, productContext?: string) =>
    requestJson<{ series: KeywordSeriesResult }>('/api/ai/expand-keyword', {
      method: 'POST',
      body: JSON.stringify({ seedKeyword, platformSlug, productContext }),
    }),

  getBlueprint: () =>
    requestJson<{
      prismaSchema: string;
      dockerfile: string;
      envExample: string;
      dokployGuide: string;
    }>('/api/blueprint'),
};
