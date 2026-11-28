# SignalPipe — Dokploy VPS & PostgreSQL Deployment Guide

## 1. Provision PostgreSQL in Dokploy
1. Open your Dokploy Project and click **Create Service -> Database -> PostgreSQL (v16)**.
2. Name the database service `postgres`, database name `signalpipe`, and configure a strong password.
3. Attach a **Persistent Volume** to `/var/lib/postgresql/data` so captured leads, automation rules, and engagement logs persist across redeploys.
4. Copy the internal connection string:
   ```text
   postgresql://signalpipe:<STRONG_PASSWORD>@postgres:5432/signalpipe?schema=public
   ```

## 2. Deploy the Application Container
1. In the same Dokploy project, click **Create Service -> Application**.
2. Connect your Git repository and choose **Build Type: Dockerfile** (uses `/Dockerfile`).
3. Set **Container Port** to `3000` and configure your HTTPS domain (e.g., `https://hub.yourdomain.com`) with Let's Encrypt SSL enabled (Meta Webhooks strictly require valid HTTPS).
4. Add a persistent volume mount `/app/data` if using local JSON fallback cache alongside PostgreSQL.

## 3. Configure Environment Variables in Dokploy
Paste the variables from `.env.example`:
- `DATABASE_URL` — PostgreSQL connection string from Step 1
- `APP_URL` — Your public HTTPS URL (e.g., `https://hub.yourdomain.com`)
- `GEMINI_API_KEY` — Gemini API key for server-side intent scoring, summaries, and reply drafts
- `ENCRYPTION_SECRET` — Generate with `openssl rand -hex 32`
- `META_APP_ID` & `META_APP_SECRET` — From Meta for Developers -> App Settings -> Basic
- `META_WEBHOOK_VERIFY_TOKEN` — Generate with `openssl rand -hex 24`
- `META_PAGE_ACCESS_TOKEN` — Long-lived Page/IG Access Token (`instagram_basic`, `instagram_manage_comments`, `instagram_manage_messages`, `pages_manage_engagement`, `pages_messaging`)
- `N8N_LEAD_WEBHOOK_URL` — Your HTTPS n8n Webhook node URL for WhatsApp Business Cloud intake

## 4. Run Prisma Migrations (when enabling Prisma Client on VPS)
```bash
npm install prisma @prisma/client
npx prisma migrate deploy
```

## 5. Register Meta Webhooks (Instagram & Facebook Pages)
1. In **Meta for Developers -> Webhooks**, select **Instagram** and **Page**.
2. Set **Callback URL** to: `https://hub.yourdomain.com/api/webhooks/meta`
3. Set **Verify Token** to match `META_WEBHOOK_VERIFY_TOKEN`.
4. Subscribe to fields:
   - **Instagram:** `comments`, `messages`, `story_insights`
   - **Page:** `feed`, `messages`
5. Verify signature validation directly inside SignalPipe's **Meta Webhook & Credential Drawer** on `/platforms`.
