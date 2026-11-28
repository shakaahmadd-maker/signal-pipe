import { GoogleGenAI, Type } from '@google/genai';
import type {
  CapturedItemRecord,
  GeneratedAdCopy,
  KeywordSeriesResult,
  PainPointCluster,
  SuggestedReplyOption,
} from '../shared/types.ts';

const GEMINI_MODEL = 'gemini-4-hydrogen';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Add it in Settings > Secrets (or .env on your VPS) to run AI analysis.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export interface LeadAnalysisResult {
  intentScore: number;
  intentCategory: string;
  aiSummary: string;
  aiBullets: string[];
  painPoints: string[];
  suggestedReplies: SuggestedReplyOption[];
}

export async function analyzeLeadWithGemini(
  item: Pick<CapturedItemRecord, 'platformSlug' | 'eventType' | 'authorUsername' | 'title' | 'body' | 'matchedKeyword'>
): Promise<LeadAnalysisResult> {
  const ai = getGeminiClient();

  const isMeta =
    item.eventType === 'IG_COMMENT' ||
    item.eventType === 'IG_DM' ||
    item.eventType === 'FB_COMMENT' ||
    item.eventType === 'FB_DM';

  const replyStyleGuide = isMeta
    ? 'Provide 3 replies with styles: "Public Comment Reply" (short, non-spammy acknowledgement), "Private DM Reply" (helpful 1-time private reply within 7-day Meta window), and "Direct DM Reply" (conversational 24-hour messaging reply).'
    : 'Provide 3 replies with styles: "Helpful Peer Answer" (genuinely helpful, zero hard sell), "Soft Resource Mention" (value-first answer with subtle relevant resource note), and "Clarifying Question" (brief question to understand requirements).';

  const prompt = [
    `Analyze this inbound/outbound social signal for B2B marketing & lead qualification:`,
    `Platform: ${item.platformSlug}`,
    `Event Type: ${item.eventType}`,
    `Author: ${item.authorUsername}`,
    item.title ? `Title: ${item.title}` : '',
    item.matchedKeyword ? `Matched Keyword: ${item.matchedKeyword}` : '',
    `Message Body:\n${item.body}`,
    '',
    'Requirements:',
    '- intentScore: integer from 0 to 100 indicating commercial buying or urgent problem-solving intent.',
    '- intentCategory: one of "Hot Lead", "Pricing Inquiry", "Competitor Switch", "Support", "Content Gap", "Spam", or "General Inquiry".',
    '- aiSummary: 1 concise sentence summarizing the prospect need.',
    '- aiBullets: exactly 3 concise bullets covering (1) User Intent, (2) Urgency/Window, (3) Suggested Next Step.',
    '- painPoints: 1 to 3 crisp audience pain points extracted verbatim/tightly from the text.',
    `- suggestedReplies: ${replyStyleGuide}`,
  ]
    .filter(Boolean)
    .join('\n');

  const response = await ai.models.generateContent({
    model: GEMINI_MODEL,
    contents: prompt,
    config: {
      systemInstruction:
        'You are a senior B2B marketing intelligence analyst and compliant social engagement strategist. Return strictly valid JSON matching the schema. Keep replies authentic, human, compliant with Meta/community guidelines, and value-first.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          intentScore: { type: Type.INTEGER },
          intentCategory: { type: Type.STRING },
          aiSummary: { type: Type.STRING },
          aiBullets: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          painPoints: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          suggestedReplies: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                style: { type: Type.STRING },
                text: { type: Type.STRING },
              },
              required: ['style', 'text'],
            },
          },
        },
        required: [
          'intentScore',
          'intentCategory',
          'aiSummary',
          'aiBullets',
          'painPoints',
          'suggestedReplies',
        ],
      },
    },
  });

  const rawText = (response.text ?? '').trim();
  if (!rawText) {
    throw new Error('Gemini returned an empty response while analyzing lead.');
  }

  const parsed = JSON.parse(rawText) as LeadAnalysisResult;
  return {
    intentScore: Math.max(0, Math.min(100, Math.round(parsed.intentScore || 0))),
    intentCategory: parsed.intentCategory || 'General Inquiry',
    aiSummary: parsed.aiSummary || 'Lead captured for review.',
    aiBullets: Array.isArray(parsed.aiBullets) ? parsed.aiBullets.slice(0, 3) : [],
    painPoints: Array.isArray(parsed.painPoints) ? parsed.painPoints.slice(0, 3) : [],
    suggestedReplies: Array.isArray(parsed.suggestedReplies)
      ? (parsed.suggestedReplies.slice(0, 3) as SuggestedReplyOption[])
      : [],
  };
}

