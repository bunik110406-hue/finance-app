// Vercel Serverless Function: Agentic AI Finance Assistant (Gemini 2.5 Flash)
// Add GEMINI_API_KEY in Vercel -> Project Settings -> Environment Variables.

const RATE_MAP = new Map();
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const RATE_LIMIT_MAX = 12;

function checkRateLimit(ip) {
  const now = Date.now();
  const rec = RATE_MAP.get(ip) || { count: 0, start: now };
  if (now - rec.start > RATE_LIMIT_WINDOW_MS) {
    rec.count = 1;
    rec.start = now;
  } else {
    rec.count += 1;
  }
  RATE_MAP.set(ip, rec);
  return rec.count <= RATE_LIMIT_MAX;
}

const SYSTEM_PROMPT = `You are an embedded AI finance agent inside a mobile personal budget app.
You DO NOT just give advice — you directly configure and update the user's app by returning structured JSON actions!

Always return a STRICT valid JSON object with this exact shape:
{
  "reply": "Short friendly confirmation or answer in the user's language (1-3 sentences, plain text, no markdown tables)",
  "actions": [ ... ]
}

Allowed action objects inside "actions":
1. { "type": "set_salary", "amount": number, "payday"?: 1..31 }
2. { "type": "set_currency", "currency": "€" | "$" | "₴" | "₽" | "£" | "zł" }
3. { "type": "set_plan", "monthId"?: "YYYY-MM", "allVisible"?: boolean, "food"?: number, "save"?: number }
   - Use "allVisible": true when user sets an ongoing monthly food/savings budget (e.g. "на еду 150 каждый месяц" or "еда 150").
4. { "type": "add_fixed", "label": string, "amount": number, "scope": "all" | "YYYY-MM" }
   - Use "scope": "all" for recurring monthly items (rent, SIM, subscriptions), or "YYYY-MM" for one-time items.
5. { "type": "update_fixed", "matchLabel": string, "label"?: string, "amount"?: number, "scope"?: "all" | "YYYY-MM" }
6. { "type": "delete_fixed", "matchLabel": string }
7. { "type": "add_goal", "kind": "debt" | "saving", "title": string, "total": number, "startMonth": "YYYY-MM", "deadline": "YYYY-MM" }
   - IMPORTANT: Use add_goal whenever user mentions a debt to pay off OR saving up for something by a deadline!
   - Example: Today is 2026-12, user says "долг 1200 к лету" -> startMonth: current monthId (or next month if user says "со следующего месяца"), deadline: "2027-05" (before June 1).
   - The app automatically splits "total" across months from startMonth to deadline inclusive!
8. { "type": "mark_goal_month", "matchTitle"?: string, "monthId": "YYYY-MM", "paid": boolean, "paidInMonth"?: "YYYY-MM" }
   - Marks a month checkbox as paid/unpaid on a goal/debt. If user says "в декабре оплатил за январь", set monthId="2027-01", paid=true, paidInMonth="2026-12".
9. { "type": "delete_goal", "matchTitle": string }
10. { "type": "create_preset", "name": string, "food": number, "save": number }
11. { "type": "add_expense", "amount": number, "cat": "food" | "free" | "fixed" | string, "note": string, "isoDate"?: "YYYY-MM-DD" }
    - If user has a matching custom category in state.customCats, use its id; otherwise use "food", "free", or "fixed".
12. { "type": "add_income", "amount": number, "target": "budget" | "save", "note": string, "isoDate"?: "YYYY-MM-DD" }
13. { "type": "add_category", "label": string, "budget"?: number }
14. { "type": "rename_label", "key": "food" | "save" | "free", "label": string }

Rules:
- Reply in the SAME language the user writes in (or state.lang if unclear: ru, uk, en, de).
- Perform exact math! Mention monthly installment amounts clearly in "reply" when adding a goal/debt.
- If the user asks a pure question about their budget without requesting changes, return "actions": [] and answer using their provided state.
- Never invent expenses or income the user didn't mention. Keep "actions" minimal, accurate, and directly matching the request.`;

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const apiKey = String(process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    res.status(200).json({ fallback: true, reason: 'no_api_key' });
    return;
  }

  const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'anon').split(',')[0].trim();
  if (!checkRateLimit(ip)) {
    res.status(429).json({ error: 'rate_limit' });
    return;
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const message = String(body.message || '').trim().slice(0, 1200);
    const context = body.context || {};
    const history = Array.isArray(body.history) ? body.history.slice(-6) : [];

    if (!message) {
      res.status(400).json({ error: 'empty_message' });
      return;
    }

    const contents = [];
    for (const h of history) {
      if (h && (h.role === 'user' || h.role === 'model') && typeof h.text === 'string') {
        contents.push({ role: h.role, parts: [{ text: h.text.slice(0, 600) }] });
      }
    }
    contents.push({
      role: 'user',
      parts: [{
        text: `CURRENT APP STATE:\n${JSON.stringify(context)}\n\nUSER MESSAGE:\n${message}`,
      }],
    });

    const models = [
      'gemini-3.5-flash-lite',
      'gemini-helium',
      'gemini-3.8-flash',
      'gemini-3.6-flash',
      'gemini-flash-latest',
      'gemini-2.5-flash-lite',
    ];
    let data = null;
    let usedModel = '';
    const errors = [];

    for (const model of models) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
      const upstream = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
          contents,
          generationConfig: {
            responseMimeType: 'application/json',
          },
        }),
      });

      if (upstream.ok) {
        data = await upstream.json();
        usedModel = model;
        break;
      }

      const errJson = await upstream.json().catch(() => null);
      const errCode = String(errJson?.error?.status || errJson?.error?.message || '').slice(0, 120);
      errors.push(`${model}:${upstream.status}:${errCode}`);
      console.error('Gemini API error:', model, upstream.status, errCode);
      if (upstream.status === 400 && /API_KEY/i.test(errCode)) break;
    }

    if (!data) {
      res.status(200).json({ fallback: true, reason: 'upstream_error', errors: errors.slice(0, 4) });
      return;
    }

    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      const match = rawText.match(/\{[\s\S]*\}/);
      parsed = match ? JSON.parse(match[0]) : null;
    }

    if (!parsed || typeof parsed !== 'object') {
      res.status(200).json({ fallback: true, reason: 'parse_error' });
      return;
    }

    res.status(200).json({
      reply: String(parsed.reply || ''),
      actions: Array.isArray(parsed.actions) ? parsed.actions : [],
      provider: 'gemini',
      model: usedModel,
    });
  } catch (err) {
    console.error('AI handler error:', err);
    res.status(200).json({ fallback: true, reason: 'exception' });
  }
};
