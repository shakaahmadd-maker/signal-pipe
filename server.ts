import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import { pollHackerNewsLive } from './src/server/connectors/hackerNews.ts';
import { pollLemmyDiscourseLive } from './src/server/connectors/lemmyDiscourse.ts';
import { pollOpenLmsLive } from './src/server/connectors/openLms.ts';
import { pollRedditLive } from './src/server/connectors/reddit.ts';
import {
  discoverSearchEngineKeywords,
  getSearchEngineConnectorStatus,
} from './src/server/connectors/searchEngines.ts';
import { pollStackExchangeLive } from './src/server/connectors/stackExchange.ts';
import {
  analyzeLeadWithGemini,
  clusterPainPointsWithGemini,
  expandKeywordSeriesWithGemini,
  generateAdCopyWithGemini,
} from './src/server/gemini.ts';
import { store } from './src/server/store.ts';
import type {
  CapturedItemStatus,
  EngagementActionType,
  SearchEngineId,
} from './src/shared/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  app.use(express.json({ limit: '1mb' }));

  // Healthcheck for Dokploy / container orchestrators
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  // =========================================================================
  // SEARCH ENGINE KEYWORD DISCOVERY (Google, Yahoo, Bing/DDG, YouTube + optional DataForSEO)
  // =========================================================================
  app.get('/api/connectors/search-engines/status', (_req: Request, res: Response) => {
    res.json(getSearchEngineConnectorStatus());
  });

  app.post('/api/connectors/search-engines/discover', async (req: Request, res: Response) => {
    try {
      const seedKeyword =
        typeof req.body?.seedKeyword === 'string' ? req.body.seedKeyword.trim() : '';
      if (!seedKeyword) {
        return res.status(400).json({ error: 'seedKeyword is required.' });
      }
      if (seedKeyword.length > 140) {
        return res.status(400).json({ error: 'seedKeyword must be 140 characters or fewer.' });
      }

      const includeQuestions = req.body?.includeQuestions !== false;
      const validEngines: SearchEngineId[] = ['google', 'yahoo', 'bing_ddg', 'youtube'];
      const engines = Array.isArray(req.body?.engines)
        ? (req.body.engines as unknown[]).filter(
            (e): e is SearchEngineId =>
              typeof e === 'string' && validEngines.includes(e as SearchEngineId)
          )
        : validEngines;

      const result = await discoverSearchEngineKeywords({
        seedKeyword,
        includeQuestions,
        engines: engines.length > 0 ? engines : validEngines,
      });

      return res.json(result);
    } catch (err) {
      return res.status(502).json({
        error: (err as Error).message || 'Search engine keyword discovery failed.',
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

    const toStringArray = (val: unknown): string[] =>
      Array.isArray(val)
        ? val
            .filter((v): v is string => typeof v === 'string')
            .map((v) => v.trim())
            .filter(Boolean)
        : [];

    const rule = store.createRule({
      name,
      platformSlug,
      useCaseType: typeof body.useCaseType === 'string' ? body.useCaseType : 'CUSTOM_RULE',
      triggerEvent: 'POST_SEARCH',
      matchMode:
        body.matchMode === 'EXACT_MATCH' ||
        body.matchMode === 'CONTAINS_ANY' ||
        body.matchMode === 'CONTAINS_ALL'
          ? body.matchMode
          : 'CONTAINS_ANY',
      targetScope: toStringArray(body.targetScope),
      includeKeywords: toStringArray(body.includeKeywords),
      excludeKeywords: toStringArray(body.excludeKeywords),
      minIntentScore:
        typeof body.minIntentScore === 'number'
          ? Math.min(100, Math.max(0, Math.round(body.minIntentScore)))
          : 75,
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
  // LIVE WORKSPACE ITEMS & ENGAGEMENT LOGS
  // =========================================================================
  app.get('/api/items', (_req: Request, res: Response) => {
    res.json({
      items: store.listItems(),
      logs: store.listLogs(),
    });
  });

  app.patch('/api/items/:id/status', (req: Request, res: Response) => {
    const status = req.body?.status as CapturedItemStatus | undefined;
    const validStatuses: CapturedItemStatus[] = ['NEW', 'MANUAL_REPLIED', 'ARCHIVED'];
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

    const log = store.addLog({
      itemId: item.id,
      actionType,
      payloadText: text,
      externalResponseId: `${actionType.toLowerCase()}_${Date.now()}`,
    });

    const updatedItem = store.updateItem(item.id, {
      status: actionType === 'COPIED' ? item.status : 'MANUAL_REPLIED',
    });
    return res.json({ item: updatedItem, log });
  });

  // =========================================================================
  // LIVE OUTBOUND COMMUNITY & OPEN LMS CONNECTORS
  // =========================================================================
  app.post('/api/connectors/hacker-news/poll', async (req: Request, res: Response) => {
    try {
      const query =
        typeof req.body?.query === 'string' && req.body.query.trim()
          ? req.body.query.trim()
          : 'alternative OR looking for OR recommendations OR automation';
      const limit = typeof req.body?.limit === 'number' ? req.body.limit : 6;
      const rawPostType = req.body?.postType;
      const postType =
        rawPostType === 'ask_hn' || rawPostType === 'show_hn' || rawPostType === 'all'
          ? rawPostType
          : 'all';
      const result = await pollHackerNewsLive(query, limit, postType);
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
          : 'alternative OR recommendations OR workflow';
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

  app.post('/api/connectors/stack-exchange/poll', async (req: Request, res: Response) => {
    try {
      const site =
        typeof req.body?.site === 'string' && req.body.site.trim()
          ? req.body.site.trim()
          : 'webmasters';
      const query =
        typeof req.body?.query === 'string' && req.body.query.trim()
          ? req.body.query.trim()
          : 'indexing';
      const limit = typeof req.body?.limit === 'number' ? req.body.limit : 6;
      const result = await pollStackExchangeLive(site, query, limit);
      const stored = result.items.map((item) => store.upsertItem(item));
      store.updatePlatformRateLimit('stack-exchange', result.rateLimitRemaining, null);
      return res.json({
        polledCount: stored.length,
        siteLabel: result.siteLabel,
        rateLimitRemaining: result.rateLimitRemaining,
        items: stored,
      });
    } catch (err) {
      return res.status(502).json({
        error: (err as Error).message || 'Stack Exchange poll failed.',
      });
    }
  });

  app.post('/api/connectors/lemmy-discourse/poll', async (req: Request, res: Response) => {
    try {
      const source = req.body?.source === 'lemmy' ? 'lemmy' : 'discourse';
      const query =
        typeof req.body?.query === 'string' && req.body.query.trim()
          ? req.body.query.trim()
          : 'automation';
      const discourseHost =
        typeof req.body?.discourseHost === 'string' ? req.body.discourseHost.trim() : undefined;
      const limit = typeof req.body?.limit === 'number' ? req.body.limit : 6;
      const result = await pollLemmyDiscourseLive({ source, query, discourseHost, limit });
      const stored = result.items.map((item) => store.upsertItem(item));
      return res.json({
        polledCount: stored.length,
        sourceLabel: result.sourceLabel,
        items: stored,
      });
    } catch (err) {
      return res.status(502).json({
        error: (err as Error).message || 'Lemmy / Discourse poll failed.',
      });
    }
  });

  app.post('/api/connectors/open-lms/poll', async (req: Request, res: Response) => {
    try {
      const source = req.body?.source === 'edx' ? 'edx' : 'mslearn';
      const query =
        typeof req.body?.query === 'string' && req.body.query.trim()
          ? req.body.query.trim()
          : 'marketing';
      const limit = typeof req.body?.limit === 'number' ? req.body.limit : 6;
      const result = await pollOpenLmsLive({ source, query, limit });
      const stored = result.items.map((item) => store.upsertItem(item));
      return res.json({
        polledCount: stored.length,
        sourceLabel: result.sourceLabel,
        items: stored,
      });
    } catch (err) {
      return res.status(502).json({
        error: (err as Error).message || 'Open LMS catalog poll failed.',
      });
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
    const platforms = store.listPlatforms();
    const clusters = store.getPainPointClusters();

    const highIntentLeads = items.filter((i) => i.intentScore >= 80).length;
    const repliedCount = items.filter((i) => i.status === 'MANUAL_REPLIED').length;
    const replyRate = items.length > 0 ? Math.round((repliedCount / items.length) * 100) : 0;
    const avgIntent =
      items.length > 0
        ? Math.round(items.reduce((sum, i) => sum + i.intentScore, 0) / items.length)
        : 0;

    const channelBreakdown = platforms.map((p) => {
      const channelItems = items.filter((i) => i.platformSlug === p.slug);
      const channelAvg =
        channelItems.length > 0
          ? Math.round(channelItems.reduce((s, i) => s + i.intentScore, 0) / channelItems.length)
          : 0;
      const channelReplied = channelItems.filter((i) => i.status === 'MANUAL_REPLIED').length;
      const channelHighIntent = channelItems.filter((i) => i.intentScore >= 80).length;
      return {
        slug: p.slug,
        name: p.name,
        connectionMode: p.connectionMode,
        capturedCount: channelItems.length,
        avgIntentScore: channelAvg,
        repliedCount: channelReplied,
        highIntentCount: channelHighIntent,
        rateLimitRemaining: p.rateLimitRemaining,
        rateLimitMax: p.rateLimitMax,
      };
    });

    res.json({
      metrics: {
        totalCaptured: items.length,
        highIntentLeads,
        replyRate,
        activePainClusters: clusters.length,
        avgIntentScore: avgIntent,
      },
      channelBreakdown,
      painPointClusters: clusters,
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
      res
        .status(500)
        .json({ error: (err as Error).message || 'Unable to load deployment blueprint.' });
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
