import type { CapturedItemRecord } from '../shared/types.ts';
import {
  computeMetaSignature,
  timingSafeStringEqual,
  validateSafeOutboundWebhookUrl,
  verifyMetaSignature,
} from './crypto.ts';
import { store } from './store.ts';

export interface MetaWebhookProcessResult {
  accepted: boolean;
  signatureVerified: boolean;
  processedCount: number;
  createdItems: CapturedItemRecord[];
  autoActions: Array<{
    itemId: string;
    actionType: string;
    mode: 'live_graph_api' | 'simulated_compliance_log';
    detail: string;
  }>;
  warnings: string[];
}

export function getEffectiveMetaVerifyToken(): string {
  return process.env.META_WEBHOOK_VERIFY_TOKEN?.trim() || 'signalpipe_verify_token_demo';
}

export function getEffectiveMetaAppSecret(): string {
  return process.env.META_APP_SECRET?.trim() || 'signalpipe_demo_app_secret';
}

export function verifyMetaChallenge(params: {
  mode?: string;
  verifyToken?: string;
  challenge?: string;
}): { ok: boolean; status: number; body: string } {
  const expectedToken = getEffectiveMetaVerifyToken();
  if (
    params.mode === 'subscribe' &&
    params.verifyToken &&
    params.challenge &&
    timingSafeStringEqual(params.verifyToken, expectedToken)
  ) {
    return { ok: true, status: 200, body: params.challenge };
  }
  return { ok: false, status: 403, body: 'Meta webhook verification failed: invalid hub.verify_token' };
}

function interpolateTemplate(
  template: string,
  vars: { username: string; keyword: string }
): string {
  return template
    .replace(/\{username\}/gi, vars.username)
    .replace(/\{keyword\}/gi, vars.keyword)
    .replace(/\{offer_link\}/gi, process.env.APP_URL || 'https://your-domain.com/guide');
}

async function dispatchMetaGraphReply(params: {
  endpoint: string;
  payload: Record<string, unknown>;
}): Promise<{ mode: 'live_graph_api' | 'simulated_compliance_log'; externalId: string }> {
  const accessToken = process.env.META_PAGE_ACCESS_TOKEN?.trim();
  if (!accessToken) {
    return {
      mode: 'simulated_compliance_log',
      externalId: `graph_preview_${Date.now()}`,
    };
  }

  const res = await fetch(`https://graph.facebook.com/v22.0/${params.endpoint}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(params.payload),
    signal: AbortSignal.timeout(10000),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Meta Graph API HTTP ${res.status}: ${errText.slice(0, 200)}`);
  }

  const data = (await res.json()) as { id?: string; message_id?: string };
  return {
    mode: 'live_graph_api',
    externalId: data.id || data.message_id || `graph_${Date.now()}`,
  };
}

