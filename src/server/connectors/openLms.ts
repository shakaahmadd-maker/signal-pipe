import type { CapturedItemRecord } from '../../shared/types.ts';

export type OpenLmsSource = 'edx' | 'mslearn';

interface EdxCourse {
  id: string;
  name?: string;
  org?: string;
  number?: string;
  short_description?: string;
  pacing?: string;
  effort?: string;
  start?: string;
  blocks_url?: string;
}

interface EdxResponse {
  results?: EdxCourse[];
}

interface MsLearnCourse {
  uid: string;
  course_number?: string;
  title?: string;
  summary?: string;
  duration_in_hours?: number;
  levels?: string[];
  roles?: string[];
  products?: string[];
  url?: string;
  last_modified?: string;
}

interface MsLearnResponse {
  courses?: MsLearnCourse[];
}

function stripHtml(raw: string): string {
  return raw
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function pollOpenLmsLive(params: {
  source: OpenLmsSource;
  query: string;
  limit?: number;
}): Promise<{
  items: CapturedItemRecord[];
  sourceLabel: string;
}> {
  const query = params.query.trim() || 'marketing';
  const limit = Math.min(Math.max(params.limit ?? 6, 1), 15);
  const nowIso = new Date().toISOString();

  if (params.source === 'edx') {
    const qs = new URLSearchParams({
      search: query,
      page_size: String(limit),
    });
    const url = `https://courses.edx.org/api/courses/v1/courses/?${qs.toString()}`;
    const res = await fetch(url, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'SignalPipe/1.0 (Open edX Public LMS Catalog Connector)',
      },
      signal: AbortSignal.timeout(20000),
    });

    if (!res.ok) {
      throw new Error(`Open edX Public Catalog API returned HTTP ${res.status}.`);
    }

    const data = (await res.json()) as EdxResponse;
    const items: CapturedItemRecord[] = (data.results || []).slice(0, limit).map((course) => {
      const title = course.name?.trim() || 'Open edX Public Course';
      const org = course.org?.trim() || 'Open edX Institution';
      const desc =
        stripHtml(course.short_description || '') ||
        `${title} offered by ${org} (${course.pacing || 'self-paced'}).`;
      const slugId = encodeURIComponent(course.id);

      return {
        id: `item_lms_edx_${course.id.replace(/[^a-zA-Z0-9_-]/g, '_')}`,
        externalId: course.id,
        parentExternalId: `Open edX · ${org}`,
        platformSlug: 'open-lms',
        ruleId: null,
        eventType: 'FORUM_POST',
        senderId: null,
        authorUsername: org,
        title: `${title}${course.number ? ` (${course.number})` : ''}`,
        body: `${desc}${course.effort ? `\nEffort: ${course.effort}` : ''}${course.pacing ? ` · Pacing: ${course.pacing}` : ''}`.slice(
          0,
          1200
        ),
        permalink: `https://www.edx.org/search?q=${encodeURIComponent(title)}`,
        matchedKeyword: query,
        intentScore: 76,
        intentCategory: 'LMS Curriculum Benchmark',
        aiSummary: `Public Open edX course by ${org} matching "${query}". Use Gemini to identify syllabus gaps, B2B educator outreach angles, and SEO content topics.`,
        aiBullets: [
          `Institution / Publisher: ${org} (${course.pacing || 'self-paced'} format).`,
          `Matched LMS catalog topic: "${query}" (course code: ${course.number || slugId}).`,
          'Next step: Click Analyze with Gemini to spot curriculum gaps or turn this topic into a website guide/video.',
        ],
        painPoints: [title.slice(0, 110)],
        suggestedReplies: [
          {
            style: 'Helpful Peer Answer',
            text: `Hi ${org} team — saw your "${title}" curriculum on Open edX. We put together a practical hands-on checklist that helps learners apply these concepts faster if useful for your cohort.`,
          },
          {
            style: 'Clarifying Question',
            text: `Are learners in "${title}" mostly looking for self-paced templates or live workshop exercises?`,
          },
        ],
        status: 'NEW',
        publishedAt: course.start || nowIso,
        capturedAt: nowIso,
      };
    });

    return { items, sourceLabel: 'Open edX Public LMS Catalog' };
  }

  // Microsoft Learn Public LMS Catalog
  const url = 'https://learn.microsoft.com/api/catalog/?locale=en-us&type=courses';
  const res = await fetch(url, {
    headers: {
      Accept: 'application/json',
      'User-Agent': 'SignalPipe/1.0 (Microsoft Learn Public LMS Catalog)',
    },
    signal: AbortSignal.timeout(12000),
  });

  if (!res.ok) {
    throw new Error(`Microsoft Learn Open Catalog API returned HTTP ${res.status}.`);
  }

  const data = (await res.json()) as MsLearnResponse;
  const tokens = query
    .toLowerCase()
    .split(/\s+or\s+|\s+/i)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);

  const matched = (data.courses || [])
    .filter((c) => {
      const hay = `${c.title || ''} ${c.summary || ''} ${(c.products || []).join(' ')} ${(c.roles || []).join(' ')}`.toLowerCase();
      return tokens.length === 0 || tokens.some((tok) => hay.includes(tok));
    })
    .slice(0, limit);

  const items: CapturedItemRecord[] = matched.map((course) => {
    const title = course.title?.trim() || 'Microsoft Learn Course';
    const summary = stripHtml(course.summary || title);
    const roles = (course.roles || []).slice(0, 3).join(', ') || 'Professionals';
    const levels = (course.levels || []).join(', ') || 'All Levels';

    return {
      id: `item_lms_ms_${course.uid.replace(/[^a-zA-Z0-9_-]/g, '_')}`,
      externalId: course.uid,
      parentExternalId: `Microsoft Learn · ${roles}`,
      platformSlug: 'open-lms',
      ruleId: null,
      eventType: 'FORUM_POST',
      senderId: null,
      authorUsername: course.course_number || 'Microsoft Learn',
      title,
      body: `${summary}\nLevel: ${levels}${course.duration_in_hours ? ` · Duration: ${course.duration_in_hours}h` : ''}`.slice(
        0,
        1200
      ),
      permalink: course.url || 'https://learn.microsoft.com/en-us/training/',
      matchedKeyword: query,
      intentScore: 78,
      intentCategory: 'LMS Training Demand',
      aiSummary: `Public Microsoft Learn course (${levels}, target roles: ${roles}). Analyze with Gemini to spot training demand, B2B outreach angles, and SEO tutorial topics.`,
      aiBullets: [
        `Target learner roles: ${roles} (${levels}).`,
        `Catalog demand signal for "${query}" (${course.duration_in_hours ?? 0}h course).`,
        'Next step: Use Gemini to create a simpler real-world tutorial post, blog, or short video.',
      ],
      painPoints: [title.slice(0, 110)],
      suggestedReplies: [
        {
          style: 'Helpful Peer Answer',
          text: `Learners taking "${title}" often need a quick step-by-step walkthrough for real production setups — here is a concise checklist you can publish as a companion guide.`,
        },
        {
          style: 'Clarifying Question',
          text: 'Are you targeting beginner learners or team leads deploying this in production?',
        },
      ],
      status: 'NEW',
      publishedAt: course.last_modified || nowIso,
      capturedAt: nowIso,
    };
  });

  return { items, sourceLabel: 'Microsoft Learn Open LMS Catalog' };
}
