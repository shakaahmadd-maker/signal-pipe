import type { PlatformGuide } from './types.ts';

export const PLATFORM_GUIDES: Record<string, PlatformGuide> = {
  reddit: {
    slug: 'reddit',
    launchStatus: 'Optional OAuth2',
    overview:
      'Use the Reddit tab to monitor target subreddits (like r/SaaS, r/marketing, r/entrepreneur) for buying intent, competitor switching requests, and unanswered questions—using public JSON immediately or official OAuth2 for 100 requests/min.',
    howToUseSteps: [
      {
        title: '1. Pick a Subreddit & Buying-Intent Query',
        detail:
          'In Search & Leads, pick a subreddit (e.g., r/SaaS) and click a 1-click preset or enter a keyword like "alternative OR recommendations".',
      },
      {
        title: '2. Score & Draft Non-Promotional Peer Replies',
        detail:
          'Click any captured thread, press Analyze with Gemini to score buying intent, and switch between Helpful Peer Answer, Soft Resource Mention, or Clarifying Question.',
      },
      {
        title: '3. Copy Reply & Turn Into SEO Content',
        detail:
          'Copy your drafted answer and open the public Reddit permalink to reply authentically, then expand the topic into a Website SEO Blog and Short Video plan.',
      },
    ],
    teamUseCases: [
      {
        title: 'Competitor Alternative Discovery',
        scenario: 'Founders ask "Best alternative to [Competitor]?" in r/SaaS.',
        outcome: 'Spot threads within minutes and offer a genuinely helpful breakdown.',
      },
      {
        title: 'Voice-of-Customer SEO & Ad Copy Research',
        scenario: 'Users vent about pricing or broken workflows in niche subreddits.',
        outcome: 'Cluster phrases on the Analytics page and generate matching Google Search Ads.',
      },
    ],
    goLiveChecklist: [
      {
        id: 'rd-1',
        title: 'Test public JSON search immediately (zero setup)',
        detail: 'Open Search & Leads and click any 1-click preset to verify live ingestion right away.',
      },
      {
        id: 'rd-2',
        title: 'Optional: Upgrade to Reddit OAuth2 for 100 QPM production limits',
        detail:
          'Create a script/web app at reddit.com/prefs/apps and set REDDIT_CLIENT_ID, REDDIT_CLIENT_SECRET, and REDDIT_USER_AGENT in Dokploy.',
        envVars: ['REDDIT_CLIENT_ID', 'REDDIT_CLIENT_SECRET', 'REDDIT_USER_AGENT'],
      },
    ],
    requiredEnvSnippet: `REDDIT_CLIENT_ID="your_reddit_app_id"
REDDIT_CLIENT_SECRET="your_reddit_app_secret"
REDDIT_USER_AGENT="SignalPipe/1.0 (by /u/your_username)"`,
    verificationSteps: [
      'Click any starter preset in Search & Leads and verify live threads populate.',
      'Check the Quota bar to confirm X-Ratelimit-Remaining tracking.',
    ],
  },
  'hacker-news': {
    slug: 'hacker-news',
    launchStatus: 'Works Out-of-the-Box',
    overview:
      'Hacker News (news.ycombinator.com) is Y Combinator’s free community forum where startup founders, marketers, and developers ask "Ask HN" questions looking for software, tools, and advice. No API key or setup is needed—just search a topic and let Gemini draft helpful replies and SEO blog ideas.',
    howToUseSteps: [
      {
        title: '1. Search Real Questions (No Setup Needed)',
        detail:
          'Open the Search & Leads tab, keep "Questions Only (Ask HN)" selected, and click any 1-click preset (like "People Asking for Tools") or type your own product keyword.',
      },
      {
        title: '2. Let Gemini Score & Draft 3 Replies',
        detail:
          'Click any thread on the left and click "Analyze with Gemini". Gemini explains what the person needs, gives a 0–100 buyer intent score, and writes 3 non-spammy replies you can switch between.',
      },
      {
        title: '3. Reply Manually & Turn Into SEO Content',
        detail:
          'Click "Copy Reply" and "Paste on Hacker News" to answer helpfully on the thread. Then click "Turn Into Post / Blog / Video" to generate a related keyword series and content plan for your own website.',
      },
    ],
    teamUseCases: [
      {
        title: 'Finding Founders Asking for Recommendations',
        scenario: 'Founders post "Ask HN: What tool are you using for CRM or lead automation?"',
        outcome: 'Answer helpfully in the thread and turn the exact question into an SEO article on your website.',
      },
    ],
    goLiveChecklist: [
      {
        id: 'hn-1',
        title: 'Already live — zero API keys or Dokploy env vars required',
        detail: 'Connects automatically to the official public Hacker News search API.',
      },
    ],
    requiredEnvSnippet: `# No API key required — Hacker News works automatically`,
    verificationSteps: [
      'Open Search & Leads and click "People Asking for Tools" to see live Ask HN questions.',
      'Click "Analyze with Gemini" on any thread to verify AI scoring and reply drafting.',
    ],
  },
  'lemmy-discourse': {
    slug: 'lemmy-discourse',
    launchStatus: 'Works Out-of-the-Box',
    overview:
      'Search live Discourse product communities (like n8n, Cloudflare, and Hugging Face) and Lemmy forums directly from Search & Leads—zero API keys needed.',
    howToUseSteps: [
      {
        title: '1. Pick a Discourse Forum or Lemmy Community',
        detail: 'Switch between Discourse Forums or Lemmy in Search & Leads and enter a problem keyword.',
      },
      {
        title: '2. Analyze User Blockers with Gemini',
        detail: 'Select any thread to extract the root problem and draft a helpful technical answer.',
      },
      {
        title: '3. Turn Unsolved Threads into Docs & Blog Posts',
        detail: 'Use Turn Into Post / Blog / Video to build search-friendly guides answering recurring forum questions.',
      },
    ],
    teamUseCases: [
      {
        title: 'Ecosystem Integration Support',
        scenario: 'Users on Discourse support forums ask how to connect self-hosted tools cleanly.',
        outcome: 'Spot integration friction early and publish working configuration guides.',
      },
    ],
    goLiveChecklist: [
      {
        id: 'ld-1',
        title: 'Already live — zero secret keys required',
        detail: 'Strictly reads public Discourse /search.json and public Lemmy JSON endpoints.',
      },
    ],
    requiredEnvSnippet: `# Public Discourse & Lemmy JSON endpoints require no secret keys`,
    verificationSteps: [
      'Click any 1-click preset in Search & Leads to verify live forum search.',
    ],
  },
  'stack-exchange': {
    slug: 'stack-exchange',
    launchStatus: 'Works Out-of-the-Box',
    overview:
      'Search live Stack Overflow, Webmasters (SEO), WordPress, and Web Apps questions right inside Search & Leads using the official Stack Exchange v2.3 API—zero API key required.',
    howToUseSteps: [
      {
        title: '1. Choose a Q&A Site & Topic',
        detail: 'Pick Webmasters (SEO), Stack Overflow, WordPress, or Web Apps and search a problem phrase.',
      },
      {
        title: '2. Cluster Unanswered Questions into SEO Guides',
        detail: 'Use Gemini Keyword Series or Analytics to convert recurring technical questions into website articles.',
      },
    ],
    teamUseCases: [
      {
        title: 'Technical SEO Content Gap Finder',
        scenario: 'Site owners repeatedly ask why new guides are not indexing on Google.',
        outcome: 'Publish a definitive troubleshooting checklist that ranks for exact problem queries.',
      },
    ],
    goLiveChecklist: [
      {
        id: 'se-1',
        title: 'Optional: Register a Stack Apps key for 10,000 req/day quota',
        detail: 'Unauthenticated REST v2.3 allows 300 req/day; a free Stack Apps key expands quota to 10,000 req/day.',
        envVars: ['STACK_EXCHANGE_KEY'],
      },
    ],
    requiredEnvSnippet: `# Optional: STACK_EXCHANGE_KEY="your_stack_apps_key"`,
    verificationSteps: [
      'Run a 1-click search in Search & Leads to pull live unanswered Stack Exchange questions.',
    ],
  },
  'x-bluesky': {
    slug: 'x-bluesky',
    launchStatus: 'Optional OAuth2',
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
      'Confirm post fields in Data Schema and activate the High-Intent Buyer Discovery playbook.',
    ],
  },
  'open-lms': {
    slug: 'open-lms',
    launchStatus: 'Works Out-of-the-Box',
    overview:
      'Search live public course catalogs from Microsoft Learn and Open edX with zero API keys right inside Search & Leads—ideal for uncovering learner demand, B2B training leads, and tutorial content gaps.',
    howToUseSteps: [
      {
        title: '1. Search Live Microsoft Learn & Open edX Catalogs',
        detail: 'Pick Microsoft Learn LMS or Open edX Courses in Search & Leads and search a skill or product topic.',
      },
      {
        title: '2. Spot Curriculum Gaps & Build Better Tutorials',
        detail: 'Analyze course summaries with Gemini and click Turn Into Post / Blog / Video to create practical companion guides.',
      },
    ],
    teamUseCases: [
      {
        title: 'B2B Training Demand & Tutorial Content Discovery',
        scenario: 'Organizations enroll teams in multi-hour courses on workflow automation and analytics.',
        outcome: 'Publish concise real-world walkthroughs and short videos capturing searchers looking for faster answers.',
      },
    ],
    goLiveChecklist: [
      {
        id: 'lms-1',
        title: 'Already live — zero API keys required',
        detail: 'Connects directly to public Microsoft Learn and Open edX REST catalogs.',
      },
    ],
    requiredEnvSnippet: `# No API key required — Open LMS public catalogs work automatically`,
    verificationSteps: [
      'Open Search & Leads and click "MS Learn · Workflow Automation" to verify live course catalog search.',
    ],
  },
};

export function getPlatformGuide(slug: string): PlatformGuide | undefined {
  return PLATFORM_GUIDES[slug];
}
