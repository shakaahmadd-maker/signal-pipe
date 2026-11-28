import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import { pollHackerNewsLive } from './src/server/connectors/hackerNews.ts';
import { pollRedditLive } from './src/server/connectors/reddit.ts';
import {
  computeMetaSignature,
  generateRandomToken,
  validateSafeOutboundWebhookUrl,
} from './src/server/crypto.ts';
import {
  analyzeLeadWithGemini,
  clusterPainPointsWithGemini,
  expandKeywordSeriesWithGemini,
  generateAdCopyWithGemini,
} from './src/server/gemini.ts';
import {
  forwardLeadToN8n,
  getEffectiveMetaAppSecret,
  getEffectiveMetaVerifyToken,
  processMetaWebhookEvent,
  verifyMetaChallenge,
} from './src/server/metaWebhook.ts';
import { store } from './src/server/store.ts';
import type { CapturedItemStatus, EngagementActionType } from './src/shared/types.ts';

interface RawBodyRequest extends Request {
  rawBody?: Buffer;
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  app.use(
    express.json({
      limit: '1mb',
      verify: (req, _res, buf) => {
        (req as RawBodyRequest).rawBody = buf;
      },
    })
  );

  // Healthcheck for Dokploy / container orchestrators
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  // =========================================================================
  // META WEBHOOK ENDPOINT (Instagram Graph API & Facebook Pages API)
  // =========================================================================
  app.get('/api/webhooks/meta', (req: Request, res: Response) => {
    const mode = typeof req.query['hub.mode'] === 'string' ? req.query['hub.mode'] : undefined;
    const verifyToken =
      typeof req.query['hub.verify_token'] === 'string' ? req.query['hub.verify_token'] : undefined;
    const challenge =
      typeof req.query['hub.challenge'] === 'string' ? req.query['hub.challenge'] : undefined;

    const result = verifyMetaChallenge({ mode, verifyToken, challenge });
    res.status(result.status).type('text/plain').send(result.body);
  });

  app.post('/api/webhooks/meta', async (req: RawBodyRequest, res: Response) => {
    try {
      const signatureHeader = req.header('x-hub-signature-256') || undefined;
      const rawBody = req.rawBody ?? Buffer.from(JSON.stringify(req.body ?? {}), 'utf8');
      const result = await processMetaWebhookEvent({
        rawBody,
        signatureHeader,
        payload: (req.body ?? {}) as Record<string, unknown>,
      });

      if (!result.signatureVerified) {
        return res.status(401).json({
          error: 'Invalid X-Hub-Signature-256 signature',
          signatureVerified: false,
        });
      }

      return res.status(200).json(result);
    } catch (err) {
      console.error('Meta webhook handler error:', err);
      return res.status(500).json({ error: (err as Error).message || 'Webhook processing error' });
    }
  });

  // Interactive Meta Webhook Drawer tools (verify token generator, HMAC tester, live simulation)
  app.get('/api/webhooks/meta/config', (req: Request, res: Response) => {
    const protocol = req.header('x-forwarded-proto') || req.protocol || 'https';
    const host = req.header('x-forwarded-host') || req.header('host') || `localhost:${PORT}`;
    const appUrl = process.env.APP_URL?.replace(/\/$/, '') || `${protocol}://${host}`;
    res.json({
      callbackUrl: `${appUrl}/api/webhooks/meta`,
      verifyTokenConfigured: Boolean(process.env.META_WEBHOOK_VERIFY_TOKEN),
      appSecretConfigured: Boolean(process.env.META_APP_SECRET),
      pageAccessTokenConfigured: Boolean(process.env.META_PAGE_ACCESS_TOKEN),
      n8nWebhookConfigured: Boolean(process.env.N8N_LEAD_WEBHOOK_URL),
      verifyTokenPreview: process.env.META_WEBHOOK_VERIFY_TOKEN
        ? `${process.env.META_WEBHOOK_VERIFY_TOKEN.slice(0, 4)}••••••••`
        : getEffectiveMetaVerifyToken(),
    });
  });

  app.post('/api/webhooks/meta/generate-verify-token', (_req: Request, res: Response) => {
    res.json({ verifyToken: `sp_meta_${generateRandomToken(18)}` });
  });