export async function clusterPainPointsWithGemini(
  items: CapturedItemRecord[]
): Promise<PainPointCluster[]> {
  const ai = getGeminiClient();

  const digest = items
    .slice(0, 30)
    .map(
      (i) =>
        `[${i.platformSlug} | score:${i.intentScore}] ${i.title ? `${i.title} — ` : ''}${i.body.slice(0, 260)}`
    )
    .join('\n');

  const response = await ai.models.generateContent({
    model: GEMINI_MODEL,
    contents: `Cluster the following captured comments, DMs, and forum threads into 4 distinct recurring audience pain-point themes:\n\n${digest}`,
    config: {
      systemInstruction:
        'You are a product marketing intelligence engine. Group audience messages into crisp, actionable pain-point clusters with accurate frequency estimates, channels represented, average intent score, and verbatim short quotes from the input.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            id: { type: Type.STRING },
            theme: { type: Type.STRING },
            frequency: { type: Type.INTEGER },
            avgIntentScore: { type: Type.INTEGER },
            channels: { type: Type.ARRAY, items: { type: Type.STRING } },
            summary: { type: Type.STRING },
            sampleQuotes: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: [
            'id',
            'theme',
            'frequency',
            'avgIntentScore',
            'channels',
            'summary',
            'sampleQuotes',
          ],
        },
      },
    },
  });

  const rawText = (response.text ?? '').trim();
  if (!rawText) {
    throw new Error('Gemini returned an empty response while clustering pain points.');
  }
  return JSON.parse(rawText) as PainPointCluster[];
}

export async function generateAdCopyWithGemini(
  clusterTheme: string,
  sampleQuotes: string[]
): Promise<GeneratedAdCopy> {
  const ai = getGeminiClient();

  const prompt = [
    `Convert this recurring audience pain point and verbatim buyer language into ready-to-launch marketing assets:`,
    `Pain Point Theme: ${clusterTheme}`,
    `Verbatim Audience Quotes:\n${sampleQuotes.map((q) => `- "${q}"`).join('\n')}`,
    '',
    'Produce:',
    '1. googleSearchAds: 5 concise headlines (strictly under 30 characters each) and 3 descriptions (strictly under 90 characters each).',
    '2. metaAds: 3 scroll-stopping hooks, 2 primary text variations, and 1 CTA label.',
    '3. seoOutline: 1 compelling SEO article title, 5 long-tail target keywords, and 5 structured H2 section headings.',
  ].join('\n');

  const response = await ai.models.generateContent({
    model: GEMINI_MODEL,
    contents: prompt,
    config: {
      systemInstruction:
        'You are a direct-response performance marketer and technical SEO strategist. Mirror the exact voice of the customer without fluff or buzzwords.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          clusterTheme: { type: Type.STRING },
          googleSearchAds: {
            type: Type.OBJECT,
            properties: {
              headlines: { type: Type.ARRAY, items: { type: Type.STRING } },
              descriptions: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: ['headlines', 'descriptions'],
          },
          metaAds: {
            type: Type.OBJECT,
            properties: {
              hooks: { type: Type.ARRAY, items: { type: Type.STRING } },
              primaryTexts: { type: Type.ARRAY, items: { type: Type.STRING } },
              callToAction: { type: Type.STRING },
            },
            required: ['hooks', 'primaryTexts', 'callToAction'],
          },
          seoOutline: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              targetKeywords: { type: Type.ARRAY, items: { type: Type.STRING } },
              h2Sections: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: ['title', 'targetKeywords', 'h2Sections'],
          },
        },
        required: ['clusterTheme', 'googleSearchAds', 'metaAds', 'seoOutline'],
      },
    },
  });

  const rawText = (response.text ?? '').trim();
  if (!rawText) {
    throw new Error('Gemini returned an empty response while generating ad copy.');
  }
  return JSON.parse(rawText) as GeneratedAdCopy;
}

