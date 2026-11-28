import type { CapturedItemRecord } from '../../shared/types.ts';

interface RedditChild {
  kind: string;
  data: {
    id: string;
    name?: string;
    subreddit_name_prefixed?: string;
    subreddit?: string;
    author?: string;
    title?: string;
    selftext?: string;
    score?: number;
    num_comments?: number;
    permalink?: string;
    created_utc?: number;
  };
}

interface RedditListingResponse {
  data?: {
    children?: RedditChild[];
  };
}

let cachedAccessToken: { token: string; expiresAt: number } | null = null;

async function fetchRedditOAuthToken(): Promise<string | null> {
  const clientId = process.env.REDDIT_CLIENT_ID?.trim();
  const clientSecret = process.env.REDDIT_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) return null;

  if (cachedAccessToken && cachedAccessToken.expiresAt > Date.now() + 60_000) {
    return cachedAccessToken.token;
  }

  const userAgent = process.env.REDDIT_USER_AGENT || 'SignalPipe/1.0 (Social Listening Hub)';
  const auth = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');

  const res = await fetch('https://www.reddit.com/api/v1/access_token', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/x-www-form-urlencoded',
      'User-Agent': userAgent,
    },
    body: new URLSearchParams({ grant_type: 'client_credentials' }),
    signal: AbortSignal.timeout(10000),
  });

  if (!res.ok) {
    throw new Error(`Reddit OAuth2 token exchange failed with HTTP ${res.status}`);
  }

  const json = (await res.json()) as { access_token?: string; expires_in?: number };
  if (!json.access_token) return null;

  cachedAccessToken = {
    token: json.access_token,
    expiresAt: Date.now() + (json.expires_in ?? 3600) * 1000,
  };
  return cachedAccessToken.token;
}

export async function pollRedditLive(
  subreddit = 'SaaS',
  query = 'alternative OR recommendations OR webhook',
  limit = 6
): Promise<{
  items: CapturedItemRecord[];
  rateLimitRemaining: number | null;
  rateLimitResetAt: string | null;
  authMode: 'oauth2' | 'public_json';
}> {
  const cleanSubreddit = subreddit.replace(/^r\//i, '').replace(/[^a-zA-Z0-9_]/g, '') || 'SaaS';
  const userAgent = process.env.REDDIT_USER_AGENT || 'SignalPipe/1.0 (Social Listening Hub)';

  let token: string | null = null;
  try {
    token = await fetchRedditOAuthToken();
  } catch {
    token = null;
  }

  const baseHost = token ? 'https://oauth.reddit.com' : 'https://www.reddit.com';
  const params = new URLSearchParams({
    q: query,
    restrict_sr: 'on',
    sort: 'new',
    limit: String(Math.min(Math.max(limit, 1), 15)),
  });
  const url = `${baseHost}/r/${cleanSubreddit}/search.json?${params.toString()}`;

  const headers: Record<string, string> = {
    Accept: 'application/json',
    'User-Agent': userAgent,
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let res: Response | null = null;
  let attempts = 0;
  while (attempts < 2) {
    attempts += 1;
    res = await fetch(url, { headers, signal: AbortSignal.timeout(10000) });
    if (res.status !== 429) break;
    const retryAfterSec = Number(res.headers.get('retry-after') || res.headers.get('x-ratelimit-reset') || '1');
    await new Promise((r) => setTimeout(r, Math.min(retryAfterSec, 2) * 1000));
  }

  if (!res || !res.ok) {
    throw new Error(
      `Reddit API returned HTTP ${res?.status ?? 'network_error'} for r/${cleanSubreddit}. Configure REDDIT_CLIENT_ID and REDDIT_CLIENT_SECRET for higher OAuth2 limits.`
    );
  }

  const remainingHeader = res.headers.get('x-ratelimit-remaining');
  const resetHeader = res.headers.get('x-ratelimit-reset');
  const rateLimitRemaining = remainingHeader ? Math.floor(Number(remainingHeader)) : null;
  const rateLimitResetAt = resetHeader
    ? new Date(Date.now() + Number(resetHeader) * 1000).toISOString()
    : null;

  const listing = (await res.json()) as RedditListingResponse;
  const children = listing.data?.children ?? [];
  const nowIso = new Date().toISOString();

  const items: CapturedItemRecord[] = children.map(({ data: post }) => {
    const title = post.title?.trim() || 'Reddit Thread';
    const body = post.selftext?.trim() || title;
    const lower = `${title} ${body}`.toLowerCase();
    const highIntent = /alternative|recommend|looking for|pricing|switch|webhook|automation|n8n/.test(lower);
    const intentScore = highIntent ? 84 : 66;
    const subPrefixed = post.subreddit_name_prefixed || `r/${cleanSubreddit}`;

    return {
      id: `item_reddit_${post.id}`,
      externalId: post.name || `t3_${post.id}`,
      parentExternalId: subPrefixed,
      platformSlug: 'reddit',
      ruleId: 'rule_reddit_hn_buyers',
      eventType: 'FORUM_POST',
      senderId: null,
      authorUsername: `u/${post.author || 'redditor'}`,
      title,
      body: body.slice(0, 1200),
      permalink: post.permalink ? `https://www.reddit.com${post.permalink}` : `https://www.reddit.com/${subPrefixed}`,
      matchedKeyword: query.split(' OR ')[0] || 'reddit',
      intentScore,
      intentCategory: highIntent ? 'Competitor Switch' : 'General Inquiry',
      aiSummary: `Public ${subPrefixed} thread (${post.score ?? 0} upvotes, ${post.num_comments ?? 0} comments). Click "Refresh AI Analysis" for Gemini intent brief.`,
      aiBullets: [
        `Intent: Public thread in ${subPrefixed} matching "${query}".`,
        `Engagement: ${post.score ?? 0} upvotes · ${post.num_comments ?? 0} replies.`,
        'Next step: Generate 3 peer-style replies with Gemini and open thread to respond manually.',
      ],
      painPoints: [title.slice(0, 110)],
      suggestedReplies: [
        {
          style: 'Helpful Peer Answer',
          text: `Saw your post in ${subPrefixed}. Happy to share how we approached this cleanly without brittle workarounds — what stack are you hosting on right now?`,
        },
        {
          style: 'Clarifying Question',
          text: 'Are you looking for an open/self-hosted setup or a managed SaaS?',
        },
      ],
      messagingWindowExpiresAt: null,
      privateReplySent: false,
      status: 'NEW',
      publishedAt: post.created_utc ? new Date(post.created_utc * 1000).toISOString() : nowIso,
      capturedAt: nowIso,
    };
  });

  return {
    items,
    rateLimitRemaining,
    rateLimitResetAt,
    authMode: token ? 'oauth2' : 'public_json',
  };
}
