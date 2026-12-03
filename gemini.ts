import { GoogleGenAI } from "@google/genai";
import { config } from "./config";

let client: GoogleGenAI | null = null;
const ai = () => (client ??= new GoogleGenAI({ apiKey: config.geminiKey }));

export type Turn = { role: "user" | "model"; text: string };

/** One Gemini call that must answer with JSON matching `schema`. */
export async function askJSON<T>(system: string, history: Turn[], message: string, schema: object): Promise<T> {
  const contents = [
    ...history.slice(-10).map((t) => ({ role: t.role, parts: [{ text: t.text }] })),
    { role: "user", parts: [{ text: message }] },
  ];
  const res = await ai().models.generateContent({
    model: config.geminiModel,
    contents,
    config: { systemInstruction: system, responseMimeType: "application/json", responseJsonSchema: schema, temperature: 0.7 },
  });
  const text = res.text || "";
  try {
    return JSON.parse(text) as T;
  } catch {
    const m = text.match(/\{[\s\S]*\}/);
    if (m) return JSON.parse(m[0]) as T;
    throw new Error("Gemini ka jawab samajh nahi aaya: " + text.slice(0, 200));
  }
}

/** Turns SDK errors into a short Hinglish message (quota, bad key, bad model). */
export function geminiError(e: unknown): string {
  const s = String((e as Error)?.message || e);
  if (/429|RESOURCE_EXHAUSTED|quota/i.test(s)) return "Gemini ki free limit abhi khatam ho gayi. Thodi der baad try karo (daily limit roz dopahar ~1:30 baje IST reset hoti hai).";
  if (/API key not valid|API_KEY_INVALID|401|403|PERMISSION_DENIED/i.test(s)) return "Gemini API key galat hai ya allowed nahi. AI Studio se nayi key banao aur GEMINI_API_KEY update karo.";
  if (/not found|404|is not supported/i.test(s)) return `Model "${config.geminiModel}" nahi mila. AI Studio mein current model ka naam dekh ke GEMINI_MODEL update karo.`;
  return "Gemini error: " + s.slice(0, 180);
}
