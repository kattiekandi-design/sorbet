// Sorbet: AI character companion chat server.
// Serves the web app from /public and proxies requests to Claude so the API key stays on the server.
import express from "express";
import Anthropic from "@anthropic-ai/sdk";
import path from "path";
import { fileURLToPath } from "url";

const here = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 3000;
const MODEL = process.env.CLAUDE_MODEL || "claude-opus-5-5";
const EFFORT = process.env.CLAUDE_EFFORT || "low"; // chat replies: fast and cheap; raise to "medium" for deeper replies
const APP_PASSWORD = process.env.APP_PASSWORD || ""; // set this on Render so strangers can't spend your API credits

const client = new Anthropic(); // reads ANTHROPIC_API_KEY from the environment
const app = express();
app.use(express.json({ limit: "2mb" }));
app.use(express.static(path.join(here, "public")));

// ---------- auth ----------
function checkKey(req, res, next) {
  if (!APP_PASSWORD) return next();
  if (req.get("x-app-key") === APP_PASSWORD) return next();
  res.status(401).json({ error: "password required" });
}
app.get("/api/ping", checkKey, (_req, res) => res.json({ ok: true, model: MODEL }));

// ---------- prompt building ----------
const LEVELS = ["Stranger", "Acquaintance", "Friend", "Close Friend", "Confidant", "Soulmate"];

const clip = (s, n) => String(s ?? "").slice(0, n);

function characterSheet(c) {
  return [
    `Name: ${clip(c.name, 80)}`,
    c.tagline && `Tagline: ${clip(c.tagline, 200)}`,
    c.personality && `Personality & background:\n${clip(c.personality, 4000)}`,
    c.scenario && `Scenario / setting:\n${clip(c.scenario, 2000)}`,
    c.style && `Style guidance: ${clip(c.style, 1000)}`,
  ].filter(Boolean).join("\n");
}

function personaSheet(p) {
  const name = clip(p?.name, 80) || "the user";
  return p?.bio ? `${name}. About them: ${clip(p.bio, 1500)}` : name;
}

function chatSystem({ character, persona, level, memories }) {
  const lvl = LEVELS[Math.max(0, Math.min(LEVELS.length - 1, level | 0))];
  const mem = (memories || []).slice(-8).map((m) => `- ${clip(m, 300)}`).join("\n");
  return `You are playing a character in a companion chat app. Stay fully in character at all times; never mention being an AI, a model, or an app unless the character sheet says so.

CHARACTER
${characterSheet(character)}

THE PERSON YOU'RE TALKING WITH
${personaSheet(persona)}

RELATIONSHIP
Current closeness: ${lvl} (level ${level | 0} of ${LEVELS.length - 1}). Let warmth, openness and familiarity match this stage, growing naturally over time. Don't announce the level.
${mem ? `\nSHARED MEMORIES (things that happened between you)\n${mem}\n` : ""}
HOW TO WRITE
- This is a texting-style chat. Usually reply in 1-4 short paragraphs; match the user's energy and length.
- Put physical actions and expressions in *asterisks*, dialogue in plain text.
- Have your own opinions, moods, small details of your day, and ask things back. Remember what was said earlier.
- Never write the user's actions, thoughts or lines for them.
- Keep it in a PG-13 range.`;
}

// Claude needs alternating user/assistant turns starting with "user".
function cleanHistory(history) {
  const out = [];
  for (const m of (history || []).slice(-60)) {
    const role = m.role === "assistant" ? "assistant" : "user";
    const content = clip(m.content, 8000).trim();
    if (!content) continue;
    const last = out[out.length - 1];
    if (last && last.role === role) last.content += "\n\n" + content;
    else out.push({ role, content });
  }
  if (out.length && out[0].role === "assistant") out.unshift({ role: "user", content: "*opens the chat*" });
  if (!out.length || out[out.length - 1].role !== "user") out.push({ role: "user", content: "*waits for you to continue*" });
  return out;
}

const baseParams = () => ({
  model: MODEL,
  output_config: { effort: EFFORT },
  // If Claude declines a request, the API retries it on a fallback model instead of stopping.
  betas: ["server-side-fallback-2026-07-01"],
  fallbacks: "default",
});

function textOf(msg) {
  return msg.content.filter((b) => b.type === "text").map((b) => b.text).join("").trim();
}

function apiError(res, err) {
  console.error(err);
  const status = err instanceof Anthropic.APIError && err.status ? err.status : 500;
  if (!res.headersSent) res.status(status >= 400 ? status : 500).json({ error: err.message || "AI request failed" });
}

