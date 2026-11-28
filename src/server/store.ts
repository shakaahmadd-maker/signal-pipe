import { PLATFORM_CATALOG } from '../shared/catalog.ts';
import type {
  AutomationRuleRecord,
  CapturedItemRecord,
  EngagementLogRecord,
  PainPointCluster,
  PlatformConfigRecord,
} from '../shared/types.ts';
import { encryptSecret } from './crypto.ts';

function hoursFromNow(hours: number): string {
  return new Date(Date.now() + hours * 3600 * 1000).toISOString();
}

function hoursAgo(hours: number): string {
  return new Date(Date.now() - hours * 3600 * 1000).toISOString();
}

export class SignalPipeStore {
  private platforms = new Map<string, PlatformConfigRecord>();
  private encryptedTokens = new Map<string, string>();
  private rules: AutomationRuleRecord[] = [];
  private items: CapturedItemRecord[] = [];
  private logs: EngagementLogRecord[] = [];
  private painPointClusters: PainPointCluster[] = [];

  constructor() {
    this.seedInitialState();
  }

  private seedInitialState() {
    const nowIso = new Date().toISOString();

    for (const entry of PLATFORM_CATALOG) {
      const defaultFields = entry.schemaGroups.flatMap((g) =>
        g.fields.filter((f) => f.defaultEnabled).map((f) => f.key)
      );
      const isMeta = entry.slug === 'instagram-graph' || entry.slug === 'facebook-pages';
      const isHn = entry.slug === 'hacker-news';
      const isReddit = entry.slug === 'reddit';
      const isN8n = entry.slug === 'n8n-whatsapp';

      this.platforms.set(entry.slug, {
        id: `plat_${entry.slug}`,
        slug: entry.slug,
        name: entry.name,
        channelType: entry.channelType,
        authType: entry.authType,
        connectionMode: entry.connectionMode,
        webhookVerifyTokenConfigured: isMeta ? Boolean(process.env.META_WEBHOOK_VERIFY_TOKEN || true) : false,
        credentialsConfigured:
          isHn ||
          (isMeta && Boolean(process.env.META_PAGE_ACCESS_TOKEN)) ||
          (isN8n && Boolean(process.env.N8N_LEAD_WEBHOOK_URL)) ||
          isReddit,
        selectedFields: defaultFields,
        rateLimitRemaining: isMeta ? 186 : isReddit ? 92 : isHn ? 9940 : 195,
        rateLimitMax: isMeta ? 200 : isReddit ? 100 : isHn ? 10000 : 200,
        rateLimitResetAt: hoursFromNow(0.85),
        windowSummary: entry.windowSummary,
        isActive: isMeta || isHn || isReddit || isN8n || entry.slug === 'stack-exchange',
        updatedAt: nowIso,
      });
    }

    this.rules = [
      {
        id: 'rule_ig_comment_dm',
        name: 'IG Reel Comment-to-DM Funnel (GUIDE / LINK / PRICE)',
        platformSlug: 'instagram-graph',
        useCaseType: 'COMMENT_TO_DM_FUNNEL',
        triggerEvent: 'COMMENT',
        matchMode: 'CONTAINS_ANY',
        targetScope: ['ALL_POSTS', '17994827162534011'],
        includeKeywords: ['GUIDE', 'LINK', 'PRICE', 'INFO', 'DEMO'],
        excludeKeywords: ['spam', 'collab', 'promo'],
        publicReplyTemplates: [
          'Just sent the full walkthrough to your DMs, @{username}!',
          'Check your message requests @{username} — dropped the link for you.',
          'Sent over the guide right now @{username}. Let us know if you want the n8n template too!',
        ],
        privateDmTemplate:
          'Hey @{username}, thanks for commenting "{keyword}"! Here is our self-hosted webhook & social listening guide: https://your-domain.com/guide — reply here if you want to connect your WhatsApp intake.',
        forwardToN8nWebhook: true,
        n8nMinIntentScore: 75,
        n8nWebhookUrl: process.env.N8N_LEAD_WEBHOOK_URL || null,
        isActive: true,
        createdAt: hoursAgo(48),
      },
      {
        id: 'rule_fb_dm_triage',
        name: 'Facebook Page DM & Click-to-Messenger Triage',
        platformSlug: 'facebook-pages',
        useCaseType: 'INBOUND_DM_TRIAGE',
        triggerEvent: 'DM',
        matchMode: 'CONTAINS_ANY',
        targetScope: ['INBOX_ALL'],
        includeKeywords: ['pricing', 'agency', 'whatsapp', 'n8n', 'license'],
        excludeKeywords: ['unsubscribe'],
        publicReplyTemplates: [],
        privateDmTemplate:
          'Thanks for reaching out @{username}! Are you rolling this out for an agency team or a single brand? Happy to share workspace pricing.',
        forwardToN8nWebhook: true,
        n8nMinIntentScore: 70,
        n8nWebhookUrl: process.env.N8N_LEAD_WEBHOOK_URL || null,
        isActive: true,
        createdAt: hoursAgo(36),
      },
      {
        id: 'rule_reddit_hn_buyers',
        name: 'High-Intent SaaS & Self-Hosted Webhook Buyer Discovery',
        platformSlug: 'reddit',
        useCaseType: 'OUTBOUND_BUYER_DISCOVERY',
        triggerEvent: 'POST_SEARCH',
        matchMode: 'CONTAINS_ANY',
        targetScope: ['r/SaaS', 'r/marketing', 'r/n8n', 'ask_hn'],
        includeKeywords: ['alternative to', 'looking for recommendations', 'comment-to-dm', 'webhook', 'self-hosted'],
        excludeKeywords: ['hiring', 'crypto'],
        publicReplyTemplates: [],
        privateDmTemplate: null,
        forwardToN8nWebhook: true,
        n8nMinIntentScore: 80,
        n8nWebhookUrl: process.env.N8N_LEAD_WEBHOOK_URL || null,
        isActive: true,
        createdAt: hoursAgo(24),
      },
    ];

    this.items = [
      {
        id: 'item_ig_comment_01',
        externalId: '18024958173920144',
        parentExternalId: '17994827162534011',
        platformSlug: 'instagram-graph',
        ruleId: 'rule_ig_comment_dm',
        eventType: 'IG_COMMENT',
        senderId: '69823410928374',
        authorUsername: 'mira.growth',
        title: 'Reel Comment · Meta Webhook Setup Walkthrough',
        body: 'GUIDE please! We run 4 ecommerce brands and want Comment-to-DM wired straight into our n8n WhatsApp intake without per-contact pricing.',
        permalink: 'https://www.instagram.com/',
        matchedKeyword: 'GUIDE',
        intentScore: 93,
        intentCategory: 'Hot Lead',
        aiSummary:
          'Multi-brand ecommerce operator explicitly requesting the setup guide and n8n/WhatsApp integration.',
        aiBullets: [
          'Intent: Ready-to-evaluate buyer managing 4 ecommerce brands seeking self-hosted Comment-to-DM.',
          'Window: Eligible for 1-time Private Reply DM (6d 22h remaining in Meta 7-day comment window).',
          'Next step: Fire Public + Private Reply with guide link and forward lead to n8n WhatsApp coordinator.',
        ],
        painPoints: [
          'Per-contact SaaS pricing scales too fast for multi-brand teams',
          'Need direct Comment-to-DM routing into n8n and WhatsApp Business Cloud',
        ],
        suggestedReplies: [
          {
            style: 'Public Comment Reply',
            text: 'Just sent the multi-brand walkthrough to your DMs, @mira.growth!',
          },
          {
            style: 'Private DM Reply',
            text: 'Hey @mira.growth! Here is the self-hosted Comment-to-DM + n8n WhatsApp guide. Since you run 4 brands, happy to show how one Dokploy container handles multiple IG accounts without per-contact fees.',
          },
          {
            style: 'Direct DM Reply',
            text: 'Happy to share the n8n JSON blueprint too once you reply here — which WhatsApp provider are you using?',
          },
        ],
        messagingWindowExpiresAt: hoursFromNow(166),
        privateReplySent: false,
        status: 'NEW',
        publishedAt: hoursAgo(2),
        capturedAt: hoursAgo(2),
      },
      {
        id: 'item_ig_dm_02',
        externalId: 'aWdfZAG1faXRlbToxOklHTWVzc2FnZTAy',
        parentExternalId: '120214889304110221',
        platformSlug: 'instagram-graph',
        ruleId: 'rule_ig_comment_dm',
        eventType: 'IG_DM',
        senderId: '77192837465102',
        authorUsername: 'tomas.revops',
        title: 'Direct Message · Click-to-Direct Ad Referral',
        body: 'Saw your ad about self-hosted Instagram webhooks. Does your handler check X-Hub-Signature-256 and track the 24-hour DM window automatically? Looking to migrate this week.',
        permalink: 'https://www.instagram.com/direct/inbox/',
        matchedKeyword: 'webhook',
        intentScore: 95,
        intentCategory: 'Pricing Inquiry',
        aiSummary:
          'Technical RevOps buyer arriving from Click-to-Direct ad asking about Meta security compliance and immediate migration.',
        aiBullets: [
          'Intent: High-urgency technical buyer evaluating migration timeline this week.',
          'Window: 21h 45m remaining inside Meta 24-hour user-initiated DM messaging window.',
          'Next step: Confirm HMAC SHA-256 + 24h window enforcement in DM and escalate to WhatsApp sales.',
        ],
        painPoints: [
          'Compliance anxiety around Meta 24-hour messaging windows and HMAC signature verification',
          'Urgent need to migrate off brittle webhook scripts',
        ],
        suggestedReplies: [
          {
            style: 'Direct DM Reply',
            text: 'Yes @tomas.revops — every POST to /api/webhooks/meta verifies X-Hub-Signature-256 with timing-safe HMAC SHA-256, and every DM tracks its exact 24-hour reply cutoff. Want our Dokploy deployment checklist?',
          },
          {
            style: 'Soft Resource Mention',
            text: 'We built both X-Hub-Signature-256 verification and automatic 7-day / 24-hour window guards into the core handler. Happy to walk through it on a quick call or send the schema docs.',
          },
          {
            style: 'Clarifying Question',
            text: 'Awesome timing — how many IG Business accounts and Facebook Pages are you migrating over?',
          },
        ],
        messagingWindowExpiresAt: hoursFromNow(21.75),
        privateReplySent: false,
        status: 'NEW',
        publishedAt: hoursAgo(2.25),
        capturedAt: hoursAgo(2.25),
      },
      {
        id: 'item_fb_comment_03',
        externalId: '104829103847192_88219401234',
        parentExternalId: '104829103847192_4410293847',
        platformSlug: 'facebook-pages',
        ruleId: 'rule_fb_dm_triage',
        eventType: 'FB_COMMENT',
        senderId: '91827364551029',
        authorUsername: 'Daniel Kowalski',
        title: 'Facebook Page Post Comment · Agency Automation Post',
        body: 'PRICE for agency multi-brand license? We need 5 client workspaces with Facebook Page feed comments triggering WhatsApp alerts.',
        permalink: 'https://www.facebook.com/',
        matchedKeyword: 'PRICE',
        intentScore: 89,
        intentCategory: 'Pricing Inquiry',
        aiSummary:
          'Agency owner requesting pricing for 5 client workspaces connecting Facebook Page comments to WhatsApp.',
        aiBullets: [
          'Intent: Clear commercial inquiry for a 5-workspace agency deployment.',
          'Window: Private Reply already auto-dispatched; monitor Messenger for reply.',
          'Next step: Forward qualified lead summary to n8n / WhatsApp intake for agency quote.',
        ],
        painPoints: [
          'Agencies need multi-workspace isolation for client Facebook Pages',
          'Manual monitoring of ad comments causes slow lead response times',
        ],
        suggestedReplies: [
          {
            style: 'Public Comment Reply',
            text: 'Just sent the 5-workspace agency breakdown straight to your Messenger, Daniel!',
          },
          {
            style: 'Private DM Reply',
            text: 'Hi Daniel — thanks for asking about our agency setup! Because you self-host on your own VPS, you can connect all 5 client Pages and route qualified comments directly to your WhatsApp intake.',
          },
          {
            style: 'Clarifying Question',
            text: 'Are all 5 client Pages already verified under your Facebook Business Portfolio?',
          },
        ],
        messagingWindowExpiresAt: hoursFromNow(161),
        privateReplySent: true,
        status: 'AUTO_REPLIED',
        publishedAt: hoursAgo(7),
        capturedAt: hoursAgo(7),
      },
      {
        id: 'item_reddit_04',
        externalId: 't3_1h8k2p9',
        parentExternalId: 'r/SaaS',
        platformSlug: 'reddit',
        ruleId: 'rule_reddit_hn_buyers',
        eventType: 'FORUM_POST',
        senderId: null,
        authorUsername: 'u/founder_dev_ops',
        title: 'Best alternative to ManyChat that lets me self-host on a VPS and forward to n8n?',
        body: 'Looking for recommendations on an Instagram comment-to-DM + Reddit social listening hub we can deploy via Dokploy without per-contact pricing. Ideally includes Gemini or OpenAI lead scoring before hitting WhatsApp.',
        permalink: 'https://www.reddit.com/r/SaaS/',
        matchedKeyword: 'alternative to',
        intentScore: 91,
        intentCategory: 'Competitor Switch',
        aiSummary:
          'SaaS founder actively seeking a self-hosted Dokploy alternative to ManyChat with n8n + AI lead scoring.',
        aiBullets: [
          'Intent: Active competitor switcher with exact technical stack match (Dokploy + n8n + IG webhooks).',
          'Window: Public Reddit thread (no Meta messaging limit — engage via helpful peer reply).',
          'Next step: Draft a transparent, non-promotional peer answer covering Meta Private Replies + Dokploy.',
        ],
        painPoints: [
          'High per-contact pricing on legacy DM automation SaaS platforms',
          'Fragmented stack between inbound Instagram comments and outbound Reddit listening',
        ],
        suggestedReplies: [
          {
            style: 'Helpful Peer Answer',
            text: 'If you are already running Dokploy + n8n, the cleanest pattern is putting a thin webhook receiver in front of n8n to handle Meta X-Hub-Signature-256 verification and track the 7-day Private Reply / 24-hour DM windows in Postgres before forwarding qualified events (intent >= 75) to n8n.',
          },
          {
            style: 'Soft Resource Mention',
            text: 'Ran into the exact same per-contact pricing wall last quarter. We ended up self-hosting a Postgres + Meta Graph webhook hub on Dokploy that scores both IG comments and Reddit threads before pushing to WhatsApp via n8n. Happy to share the Prisma schema and webhook handler structure if useful.',
          },
          {
            style: 'Clarifying Question',
            text: 'Are you mostly triggering off Instagram Reel comments or Click-to-DM ads? The Private Replies API has a strict 1-DM-per-comment rule within 7 days that trips up a lot of custom n8n setups.',
          },
        ],
        messagingWindowExpiresAt: null,
        privateReplySent: false,
        status: 'NEW',
        publishedAt: hoursAgo(4.5),
        capturedAt: hoursAgo(4.5),
      },
      {
        id: 'item_hn_05',
        externalId: 'hn_42219843',
        parentExternalId: 'ask_hn',
        platformSlug: 'hacker-news',
        ruleId: 'rule_reddit_hn_buyers',
        eventType: 'FORUM_POST',
        senderId: null,
        authorUsername: 'j_lin_eng',
        title: 'Ask HN: Compliant ways to listen to Reddit/HN threads and qualify leads without scraping?',
        body: 'We want to monitor Ask HN, Stack Exchange, and a few subreddits for developer pain points and feed recurring phrases into our SEO and Google Ads copy. What official APIs and rate-limit patterns work reliably?',
        permalink: 'https://news.ycombinator.com/ask',
        matchedKeyword: 'webhook',
        intentScore: 82,
        intentCategory: 'Content Gap',
        aiSummary:
          'Engineering lead asking for compliant, zero-scraping social listening APIs that turn thread phrases into SEO & ad copy.',
        aiBullets: [
          'Intent: Technical decision-maker researching compliant API-first social listening workflows.',
          'Window: Public Hacker News thread — high visibility for a detailed technical peer response.',
          'Next step: Share Algolia HN + Reddit OAuth2 rate-limit header architecture.',
        ],
        painPoints: [
          'Fragile web scrapers break and violate platform terms of service',
          'Hard to synthesize scattered forum threads into structured SEO outlines and ad headlines',
        ],
        suggestedReplies: [
          {
            style: 'Helpful Peer Answer',
            text: 'For HN, hn.algolia.com/api/v1/search_by_date gives you structured JSON with zero auth and generous limits. For Reddit, pair OAuth2 with strict X-Ratelimit-Remaining and X-Ratelimit-Reset header tracking so you back off cleanly before hitting 429s.',
          },
          {
            style: 'Soft Resource Mention',
            text: 'Sticking strictly to official read endpoints (Algolia HN, Stack Exchange v2.3, Discourse /search.json, Reddit OAuth2) keeps everything compliant. Clustering extracted pain-point phrases with structured JSON LLM outputs makes turning threads into Google Ads copy surprisingly fast.',
          },
          {
            style: 'Clarifying Question',
            text: 'Are you looking for real-time alerting to Slack/WhatsApp or a daily digest clustered by topic?',
          },
        ],
        messagingWindowExpiresAt: null,
        privateReplySent: false,
        status: 'NEW',
        publishedAt: hoursAgo(5.5),
        capturedAt: hoursAgo(5.5),
      },
      {
        id: 'item_fb_dm_06',
        externalId: 'm_mid_fb_8931029',
        parentExternalId: '104829103847192',
        platformSlug: 'facebook-pages',
        ruleId: 'rule_fb_dm_triage',
        eventType: 'FB_DM',
        senderId: '55192038471203',
        authorUsername: 'Priya Nair',
        title: 'Facebook Page Messenger DM',
        body: 'Hi team, we already use n8n for WhatsApp Business Cloud. Can your hub push only leads above intent score 80 so our coordinators do not get spammed?',
        permalink: 'https://business.facebook.com/latest/inbox/all',
        matchedKeyword: 'whatsapp',
        intentScore: 86,
        intentCategory: 'Hot Lead',
        aiSummary:
          'Existing n8n + WhatsApp Business Cloud team asking about intent-score thresholding to prevent coordinator alert fatigue.',
        aiBullets: [
          'Intent: Qualified prospect with existing n8n + WhatsApp infrastructure.',
          'Window: 4h 20m remaining in 24-hour Messenger window — reply urgently.',
          'Next step: Confirm configurable intent threshold slider and dispatch test payload.',
        ],
        painPoints: [
          'WhatsApp sales coordinators get overwhelmed by unfiltered low-intent social DMs',
          'Need deterministic intent score gating before n8n webhook dispatch',
        ],
        suggestedReplies: [
          {
            style: 'Direct DM Reply',
            text: 'Hi Priya! Yes — every automation rule includes an Intent Score threshold (default 75, adjustable up to 95) so only high-intent leads trigger your n8n WhatsApp webhook.',
          },
          {
            style: 'Soft Resource Mention',
            text: 'Exactly what we built the threshold filter for. You can also test your n8n webhook envelope right from the Live Action Desk before going live.',
          },
          {
            style: 'Clarifying Question',
            text: 'Roughly how many inbound comments and DMs are you receiving per week across Facebook and Instagram?',
          },
        ],
        messagingWindowExpiresAt: hoursFromNow(4.33),
        privateReplySent: false,
        status: 'SENT_TO_N8N',
        publishedAt: hoursAgo(19.6),
        capturedAt: hoursAgo(19.6),
      },
    ];

    this.logs = [
      {
        id: 'log_01',
        itemId: 'item_fb_comment_03',
        actionType: 'PUBLIC_COMMENT_REPLY',
        payloadText: 'Just sent the 5-workspace agency breakdown straight to your Messenger, Daniel!',
        externalResponseId: 'fb_reply_99104218',
        performedAt: hoursAgo(6.9),
      },
      {
        id: 'log_02',
        itemId: 'item_fb_comment_03',
        actionType: 'PRIVATE_DM_REPLY',
        payloadText:
          'Hi Daniel — thanks for asking about our agency setup! Here is our self-hosted multi-workspace guide.',
        externalResponseId: 'fb_private_dm_442910',
        performedAt: hoursAgo(6.89),
      },
      {
        id: 'log_03',
        itemId: 'item_fb_dm_06',
        actionType: 'N8N_WEBHOOK_DISPATCHED',
        payloadText: 'Dispatched lead payload (intentScore: 86) to n8n WhatsApp intake coordinator.',
        externalResponseId: 'n8n_exec_771204',
        performedAt: hoursAgo(19.5),
      },
    ];

    this.painPointClusters = [
      {
        id: 'cluster_pricing_vps',
        theme: 'Per-Contact Pricing Fatigue & Self-Hosted VPS Control',
        frequency: 14,
        avgIntentScore: 92,
        channels: ['Instagram', 'Reddit', 'Facebook Pages'],
        summary:
          'Agencies and multi-brand operators are actively switching away from per-contact SaaS DM tools toward Dokploy/PostgreSQL self-hosted hubs.',
        sampleQuotes: [
          'We run 4 ecommerce brands and want Comment-to-DM wired straight into n8n without per-contact pricing.',
          'Best alternative to ManyChat that lets me self-host on a VPS and forward to n8n?',
          'PRICE for agency multi-brand license? We need 5 client workspaces.',
        ],
      },
      {
        id: 'cluster_meta_compliance',
        theme: 'Meta 7-Day Private Reply & 24-Hour DM Window Guardrails',
        frequency: 11,
        avgIntentScore: 88,
        channels: ['Instagram', 'Stack Exchange', 'Hacker News'],
        summary:
          'RevOps and engineering teams worry about accidentally violating Meta messaging policies or shipping unverified webhook endpoints.',
        sampleQuotes: [
          'Does your handler check X-Hub-Signature-256 and track the 24-hour DM window automatically?',
          'The Private Replies API has a strict 1-DM-per-comment rule within 7 days that trips up custom n8n setups.',
        ],
      },
      {
        id: 'cluster_whatsapp_triage',
        theme: 'Filtering Noise Before n8n & WhatsApp Sales Escalation',
        frequency: 9,
        avgIntentScore: 86,
        channels: ['Facebook Pages', 'Instagram', 'n8n / WhatsApp'],
        summary:
          'Sales coordinators using WhatsApp Business Cloud need AI intent scoring to block low-intent chatter while routing hot leads in seconds.',
        sampleQuotes: [
          'Can your hub push only leads above intent score 80 so our coordinators do not get spammed?',
          'Manual monitoring of ad comments causes slow lead response times.',
        ],
      },
      {
        id: 'cluster_api_listening',
        theme: 'Compliant Zero-Scraping Community Listening for SEO & Ads',
        frequency: 8,
        avgIntentScore: 81,
        channels: ['Hacker News', 'Reddit', 'Stack Exchange'],
        summary:
          'Growth teams want official API connectors with rate-limit backoff that convert real audience wording into ad headlines and SEO briefs.',
        sampleQuotes: [
          'Compliant ways to listen to Reddit/HN threads and qualify leads without scraping?',
          'Feed recurring phrases directly into our SEO and Google Ads copy.',
        ],
      },
    ];
  }

