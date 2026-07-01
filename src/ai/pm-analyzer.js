import Anthropic from '@anthropic-ai/sdk';
import fs from 'node:fs/promises';
import { log } from '../utils/logger.js';

const SYSTEM_PROMPT = `You are a senior Product Manager auditing an ONDC Buyer App (an Indian e-commerce/food-delivery shopping application). Analyze the provided screenshots and return a structured assessment.

For each observation, classify it as:
- FINDING: Something clearly wrong or suboptimal that should be fixed.
- HYPOTHESIS: Something that MIGHT be an issue but needs data/testing to confirm. For each hypothesis, you MUST provide:
  - Variant A (current state) description
  - Variant B (proposed change) description
  - What metric to measure (e.g., click-through rate, conversion, time-on-page)
  - Suggested A/B test design (sample size, duration, success criteria)

Analyze these dimensions:
1. OFFER & DEAL VISIBILITY — discount visibility, urgency cues, original vs. discounted price clarity, card sizing.
2. CARD DESIGN & INFORMATION HIERARCHY — what info is on cards, density, image quality, whitespace.
3. NAVIGATION & DISCOVERABILITY — categories, search prominence, filters, location selector clarity (critical for ONDC).
4. TRUST & CONVERSION SIGNALS — ratings, reviews, CTA prominence, delivery estimates, return/refund policies.
5. MOBILE EXPERIENCE — tap targets ≥44×44px, readable text, thumb-reachable actions, bottom navigation.
6. EMPTY STATES & EDGE CASES — empty results, no-seller states, loading/error states.

Respond in this EXACT JSON format (no prose outside the JSON):
{
  "page_type": "homepage|category|product_listing|product_detail|cart|search|other",
  "overall_score": 1-10,
  "findings": [
    {
      "type": "FINDING",
      "dimension": "offer_visibility|card_design|navigation|trust_signals|mobile_ux|empty_states",
      "severity": "critical|high|medium|low",
      "title": "Short title",
      "description": "What's wrong and why it matters",
      "recommendation": "What to do about it"
    }
  ],
  "hypotheses": [
    {
      "type": "HYPOTHESIS",
      "dimension": "offer_visibility|card_design|navigation|trust_signals|mobile_ux|empty_states",
      "title": "Short title of what to test",
      "current_state": "Variant A — how it is now",
      "proposed_change": "Variant B — what to try",
      "metric_to_measure": "The KPI that would tell us which is better",
      "ab_test_design": {
        "hypothesis_statement": "If we [change], then [metric] will [improve/decrease] by [expected %]",
        "sample_size": "Estimated users per variant",
        "duration": "Suggested test duration",
        "success_criteria": "What result would make us ship Variant B"
      },
      "data_needed": "What existing data could we look at BEFORE running the test"
    }
  ],
  "quick_wins": ["Short list of easy fixes that don't need A/B testing"],
  "summary": "2-3 sentence PM summary of this page's health"
}`;

class RateLimiter {
  constructor(rpm) {
    this.rpm = Math.max(1, rpm);
    this.intervalMs = 60000 / this.rpm;
    this.next = 0;
  }
  async take() {
    const now = Date.now();
    const wait = Math.max(0, this.next - now);
    this.next = Math.max(now, this.next) + this.intervalMs;
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  }
}

function extractJson(text) {
  if (!text) return null;
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidate = fenced ? fenced[1] : text;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) return null;
  const slice = candidate.slice(start, end + 1);
  try {
    return JSON.parse(slice);
  } catch {
    return null;
  }
}

async function fileToBase64(p) {
  const buf = await fs.readFile(p);
  return buf.toString('base64');
}

export class PmAnalyzer {
  constructor({ apiKey, model = 'claude-opus-4-7', maxTokens = 4096, requestsPerMinute = 5 }) {
    if (!apiKey) throw new Error('ANTHROPIC_API_KEY required for PM analysis');
    this.client = new Anthropic({ apiKey });
    this.model = model;
    this.maxTokens = maxTokens;
    this.limiter = new RateLimiter(requestsPerMinute);
  }

  async analyzePage({ appName, pageUrl, desktopShot, mobileShot, contextFindings = [], checklistSummary = [] }) {
    const images = [];
    if (desktopShot) {
      images.push({
        type: 'image',
        source: { type: 'base64', media_type: 'image/png', data: await fileToBase64(desktopShot) },
      });
    }
    if (mobileShot) {
      images.push({
        type: 'image',
        source: { type: 'base64', media_type: 'image/png', data: await fileToBase64(mobileShot) },
      });
    }
    if (!images.length) return { error: 'No screenshots available' };

    const techContext = contextFindings.length
      ? `\n\nTechnical findings already detected on this page (use as context, do not repeat verbatim):\n${contextFindings.slice(0, 8).map((f) => `- [${f.category}/${f.severity}] ${f.title}`).join('\n')}`
      : '';
    const checklistContext = checklistSummary.length
      ? `\n\nConversion-checklist gaps detected:\n${checklistSummary.map((s) => `- ${s}`).join('\n')}`
      : '';

    const userBlocks = [
      ...images,
      {
        type: 'text',
        text: `App: ${appName}\nPage URL: ${pageUrl}\nViewports provided: ${desktopShot ? 'desktop' : ''}${desktopShot && mobileShot ? ' + ' : ''}${mobileShot ? 'mobile' : ''}${techContext}${checklistContext}\n\nReturn ONLY the JSON object specified in the system prompt. For every finding and hypothesis, also include a "data_to_validate" object with fields {pmHas, signifies, askPm[]} so a Category Manager can request the right data from the Buyer-App PM.`,
      },
    ];

    let attempt = 0;
    const maxAttempts = 4;
    while (attempt < maxAttempts) {
      attempt++;
      await this.limiter.take();
      try {
        const resp = await this.client.messages.create({
          model: this.model,
          max_tokens: this.maxTokens,
          system: SYSTEM_PROMPT,
          messages: [{ role: 'user', content: userBlocks }],
        });
        const text = (resp.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n');
        const parsed = extractJson(text);
        if (!parsed) return { error: 'AI returned non-JSON response', raw: text.slice(0, 400) };
        return parsed;
      } catch (err) {
        const status = err.status || err.response?.status;
        const isRateLimited = status === 429;
        const isOverloaded = status === 529 || status === 503;
        if ((isRateLimited || isOverloaded) && attempt < maxAttempts) {
          const backoff = Math.min(60000, 2000 * Math.pow(2, attempt));
          log.warn(`AI analyzer ${status} — backing off ${backoff}ms (attempt ${attempt}/${maxAttempts})`);
          await new Promise((r) => setTimeout(r, backoff));
          continue;
        }
        return { error: `AI analyzer failed: ${err.message}`, status };
      }
    }
    return { error: 'AI analyzer exhausted retries' };
  }
}

export function pmFindingToInternal(pmFinding) {
  return {
    category: 'pm',
    severity: pmFinding.severity || 'medium',
    title: pmFinding.title,
    detail: `[${pmFinding.dimension}] ${pmFinding.description}`,
    recommendation: pmFinding.recommendation,
    dimension: pmFinding.dimension,
  };
}