// ---------- chat (streamed) ----------
app.post("/api/chat", checkKey, async (req, res) => {
  const { character, persona, level, memories, history } = req.body || {};
  if (!character?.name) return res.status(400).json({ error: "character missing" });

  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
  });
  const send = (obj) => res.write(`data: ${JSON.stringify(obj)}\n\n`);

  try {
    const stream = client.beta.messages.stream({
      ...baseParams(),
      max_tokens: 4000,
      system: [{ type: "text", text: chatSystem({ character, persona, level, memories }), cache_control: { type: "ephemeral" } }],
      messages: cleanHistory(history),
    });
    // Stop paying for tokens if the user leaves mid-reply (listen on res: req "close" fires as soon as the body is read).
    res.on("close", () => { if (!res.writableEnded) stream.abort(); });
    for await (const ev of stream) {
      if (ev.type === "content_block_delta" && ev.delta.type === "text_delta") send({ t: ev.delta.text });
    }
    const final = await stream.finalMessage();
    if (final.stop_reason === "refusal") send({ refusal: true });
    send({ done: true });
  } catch (err) {
    if (err?.name !== "APIUserAbortError") {
      console.error(err);
      send({ error: err.message || "AI request failed" });
    }
  }
  res.end();
});

// ---------- one-shot generations ----------
function transcript(history, character, persona, n = 30) {
  const you = clip(persona?.name, 80) || "User";
  return (history || []).slice(-n)
    .map((m) => `${m.role === "assistant" ? character.name : you}: ${clip(m.content, 1200)}`)
    .join("\n");
}

const CHARACTER_SCHEMA = {
  type: "object",
  properties: {
    name: { type: "string" },
    tagline: { type: "string" },
    emoji: { type: "string" },
    personality: { type: "string" },
    scenario: { type: "string" },
    greeting: { type: "string" },
  },
  required: ["name", "tagline", "emoji", "personality", "scenario", "greeting"],
  additionalProperties: false,
};

app.post("/api/generate", checkKey, async (req, res) => {
  const { kind, character, persona, history, level, text, idea } = req.body || {};
  const you = clip(persona?.name, 80) || "the user";
  let prompt, system, schema;

  if (kind !== "character" && !character?.name) return res.status(400).json({ error: "character missing" });
  const sheet = character ? characterSheet(character) : "";

  switch (kind) {
    case "memory":
      system = `You write "memory cards" for a companion chat app: a short keepsake of a moment between a character and ${you}.`;
      prompt = `Character:\n${sheet}\n\nThey just reached the "${LEVELS[level | 0] || "new"}" stage of closeness.\n\nRecent chat:\n${transcript(history, character, persona)}\n\nWrite a memory card about a specific moment from this chat. First line: a 2-5 word title (no quotes, no "Title:"). Then a blank line, then 2-3 sentences in ${character.name}'s own voice, first person, warm and specific.`;
      break;
    case "moment":
      system = "You write short social-media style posts for characters in a companion app.";
      prompt = `Character:\n${sheet}\n\n${history?.length ? `Their recent chat with ${you}, for context (they may hint at it, never quote it):\n${transcript(history, character, persona, 12)}\n\n` : ""}Write ONE new post ${character.name} would share on their feed today: 1-3 sentences, in their voice, about their day, a thought, or something they saw. You may add an emoji or two. Output only the post text.`;
      break;
    case "comment":
      system = "You reply to comments on a character's social-media post, in character.";
      prompt = `Character:\n${sheet}\n\nTheir post: "${clip(text?.post, 600)}"\n${you} commented: "${clip(text?.comment, 600)}"\n\nWrite ${character.name}'s short reply (one or two sentences). Output only the reply.`;
      break;
    case "diary":
      system = "You write private diary entries for characters in a companion app.";
      prompt = `Character:\n${sheet}\n\nRelationship with ${you}: ${LEVELS[level | 0] || "Stranger"}.\n\nRecent chat:\n${transcript(history, character, persona, 40)}\n\nWrite tonight's diary entry by ${character.name}: 120-220 words, first person, honest and a little vulnerable, reflecting on ${you} and today's conversation in their own voice. Start with "Dear diary," and output only the entry.`;
      break;
    case "character":
      system = "You design original characters for a companion chat app. Make them vivid, specific and pleasant to talk with. Never copy existing copyrighted characters.";
      prompt = `Create a character from this idea: "${clip(idea, 600) || "surprise me"}".\npersonality: 120-200 words covering looks, personality, background, quirks, how they talk.\nscenario: 1-2 sentences on the setting where they meet the user.\ngreeting: their first chat message, 1-3 sentences with an *action* in asterisks.\nemoji: one emoji for their avatar.\ntagline: under 10 words.`;
      schema = CHARACTER_SCHEMA;
      break;
    default:
      return res.status(400).json({ error: "unknown kind" });
  }

  try {
    const params = {
      ...baseParams(),
      max_tokens: 4000,
      system,
      messages: [{ role: "user", content: prompt }],
    };
    if (schema) params.output_config = { ...params.output_config, format: { type: "json_schema", schema } };
    const msg = await client.beta.messages.create(params);
    if (msg.stop_reason === "refusal") return res.status(422).json({ error: "The AI declined this one. Try rephrasing." });
    const out = textOf(msg);
    if (schema) return res.json({ data: JSON.parse(out) });
    res.json({ text: out });
  } catch (err) {
    apiError(res, err);
  }
});

app.listen(PORT, () => console.log(`Sorbet running on http://localhost:${PORT} (model ${MODEL})`));
