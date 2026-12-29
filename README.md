# Taqni AI | تقني

An AI IT support assistant for everyday office users. Describe a computer problem in Arabic (Saudi dialect) or English, and Taqni asks the right questions, gives safe step-by-step fixes, and can write a ticket summary for your IT team.

**Try it:** https://taqni-ai.vercel.app

> Personal project by Hamoud AlSaad, built on Google Gemini.

## What makes it different from a plain chatbot

- **Diagnoses like a technician.** If the problem is unclear, it asks up to two short questions (error message, when it started, what changed) before giving steps.
- **Privacy first.** Passwords, emails, phone numbers, IP addresses, recovery keys, ID and card numbers and device names are hidden in the browser before the message is sent, and again on the server.
- **Safety rules.** It never asks for passwords or MFA codes, never suggests disabling security controls, and tells the user when to escalate to IT.
- **Ticket summary.** One click turns the conversation into a clean ticket (summary, symptoms, steps tried, next step, priority).
- **Arabic and English.** Replies in natural Saudi dialect when the user writes Arabic, keeping technical terms in English.

## How it works

```
Browser ──► hide private data ──► /api/chat (serverless) ──► hide again ──► Gemini
                                        │
                                        └── system prompt: diagnosis flow, safety rules, ticket format
```

- `index.html` – chat page (no framework)
- `api/chat.js` – Vercel serverless function; the Gemini API key stays on the server
- Light rate limit per visitor; falls back to another Gemini model if one is busy

## Run your own

1. Get a free Gemini API key from Google AI Studio.
2. Deploy this repo on Vercel and set the environment variable `GEMINI_API_KEY`.

## Note

Taqni gives general IT guidance. For company devices, follow your IT team's policies.
