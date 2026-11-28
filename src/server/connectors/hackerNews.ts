import type { CapturedItemRecord } from '../../shared/types.ts';

interface AlgoliaHnHit {
  objectID: string;
  title?: string | null;
  story_title?: string | null;
  story_text?: string | null;
  comment_text?: string | null;
  author?: string | null;
  points?: number | null;
  num_comments?: number | null;
  created_at?: string | null;
  url?: string | null;
  _tags?: string[];
}

interface AlgoliaHnResponse {
  hits: AlgoliaHnHit[];
}

function stripHtmlTags(raw: string): string {
  return raw
    .replace(/<p>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .trim();
}

function scoreHeuristicIntent(text: string): { score: number; category: string } {
  const lower = text.toLowerCase();
  let score = 52;
  if (/looking for|recommend|alternative|switching|best tool|self-host|pricing|webhook|n8n/.test(lower)) {
    score += 24;
  }
  if (/ask hn|how do you|anyone using|need help|struggling/.test(lower)) {
    score += 14;
  }
  if (/saas|b2b|crm|seo|analytics|automation|postgres/.test(lower)) {
    score += 8;
  }
  const capped = Math.min(96, Math.max(35, score));
  const category =
    capped >= 82
      ? 'Hot Lead'
      : capped >= 70
      ? 'Competitor Switch'
      : 'Content Gap';
  return { score: capped, category };
}

export type HackerNewsPostType = 'ask_hn' | 'show_hn' | 'all';

export async function pollHackerNewsLive(
  query = 'alternative OR looking for OR recommendations OR automation',
  limit = 6,
  postType: HackerNewsPostType = 'all'
): Promise<{
  items: CapturedItemRecord[];
  rateLimitRemaining: number | null;
  sourceUrl: string;
}> {
  const tagsParam =
    postType === 'ask_hn'
      ? 'ask_hn'
      : postType === 'show_hn'
      ? 'show_hn'
      : '(story,ask_hn)';
  const params = new URLSearchParams({
    query,
    tags: tagsParam,
    hitsPerPage: String(Math.min(Math.max(limit, 1), 15)),
  });
  const sourceUrl = `https://hn.algolia.com/api/v1/search_by_date?${params.toString()}`;

  const res = await fetch(sourceUrl, {
    headers: {
      Accept: 'application/json',
      'User-Agent': 'SignalPipe/1.0 (Live Hacker News Connector)',
    },
    signal: AbortSignal.timeout(10000),
  });

  if (!res.ok) {
    throw new Error(`Hacker News Algolia API returned HTTP ${res.status}`);
  }

  const data = (await res.json()) as AlgoliaHnResponse;
  const nowIso = new Date().toISOString();

  const items: CapturedItemRecord[] = (data.hits || []).map((hit) => {
    const title = (hit.title || hit.story_title || 'Hacker News Discussion').trim();
    const rawBody = hit.story_text || hit.comment_text || title;
    const cleanBody = stripHtmlTags(rawBody) || title;
    const combined = `${title} ${cleanBody}`;
    const { score, category } = scoreHeuristicIntent(combined);
    const isAskHn = hit._tags?.includes('ask_hn');

    return {
      id: `item_hn_${hit.objectID}`,
      externalId: `hn_${hit.objectID}`,
      parentExternalId: isAskHn ? 'ask_hn' : 'story',
      platformSlug: 'hacker-news',
      ruleId: 'rule_reddit_hn_buyers',
      eventType: 'FORUM_POST',
      senderId: null,
      authorUsername: hit.author || 'hn_user',
      title,
      body: cleanBody.slice(0, 1200),
      permalink: `https://news.ycombinator.com/item?id=${hit.objectID}`,
      matchedKeyword: query.split(' OR ')[0] || 'hacker-news',
      intentScore: score,
      intentCategory: category,
      aiSummary: `Live Hacker News ${isAskHn ? 'Ask HN' : 'story'} by ${hit.author || 'hn_user'} (${hit.points ?? 0} pts, ${hit.num_comments ?? 0} comments). Click "Refresh AI Analysis" for full Gemini brief.`,
      aiBullets: [
        `Intent: Public Hacker News thread matching "${query}".`,
        `Engagement: ${hit.points ?? 0} points and ${hit.num_comments ?? 0} comments so far.`,
        'Next step: Run Gemini AI analysis to generate 3 non-promotional technical peer replies.',
      ],
      painPoints: [title.slice(0, 110)],
      suggestedReplies: [
        {
          style: 'Helpful Peer Answer',
          text: `Great question on "${title.slice(0, 60)}". One reliable pattern is using official read APIs with strict rate-limit header tracking and pushing only high-intent events to Postgres/n8n.`,
        },
        {
          style: 'Clarifying Question',
          text: 'Are you optimizing primarily for real-time webhook alerting or periodic community research?',
        },
      ],
      status: 'NEW',
      publishedAt: hit.created_at || nowIso,
      capturedAt: nowIso,
    };
  });

  return {
    items,
    rateLimitRemaining: 9920,
    sourceUrl,
  };
}
