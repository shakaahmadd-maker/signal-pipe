export type ChannelType = 'INBOUND_WEBHOOK' | 'OUTBOUND_POLLING';
export type ConnectionMode = 'Inbound Webhook' | 'Polling API' | 'No Key Needed';
export type TriggerEvent = 'COMMENT' | 'DM' | 'STORY_MENTION' | 'POST_SEARCH';
export type MatchMode = 'EXACT_MATCH' | 'CONTAINS_ANY' | 'CONTAINS_ALL';

export type CapturedEventType =
  | 'IG_COMMENT'
  | 'IG_DM'
  | 'FB_COMMENT'
  | 'FB_DM'
  | 'FORUM_POST';

export type CapturedItemStatus =
  | 'NEW'
  | 'AUTO_REPLIED'
  | 'MANUAL_REPLIED'
  | 'SENT_TO_N8N'
  | 'ARCHIVED';

export type EngagementActionType =
  | 'PUBLIC_COMMENT_REPLY'
  | 'PRIVATE_DM_REPLY'
  | 'STANDARD_DM_REPLY'
  | 'N8N_WEBHOOK_DISPATCHED'
  | 'COPIED';

export interface PlatformConfigRecord {
  id: string;
  slug: string;
  name: string;
  channelType: ChannelType;
  authType: string;
  connectionMode: ConnectionMode;
  webhookVerifyTokenConfigured: boolean;
  credentialsConfigured: boolean;
  selectedFields: string[];
  rateLimitRemaining: number | null;
  rateLimitMax: number | null;
  rateLimitResetAt: string | null;
  windowSummary: string;
  isActive: boolean;
  updatedAt: string;
}

export interface SchemaFieldDef {
  key: string;
  label: string;
  type: string;
  prismaColumn: string;
  description: string;
  defaultEnabled: boolean;
  required?: boolean;
}

export interface SchemaObjectGroup {
  id: string;
  name: string;
  objectPath: string;
  description: string;
  fields: SchemaFieldDef[];
}

export interface PlatformCatalogEntry {
  slug: string;
  name: string;
  shortName: string;
  tab: 'inbound' | 'outbound';
  channelType: ChannelType;
  connectionMode: ConnectionMode;
  authType: string;
  description: string;
  supportedEvents: string[];
  windowSummary: string;
  rateLimitNote: string;
  complianceRules: string[];
  schemaGroups: SchemaObjectGroup[];
  samplePayload: Record<string, unknown>;
}

export interface PlatformGuideStep {
  title: string;
  detail: string;
  actionHint?: string;
}

export interface PlatformGuide {
  slug: string;
  launchStatus: 'Connect Today (Meta)' | 'Optional Later' | 'Works Out-of-the-Box';
  overview: string;
  howToUseSteps: PlatformGuideStep[];
  teamUseCases: Array<{
    title: string;
    scenario: string;
    outcome: string;
  }>;
  goLiveChecklist: Array<{
    id: string;
    title: string;
    detail: string;
    envVars?: string[];
  }>;
  requiredEnvSnippet: string;
  verificationSteps: string[];
}

export interface AutomationRuleRecord {
  id: string;
  name: string;
  platformSlug: string;
  useCaseType: string;
  triggerEvent: TriggerEvent;
  matchMode: MatchMode;
  targetScope: string[];
  includeKeywords: string[];
  excludeKeywords: string[];
  publicReplyTemplates: string[];
  privateDmTemplate: string | null;
  forwardToN8nWebhook: boolean;
  n8nMinIntentScore: number;
  n8nWebhookUrl: string | null;
  isActive: boolean;
  createdAt: string;
}

export interface SuggestedReplyOption {
  style: 'Helpful Peer Answer' | 'Soft Resource Mention' | 'Clarifying Question' | 'Public Comment Reply' | 'Private DM Reply' | 'Direct DM Reply';
  text: string;
}

export interface CapturedItemRecord {
  id: string;
  externalId: string;
  parentExternalId: string | null;
  platformSlug: string;
  ruleId: string | null;
  eventType: CapturedEventType;
  senderId: string | null;
  authorUsername: string;
  title: string | null;
  body: string;
  permalink: string | null;
  matchedKeyword: string | null;
  intentScore: number;
  intentCategory: string;
  aiSummary: string;
  aiBullets: string[];
  painPoints: string[];
  suggestedReplies: SuggestedReplyOption[];
  messagingWindowExpiresAt: string | null;
  privateReplySent: boolean;
  status: CapturedItemStatus;
  publishedAt: string;
  capturedAt: string;
}

export interface EngagementLogRecord {
  id: string;
  itemId: string;
  actionType: EngagementActionType;
  payloadText: string;
  externalResponseId: string | null;
  performedAt: string;
}

export interface PlaybookTemplate {
  id: string;
  title: string;
  useCaseType: string;
  summary: string;
  recommendedPlatforms: string[];
  triggerEvent: TriggerEvent;
  matchMode: MatchMode;
  targetScope: string[];
  includeKeywords: string[];
  excludeKeywords: string[];
  publicReplyTemplates: string[];
  privateDmTemplate: string | null;
  forwardToN8nWebhook: boolean;
  n8nMinIntentScore: number;
}

export interface PainPointCluster {
  id: string;
  theme: string;
  frequency: number;
  avgIntentScore: number;
  channels: string[];
  summary: string;
  sampleQuotes: string[];
}

export interface GeneratedAdCopy {
  clusterTheme: string;
  googleSearchAds: {
    headlines: string[];
    descriptions: string[];
  };
  metaAds: {
    hooks: string[];
    primaryTexts: string[];
    callToAction: string;
  };
  seoOutline: {
    title: string;
    targetKeywords: string[];
    h2Sections: string[];
  };
}

export interface KeywordSeriesQuestion {
  question: string;
  searchKeyword: string;
  intentStage: 'Problem Aware' | 'Solution Seeking' | 'Competitor Comparison' | 'Ready to Buy';
  recommendedPlatform: string;
}

export interface KeywordSeriesResult {
  seedKeyword: string;
  platformContext: string;
  coreProblemSummary: string;
  relatedKeywords: string[];
  askedQuestions: KeywordSeriesQuestion[];
  contentBlueprints: {
    communityPost: {
      title: string;
      angle: string;
      outlinePoints: string[];
    };
    seoBlog: {
      title: string;
      slug: string;
      targetKeyword: string;
      h2Sections: string[];
    };
    shortVideo: {
      hook: string;
      scriptBeats: string[];
      ctaCommentKeyword: string;
    };
  };
  generatedAt: string;
}