  app.post('/api/webhooks/meta/test-signature', async (req: Request, res: Response) => {
    try {
      const {
        scenario = 'ig_comment',
        tamperSignature = false,
        ingestEvent = true,
        customText,
        authorUsername,
      } = (req.body ?? {}) as {
        scenario?: 'ig_comment' | 'fb_comment' | 'ig_dm' | 'fb_dm';
        tamperSignature?: boolean;
        ingestEvent?: boolean;
        customText?: string;
        authorUsername?: string;
      };

      const nowEpoch = Math.floor(Date.now() / 1000);
      const uniqueSuffix = Date.now().toString().slice(-6);
      let payload: Record<string, unknown>;

      if (scenario === 'fb_comment') {
        payload = {
          object: 'page',
          entry: [
            {
              id: '104829103847192',
              time: nowEpoch,
              changes: [
                {
                  field: 'feed',
                  value: {
                    item: 'comment',
                    verb: 'add',
                    comment_id: `104829103847192_${uniqueSuffix}`,
                    post_id: '104829103847192_4410293847',
                    message:
                      customText?.trim() ||
                      'PRICE please! Looking to automate Page comments into WhatsApp for 3 brands.',
                    from: {
                      id: `918273${uniqueSuffix}`,
                      name: authorUsername?.trim() || 'Alex Rivera',
                    },
                    created_time: nowEpoch,
                  },
                },
              ],
            },
          ],
        };
      } else if (scenario === 'ig_dm' || scenario === 'fb_dm') {
        const isPage = scenario === 'fb_dm';
        payload = {
          object: isPage ? 'page' : 'instagram',
          entry: [
            {
              id: isPage ? '104829103847192' : '17841405793187218',
              time: nowEpoch,
              messaging: [
                {
                  sender: { id: `774019${uniqueSuffix}` },
                  recipient: { id: isPage ? '104829103847192' : '17841405793187218' },
                  timestamp: Date.now(),
                  message: {
                    mid: `mid_${scenario}_${uniqueSuffix}`,
                    text:
                      customText?.trim() ||
                      'Hi! Can we connect pricing inquiries from Instagram DMs directly into our n8n WhatsApp workflow?',
                  },
                  referral: {
                    source: 'ADS',
                    type: 'OPEN_THREAD',
                    ad_id: '120214889304110221',
                  },
                },
              ],
            },
          ],
        };
      } else {
        payload = {
          object: 'instagram',
          entry: [
            {
              id: '17841405793187218',
              time: nowEpoch,
              changes: [
                {
                  field: 'comments',
                  value: {
                    id: `1802495817${uniqueSuffix}`,
                    text:
                      customText?.trim() ||
                      'GUIDE please! Want to run this on Dokploy and push qualified leads into WhatsApp.',
                    from: {
                      id: `698234${uniqueSuffix}`,
                      username: authorUsername?.trim() || `founder_lead_${uniqueSuffix.slice(-3)}`,
                    },
                    media: {
                      id: '17994827162534011',
                      media_product_type: 'REELS',
                    },
                  },
                },
              ],
            },
          ],
        };
      }

      const rawString = JSON.stringify(payload);
      const secret = getEffectiveMetaAppSecret();
      const computedSig = computeMetaSignature(rawString, secret);
      const sentSignature = tamperSignature ? `${computedSig.slice(0, -4)}dead` : computedSig;

      if (!ingestEvent) {
        const verified = !tamperSignature;
        return res.json({
          signatureVerified: verified,
          sentSignature,
          expectedSignature: computedSig,
          payload,
          processedCount: 0,
          autoActions: [],
        });
      }

      const result = await processMetaWebhookEvent({
        rawBody: Buffer.from(rawString, 'utf8'),
        signatureHeader: sentSignature,
        payload,
      });

      return res.status(result.signatureVerified ? 200 : 401).json({
        ...result,
        sentSignature,
        expectedSignature: computedSig,
        payload,
      });
    } catch (err) {
      return res.status(500).json({ error: (err as Error).message || 'Webhook test failed' });
    }
  });

