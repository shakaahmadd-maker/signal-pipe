export type ChannelType = 'OUTBOUND_POLLING';
export type ConnectionMode = 'Polling API' | 'No Key Needed';
export type TriggerEvent = 'POST_SEARCH';
export type MatchMode = 'EXACT_MATCH' | 'CONTAINS_ANY' | 'CONTAINS_ALL';

export type CapturedEventType = 'FORUM_POST';

export type CapturedItemStatus = 'NEW' | 'MANUAL_REPLIED' | 'ARCHIVED';

export type EngagementActionType = 'PUBLIC_COMMENT_REPLY' | 'COPIED';

export interface PlatformConfigRecord {
  id: string;
  slug: string;
  name: string;
  channelType: ChannelType;
  authType: string;
  connectionMode: ConnectionMode;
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
  launchStatus: 'Works Out-of-the-Box' | 'Optional OAuth2';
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
  minIntentScore: number;
  isActive: boolean;
  createdAt: string;
}

export interface SuggestedReplyOption {
  style: 'Helpful Peer Answer' | 'Soft Resource Mention' | 'Clarifying Question';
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
  minIntentScore: number;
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
  socialCampaign: {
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
      ctaPrompt: string;
    };
  };
  generatedAt: string;
}

export type SearchEngineId = 'google' | 'yahoo' | 'bing_ddg' | 'youtube';

export type SearchKeywordIntent =
  | 'Question'
  | 'Comparison / Alternative'
  | 'How-To / Guide'
  | 'Commercial / Tool'
  | 'Informational';

export interface RankableAlternativeItem {
  keyword: string;
  category: 'High-Demand Adjacent Variant' | 'Long-Tail & Question Angle';
  engines: SearchEngineId[];
  engineCount: number;
  demandScore: number;
  rankabilityScore: number;
  competitionTier: 'Low' | 'Medium' | 'High' | 'Saturated';
  intent: SearchKeywordIntent;
  whyEasier: string;
}

export interface SearchEngineKeywordItem {
  keyword: string;
  engines: SearchEngineId[];
  engineCount: number;
  demandScore: number;
  intent: SearchKeywordIntent;
  isQuestion: boolean;
  sourceQueries: string[];
  monthlySearchVolume: number | null;
  cpcUsd: number | null;
  competition: string | null;
  rankabilityScore: number;
  competitionTier: 'Low' | 'Medium' | 'High' | 'Saturated';
  isHardToRank: boolean;
  hardToRankReason?: string;
  rankableAlternatives?: RankableAlternativeItem[];
}

export interface SearchEngineDiscoveryResult {
  seedKeyword: string;
  includeQuestions: boolean;
  requestedEngines: SearchEngineId[];
  engineStats: Array<{
    engine: SearchEngineId;
    label: string;
    count: number;
    ok: boolean;
    error?: string;
  }>;
  volumeSource: 'dataforseo_live' | 'free_suggest_only';
  volumeNotice: string;
  totalUniqueKeywords: number;
  questionCount: number;
  multiEngineOverlapCount: number;
  keywords: SearchEngineKeywordItem[];
  fetchedAt: string;
}

export interface SearchEngineConnectorStatus {
  freeEnginesAvailable: Array<{
    id: SearchEngineId;
    label: string;
    description: string;
  }>;
  dataForSeoConfigured: boolean;
}
