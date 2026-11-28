import type { CapturedItemRecord } from '../../shared/types.ts';

export type StackExchangeSite =
  | 'stackoverflow'
  | 'webmasters'
  | 'webapps'
  | 'wordpress'
  | 'softwareengineering'
  | 'superuser';

const ALLOWED_SITES: Record<StackExchangeSite, string> = {
  stackoverflow: 'Stack Overflow',
  webmasters: 'Webmasters (SEO)',
  webapps: 'Web Applications',
  wordpress: 'WordPress',
  softwareengineering: 'Software Engineering',
  superuser: 'Super User',
};

interface StackExchangeQuestion {
  question_id: number;
  title?: string;
  body_markdown?: string;
  body?: string;
  link?: string;
  score?: number;
  answer_count?: number;
  view_count?: number;
  is_answered?: boolean;
  tags?: string[];
  creation_date?: number;
  owner?: {
    display_name?: string;
  };
}

interface StackExchangeResponse {
  items?: StackExchangeQuestion[];
  quota_remaining?: number;
  quota_max?: number;
}

function decodeHtml(raw: string): string {
  return raw
    .replace(/<p>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .trim();
}

export async function pollStackExchangeLive(
  siteInput = 'stackoverflow',
  query = 'webhook',
  limit = 6
): Promise<{
  items: CapturedItemRecord[];
  rateLimitRemaining: number | null;
  siteLabel: string;
}> {
  const site: StackExchangeSite = (
    siteInput in ALLOWED_SITES ? siteInput : 'stackoverflow'
  ) as StackExchangeSite;
  const siteLabel = ALLOWED_SITES[site];

  const params = new URLSearchParams({
    order: 'desc',
    sort: 'creation',
    site,
    q: query.trim() || 'webhook',
    pagesize: String(Math.min(Math.max(limit, 1), 15)),
    filter: 'withbody',
  });

  const url = `https://api.stackexchange.com/2.3/search/advanced?${params.toString()}`;
  const res = await fetch(url, {
    headers: {
      Accept: 'application/json',
      'User-Agent': 'SignalPipe/1.0 (Stack Exchange Listening Connector)',
    },
    signal: AbortSignal.timeout(10000),
  });

  if (!res.ok) {
    throw new Error(`Stack Exchange API returned HTTP ${res.status} for ${siteLabel}.`);
  }

  const data = (await res.json()) as StackExchangeResponse;
  const nowIso = new Date().toISOString();

  const items: CapturedItemRecord[] = (data.items || []).map((q) => {
    const title = decodeHtml(q.title || 'Stack Exchange Question');
    const body = decodeHtml(q.body || q.body_markdown || title);
    const unansweredBoost = q.answer_count === 0 ? 12 : 0;
    const intentBoost = /error|failed|alternative|best way|automate|api|seo|indexing|webhook/i.test(
      `${title} ${body}`
    )
      ? 14
      : 4;
    const intentScore = Math.min(95, 62 + unansweredBoost + intentBoost);
    const tags = Array.isArray(q.tags) ? q.tags.slice(0, 4).join(', ') : site;

    return {
      id: `item_se_${site}_${q.question_id}`,
      externalId: `se_${site}_${q.question_id}`,
      parentExternalId: `${siteLabel} (${tags})`,
      platformSlug: 'stack-exchange',
      ruleId: null,
      eventType: 'FORUM_POST',
      senderId: null,
      authorUsername: decodeHtml(q.owner?.display_name || 'se_member'),
      title,
      body: body.slice(0, 1200),
      permalink: q.link || `https://${site}.stackexchange.com/questions/${q.question_id}`,
      matchedKeyword: query.trim() || site,
      intentScore,
      intentCategory: q.answer_count === 0 ? 'Unanswered Problem' : 'Technical Question',
      aiSummary: `${siteLabel} question (${q.answer_count ?? 0} answers, ${q.view_count ?? 0} views, tags: ${tags}). Click "Analyze with Gemini" to draft a clean technical answer.`,
      aiBullets: [
        `Question in ${siteLabel} matching "${query.trim()}".`,
        `Activity: ${q.answer_count ?? 0} answers · ${q.score ?? 0} votes · ${q.view_count ?? 0} views.`,
        'Next step: Analyze with Gemini to craft a concise, non-promotional technical solution and SEO guide.',
      ],
      painPoints: [title.slice(0, 110)],
      suggestedReplies: [
        {
          style: 'Helpful Peer Answer',
          text: `To solve "${title.slice(0, 65)}", start by verifying your request payload and response headers in isolation, then handle retries cleanly. Happy to walk through the exact configuration step by step.`,
        },
        {
          style: 'Clarifying Question',
          text: 'Which runtime version and error response code are you seeing right before it fails?',
        },
      ],
      status: 'NEW',
      publishedAt: q.creation_date ? new Date(q.creation_date * 1000).toISOString() : nowIso,
      capturedAt: nowIso,
    };
  });

  return {
    items,
    rateLimitRemaining: typeof data.quota_remaining === 'number' ? data.quota_remaining : null,
    siteLabel,
  };
}