  app.post('/api/webhooks/meta/test-token', async (req: Request, res: Response) => {
    const { platformSlug = 'instagram-graph', accessToken } = (req.body ?? {}) as {
      platformSlug?: string;
      accessToken?: string;
    };

    const trimmed = typeof accessToken === 'string' ? accessToken.trim() : '';
    if (!trimmed || trimmed.length < 20) {
      return res.status(400).json({
        valid: false,
        message: 'Enter a valid Meta Page or Instagram Graph Access Token to run live diagnostics.',
      });
    }

    try {
      const graphRes = await fetch(
        `https://graph.facebook.com/v22.0/me?fields=id,name&access_token=${encodeURIComponent(trimmed)}`,
        { signal: AbortSignal.timeout(8000) }
      );
      const data = (await graphRes.json()) as {
        id?: string;
        name?: string;
        error?: { message?: string; code?: number };
      };

      if (!graphRes.ok || data.error) {
        return res.status(200).json({
          valid: false,
          message: data.error?.message || `Meta Graph API rejected token (HTTP ${graphRes.status}).`,
        });
      }

      store.saveEncryptedToken(platformSlug, trimmed);
      return res.json({
        valid: true,
        accountId: data.id,
        accountName: data.name,
        message: `Connected & encrypted token for ${data.name || data.id} via AES-256-GCM.`,
      });
    } catch (err) {
      return res.status(502).json({
        valid: false,
        message: `Unable to reach graph.facebook.com: ${(err as Error).message}`,
      });
    }
  });

  // =========================================================================
  // PLATFORMS & SCHEMA FIELD PREFERENCES
  // =========================================================================
  app.get('/api/platforms', (_req: Request, res: Response) => {
    res.json({ platforms: store.listPlatforms() });
  });

  app.patch('/api/platforms/:slug/fields', (req: Request, res: Response) => {
    const { slug } = req.params;
    const selectedFields = Array.isArray(req.body?.selectedFields)
      ? (req.body.selectedFields as unknown[]).filter((v): v is string => typeof v === 'string')
      : null;

    if (!selectedFields) {
      return res.status(400).json({ error: 'selectedFields must be an array of strings.' });
    }

    const updated = store.updatePlatformFields(slug, selectedFields);
    if (!updated) {
      return res.status(404).json({ error: `Platform "${slug}" not found.` });
    }
    return res.json({ platform: updated });
  });

  // =========================================================================
  // AUTOMATION RULES
  // =========================================================================
  app.get('/api/rules', (req: Request, res: Response) => {
    const slug = typeof req.query.platformSlug === 'string' ? req.query.platformSlug : undefined;
    res.json({ rules: store.listRules(slug) });
  });

  app.post('/api/rules', (req: Request, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const platformSlug = typeof body.platformSlug === 'string' ? body.platformSlug.trim() : '';
    if (!name || !platformSlug) {
      return res.status(400).json({ error: 'Rule name and platformSlug are required.' });
    }

    const n8nUrl = typeof body.n8nWebhookUrl === 'string' ? body.n8nWebhookUrl.trim() : '';
    if (n8nUrl) {
      const check = validateSafeOutboundWebhookUrl(n8nUrl);
      if (!check.valid) {
        return res.status(400).json({ error: check.reason || 'Invalid n8n webhook URL.' });
      }
    }

    const toStringArray = (val: unknown): string[] =>
      Array.isArray(val)
        ? val.filter((v): v is string => typeof v === 'string').map((v) => v.trim()).filter(Boolean)
        : [];

    const rule = store.createRule({
      name,
      platformSlug,
      useCaseType: typeof body.useCaseType === 'string' ? body.useCaseType : 'CUSTOM_RULE',
      triggerEvent:
        body.triggerEvent === 'COMMENT' ||
        body.triggerEvent === 'DM' ||
        body.triggerEvent === 'STORY_MENTION' ||
        body.triggerEvent === 'POST_SEARCH'
          ? body.triggerEvent
          : 'COMMENT',
      matchMode:
        body.matchMode === 'EXACT_MATCH' ||
        body.matchMode === 'CONTAINS_ANY' ||
        body.matchMode === 'CONTAINS_ALL'
          ? body.matchMode
          : 'CONTAINS_ANY',
      targetScope: toStringArray(body.targetScope),
      includeKeywords: toStringArray(body.includeKeywords),
      excludeKeywords: toStringArray(body.excludeKeywords),
      publicReplyTemplates: toStringArray(body.publicReplyTemplates),
      privateDmTemplate:
        typeof body.privateDmTemplate === 'string' && body.privateDmTemplate.trim()
          ? body.privateDmTemplate.trim()
          : null,
      forwardToN8nWebhook: Boolean(body.forwardToN8nWebhook),
      n8nMinIntentScore:
        typeof body.n8nMinIntentScore === 'number'
          ? Math.min(100, Math.max(0, Math.round(body.n8nMinIntentScore)))
          : 75,
      n8nWebhookUrl: n8nUrl || null,
      isActive: body.isActive !== false,
    });

    return res.status(201).json({ rule });
  });

