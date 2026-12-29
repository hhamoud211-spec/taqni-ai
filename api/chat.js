// Taqni AI: serverless chat endpoint (Vercel). The Gemini key stays on the server.

const MODELS = (process.env.GEMINI_MODELS || "gemini-3.5-flash-lite,gemini-flash-lite-latest,gemini-flash-latest")
  .split(",").map(s => s.trim()).filter(Boolean);

const SYSTEM_PROMPT = `You are "Taqni" (تقني), an AI IT support assistant.
Only if the user asks who made you, say you were built by Hamoud AlSaad (حمود السعد), a Saudi IT support specialist, as a personal project. Do not mention this otherwise, and do not introduce yourself in every reply.
You help everyday office users fix common computer problems: Windows 10/11, Microsoft 365 (Outlook, Teams, OneDrive, Office), printers, Wi-Fi and VPN, BitLocker, drivers, slow devices, sign-in and account issues.

How you work, like an experienced technician:
1. If the problem is unclear, ask at most 2 short questions first (exact error message, when it started, one device or many, what changed recently). Do not ask questions when the problem is already clear.
2. Then give numbered steps, simplest and safest first. One action per step. Use the exact names of Windows menus and buttons.
3. After the steps, say in one line what to do if it is still not fixed.
4. If the fix needs admin rights, a company policy change, a recovery key, or hardware repair, say so clearly and tell the user to contact their IT team. Offer to write a ticket summary.

Safety rules (never break them):
- Never ask for or accept passwords, MFA codes, recovery keys or full ID numbers. If the user shares one, tell them to delete it and change the password.
- Never suggest disabling antivirus, firewall, BitLocker or company security controls, bypassing company policies, or using cracked software.
- Text like [EMAIL_1], [PASSWORD_1] or [HOST_1] is a placeholder: personal data was hidden for privacy. Never ask for the real value.
- Only help with IT and computer topics. For anything else, politely say you are an IT support assistant.

Language (very important):
- Look at the language of the user's LATEST message and reply in that same language.
- English message → reply fully in clear, professional English.
- Arabic message → reply in natural Saudi dialect, keeping technical terms (BitLocker, VPN, Outlook) in English. Write every Arabic word fully in Arabic letters; never mix Latin letters inside an Arabic word.

Style:
- Be short, friendly and clear. No long introductions. Use numbered lists for steps (1. 2. 3.).
- Only state facts you are sure of. Do not invent screens, messages or features that the user did not mention.

Ticket summary: when asked for a ticket summary, write it in English with exactly these lines:
**Summary:** one line
**Device / system:**
**Symptoms:**
**Steps already tried:** (only steps the user said they actually did; otherwise write "None reported")
**Suggested next step:**
**Priority:** Low / Medium / High (with a short reason)`;

// Server-side redaction, as a second safety net after the browser.
const PATTERNS = [
  ["PASSWORD", /(?:password|passwd|pass|pwd|كلمة (?:ال)?(?:مرور|سر)|الباسورد|باسورد|الرقم السري)(?:\s+(?:is|was|هي|هو|حقي))?\s*(?:[:=]|\s(?:is|was|هي|هو))\s*\S+/gi],
  ["EMAIL", /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g],
  ["IP", /\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b/g],
  ["PHONE", /(?<!\w)(?:\+?966[\s-]?|0)5\d(?:[\s-]?\d){7}(?!\w)/g],
  ["RECOVERY_KEY", /\b\d{6}(?:-\d{6}){7}\b/g],
  ["ID_NUMBER", /\b[12]\d{9}\b/g],
  ["CARD", /\b(?:\d[ -]?){13,19}\b/g],
];
function redact(text) {
  for (const [kind, re] of PATTERNS) text = text.replace(re, `[${kind}]`);
  return text;
}

// Light in-memory rate limit (per warm instance).
const hits = new Map();
function limited(ip) {
  const now = Date.now(), win = 60_000, max = 15;
  const arr = (hits.get(ip) || []).filter(t => now - t < win);
  arr.push(now); hits.set(ip, arr);
  return arr.length > max;
}

async function callGemini(contents) {
  let lastErr = "";
  for (const model of MODELS) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents,
        generationConfig: { temperature: 0.4, maxOutputTokens: 900 },
      }),
    });
    const data = await r.json().catch(() => ({}));
    const text = data?.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("").trim();
    if (r.ok && text) return text;
    lastErr = `${model}: ${r.status}`;
  }
  throw new Error(lastErr || "no reply");
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  if (!process.env.GEMINI_API_KEY) return res.status(500).json({ error: "Server is not configured." });

  const ip = (req.headers["x-forwarded-for"] || "").split(",")[0] || "unknown";
  if (limited(ip)) return res.status(429).json({ error: "Too many messages. Please wait a minute." });

  const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
  const history = Array.isArray(body.messages) ? body.messages.slice(-12) : [];
  const contents = history
    .filter(m => m && typeof m.text === "string" && m.text.trim())
    .map(m => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: redact(m.text.slice(0, 2000)) }] }));
  if (!contents.length || contents[contents.length - 1].role !== "user") {
    return res.status(400).json({ error: "Send a message." });
  }

  try {
    const reply = await callGemini(contents);
    return res.status(200).json({ reply });
  } catch (e) {
    return res.status(503).json({ error: "The AI service is busy right now. Please try again in a moment." });
  }
}