export async function forwardLeadToN8n(
  item: CapturedItemRecord,
  explicitWebhookUrl?: string | null
): Promise<{
  dispatched: boolean;
  mode: 'live_n8n_webhook' | 'logged_preview';
  targetHost: string;
  externalResponseId: string;
}> {
  const targetUrl = (explicitWebhookUrl || process.env.N8N_LEAD_WEBHOOK_URL || '').trim();
  const envelope = {
    event: 'lead.qualified',
    dispatchedAt: new Date().toISOString(),
    lead: {
      itemId: item.id,
      externalId: item.externalId,
      platformSlug: item.platformSlug,
      eventType: item.eventType,
      authorUsername: item.authorUsername,
      intentScore: item.intentScore,
      intentCategory: item.intentCategory,
      matchedKeyword: item.matchedKeyword,
      aiSummary: item.aiSummary,
      body: item.body,
      permalink: item.permalink,
    },
  };

  if (!targetUrl) {
    const log = store.addLog({
      itemId: item.id,
      actionType: 'N8N_WEBHOOK_DISPATCHED',
      payloadText: `Queued for n8n/WhatsApp intake (set N8N_LEAD_WEBHOOK_URL for live HTTPS delivery). Intent: ${item.intentScore}/100.`,
      externalResponseId: `n8n_preview_${Date.now()}`,
    });
    store.updateItem(item.id, { status: 'SENT_TO_N8N' });
    return {
      dispatched: true,
      mode: 'logged_preview',
      targetHost: 'preview-queue (configure N8N_LEAD_WEBHOOK_URL)',
      externalResponseId: log.externalResponseId || log.id,
    };
  }

  const validation = validateSafeOutboundWebhookUrl(targetUrl);
  if (!validation.valid || !validation.parsed) {
    throw new Error(validation.reason || 'Unsafe outbound webhook URL');
  }

  const bodyStr = JSON.stringify(envelope);
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'User-Agent': 'SignalPipe-Webhook-Forwarder/1.0',
  };
  if (process.env.N8N_WEBHOOK_SHARED_SECRET) {
    headers['X-SignalPipe-Signature-256'] = computeMetaSignature(
      bodyStr,
      process.env.N8N_WEBHOOK_SHARED_SECRET
    );
  }

  const res = await fetch(validation.parsed.toString(), {
    method: 'POST',
    headers,
    body: bodyStr,
    signal: AbortSignal.timeout(10000),
  });

  if (!res.ok) {
    throw new Error(`n8n webhook returned HTTP ${res.status}`);
  }

  const externalResponseId = `n8n_http_${res.status}_${Date.now()}`;
  store.addLog({
    itemId: item.id,
    actionType: 'N8N_WEBHOOK_DISPATCHED',
    payloadText: `Delivered lead (intent ${item.intentScore}/100) to ${validation.parsed.host}`,
    externalResponseId,
  });
  store.updateItem(item.id, { status: 'SENT_TO_N8N' });

  return {
    dispatched: true,
    mode: 'live_n8n_webhook',
    targetHost: validation.parsed.host,
    externalResponseId,
  };
}

