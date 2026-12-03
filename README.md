# ULTRON – Personal AI Voice Assistant

Bolo → Ultron sunta hai → Gemini sochta hai → ElevenLabs ki awaaz mein jawab deta hai.

**Kya karta hai**
- 🎙️ Voice chat (Hinglish / Hindi / English) – mic pe tap karo, bolo
- ☀️ Morning briefing – aaj/kal ki meetings + YouTube update + market headlines
- 📅 Google Calendar – aapke events padhta hai, naye meeting ka "Add to Calendar" button banata hai
- ▶️ YouTube – subscribers, views, latest videos ke stats
- 🧠 Memory – "yaad rakhna ki…" bolo, wo yaad rakhta hai (aapke phone mein save)
- 🔒 Passcode lock – sirf aap use kar sakte ho
- 📱 Phone pe app jaisa (Add to Home Screen)

## Run locally (computer pe)
Node.js 20+ chahiye.
```
npm install
copy .env.example .env.local     (Mac/Linux: cp .env.example .env.local)
```
`.env.local` mein kam se kam `ULTRON_PASSCODE` aur `GEMINI_API_KEY` bharo, phir:
```
npm run dev
```
Browser mein http://localhost:3000 kholo → passcode daalo → ⚙︎ → **Setup check**.

## Deploy (Vercel – free)
1. Ye folder GitHub pe ek **private** repo mein upload karo
2. vercel.com/new → repo import → **Environment Variables** mein `.env.example` wali saari values daalo → Deploy
3. Env change kiya? Deployments → ⋯ → **Redeploy**

Pura step-by-step: **Ultron Setup Guide.pdf**

## Files
| File | Kaam |
|---|---|
| `components/Ultron.tsx` | Poori screen: orb, mic, chat, settings, memory |
| `app/api/chat` | Aapka message → Gemini → jawab (+ event, memory) |
| `app/api/briefing` | Morning briefing |
| `app/api/tts` | ElevenLabs voice |
| `app/api/health` | Setup check |
| `lib/brain.ts` | Ultron ki personality + rules (yahan prompt badlo) |
| `lib/calendar.ts`, `lib/youtube.ts`, `lib/market.ts` | Connections |

Keys sirf server pe rehti hain (Vercel env), phone/browser tak kabhi nahi jaati.
Market headlines sirf jaankari hain – investment advice nahi.