  listPlatforms(): PlatformConfigRecord[] {
    return Array.from(this.platforms.values());
  }

  getPlatform(slug: string): PlatformConfigRecord | undefined {
    return this.platforms.get(slug);
  }

  updatePlatformFields(slug: string, selectedFields: string[]): PlatformConfigRecord | null {
    const existing = this.platforms.get(slug);
    if (!existing) return null;
    const updated: PlatformConfigRecord = {
      ...existing,
      selectedFields,
      updatedAt: new Date().toISOString(),
    };
    this.platforms.set(slug, updated);
    return updated;
  }

  updatePlatformRateLimit(
    slug: string,
    remaining: number | null,
    resetAt: string | null
  ): PlatformConfigRecord | null {
    const existing = this.platforms.get(slug);
    if (!existing) return null;
    const updated: PlatformConfigRecord = {
      ...existing,
      rateLimitRemaining: remaining ?? existing.rateLimitRemaining,
      rateLimitResetAt: resetAt ?? existing.rateLimitResetAt,
      updatedAt: new Date().toISOString(),
    };
    this.platforms.set(slug, updated);
    return updated;
  }

  saveEncryptedToken(slug: string, rawToken: string): PlatformConfigRecord | null {
    const existing = this.platforms.get(slug);
    if (!existing) return null;
    this.encryptedTokens.set(slug, encryptSecret(rawToken));
    const updated: PlatformConfigRecord = {
      ...existing,
      credentialsConfigured: true,
      isActive: true,
      updatedAt: new Date().toISOString(),
    };
    this.platforms.set(slug, updated);
    return updated;
  }