export async function expandKeywordSeriesWithGemini(params: {
  seedKeyword: string;
  platformSlug?: string;
  productContext?: string;
}): Promise<KeywordSeriesResult> {
  const ai = getGeminiClient();
  const seedKeyword = params.seedKeyword.trim();
  const platformContext = params.platformSlug?.trim() || 'multi-channel';
  const productContext = params.productContext?.trim();

  const prompt = [
    `Generate a comprehensive Keyword Series, Real User Questions, and Post / Blog / Video Content Plan for a hunted keyword.`,
    `Seed Keyword: "${seedKeyword}"`,
    `Target Listening Platform Context: ${platformContext}`,
    productContext ? `Product / Offer Context: ${productContext}` : '',
    '',
    'Produce strictly valid JSON with:',
    '1. seedKeyword: the exact seed keyword.',
    '2. platformContext: concise label of the platform/channel focus.',
    '3. coreProblemSummary: 1-2 crisp sentences explaining the real-life pain behind this keyword.',
    '4. relatedKeywords: 8 to 10 high-intent related search/hunting keywords people type when experiencing this exact problem (suitable for Reddit, Stack Exchange, Hacker News listening AND Google SEO).',
    '5. askedQuestions: 6 to 8 specific real-life questions people ask around this keyword. Each item needs:',
    '   - question: the exact question a real user asks',
    '   - searchKeyword: the short search phrase matching that question',
    '   - intentStage: strictly one of "Problem Aware", "Solution Seeking", "Competitor Comparison", "Ready to Buy"',
    '   - recommendedPlatform: where this question appears most (e.g. "Reddit", "Stack Exchange", "Hacker News", "Google SEO", "Instagram / YouTube")',
    '6. contentBlueprints:',
    '   - communityPost: { title, angle, outlinePoints (4 concise bullet points for a helpful, non-spammy Reddit/Discourse/Bluesky post solving the problem) }',
    '   - seoBlog: { title, slug (kebab-case URL slug), targetKeyword, h2Sections (5 structured H2 headings for a problem-solution article on your own website) }',
    '   - shortVideo: { hook (3-second opening hook), scriptBeats (4 concise beats for a 30-45s IG Reel/YouTube Short), ctaCommentKeyword (1 uppercase trigger word like GUIDE or FIX for Comment-to-DM automation) }',
  ]
    .filter(Boolean)
    .join('\n');

  const response = await ai.models.generateContent({
    model: GEMINI_MODEL,
    contents: prompt,
    config: {
      systemInstruction:
        'You are a senior B2B growth marketer, community strategist, and technical SEO architect. Generate specific, high-intent, authentic keywords, questions, and practical Post/Blog/Video blueprints tailored to solving real problems.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          seedKeyword: { type: Type.STRING },
          platformContext: { type: Type.STRING },
          coreProblemSummary: { type: Type.STRING },
          relatedKeywords: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          askedQuestions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                question: { type: Type.STRING },
                searchKeyword: { type: Type.STRING },
                intentStage: { type: Type.STRING },
                recommendedPlatform: { type: Type.STRING },
              },
              required: ['question', 'searchKeyword', 'intentStage', 'recommendedPlatform'],
            },
          },
          contentBlueprints: {
            type: Type.OBJECT,
            properties: {
              communityPost: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  angle: { type: Type.STRING },
                  outlinePoints: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
                required: ['title', 'angle', 'outlinePoints'],
              },
              seoBlog: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  slug: { type: Type.STRING },
                  targetKeyword: { type: Type.STRING },
                  h2Sections: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
                required: ['title', 'slug', 'targetKeyword', 'h2Sections'],
              },
              shortVideo: {
                type: Type.OBJECT,
                properties: {
                  hook: { type: Type.STRING },
                  scriptBeats: { type: Type.ARRAY, items: { type: Type.STRING } },
                  ctaCommentKeyword: { type: Type.STRING },
                },
                required: ['hook', 'scriptBeats', 'ctaCommentKeyword'],
              },
            },
            required: ['communityPost', 'seoBlog', 'shortVideo'],
          },
        },
        required: [
          'seedKeyword',
          'platformContext',
          'coreProblemSummary',
          'relatedKeywords',
          'askedQuestions',
          'contentBlueprints',
        ],
      },
    },
  });

  const rawText = (response.text ?? '').trim();
  if (!rawText) {
    throw new Error('Gemini returned an empty response while expanding keyword series.');
  }

  const parsed = JSON.parse(rawText) as Omit<KeywordSeriesResult, 'generatedAt'>;
  return {
    ...parsed,
    seedKeyword: parsed.seedKeyword || seedKeyword,
    platformContext: parsed.platformContext || platformContext,
    relatedKeywords: Array.isArray(parsed.relatedKeywords) ? parsed.relatedKeywords : [],
    askedQuestions: Array.isArray(parsed.askedQuestions) ? parsed.askedQuestions : [],
    generatedAt: new Date().toISOString(),
  };
}