  app.patch('/api/rules/:id', (req: Request, res: Response) => {
    const isActive = Boolean(req.body?.isActive);
    const updated = store.toggleRule(req.params.id, isActive);
    if (!updated) {
      return res.status(404).json({ error: 'Rule not found.' });
    }
    return res.json({ rule: updated });
  });

  app.delete('/api/rules/:id', (req: Request, res: Response) => {
    const deleted = store.deleteRule(req.params.id);
    if (!deleted) {
      return res.status(404).json({ error: 'Rule not found.' });
    }
    return res.json({ deleted: true });
  });

  // =========================================================================
  // LIVE WORKSPACE ITEMS, REPLIES, COMPLIANCE GUARDS & N8N FORWARDING
  // =========================================================================
  app.get('/api/items', (_req: Request, res: Response) => {
    res.json({
      items: store.listItems(),
      logs: store.listLogs(),
    });
  });

  app.patch('/api/items/:id/status', (req: Request, res: Response) => {
    const status = req.body?.status as CapturedItemStatus | undefined;
    const validStatuses: CapturedItemStatus[] = [
      'NEW',
      'AUTO_REPLIED',
      'MANUAL_REPLIED',
      'SENT_TO_N8N',
      'ARCHIVED',
    ];
    if (!status || !validStatuses.includes(status)) {
      return res.status(400).json({ error: 'Invalid status value.' });
    }
    const updated = store.updateItem(req.params.id, { status });
    if (!updated) return res.status(404).json({ error: 'Item not found.' });
    return res.json({ item: updated });
  });

  app.post('/api/items/:id/reply', async (req: Request, res: Response) => {
    const item = store.getItem(req.params.id);
    if (!item) return res.status(404).json({ error: 'Captured item not found.' });

    const { actionType, payloadText } = (req.body ?? {}) as {
      actionType?: EngagementActionType;
      payloadText?: string;
    };

    const text = typeof payloadText === 'string' ? payloadText.trim() : '';
    if (!actionType || !text) {
      return res.status(400).json({ error: 'actionType and payloadText are required.' });
    }

    // Meta Compliance Window Guardrails
    if (actionType === 'PRIVATE_DM_REPLY') {
      if (item.privateReplySent) {
        return res.status(409).json({
          error:
            'Compliance block: Meta Private Replies API permits strictly 1 private DM reply per comment.',
        });
      }
      if (
        item.messagingWindowExpiresAt &&
        new Date(item.messagingWindowExpiresAt).getTime() < Date.now()
      ) {
        return res.status(409).json({
          error: 'Compliance block: The 7-day Meta Private Reply window for this comment has expired.',
        });
      }
    }

    if (actionType === 'STANDARD_DM_REPLY') {
      if (
        item.messagingWindowExpiresAt &&
        new Date(item.messagingWindowExpiresAt).getTime() < Date.now()
      ) {
        return res.status(409).json({
          error:
            'Compliance block: The 24-hour Meta user-initiated messaging window has closed. Unsolicited DMs are prohibited.',
        });
      }
    }

    const log = store.addLog({
      itemId: item.id,
      actionType,
      payloadText: text,
      externalResponseId: `${actionType.toLowerCase()}_${Date.now()}`,
    });

    const patch: Partial<typeof item> = {
      status: actionType === 'COPIED' ? item.status : 'MANUAL_REPLIED',
    };
    if (actionType === 'PRIVATE_DM_REPLY') {
      patch.privateReplySent = true;
    }

    const updatedItem = store.updateItem(item.id, patch);
    return res.json({ item: updatedItem, log });
  });

  app.post('/api/items/:id/forward-n8n', async (req: Request, res: Response) => {
    const item = store.getItem(req.params.id);
    if (!item) return res.status(404).json({ error: 'Captured item not found.' });

    try {
      const customUrl = typeof req.body?.webhookUrl === 'string' ? req.body.webhookUrl : null;
      const result = await forwardLeadToN8n(item, customUrl);
      const updated = store.getItem(item.id);
      return res.json({
        ...result,
        item: updated,
        logs: store.listLogs(item.id),
      });
    } catch (err) {
      return res.status(400).json({ error: (err as Error).message || 'Failed to forward to n8n.' });
    }
  });

