import type { CapturedItemRecord } from '../../shared/types.ts';

export type LemmyDiscourseSource = 'discourse' | 'lemmy';

const ALLOWED_DISCOURSE_HOSTS: Record<string, string> = {
  'community.n8n.io': 'n8n Community',
  'meta.discourse.org': 'Discourse Meta',
  'discuss.huggingface.co': 'Hugging Face Forum',
  'community.cloudflare.com': 'Cloudflare Community',
};

interface DiscourseSearchResponse {
  posts?: Array<{
    id: number;
    username?: string;
    blurb?: string;
    created_at?: string;
    topic_id?: number;
    like_count?: number;
  }>;
  topics?: Array<{
    id: number;
    title?: string;
    slug?: string;
    posts_count?: number;
    views?: number;
    tags?: string[];
  }>;
}

interface LemmySearchResponse {
  posts?: Array<{
    post?: {
      id: number;
      name?: string;
      body?: string;
      ap_id?: string;
      published?: string;
    };
    creator?: {
      name?: string;
    };
    community?: {
      name?: string;
      title?: string;
    };
    counts?: {
      score?: number;
      comments?: number;
    };
  }>;
}

export async function pollLemmyDiscourseLive(params: {
  source: LemmyDiscourseSource;
  query: string;
  discourseHost?: string;
  limit?: number;
}): Promise<{
  items: CapturedItemRecord[];
  sourceLabel: string;
}> {
  const query = params.query.trim() || 'automation';
  const limit = Math.min(Math.max(params.limit ?? 6, 1), 15);
  const nowIso = new Date().toISOString();

  if (params.source === 'lemmy') {
    const qs = new URLSearchParams({
      q: query,
      type_: 'Posts',
      sort: 'New',
      limit: String(limit),
    });
    const url = `https://lemmy.world/api/v3/search?${qs.toString()}`;
    const res = await fetch(url, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'SignalPipe/1.0 (Lemmy Public Search Connector)',
      },
      signal: AbortSignal.timeout(10000),
    });

    if (!res.ok) {
      throw new Error(`Lemmy public API returned HTTP ${res.status}.`);
    }

    const data = (await res.json()) as LemmySearchResponse;
    const items: CapturedItemRecord[] = (data.posts || []).map((entry) => {
      const post = entry.post;
      const title = post?.name?.trim() || 'Lemmy Community Post';
      const body = post?.body?.trim() || title;
      const commName = entry.community?.name ? `c/${entry.community.name}` : 'lemmy.world';
      const highIntent = /alternative|recommend|looking for|self-host|help|how do/i.test(
        `${title} ${body}`
      );
      const intentScore = highIntent ? 82 : 67;

      return {
        id: `item_lemmy_${post?.id ?? Date.now()}`,
        externalId: `lemmy_${post?.id ?? Date.now()}`,
        parentExternalId: commName,
        platformSlug: 'lemmy-discourse',
        ruleId: null,
        eventType: 'FORUM_POST',
        senderId: null,
        authorUsername: entry.creator?.name ? `@${entry.creator.name}` : 'lemmy_user',
        title,
        body: body.slice(0, 1200),
        permalink: post?.ap_id || `https://lemmy.world/post/${post?.id ?? ''}`,
        matchedKeyword: query,
        intentScore,
        intentCategory: highIntent ? 'Competitor Switch' : 'Community Discussion',
        aiSummary: `Live Lemmy post in ${commName} (${entry.counts?.score ?? 0} votes, ${entry.counts?.comments ?? 0} comments). Click "Analyze with Gemini" for full brief.`,
        aiBullets: [
          `Community thread in ${commName} matching "${query}".`,
          `Engagement: ${entry.counts?.score ?? 0} votes · ${entry.counts?.comments ?? 0} comments.`,
          'Next step: Analyze with Gemini to draft a helpful peer answer or SEO content plan.',
        ],
        painPoints: [title.slice(0, 110)],
        suggestedReplies: [
          {
            style: 'Helpful Peer Answer',
            text: `Saw your question in ${commName}. Happy to share what worked cleanly in our setup without heavy lock-in — are you self-hosting on Docker?`,
          },
          {
            style: 'Clarifying Question',
            text: 'What part of the setup is giving you the most friction right now?',
          },
        ],
        status: 'NEW',
        publishedAt: post?.published || nowIso,
        capturedAt: nowIso,
      };
    });

    return { items, sourceLabel: 'Lemmy (lemmy.world)' };
  }

  // Discourse public forum search (strict allowlisted public hosts only -> zero SSRF risk)
  const host =
    params.discourseHost && params.discourseHost in ALLOWED_DISCOURSE_HOSTS
      ? params.discourseHost
      : 'community.n8n.io';
  const sourceLabel = ALLOWED_DISCOURSE_HOSTS[host];

  const qs = new URLSearchParams({ q: query });
  const url = `https://${host}/search.json?${qs.toString()}`;
  const res = await fetch(url, {
    headers: {
      Accept: 'application/json',
      'User-Agent': 'SignalPipe/1.0 (Discourse Public Search Connector)',
    },
    signal: AbortSignal.timeout(10000),
  });

  if (!res.ok) {
    throw new Error(`${sourceLabel} (${host}) returned HTTP ${res.status}.`);
  }

  const data = (await res.json()) as DiscourseSearchResponse;
  const topicMap = new Map((data.topics || []).map((t) => [t.id, t]));
  const posts = (data.posts || []).slice(0, limit);

  const items: CapturedItemRecord[] = posts.map((post) => {
    const topic = post.topic_id ? topicMap.get(post.topic_id) : undefined;
    const title = topic?.title?.trim() || `${sourceLabel} Discussion`;
    const body = post.blurb?.trim() || title;
    const highIntent = /error|help|how to|webhook|seo|analytics|alternative|issue/i.test(
      `${title} ${body}`
    );
    const intentScore = highIntent ? 84 : 68;
    const permalink = topic?.slug
      ? `https://${host}/t/${topic.slug}/${topic.id}`
      : `https://${host}`;

    return {
      id: `item_discourse_${host.replace(/\./g, '_')}_${post.id}`,
      externalId: `disc_${post.id}`,
      parentExternalId: sourceLabel,
      platformSlug: 'lemmy-discourse',
      ruleId: null,
      eventType: 'FORUM_POST',
      senderId: null,
      authorUsername: post.username ? `@${post.username}` : 'forum_member',
      title,
      body: body.slice(0, 1200),
      permalink,
      matchedKeyword: query,
      intentScore,
      intentCategory: highIntent ? 'Solution Seeking' : 'Community Discussion',
      aiSummary: `Live ${sourceLabel} thread (${topic?.posts_count ?? 1} posts). Click "Analyze with Gemini" to score buyer intent and draft a reply.`,
      aiBullets: [
        `Forum thread on ${sourceLabel} matching "${query}".`,
        `Thread activity: ${topic?.posts_count ?? 1} replies · ${post.like_count ?? 0} likes.`,
        'Next step: Run Gemini analysis to write a helpful technical answer and expand into blog keywords.',
      ],
      painPoints: [title.slice(0, 110)],
      suggestedReplies: [
        {
          style: 'Helpful Peer Answer',
          text: `We ran into a similar pattern with "${title.slice(0, 55)}". Checking signature headers and payload parsing order usually clears it up fast — happy to share the exact steps.`,
        },
        {
          style: 'Clarifying Question',
          text: 'Are you hosting this on a VPS with Docker or running on cloud?',
        },
      ],
      status: 'NEW',
      publishedAt: post.created_at || nowIso,
      capturedAt: nowIso,
    };
  });

  return { items, sourceLabel };
}