export async function processMetaWebhookEvent(params: {
  rawBody: Buffer | string;
  signatureHeader?: string;
  payload: Record<string, unknown>;
  appSecretOverride?: string;
}): Promise<MetaWebhookProcessResult> {
  const secret = params.appSecretOverride || getEffectiveMetaAppSecret();
  const signatureVerified = verifyMetaSignature(params.rawBody, params.signatureHeader, secret);

  if (!signatureVerified) {
    return {
      accepted: false,
      signatureVerified: false,
      processedCount: 0,
      createdItems: [],
      autoActions: [],
      warnings: ['X-Hub-Signature-256 HMAC SHA-256 verification failed. Payload rejected.'],
    };
  }

  const objectType = String(params.payload.object || '');
  const entries = Array.isArray(params.payload.entry)
    ? (params.payload.entry as Array<Record<string, unknown>>)
    : [];

  const createdItems: CapturedItemRecord[] = [];
  const autoActions: MetaWebhookProcessResult['autoActions'] = [];
  const warnings: string[] = [];

  for (const entry of entries) {
    const platformSlug = objectType === 'page' ? 'facebook-pages' : 'instagram-graph';
    const changes = Array.isArray(entry.changes)
      ? (entry.changes as Array<Record<string, unknown>>)
      : [];
    const messagingEvents = Array.isArray(entry.messaging)
      ? (entry.messaging as Array<Record<string, unknown>>)
      : [];

    // 1. Parse Instagram comments & Facebook Page feed comments
    for (const change of changes) {
      const field = String(change.field || '');
      const val = (change.value || {}) as Record<string, unknown>;

      const isIgComment = objectType === 'instagram' && field === 'comments';
      const isFbComment = objectType === 'page' && field === 'feed' && val.item === 'comment';

      if (!isIgComment && !isFbComment) continue;

      const commentId = String(val.comment_id || val.id || `cmt_${Date.now()}`);
      const text = String(val.text || val.message || '').trim();
      if (!text) continue;

      const fromObj = (val.from || {}) as Record<string, unknown>;
      const mediaObj = (val.media || {}) as Record<string, unknown>;
      const authorUsername = String(fromObj.username || fromObj.name || 'meta_user');
      const senderId = fromObj.id ? String(fromObj.id) : null;
      const parentId = String(val.post_id || mediaObj.id || entry.id || '');

      const matched = store.matchRule(platformSlug, 'COMMENT', text, parentId);
      const intentScore = matched ? 88 : 64;
      const expiresAt = new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString();

      const item = store.upsertItem({
        id: `item_${platformSlug}_${commentId}`,
        externalId: commentId,
        parentExternalId: parentId || null,
        platformSlug,
        ruleId: matched?.rule.id ?? null,
        eventType: isIgComment ? 'IG_COMMENT' : 'FB_COMMENT',
        senderId,
        authorUsername,
        title: isIgComment
          ? `Instagram ${String(mediaObj.media_product_type || 'Post')} Comment`
          : 'Facebook Page Post Comment',
        body: text,
        permalink: isIgComment ? 'https://www.instagram.com/' : 'https://www.facebook.com/',
        matchedKeyword: matched?.matchedKeyword ?? null,
        intentScore,
        intentCategory: matched ? 'Hot Lead' : 'General Inquiry',
        aiSummary: matched
          ? `Matched trigger "${matched.matchedKeyword}" on ${platformSlug}. Eligible for 7-day Private Reply DM.`
          : `Inbound ${platformSlug} comment captured for manual review.`,
        aiBullets: [
          `Intent: Commenter @${authorUsername} engaged with "${text.slice(0, 80)}".`,
          'Window: Eligible for 1-time Private Reply DM within Meta 7-day comment window.',
          matched
            ? `Automation: Rule "${matched.rule.name}" matched keyword "${matched.matchedKeyword}".`
            : 'Next step: Review comment and send public or private reply from Live Desk.',
        ],
        painPoints: [text.slice(0, 100)],
        suggestedReplies: [
          {
            style: 'Public Comment Reply',
            text: `Just sent the details over to your DMs, @${authorUsername}!`,
          },
          {
            style: 'Private DM Reply',
            text: `Hey @${authorUsername}, thanks for commenting! Here is the direct walkthrough and link you requested.`,
          },
        ],
        messagingWindowExpiresAt: expiresAt,
        privateReplySent: false,
        status: 'NEW',
        publishedAt: new Date().toISOString(),
        capturedAt: new Date().toISOString(),
      });

      createdItems.push(item);

      // Execute compliant Comment-to-DM rule if matched
      if (matched) {
        const { rule, matchedKeyword } = matched;

        if (rule.publicReplyTemplates.length > 0) {
          const picked =
            rule.publicReplyTemplates[Math.floor(Math.random() * rule.publicReplyTemplates.length)];
          const replyText = interpolateTemplate(picked, {
            username: authorUsername,
            keyword: matchedKeyword,
          });
          try {
            const graphRes = await dispatchMetaGraphReply({
              endpoint: isIgComment ? `${commentId}/replies` : `${commentId}/comments`,
              payload: { message: replyText },
            });
            store.addLog({
              itemId: item.id,
              actionType: 'PUBLIC_COMMENT_REPLY',
              payloadText: replyText,
              externalResponseId: graphRes.externalId,
            });
            store.updateItem(item.id, { status: 'AUTO_REPLIED' });
            autoActions.push({
              itemId: item.id,
              actionType: 'PUBLIC_COMMENT_REPLY',
              mode: graphRes.mode,
              detail: replyText,
            });
          } catch (err) {
            warnings.push(`Public reply failed for ${commentId}: ${(err as Error).message}`);
          }
        }

        // Strict compliance: strictly 1 Private Reply DM per comment within 7 days
        if (rule.privateDmTemplate && !item.privateReplySent) {
          const dmText = interpolateTemplate(rule.privateDmTemplate, {
            username: authorUsername,
            keyword: matchedKeyword,
          });
          try {
            const graphRes = await dispatchMetaGraphReply({
              endpoint: isIgComment ? `${String(entry.id)}/messages` : `${commentId}/private_replies`,
              payload: isIgComment
                ? { recipient: { comment_id: commentId }, message: { text: dmText } }
                : { message: dmText },
            });
            store.addLog({
              itemId: item.id,
              actionType: 'PRIVATE_DM_REPLY',
              payloadText: dmText,
              externalResponseId: graphRes.externalId,
            });
            store.updateItem(item.id, { privateReplySent: true, status: 'AUTO_REPLIED' });
            autoActions.push({
              itemId: item.id,
              actionType: 'PRIVATE_DM_REPLY',
              mode: graphRes.mode,
              detail: dmText,
            });
          } catch (err) {
            warnings.push(`Private DM reply failed for ${commentId}: ${(err as Error).message}`);
          }
        }

        if (rule.forwardToN8nWebhook && item.intentScore >= rule.n8nMinIntentScore) {
          try {
            const n8nRes = await forwardLeadToN8n(item, rule.n8nWebhookUrl);
            autoActions.push({
              itemId: item.id,
              actionType: 'N8N_WEBHOOK_DISPATCHED',
              mode: n8nRes.mode === 'live_n8n_webhook' ? 'live_graph_api' : 'simulated_compliance_log',
              detail: `Forwarded to ${n8nRes.targetHost}`,
            });
          } catch (err) {
            warnings.push(`n8n forward failed: ${(err as Error).message}`);
          }
        }
      }
    }

    // 2. Parse Instagram DMs & Facebook Page Messenger DMs (24-hour messaging window)
    for (const msgEvent of messagingEvents) {
      const msg = (msgEvent.message || {}) as Record<string, unknown>;
      const sender = (msgEvent.sender || {}) as Record<string, unknown>;
      const referral = (msgEvent.referral || {}) as Record<string, unknown>;
      const text = String(msg.text || '').trim();
      if (!text) continue;

      const mid = String(msg.mid || `dm_${Date.now()}`);
      const senderId = String(sender.id || 'unknown_sender');
      const adId = referral.ad_id ? String(referral.ad_id) : null;
      const matched = store.matchRule(platformSlug, 'DM', text, adId || 'INBOX_ALL');
      const expiresAt = new Date(Date.now() + 24 * 3600 * 1000).toISOString();

      const item = store.upsertItem({
        id: `item_${platformSlug}_${mid}`,
        externalId: mid,
        parentExternalId: adId || String(entry.id || ''),
        platformSlug,
        ruleId: matched?.rule.id ?? null,
        eventType: objectType === 'page' ? 'FB_DM' : 'IG_DM',
        senderId,
        authorUsername: `${objectType === 'page' ? 'fb_user' : 'ig_user'}_${senderId.slice(-4)}`,
        title: adId
          ? `Direct Message · Click-to-DM Ad (${adId.slice(-6)})`
          : objectType === 'page'
          ? 'Facebook Page Messenger DM'
          : 'Instagram Direct Message',
        body: text,
        permalink:
          objectType === 'page'
            ? 'https://business.facebook.com/latest/inbox/all'
            : 'https://www.instagram.com/direct/inbox/',
        matchedKeyword: matched?.matchedKeyword ?? null,
        intentScore: matched ? 90 : 74,
        intentCategory: matched ? 'Pricing Inquiry' : 'Hot Lead',
        aiSummary: `Inbound ${objectType === 'page' ? 'Facebook' : 'Instagram'} DM inside active 24-hour reply window.`,
        aiBullets: [
          `Intent: Direct message received (${text.slice(0, 80)}).`,
          'Window: 24h 00m remaining in Meta user-initiated DM messaging window.',
          matched
            ? `Automation: Matched "${matched.rule.name}" — ready for instant reply & WhatsApp routing.`
            : 'Next step: Reply inside the 24-hour window from the Live Action Desk.',
        ],
        painPoints: [text.slice(0, 100)],
        suggestedReplies: [
          {
            style: 'Direct DM Reply',
            text: 'Thanks for messaging us! Happy to share the exact setup steps and answer any technical questions right here.',
          },
        ],
        messagingWindowExpiresAt: expiresAt,
        privateReplySent: false,
        status: 'NEW',
        publishedAt: new Date().toISOString(),
        capturedAt: new Date().toISOString(),
      });

      createdItems.push(item);

      if (matched && matched.rule.forwardToN8nWebhook && item.intentScore >= matched.rule.n8nMinIntentScore) {
        try {
          const n8nRes = await forwardLeadToN8n(item, matched.rule.n8nWebhookUrl);
          autoActions.push({
            itemId: item.id,
            actionType: 'N8N_WEBHOOK_DISPATCHED',
            mode: n8nRes.mode === 'live_n8n_webhook' ? 'live_graph_api' : 'simulated_compliance_log',
            detail: `Forwarded DM lead to ${n8nRes.targetHost}`,
          });
        } catch (err) {
          warnings.push(`n8n forward failed: ${(err as Error).message}`);
        }
      }
    }
  }

  return {
    accepted: true,
    signatureVerified: true,
    processedCount: createdItems.length,
    createdItems,
    autoActions,
    warnings,
  };
}