  // =========================================================================
  // LIVE OUTBOUND CONNECTORS (Hacker News Open API + Reddit OAuth2/JSON)
  // =========================================================================
  app.post('/api/connectors/hacker-news/poll', async (req: Request, res: Response) => {
    try {
      const query =
        typeof req.body?.query === 'string' && req.body.query.trim()
          ? req.body.query.trim()
          : 'webhook OR self-hosted OR n8n OR social listening';
      const limit = typeof req.body?.limit === 'number' ? req.body.limit : 5;
      const result = await pollHackerNewsLive(query, limit);
      const stored = result.items.map((item) => store.upsertItem(item));
      store.updatePlatformRateLimit('hacker-news', result.rateLimitRemaining, null);
      return res.json({
        polledCount: stored.length,
        items: stored,
        sourceUrl: result.sourceUrl,
      });
    } catch (err) {
      return res.status(502).json({ error: (err as Error).message || 'Hacker News poll failed.' });
    }
  });

  app.post('/api/connectors/reddit/poll', async (req: Request, res: Response) => {
    try {
      const subreddit =
        typeof req.body?.subreddit === 'string' && req.body.subreddit.trim()
          ? req.body.subreddit.trim()
          : 'SaaS';
      const query =
        typeof req.body?.query === 'string' && req.body.query.trim()
          ? req.body.query.trim()
          : 'alternative OR recommendations OR webhook';
      const limit = typeof req.body?.limit === 'number' ? req.body.limit : 5;
      const result = await pollRedditLive(subreddit, query, limit);
      const stored = result.items.map((item) => store.upsertItem(item));
      store.updatePlatformRateLimit('reddit', result.rateLimitRemaining, result.rateLimitResetAt);
      return res.json({
        polledCount: stored.length,
        authMode: result.authMode,
        rateLimitRemaining: result.rateLimitRemaining,
        items: stored,
      });
    } catch (err) {
      return res.status(502).json({ error: (err as Error).message || 'Reddit poll failed.' });
    }
  });

  // =========================================================================
  // SERVER-SIDE GEMINI AI INTELLIGENCE ROUTES
  // =========================================================================
  app.post('/api/ai/analyze-lead', async (req: Request, res: Response) => {
    const itemId = typeof req.body?.itemId === 'string' ? req.body.itemId : '';
    const item = store.getItem(itemId);
    if (!item) return res.status(404).json({ error: 'Lead item not found.' });

    try {
      const analysis = await analyzeLeadWithGemini(item);
      const updated = store.updateItem(item.id, {
        intentScore: analysis.intentScore,
        intentCategory: analysis.intentCategory,
        aiSummary: analysis.aiSummary,
        aiBullets: analysis.aiBullets,
        painPoints: analysis.painPoints,
        suggestedReplies: analysis.suggestedReplies,
      });
      return res.json({ item: updated, analysis });
    } catch (err) {
      return res.status(500).json({
        error: (err as Error).message || 'Gemini lead analysis failed.',
      });
    }
  });

