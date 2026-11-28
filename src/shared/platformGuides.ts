import type { PlatformGuide } from './types.ts';

export const PLATFORM_GUIDES: Record<string, PlatformGuide> = {
  'instagram-graph': {
    slug: 'instagram-graph',
    launchStatus: 'Connect Today (Meta)',
    overview:
      'Use the Instagram Graph API tab to automatically capture comments on your Reels, Feed posts, and Ads, send compliant Comment-to-DM Private Replies, and manage incoming Instagram DMs inside Meta’s 24-hour messaging window.',
    howToUseSteps: [
      {
        title: '1. Configure Webhook & Access Token',
        detail:
          'Open the Meta Webhook & Credential Drawer to copy your HTTPS Callback URL (/api/webhooks/meta), generate a META_WEBHOOK_VERIFY_TOKEN, and validate your long-lived Page/Instagram Access Token.',
        actionHint: 'Use the "Webhook & Token Drawer" button above.',
      },
      {
        title: '2. Choose Which Payload Fields to Store',
        detail:
          'In the Data Schema sub-tab, keep comment_id, text, from.username, media.id, and messaging.referral.ad_id enabled so every Reel comment and Click-to-Direct ad DM is attributed cleanly.',
      },
      {
        title: '3. Activate a Comment-to-DM or DM Triage Rule',
        detail:
          'Open the Automation Rules sub-tab and 1-click activate "Instagram & Facebook Comment-to-DM Lead Funnel". Add trigger words like GUIDE, LINK, or PRICE and set 2–3 randomized public reply variants so responses look human.',
      },
      {
        title: '4. Work Hot Leads in Real Time',
        detail:
          'Switch to the Platform Leads sub-tab (or Live Action Desk) to inspect AI Intent Scores, read the 3-bullet Gemini Lead Brief, send manual Public/Private replies within the 7-day/24-hour compliance countdown, and forward high-intent leads to n8n/WhatsApp.',
      },
    ],
    teamUseCases: [
      {
        title: 'Reel & Carousel Comment-to-DM Lead Magnet',
        scenario:
          'End your Instagram Reel with "Comment GUIDE and I will DM you the walkthrough."',
        outcome:
          'SignalPipe matches GUIDE, posts a randomized public reply, sends the 1-time Private DM link within seconds, and scores buyer intent.',
      },
      {
        title: 'Click-to-Instagram-Direct Ad Triage',
        scenario:
          'Prospects tap a Meta Ad and ask about pricing or integrations via DM.',
        outcome:
          'Captures referral.ad_id for attribution, flags the 24-hour reply countdown, and drafts an accurate reply with Gemini AI.',
      },
      {
        title: 'Multi-Brand Agency Escalation',
        scenario:
          'High-intent commenters mention budget, team size, or agency timelines.',
        outcome:
          'Scores >= 75/100 automatically route to your sales team without flooding them with casual emoji comments.',
      },
    ],
    goLiveChecklist: [
      {
        id: 'ig-1',
        title: 'Switch Instagram account to Business or Creator & link to a Facebook Page',
        detail:
          'In the Instagram mobile app go to Settings → Account Type and Tools → Switch to Professional Account (Business recommended), then link it to your Facebook Page.',
      },
      {
        id: 'ig-2',
        title: 'Deploy SignalPipe on Dokploy VPS with a public HTTPS domain',
        detail:
          'Meta strictly rejects HTTP or localhost webhook URLs. Deploy this repo via Dockerfile on Dokploy on port 3000 with Let’s Encrypt SSL enabled (e.g. https://hub.yourdomain.com).',
        envVars: ['APP_URL', 'DATABASE_URL', 'ENCRYPTION_SECRET', 'GEMINI_API_KEY'],
      },
      {
        id: 'ig-3',
        title: 'Create a Meta App in Meta for Developers',
        detail:
          'Visit developers.facebook.com → My Apps → Create App → Business type. Add the "Instagram" and "Webhooks" products, then copy App ID and App Secret from App Settings → Basic.',
        envVars: ['META_APP_ID', 'META_APP_SECRET'],
      },
      {
        id: 'ig-4',
        title: 'Set Meta Environment Variables in Dokploy & Redeploy',
        detail:
          'Generate a random verify token in the Webhook Drawer, paste META_APP_ID, META_APP_SECRET, META_WEBHOOK_VERIFY_TOKEN, and your long-lived META_PAGE_ACCESS_TOKEN into Dokploy Environment Variables, and redeploy.',
        envVars: ['META_WEBHOOK_VERIFY_TOKEN', 'META_PAGE_ACCESS_TOKEN'],
      },
      {
        id: 'ig-5',
        title: 'Register Webhook Callback URL & Subscribe to Instagram Fields',
        detail:
          'In Meta for Developers → Webhooks → Select "Instagram", enter Callback URL https://hub.yourdomain.com/api/webhooks/meta and your Verify Token, click Verify and Save, then subscribe to "comments" and "messages".',
      },
      {
        id: 'ig-6',
        title: 'Test with a Real Comment & Switch App to Live Mode',
        detail:
          'First test using an Admin/Tester Instagram account while in Development Mode (comment "GUIDE" on a post and watch it appear in Platform Leads). Once confirmed, complete App Review for instagram_manage_comments & instagram_manage_messages and toggle the app to Live Mode.',
      },
    ],
    requiredEnvSnippet: `APP_URL="https://hub.yourdomain.com"
GEMINI_API_KEY="your_gemini_key"
ENCRYPTION_SECRET="generate_with_openssl_rand_hex_32"
META_APP_ID="your_meta_app_id"
META_APP_SECRET="your_meta_app_secret"
META_WEBHOOK_VERIFY_TOKEN="paste_generated_verify_token"
META_PAGE_ACCESS_TOKEN="your_long_lived_page_or_ig_token"`,
    verificationSteps: [
      'Click "Run GET Challenge Check" in the Meta Webhook Drawer and confirm HTTP 200 OK.',
      'Click "Send Signed Webhook Test" with Tamper unchecked (expect 200 Verified) and checked (expect 401 Rejected).',
      'Leave a test comment containing "GUIDE" on a connected Instagram post and verify it arrives in Platform Leads.',
    ],
  },
  'facebook-pages': {
    slug: 'facebook-pages',
    launchStatus: 'Connect Today (Meta)',
    overview:
      'Use the Facebook Pages API tab to capture real-time Page post & Ad comments (`feed`) and Facebook Messenger inbox inquiries (`messages`), trigger compliant Public + Private Replies, and manage 24-hour Messenger follow-ups.',
    howToUseSteps: [
      {
        title: '1. Share the Same Meta Webhook Endpoint',
        detail:
          'Facebook Pages uses the exact same /api/webhooks/meta endpoint and HMAC SHA-256 signature verification as Instagram. Open the Webhook & Token Drawer to validate your Page Access Token.',
        actionHint: 'One Dokploy deployment handles both Instagram and Facebook Pages.',
      },
      {
        title: '2. Inspect Page Feed & Messenger Schema',
        detail:
          'Verify comment_id, post_id, message, from.name, and Messenger PSID (sender.id) are enabled in the Data Schema sub-tab.',
      },
      {
        title: '3. Enable Comment Auto-Reply & DM Triage Rules',
        detail:
          'Activate a keyword rule (e.g., PRICE, INFO, AGENCY) in Automation Rules. SignalPipe automatically enforces Meta’s 1-time 7-day Private Reply cap per comment.',
      },
      {
        title: '4. Respond Live Inside the 24-Hour Window',
        detail:
          'Monitor the live countdown timer on every Facebook Messenger DM in Platform Leads so urgent prospects get a response before the 24-hour window closes.',
      },
    ],
    teamUseCases: [
      {
        title: 'Facebook Ad Comment Lead Capture',
        scenario:
          'Prospects comment "How much?" or "PRICE" underneath your paid Facebook feed ads.',
        outcome:
          'Immediately posts a friendly public reply and sends a Private Messenger DM with pricing details before competitors hijack the thread.',
      },
      {
        title: 'Click-to-Messenger Qualification',
        scenario:
          'Leads message your Facebook Page asking about multi-seat or agency deployments.',
        outcome:
          'Gemini AI classifies the inquiry as Pricing Inquiry or Hot Lead and drafts a tailored reply.',
      },
    ],
    goLiveChecklist: [
      {
        id: 'fb-1',
        title: 'Confirm Admin access to your Facebook Page in Meta Business Portfolio',
        detail:
          'Ensure your Meta Developer account has full control over the target Facebook Page you want to connect.',
      },
      {
        id: 'fb-2',
        title: 'Add Messenger & Webhooks products to your Meta App',
        detail:
          'In the same Meta App you created for Instagram, add Messenger and confirm permissions: pages_manage_engagement, pages_read_engagement, pages_messaging, and pages_show_list.',
      },
      {
        id: 'fb-3',
        title: 'Generate a Never-Expiring System User / Long-Lived Page Access Token',
        detail:
          'In Meta Business Settings → System Users, assign your Page and generate a long-lived Page Access Token. Paste it into Dokploy as META_PAGE_ACCESS_TOKEN and validate it inside the Webhook Drawer.',
        envVars: ['META_PAGE_ACCESS_TOKEN'],
      },
      {
        id: 'fb-4',
        title: 'Subscribe Your Page to Webhook Fields ("feed" & "messages")',
        detail:
          'In Meta for Developers → Webhooks → Select "Page", verify https://hub.yourdomain.com/api/webhooks/meta using your Verify Token, subscribe to "feed" and "messages", and attach your Page via Graph API /{page-id}/subscribed_apps.',
      },
      {
        id: 'fb-5',
        title: 'Verify Live Comment & Messenger Delivery',
        detail:
          'Comment "PRICE" on a Page post from an admin/test account and send a Page Messenger DM to confirm both events appear in the Facebook Pages tab.',
      },
    ],
    requiredEnvSnippet: `APP_URL="https://hub.yourdomain.com"
META_APP_ID="your_meta_app_id"
META_APP_SECRET="your_meta_app_secret"
META_WEBHOOK_VERIFY_TOKEN="paste_generated_verify_token"
META_PAGE_ACCESS_TOKEN="your_long_lived_page_token"`,
    verificationSteps: [
      'Validate your Page Access Token inside the Meta Webhook Drawer (confirms Page Name & ID).',
      'Click "Simulate Signed Comment Webhook" or "Simulate Signed DM Webhook" to test rule matching.',
      'Post a real comment on your Facebook Page and verify the captured entry and audit log.',
    ],
  },
  'n8n-whatsapp': {
    slug: 'n8n-whatsapp',
    launchStatus: 'Optional Later',
    overview:
      'Use the n8n & WhatsApp Pipeline Bridge to automatically push only qualified leads (e.g., AI Intent Score >= 75) from Instagram, Facebook, Reddit, or Hacker News into your n8n workflow and WhatsApp Business Cloud coordinator.',
    howToUseSteps: [
      {
        title: '1. Create an HTTPS Webhook Trigger in n8n',
        detail:
          'In your self-hosted n8n instance, add a Webhook node (Method: POST) and copy its Production HTTPS URL.',
      },
      {
        title: '2. Set N8N_LEAD_WEBHOOK_URL in Dokploy',
        detail:
          'Add the n8n Production URL (and optional N8N_WEBHOOK_SHARED_SECRET for HMAC verification) into Dokploy environment variables.',
      },
      {
        title: '3. Tune Your Minimum Intent Score Threshold',
        detail:
          'In any Automation Rule, toggle "Forward qualified leads to n8n / WhatsApp" and drag the slider (e.g., 75–85/100) so low-intent noise never alerts your sales coordinators.',
      },
      {
        title: '4. Trigger Manual Escalations Anytime',
        detail:
          'From any lead in the Live Action Desk, click "Send to n8n / WhatsApp Intake" to dispatch a clean JSON lead envelope immediately.',
      },
    ],
    teamUseCases: [
      {
        title: 'Instant WhatsApp Alert for Hot Meta Leads',
        scenario:
          'Someone comments PRICE on your Instagram Reel or asks for a quote in Facebook Messenger.',
        outcome:
          'n8n receives the signed lead envelope and sends an approved WhatsApp Business Cloud notification with the lead summary and direct permalink.',
      },
      {
        title: 'CRM Sync (HubSpot, Pipedrive, Airtable)',
        scenario:
          'You want every qualified social lead logged in your CRM automatically.',
        outcome:
          'n8n maps lead.authorUsername, lead.intentScore, and lead.aiSummary directly into CRM deals.',
      },
    ],
    goLiveChecklist: [
      {
        id: 'n8n-1',
        title: 'Deploy n8n behind HTTPS on your Dokploy VPS',
        detail: 'SignalPipe enforces HTTPS and blocks private/loopback IP addresses for security.',
      },
      {
        id: 'n8n-2',
        title: 'Configure N8N_LEAD_WEBHOOK_URL in Dokploy',
        detail: 'Paste your n8n production webhook URL and redeploy SignalPipe.',
        envVars: ['N8N_LEAD_WEBHOOK_URL', 'N8N_WEBHOOK_SHARED_SECRET'],
      },
      {
        id: 'n8n-3',
        title: 'Connect WhatsApp Business Cloud API node inside n8n',
        detail: 'Use Meta-approved templates when initiating coordinator or customer alerts outside a 24-hour WhatsApp session.',
      },
    ],
    requiredEnvSnippet: `N8N_LEAD_WEBHOOK_URL="https://n8n.yourdomain.com/webhook/signalpipe-leads"
N8N_WEBHOOK_SHARED_SECRET="optional_hmac_secret"`,
    verificationSteps: [
      'Open any lead in Platform Leads and click "Send to n8n / WhatsApp Intake".',
      'Check the Engagement Audit Log for N8N_WEBHOOK_DISPATCHED and confirm the execution inside n8n.',
    ],
  },
  reddit: {
    slug: 'reddit',
    launchStatus: 'Optional Later',
    overview:
      'Use the Reddit tab to monitor target subreddits (like r/SaaS, r/marketing, r/n8n) for buying intent, competitor switching requests, and unanswered questions—using official OAuth2 or public JSON with automatic rate-limit backoff.',
    howToUseSteps: [
      {
        title: '1. Enter Target Subreddit & Buying-Intent Query',
        detail:
          'In the Setup & Compliance sub-tab, type a subreddit (e.g., SaaS) and search query (e.g., "alternative OR recommendations OR webhook") and click Poll Live.',
      },
      {
        title: '2. Score & Draft Non-Promotional Peer Replies',
        detail:
          'Switch to Platform Leads, run Gemini Brief to score buying intent, and pick between Helpful Peer Answer, Soft Resource Mention, or Clarifying Question.',
      },
      {
        title: '3. Copy Reply & Respond Manually in Thread',
        detail:
          'Copy your drafted answer and open the public Reddit permalink to reply authentically without violating community self-promotion rules.',
      },
    ],
    teamUseCases: [
      {
        title: 'Competitor Alternative Discovery',
        scenario: 'Founders ask "Best alternative to [Competitor]?" in r/SaaS.',
        outcome: 'Spot threads within minutes and offer a genuinely helpful breakdown.',
      },
      {
        title: 'Voice-of-Customer Ad Copy Research',
        scenario: 'Users vent about pricing or broken integrations in niche subreddits.',
        outcome: 'Cluster phrases on the Analytics page and generate matching Google Search Ads.',
      },
    ],
    goLiveChecklist: [
      {
        id: 'rd-1',
        title: 'Test public JSON polling immediately (zero setup)',
        detail: 'Click "Poll r/SaaS Live" to verify live ingestion right away.',
      },
      {
        id: 'rd-2',
        title: 'Upgrade to Reddit OAuth2 for 100 QPM production limits',
        detail:
          'Create a script/web app at reddit.com/prefs/apps and set REDDIT_CLIENT_ID, REDDIT_CLIENT_SECRET, and REDDIT_USER_AGENT in Dokploy.',
        envVars: ['REDDIT_CLIENT_ID', 'REDDIT_CLIENT_SECRET', 'REDDIT_USER_AGENT'],
      },
    ],
    requiredEnvSnippet: `REDDIT_CLIENT_ID="your_reddit_app_id"
REDDIT_CLIENT_SECRET="your_reddit_app_secret"
REDDIT_USER_AGENT="SignalPipe/1.0 (by /u/your_username)"`,
    verificationSteps: [
      'Click "Poll r/SaaS Live" and verify threads populate in Platform Leads.',
      'Check the Quota bar to confirm X-Ratelimit-Remaining tracking.',
    ],
  },
  'hacker-news': {
    slug: 'hacker-news',
    launchStatus: 'Works Out-of-the-Box',
    overview:
      'Use the Hacker News tab immediately with zero API keys. It connects live to the official Algolia Hacker News API to surface Ask HN and Show HN threads where developers and founders ask for tools and architectures.',
    howToUseSteps: [
      {
        title: '1. Customize Your Search Query & Poll Live',
        detail:
          'Enter technical keywords (e.g., "webhook OR self-hosted OR postgres OR n8n") in Setup & Compliance and click Fetch Live Stories.',
      },
      {
        title: '2. Qualify Technical Threads with Gemini',
        detail:
          'Open any captured Ask HN thread in Platform Leads and click Gemini Brief to extract technical pain points and draft peer-level engineering replies.',
      },
      {
        title: '3. Convert Recurring Questions into SEO Outlines',
        detail:
          'Visit Analytics & Ad Copy to cluster repeated HN developer pain points into technical blog outlines.',
      },
    ],
    teamUseCases: [
      {
        title: 'Developer Tool Discovery on Ask HN',
        scenario: 'Engineering leads ask what stack to use for webhooks, analytics, or automation.',
        outcome: 'Provide a concise technical peer comment and build organic credibility.',
      },
    ],
    goLiveChecklist: [
      {
        id: 'hn-1',
        title: 'Zero credentials required — live right now',
        detail: 'Uses https://hn.algolia.com/api/v1/search_by_date directly out of the box.',
      },
    ],
    requiredEnvSnippet: `# No API key required for Hacker News Algolia Open API`,
    verificationSteps: [
      'Click "Fetch Live Stories" and confirm fresh Hacker News items appear in Platform Leads.',
    ],
  },
  'lemmy-discourse': {
    slug: 'lemmy-discourse',
    launchStatus: 'Optional Later',
    overview:
      'Use the Lemmy & Discourse tab to track niche product support forums, open-source Discourse boards, and federated Lemmy communities via public JSON endpoints.',
    howToUseSteps: [
      {
        title: '1. Pick Target Discourse & Lemmy Communities',
        detail: 'Add target community slugs or Discourse categories inside Automation Rules.',
      },
      {
        title: '2. Configure Capture Fields',
        detail: 'Toggle topic.id, title, blurb, and category_slug in the Data Schema sub-tab.',
      },
      {
        title: '3. Turn Unsolved Threads into Docs & Outreach',
        detail: 'Review captured support pain points to publish guides or help users directly.',
      },
    ],
    teamUseCases: [
      {
        title: 'Ecosystem Integration Support',
        scenario: 'Users on the n8n or Dokploy Discourse forums ask how to verify Meta webhooks.',
        outcome: 'Spot integration friction early and share working configuration snippets.',
      },
    ],
    goLiveChecklist: [
      {
        id: 'ld-1',
        title: 'List public Discourse /search.json or Lemmy instance endpoints in your polling rules',
        detail: 'No private scraping — strictly read public categories honoring Retry-After headers.',
      },
    ],
    requiredEnvSnippet: `# Public Discourse & Lemmy JSON endpoints require no secret keys`,
    verificationSteps: [
      'Inspect the sample Discourse topic payload in Data Schema and activate an SEO/Competitor rule.',
    ],
  },
  'stack-exchange': {
    slug: 'stack-exchange',
    launchStatus: 'Optional Later',
    overview:
      'Use the Stack Exchange tab to monitor tagged technical questions (e.g., instagram-graph-api, webhooks, prisma) for unanswered developer issues and high-intent documentation gaps.',
    howToUseSteps: [
      {
        title: '1. Select Target Technical Tags',
        detail: 'Set tags like instagram-graph-api, facebook-webhooks, or n8n in Automation Rules.',
      },
      {
        title: '2. Cluster Unanswered Questions',
        detail: 'Use Analytics & Ad Copy to convert recurring Stack Overflow questions into SEO landing pages.',
      },
    ],
    teamUseCases: [
      {
        title: 'Technical SEO Content Gap Finder',
        scenario: 'Developers repeatedly hit Meta Private Replies error #100 after 7 days.',
        outcome: 'Publish a definitive troubleshooting guide that ranks for exact error queries.',
      },
    ],
    goLiveChecklist: [
      {
        id: 'se-1',
        title: 'Optional: Register a Stack Apps key for 10,000 req/day quota',
        detail: 'Unauthenticated REST v2.3 allows 300 req/day; a free Stack Apps key expands quota to 10,000 req/day.',
      },
    ],
    requiredEnvSnippet: `# Optional: STACK_EXCHANGE_KEY="your_stack_apps_key"`,
    verificationSteps: [
      'Review the v2.3 /questions schema mapping and activate the SEO & Content Gap Finder playbook.',
    ],
  },
  'x-bluesky': {
    slug: 'x-bluesky',
    launchStatus: 'Optional Later',
    overview:
      'Use the X (Twitter) & Bluesky tab to monitor real-time public recommendation requests and competitor mentions via Bluesky’s open AT Protocol and X API v2 Recent Search.',
    howToUseSteps: [
      {
        title: '1. Set High-Intent Phrase Rules',
        detail: 'Configure phrases like "anyone know a tool" or "switching from" in Automation Rules.',
      },
      {
        title: '2. Review & Engage Manually',
        detail: 'Never automate cold replies—use Gemini to draft helpful, concise answers and open the thread manually.',
      },
    ],
    teamUseCases: [
      {
        title: 'Real-Time Product Recommendation Capture',
        scenario: 'Marketers post on Bluesky/X asking for self-hosted social listening tools.',
        outcome: 'Jump into the conversation early with a helpful, transparent response.',
      },
    ],
    goLiveChecklist: [
      {
        id: 'xb-1',
        title: 'Start with Bluesky open AT Protocol search; add X Bearer token only when needed',
        detail: 'Enforce strict rate-limit caps on X API v2 pay-per-use Recent Search.',
      },
    ],
    requiredEnvSnippet: `# Optional for X Recent Search:
# X_BEARER_TOKEN="your_x_v2_bearer_token"`,
    verificationSteps: [
      'Confirm post fields in Data Schema and activate the Outbound High-Intent Buyer playbook.',
    ],
  },
  'meta-ads-lms': {
    slug: 'meta-ads-lms',
    launchStatus: 'Optional Later',
    overview:
      'Use the Meta Ad Library & Open LMS Catalogs tab to benchmark active competitor ad creatives and public course syllabi so your offers and ad hooks stand out.',
    howToUseSteps: [
      {
        title: '1. Track Competitor Page Names & Keywords',
        detail: 'Add competitor brands in Automation Rules using the Competitor Weakness & Ad Library playbook.',
      },
      {
        title: '2. Synthesize Better Hooks in Analytics',
        detail: 'Pair competitor ad angles with real forum complaints to generate sharper Meta Ads hooks with Gemini.',
      },
    ],
    teamUseCases: [
      {
        title: 'Competitor Ad Messaging Audit',
        scenario: 'Competitors emphasize per-contact seat pricing in active Meta Ads.',
        outcome: 'Generate counter-positioning Meta Ads highlighting self-hosted Dokploy VPS ownership.',
      },
    ],
    goLiveChecklist: [
      {
        id: 'ml-1',
        title: 'Verify Meta Ad Library API access in Meta for Developers',
        detail: 'Confirm identity verification at facebook.com/ID to query the public ads_archive endpoint.',
      },
    ],
    requiredEnvSnippet: `# Uses META_PAGE_ACCESS_TOKEN or dedicated Meta Ad Library token`,
    verificationSteps: [
      'Review ad_creative_bodies[] and ad_snapshot_url fields in Data Schema.',
    ],
  },
};

export function getPlatformGuide(slug: string): PlatformGuide | undefined {
  return PLATFORM_GUIDES[slug];
}