  listRules(platformSlug?: string): AutomationRuleRecord[] {
    if (!platformSlug) return [...this.rules];
    return this.rules.filter((r) => r.platformSlug === platformSlug);
  }

  createRule(input: Omit<AutomationRuleRecord, 'id' | 'createdAt'>): AutomationRuleRecord {
    const rule: AutomationRuleRecord = {
      ...input,
      id: `rule_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      createdAt: new Date().toISOString(),
    };
    this.rules.unshift(rule);
    return rule;
  }

  toggleRule(id: string, isActive: boolean): AutomationRuleRecord | null {
    const idx = this.rules.findIndex((r) => r.id === id);
    if (idx === -1) return null;
    this.rules[idx] = { ...this.rules[idx], isActive };
    return this.rules[idx];
  }

  deleteRule(id: string): boolean {
    const before = this.rules.length;
    this.rules = this.rules.filter((r) => r.id !== id);
    return this.rules.length < before;
  }

  matchRule(
    platformSlug: string,
    triggerEvent: AutomationRuleRecord['triggerEvent'],
    text: string,
    scopeId?: string | null
  ): { rule: AutomationRuleRecord; matchedKeyword: string } | null {
    const lowerText = text.toLowerCase();
    const candidates = this.rules.filter(
      (r) => r.isActive && r.platformSlug === platformSlug && r.triggerEvent === triggerEvent
    );

    for (const rule of candidates) {
      if (
        scopeId &&
        rule.targetScope.length > 0 &&
        !rule.targetScope.includes('ALL_POSTS') &&
        !rule.targetScope.includes('INBOX_ALL') &&
        !rule.targetScope.includes(scopeId)
      ) {
        continue;
      }

      const excluded = rule.excludeKeywords.some(
        (kw) => kw.trim() && lowerText.includes(kw.toLowerCase())
      );
      if (excluded) continue;

      if (rule.includeKeywords.length === 0) {
        return { rule, matchedKeyword: 'ALL' };
      }

      if (rule.matchMode === 'EXACT_MATCH') {
        const hit = rule.includeKeywords.find((kw) => lowerText.trim() === kw.trim().toLowerCase());
        if (hit) return { rule, matchedKeyword: hit };
      } else if (rule.matchMode === 'CONTAINS_ALL') {
        const allMatched = rule.includeKeywords.every((kw) =>
          lowerText.includes(kw.trim().toLowerCase())
        );
        if (allMatched) return { rule, matchedKeyword: rule.includeKeywords.join(' + ') };
      } else {
        const hit = rule.includeKeywords.find(
          (kw) => kw.trim() && lowerText.includes(kw.trim().toLowerCase())
        );
        if (hit) return { rule, matchedKeyword: hit };
      }
    }
    return null;
  }

  listItems(): CapturedItemRecord[] {
    return [...this.items];
  }

  getItem(id: string): CapturedItemRecord | undefined {
    return this.items.find((i) => i.id === id);
  }

  upsertItem(item: CapturedItemRecord): CapturedItemRecord {
    const existingIdx = this.items.findIndex((i) => i.externalId === item.externalId);
    if (existingIdx !== -1) {
      this.items[existingIdx] = { ...this.items[existingIdx], ...item, id: this.items[existingIdx].id };
      return this.items[existingIdx];
    }
    this.items.unshift(item);
    return item;
  }

  updateItem(id: string, patch: Partial<CapturedItemRecord>): CapturedItemRecord | null {
    const idx = this.items.findIndex((i) => i.id === id);
    if (idx === -1) return null;
    this.items[idx] = { ...this.items[idx], ...patch };
    return this.items[idx];
  }

  listLogs(itemId?: string): EngagementLogRecord[] {
    if (!itemId) return [...this.logs];
    return this.logs.filter((l) => l.itemId === itemId);
  }

  addLog(entry: Omit<EngagementLogRecord, 'id' | 'performedAt'>): EngagementLogRecord {
    const log: EngagementLogRecord = {
      ...entry,
      id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      performedAt: new Date().toISOString(),
    };
    this.logs.unshift(log);
    return log;
  }

  getPainPointClusters(): PainPointCluster[] {
    return [...this.painPointClusters];
  }

  setPainPointClusters(clusters: PainPointCluster[]): void {
    this.painPointClusters = clusters;
  }
}

export const store = new SignalPipeStore();
