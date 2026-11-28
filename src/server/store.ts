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
      const isHn = entry.slug === 'hacker-news';
      const isReddit = entry.slug === 'reddit';
      const isSe = entry.slug === 'stack-exchange';
      const isNoKey = entry.connectionMode === 'No Key Needed';

      this.platforms.set(entry.slug, {
        id: `plat_${entry.slug}`,
        slug: entry.slug,
        name: entry.name,
        channelType: entry.channelType,
        authType: entry.authType,
        connectionMode: entry.connectionMode,
        credentialsConfigured: isNoKey || isReddit,
        selectedFields: defaultFields,
        rateLimitRemaining: isHn ? 9940 : isReddit ? 92 : isSe ? 294 : 195,
        rateLimitMax: isHn ? 10000 : isReddit ? 100 : isSe ? 300 : 200,
        rateLimitResetAt: hoursFromNow(0.85),
        windowSummary: entry.windowSummary,
        isActive: isNoKey || isReddit,
        updatedAt: nowIso,
      });
    }

    this.rules = [
      {
        id: 'rule_reddit_buyers',
        name: 'High-Intent SaaS & Self-Hosted Tool Buyer Discovery',
        platformSlug: 'reddit',
        useCaseType: 'OUTBOUND_BUYER_DISCOVERY',
        triggerEvent: 'POST_SEARCH',
        matchMode: 'CONTAINS_ANY',
        targetScope: ['r/SaaS', 'r/marketing', 'r/entrepreneur'],
        includeKeywords: [
          'alternative to',
          'looking for recommendations',
          'self-hosted',
          'workflow automation',
          'lead generation',
        ],
        excludeKeywords: ['hiring', 'crypto'],
        minIntentScore: 80,
        isActive: true,
        createdAt: hoursAgo(36),
      },
      {
        id: 'rule_hn_ask',
        name: 'Ask HN Founder Tool & SEO Question Hunter',
        platformSlug: 'hacker-news',
        useCaseType: 'SEO_CONTENT_GAP',
        triggerEvent: 'POST_SEARCH',
        matchMode: 'CONTAINS_ANY',
        targetScope: ['ask_hn'],
        includeKeywords: ['recommend', 'alternative', 'social listening', 'seo', 'keyword'],
        excludeKeywords: ['who is hiring'],
        minIntentScore: 75,
        isActive: true,
        createdAt: hoursAgo(24),
      },
      {
        id: 'rule_se_seo',
        name: 'Stack Exchange Unanswered SEO & Integration Questions',
        platformSlug: 'stack-exchange',
        useCaseType: 'SEO_CONTENT_GAP',
        triggerEvent: 'POST_SEARCH',
        matchMode: 'CONTAINS_ANY',
        targetScope: ['webmasters', 'stackoverflow', 'wordpress'],
        includeKeywords: ['indexing', 'ranking', 'webhook', 'organic traffic', 'schema'],
        excludeKeywords: ['homework'],
        minIntentScore: 70,
        isActive: true,
        createdAt: hoursAgo(18),
      },
    ];

    this.items = [
      {
        id: 'item_reddit_01',
        externalId: 't3_1h8k2p9',
        parentExternalId: 'r/SaaS',
        platformSlug: 'reddit',
        ruleId: 'rule_reddit_buyers',
        eventType: 'FORUM_POST',
        senderId: null,
        authorUsername: 'u/founder_dev_ops',
        title: 'Best self-hosted tool for social listening + SEO keyword discovery on a VPS?',
        body: 'Looking for recommendations on a community listening and keyword research hub we can deploy via Dokploy without expensive per-seat SaaS pricing. Ideally scores buyer intent with Gemini and turns real questions into blog outlines.',
        permalink: 'https://www.reddit.com/r/SaaS/',
        matchedKeyword: 'self-hosted',
        intentScore: 91,
        intentCategory: 'Competitor Switch',
        aiSummary:
          'SaaS founder actively seeking a self-hosted Dokploy alternative for community listening, AI lead scoring, and SEO content planning.',
        aiBullets: [
          'Intent: Active evaluator tired of expensive per-seat listening & SEO SaaS subscriptions.',
          'Channel: Public r/SaaS thread — ideal for a detailed, non-promotional peer answer.',
          'Next step: Share a clean breakdown of official public APIs + search autocomplete clustering.',
        ],
        painPoints: [
          'High per-seat pricing on legacy social listening & SEO platforms',
          'Disconnected workflow between community research and blog/video creation',
        ],
        suggestedReplies: [
          {
            style: 'Helpful Peer Answer',
            text: 'If you are already on Dokploy, combining official public endpoints (Algolia HN, Reddit OAuth2, Stack Exchange v2.3, and search engine suggest APIs) with a Postgres + Gemini pipeline gives you real-time question discovery without per-seat SaaS lock-in.',
          },
          {
            style: 'Soft Resource Mention',
            text: 'We hit the same per-seat pricing wall last quarter and moved to a self-hosted TypeScript + Postgres hub on Dokploy that pulls live Reddit/HN/Stack Exchange threads alongside Google/Yahoo/YouTube keyword suggestions. Happy to share the architecture.',
          },
          {
            style: 'Clarifying Question',
            text: 'Are you mainly using the captured threads to reply directly to leads, or to feed your SEO blog and YouTube content calendar?',
          },
        ],
        status: 'NEW',
        publishedAt: hoursAgo(3.5),
        capturedAt: hoursAgo(3.5),
      },
      {
        id: 'item_hn_02',
        externalId: 'hn_42219843',
        parentExternalId: 'ask_hn',
        platformSlug: 'hacker-news',
        ruleId: 'rule_hn_ask',
        eventType: 'FORUM_POST',
        senderId: null,
        authorUsername: 'j_lin_eng',
        title: 'Ask HN: Compliant ways to listen to Reddit/HN threads and qualify leads without scraping?',
        body: 'We want to monitor Ask HN, Stack Exchange, and a few subreddits for developer pain points and feed recurring phrases into our SEO articles and Google Search Ads copy. What official APIs and rate-limit patterns work reliably?',
        permalink: 'https://news.ycombinator.com/ask',
        matchedKeyword: 'social listening',
        intentScore: 86,
        intentCategory: 'Hot Lead',
        aiSummary:
          'Engineering lead asking for compliant, zero-scraping social listening APIs that turn thread phrases into SEO & Google Search Ads copy.',
        aiBullets: [
          'Intent: Technical decision-maker researching compliant API-first social listening workflows.',
          'Channel: Public Ask HN thread — high visibility for an authoritative technical peer response.',
          'Next step: Share Algolia HN + Reddit OAuth2 rate-limit header architecture.',
        ],
        painPoints: [
          'Fragile web scrapers break and violate platform terms of service',
          'Hard to synthesize scattered forum threads into structured SEO outlines and ad headlines',
        ],
        suggestedReplies: [
          {
            style: 'Helpful Peer Answer',
            text: 'For HN, hn.algolia.com/api/v1/search_by_date gives you structured JSON with zero auth and generous limits. For Reddit, pair OAuth2 with strict X-Ratelimit-Remaining header tracking so you back off cleanly before hitting 429s.',
          },
          {
            style: 'Soft Resource Mention',
            text: 'Sticking strictly to official read endpoints (Algolia HN, Stack Exchange v2.3, Discourse /search.json, Reddit OAuth2) keeps everything compliant. Clustering extracted pain-point phrases with structured JSON LLM outputs makes turning threads into Google Ads copy fast.',
          },
          {
            style: 'Clarifying Question',
            text: 'Are you looking for real-time lead triage or a weekly clustered digest for your SEO content team?',
          },
        ],
        status: 'NEW',
        publishedAt: hoursAgo(5),
        capturedAt: hoursAgo(5),
      },
      {
        id: 'item_se_03',
        externalId: 'se_79204118',
        parentExternalId: 'webmasters',
        platformSlug: 'stack-exchange',
        ruleId: 'rule_se_seo',
        eventType: 'FORUM_POST',
        senderId: null,
        authorUsername: 'nadia_seo',
        title: 'How to discover long-tail question keywords across Google, Bing, and YouTube before writing tutorials?',
        body: 'Our SaaS docs rank for branded terms, but we struggle to find exact beginner questions people type into Google, Yahoo, and YouTube before they know our product name. What workflow works best to cluster those questions?',
        permalink: 'https://webmasters.stackexchange.com/',
        matchedKeyword: 'ranking',
        intentScore: 84,
        intentCategory: 'Content Gap',
        aiSummary:
          'SEO lead looking for a repeatable workflow to mine cross-engine question keywords and turn them into problem-solution tutorials.',
        aiBullets: [
          'Intent: Strong content-marketing need focused on non-branded question capture.',
          'Channel: Stack Exchange Webmasters — value-first technical answer builds trust.',
          'Next step: Explain cross-engine autocomplete overlap + question prefix mining.',
        ],
        painPoints: [
          'Hard to discover non-branded beginner questions before buyers know your product',
          'Manual keyword research across multiple search engines is slow',
        ],
        suggestedReplies: [
          {
            style: 'Helpful Peer Answer',
            text: 'Querying prefix modifiers ("how to", "best", "alternative", "why") across Google, Yahoo, Bing/DuckDuckGo, and YouTube autocomplete simultaneously surfaces real search phrasing quickly—and ranking phrases by cross-engine overlap highlights the strongest demand.',
          },
          {
            style: 'Clarifying Question',
            text: 'Are you pairing search console impression data with new question discovery, or starting from a fresh domain?',
          },
        ],
        status: 'MANUAL_REPLIED',
        publishedAt: hoursAgo(8),
        capturedAt: hoursAgo(8),
      },
      {
        id: 'item_discourse_04',
        externalId: 'disc_94122',
        parentExternalId: 'community.n8n.io',
        platformSlug: 'lemmy-discourse',
        ruleId: null,
        eventType: 'FORUM_POST',
        senderId: null,
        authorUsername: 'ops_carlos',
        title: 'Best workflow to monitor community support threads and turn recurring questions into blog guides?',
        body: 'We answer the same integration questions every week on Discourse and Reddit. Looking for a simple way to capture recurring threads, score which topics matter most, and generate structured blog + video outlines.',
        permalink: 'https://community.n8n.io/',
        matchedKeyword: 'workflow',
        intentScore: 79,
        intentCategory: 'Support',
        aiSummary:
          'Operations lead wanting to convert repetitive community support questions into evergreen blog posts and video tutorials.',
        aiBullets: [
          'Intent: Clear productivity pain around answering repetitive questions manually.',
          'Channel: Public Discourse forum thread.',
          'Next step: Share how clustering forum topics into SEO guides reduces support load.',
        ],
        painPoints: [
          'Repetitive manual support answers on public forums',
          'Support knowledge stays buried in threads instead of ranking on search engines',
        ],
        suggestedReplies: [
          {
            style: 'Helpful Peer Answer',
            text: 'Pulling public Discourse /search.json topics weekly and clustering recurring pain points lets you publish 1 canonical guide per cluster—then link back to it whenever the question pops up again.',
          },
          {
            style: 'Clarifying Question',
            text: 'How many recurring support topics are you seeing per week across Discourse and Reddit?',
          },
        ],
        status: 'NEW',
        publishedAt: hoursAgo(10),
        capturedAt: hoursAgo(10),
      },
      {
        id: 'item_lms_05',
        externalId: 'learn.wwl.workflow-automation',
        parentExternalId: 'Microsoft Learn · developer, business-user',
        platformSlug: 'open-lms',
        ruleId: null,
        eventType: 'FORUM_POST',
        senderId: null,
        authorUsername: 'Microsoft Learn',
        title: 'Automate business processes and data analytics workflows (Intermediate)',
        body: 'Hands-on training path covering business workflow automation, API data ingestion, and dashboard reporting for operations teams.\nLevel: intermediate · Duration: 6h',
        permalink: 'https://learn.microsoft.com/en-us/training/',
        matchedKeyword: 'automation',
        intentScore: 78,
        intentCategory: 'LMS Training Demand',
        aiSummary:
          'High-demand Microsoft Learn automation course showing strong learner interest in practical workflow automation tutorials.',
        aiBullets: [
          'Target learner roles: Business users and developers.',
          'Signal: 6-hour intermediate curriculum highlights demand for concise step-by-step guides.',
          'Next step: Turn this course theme into a shorter real-world blog post and YouTube tutorial.',
        ],
        painPoints: [
          'Long enterprise LMS courses leave learners searching for faster real-world examples',
        ],
        suggestedReplies: [
          {
            style: 'Helpful Peer Answer',
            text: 'Learners completing workflow automation courses often look for a 10-minute production checklist—publishing a companion blog post and short video captures that exact follow-up search traffic.',
          },
          {
            style: 'Clarifying Question',
            text: 'Which specific automation bottleneck are learners struggling with most after finishing the intro modules?',
          },
        ],
        status: 'NEW',
        publishedAt: hoursAgo(14),
        capturedAt: hoursAgo(14),
      },
    ];

    this.logs = [
      {
        id: 'log_01',
        itemId: 'item_se_03',
        actionType: 'COPIED',
        payloadText:
          'Copied non-promotional technical answer on cross-engine autocomplete & question prefix discovery.',
        externalResponseId: 'copied_se_03',
        performedAt: hoursAgo(7.5),
      },
    ];

    this.painPointClusters = [
      {
        id: 'cluster_pricing_vps',
        theme: 'Per-Seat SaaS Pricing Fatigue & Self-Hosted VPS Control',
        frequency: 14,
        avgIntentScore: 91,
        channels: ['Reddit', 'Hacker News', 'Lemmy / Discourse'],
        summary:
          'Founders and growth teams are moving away from expensive per-seat listening & SEO tools toward self-hosted Dokploy/PostgreSQL workspaces.',
        sampleQuotes: [
          'Best self-hosted tool for social listening + SEO keyword discovery on a VPS?',
          'Looking for recommendations on a listening hub we can deploy via Dokploy without per-seat pricing.',
        ],
      },
      {
        id: 'cluster_question_seo',
        theme: 'Mining Real Search Engine Questions for Non-Branded SEO Traffic',
        frequency: 12,
        avgIntentScore: 86,
        channels: ['Stack Exchange', 'Google Search', 'YouTube'],
        summary:
          'Marketing teams struggle to capture exact beginner questions people type into Google, Yahoo, Bing, and YouTube before knowing brand names.',
        sampleQuotes: [
          'How to discover long-tail question keywords across Google, Bing, and YouTube before writing tutorials?',
          'Feed recurring audience questions directly into our SEO blog outlines and Google Ads copy.',
        ],
      },
      {
        id: 'cluster_api_listening',
        theme: 'Compliant Zero-Scraping Community Listening APIs',
        frequency: 10,
        avgIntentScore: 83,
        channels: ['Hacker News', 'Reddit', 'Stack Exchange'],
        summary:
          'Engineering and growth teams want official public API connectors with rate-limit tracking instead of fragile web scrapers.',
        sampleQuotes: [
          'Compliant ways to listen to Reddit/HN threads and qualify leads without scraping?',
          'Official read endpoints keep everything compliant and reliable.',
        ],
      },
      {
        id: 'cluster_lms_tutorials',
        theme: 'Turning LMS Training Demand & Support Threads Into Guides',
        frequency: 8,
        avgIntentScore: 79,
        channels: ['Open LMS', 'Lemmy / Discourse', 'Stack Exchange'],
        summary:
          'Learners and community users repeatedly search for faster, real-world walkthroughs beyond long documentation or formal LMS courses.',
        sampleQuotes: [
          'Best workflow to monitor community support threads and turn recurring questions into blog guides?',
          'Learners completing automation courses often search for quick real-world examples.',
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

  listItems(): CapturedItemRecord[] {
    return [...this.items];
  }

  getItem(id: string): CapturedItemRecord | undefined {
    return this.items.find((i) => i.id === id);
  }

  upsertItem(item: CapturedItemRecord): CapturedItemRecord {
    const existingIdx = this.items.findIndex((i) => i.externalId === item.externalId);
    if (existingIdx !== -1) {
      this.items[existingIdx] = {
        ...this.items[existingIdx],
        ...item,
        id: this.items[existingIdx].id,
      };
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