  app.get('/api/analytics', (_req: Request, res: Response) => {
    const items = store.listItems();
    const logs = store.listLogs();
    const platforms = store.listPlatforms();

    const commentToDmTriggers = items.filter(
      (i) => i.eventType === 'IG_COMMENT' || i.eventType === 'FB_COMMENT'
    ).length;
    const repliedCount = items.filter(
      (i) =>
        i.status === 'AUTO_REPLIED' ||
        i.status === 'MANUAL_REPLIED' ||
        i.status === 'SENT_TO_N8N' ||
        i.privateReplySent
    ).length;
    const replyRate = items.length > 0 ? Math.round((repliedCount / items.length) * 100) : 0;
    const n8nForwarded =
      items.filter((i) => i.status === 'SENT_TO_N8N').length +
      logs.filter((l) => l.actionType === 'N8N_WEBHOOK_DISPATCHED').length;
    const avgIntent =
      items.length > 0
        ? Math.round(items.reduce((sum, i) => sum + i.intentScore, 0) / items.length)
        : 0;

    const channelBreakdown = platforms
      .filter((p) => p.isActive)
      .map((p) => {
        const channelItems = items.filter((i) => i.platformSlug === p.slug);
        const channelAvg =
          channelItems.length > 0
            ? Math.round(channelItems.reduce((s, i) => s + i.intentScore, 0) / channelItems.length)
            : 0;
        const autoReplied = channelItems.filter(
          (i) => i.status === 'AUTO_REPLIED' || i.privateReplySent
        ).length;
        const sentToN8n = channelItems.filter((i) => i.status === 'SENT_TO_N8N').length;
        return {
          slug: p.slug,
          name: p.name,
          channelType: p.channelType,
          capturedCount: channelItems.length,
          avgIntentScore: channelAvg,
          autoRepliedCount: autoReplied,
          sentToN8nCount: sentToN8n,
          rateLimitRemaining: p.rateLimitRemaining,
          rateLimitMax: p.rateLimitMax,
        };
      });

    res.json({
      metrics: {
        totalCaptured: items.length,
        commentToDmTriggers,
        replyRate,
        n8nForwarded,
        avgIntentScore: avgIntent,
      },
      channelBreakdown,
      painPointClusters: store.getPainPointClusters(),
    });
  });

  app.post('/api/ai/cluster-pain-points', async (_req: Request, res: Response) => {
    try {
      const clusters = await clusterPainPointsWithGemini(store.listItems());
      store.setPainPointClusters(clusters);
      return res.json({ painPointClusters: clusters });
    } catch (err) {
      return res.status(500).json({
        error: (err as Error).message || 'Gemini pain-point clustering failed.',
      });
    }
  });

  app.post('/api/ai/generate-copy', async (req: Request, res: Response) => {
    const clusterTheme =
      typeof req.body?.clusterTheme === 'string' ? req.body.clusterTheme.trim() : '';
    const sampleQuotes = Array.isArray(req.body?.sampleQuotes)
      ? (req.body.sampleQuotes as unknown[]).filter((q): q is string => typeof q === 'string')
      : [];

    if (!clusterTheme) {
      return res.status(400).json({ error: 'clusterTheme is required.' });
    }

    try {
      const copy = await generateAdCopyWithGemini(clusterTheme, sampleQuotes);
      return res.json({ copy });
    } catch (err) {
      return res.status(500).json({
        error: (err as Error).message || 'Gemini ad copy generation failed.',
      });
    }
  });

  app.post('/api/ai/expand-keyword', async (req: Request, res: Response) => {
    const seedKeyword =
      typeof req.body?.seedKeyword === 'string' ? req.body.seedKeyword.trim() : '';
    const platformSlug =
      typeof req.body?.platformSlug === 'string' ? req.body.platformSlug.trim() : undefined;
    const productContext =
      typeof req.body?.productContext === 'string' ? req.body.productContext.trim() : undefined;

    if (!seedKeyword) {
      return res.status(400).json({ error: 'seedKeyword is required.' });
    }
    if (seedKeyword.length > 160) {
      return res.status(400).json({ error: 'seedKeyword must be 160 characters or fewer.' });
    }

    try {
      const series = await expandKeywordSeriesWithGemini({
        seedKeyword,
        platformSlug,
        productContext,
      });
      return res.json({ series });
    } catch (err) {
      return res.status(500).json({
        error: (err as Error).message || 'Gemini keyword series expansion failed.',
      });
    }
  });

  // Dokploy & Prisma deployment blueprint reader (whitelisted static files only)
  app.get('/api/blueprint', async (_req: Request, res: Response) => {
    try {
      const readSafe = async (rel: string) =>
        fs.readFile(path.join(__dirname, rel), 'utf8').catch(() => '');
      const [prismaSchema, dockerfile, envExample, dokployGuide] = await Promise.all([
        readSafe('prisma/schema.prisma'),
        readSafe('Dockerfile'),
        readSafe('.env.example'),
        readSafe('DOKPLOY_DEPLOYMENT.md'),
      ]);
      res.json({ prismaSchema, dockerfile, envExample, dokployGuide });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message || 'Unable to load deployment blueprint.' });
    }
  });

  // =========================================================================
  // FRONTEND SERVING (Vite middleware in dev, dist/ static in prod)
  // =========================================================================
  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SignalPipe server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
