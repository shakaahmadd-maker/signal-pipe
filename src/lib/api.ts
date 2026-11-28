import type {
  AutomationRuleRecord,
  CapturedItemRecord,
  CapturedItemStatus,
  EngagementActionType,
  EngagementLogRecord,
  GeneratedAdCopy,
  PainPointCluster,
  PlatformConfigRecord,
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
      data && typeof data === 'object' && 'error' in data && typeof (data as { error?: unknown }).error === 'string'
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

export function formatWindowCountdown(
  item: Pick<CapturedItemRecord, 'eventType' | 'messagingWindowExpiresAt' | 'privateReplySent'>
): {
  label: string;
  tone: 'emerald' | 'amber' | 'crimson' | 'slate';
  expired: boolean;
} {
  if (item.eventType === 'FORUM_POST') {
    return { label: 'Public Thread · No DM Window', tone: 'slate', expired: false };
  }

  if (item.eventType === 'IG_COMMENT' || item.eventType === 'FB_COMMENT') {
    if (item.privateReplySent) {
      return { label: '1-Time Private Reply Sent', tone: 'slate', expired: false };
    }
    if (!item.messagingWindowExpiresAt) {
      return { label: 'Comment Private Reply Eligible', tone: 'emerald', expired: false };
    }
    const diffMs = new Date(item.messagingWindowExpiresAt).getTime() - Date.now();
    if (diffMs <= 0) {
      return { label: '7-Day Private Reply Expired', tone: 'crimson', expired: true };
    }
    const days = Math.floor(diffMs / (24 * 3600 * 1000));
    const hours = Math.floor((diffMs % (24 * 3600 * 1000)) / (3600 * 1000));
    return {
      label: `${days}d ${hours}h left · Private Reply Eligible`,
      tone: days < 1 ? 'amber' : 'emerald',
      expired: false,
    };
  }

  // IG_DM or FB_DM -> 24-hour user-initiated messaging window
  if (!item.messagingWindowExpiresAt) {
    return { label: '24h DM Window Active', tone: 'emerald', expired: false };
  }
  const diffMs = new Date(item.messagingWindowExpiresAt).getTime() - Date.now();
  if (diffMs <= 0) {
    return { label: '24h DM Window Closed', tone: 'crimson', expired: true };
  }
  const hours = Math.floor(diffMs / (3600 * 1000));
  const mins = Math.floor((diffMs % (3600 * 1000)) / (60 * 1000));
  return {
    label: `${hours}h ${mins}m left in 24h DM window`,
    tone: hours < 5 ? 'amber' : 'emerald',
    expired: false,
  };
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
    'eventType',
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
        item.eventType,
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
    requestJson<{ platform: PlatformConfigRecord }>(`/api/platforms/${encodeURIComponent(slug)}/fields`, {
      method: 'PATCH',
      body: JSON.stringify({ selectedFields }),
    }),

  getMetaWebhookConfig: () =>
    requestJson<{
      callbackUrl: string;
      verifyTokenConfigured: boolean;
      appSecretConfigured: boolean;
      pageAccessTokenConfigured: boolean;
      n8nWebhookConfigured: boolean;
      verifyTokenPreview: string;
    }>('/api/webhooks/meta/config'),

  generateVerifyToken: () =>
    requestJson<{ verifyToken: string }>('/api/webhooks/meta/generate-verify-token', {
      method: 'POST',
    }),

  testMetaSignature: (body: {
    scenario: 'ig_comment' | 'fb_comment' | 'ig_dm' | 'fb_dm';
    tamperSignature: boolean;
    ingestEvent: boolean;
    customText?: string;
    authorUsername?: string;
  }) =>
    requestJson<{
      accepted?: boolean;
      signatureVerified: boolean;
      sentSignature: string;
      expectedSignature: string;
      processedCount: number;
      createdItems?: CapturedItemRecord[];
      autoActions?: Array<{
        itemId: string;
        actionType: string;
        mode: string;
        detail: string;
      }>;
      warnings?: string[];
      payload: Record<string, unknown>;
    }>('/api/webhooks/meta/test-signature', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  testMetaAccessToken: (platformSlug: string, accessToken: string) =>
    requestJson<{
      valid: boolean;
      accountId?: string;
      accountName?: string;
      message: string;
    }>('/api/webhooks/meta/test-token', {
      method: 'POST',
      body: JSON.stringify({ platformSlug, accessToken }),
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

  forwardItemToN8n: (itemId: string, webhookUrl?: string) =>
    requestJson<{
      dispatched: boolean;
      mode: string;
      targetHost: string;
      externalResponseId: string;
      item: CapturedItemRecord;
      logs: EngagementLogRecord[];
    }>(`/api/items/${encodeURIComponent(itemId)}/forward-n8n`, {
      method: 'POST',
      body: JSON.stringify({ webhookUrl }),
    }),

  pollHackerNews: (query?: string, limit = 5) =>
    requestJson<{ polledCount: number; items: CapturedItemRecord[]; sourceUrl: string }>(
      '/api/connectors/hacker-news/poll',
      {
        method: 'POST',
        body: JSON.stringify({ query, limit }),
      }
    ),

  pollReddit: (subreddit = 'SaaS', query?: string, limit = 5) =>
    requestJson<{
      polledCount: number;
      authMode: string;
      rateLimitRemaining: number | null;
      items: CapturedItemRecord[];
    }>('/api/connectors/reddit/poll', {
      method: 'POST',
      body: JSON.stringify({ subreddit, query, limit }),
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
        commentToDmTriggers: number;
        replyRate: number;
        n8nForwarded: number;
        avgIntentScore: number;
      };
      channelBreakdown: Array<{
        slug: string;
        name: string;
        channelType: string;
        capturedCount: number;
        avgIntentScore: number;
        autoRepliedCount: number;
        sentToN8nCount: number;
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
    requestJson<{ series: import('../shared/types.ts').KeywordSeriesResult }>(
      '/api/ai/expand-keyword',
      {
        method: 'POST',
        body: JSON.stringify({ seedKeyword, platformSlug, productContext }),
      }
    ),

  getBlueprint: () =>
    requestJson<{
      prismaSchema: string;
      dockerfile: string;
      envExample: string;
      dokployGuide: string;
    }>('/api/blueprint'),
};
