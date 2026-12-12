// Sorbet: AI character companion chat server.
// Serves the web app from /public and sends AI requests to NanoGPT so the API key stays on the server.
import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import { buildPresetMessages } from "./preset.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 3000;
const API_URL = (process.env.NANOGPT_BASE_URL || "https://api.nano-gpt.com/api/v1").replace(/\/$/, "") + "/chat/completions";
const API_KEY = process.env.NANOGPT_API_KEY || "";
const DEFAULT_MODEL = process.env.NANOGPT_MODEL || "z-ai/glm-5.3";
const APP_PASSWORD = process.env.APP_PASSWORD || ""; // set this on Render so strangers can't spend your credits

const app = express();
app.use(express.json({ limit: "2mb" }));
app.use(express.static(path.join(here, "public")));

// ---------- auth ----------
function checkKey(req, res, next) {
  if (!APP_PASSWORD) return next();
  if (req.get("x-app-key") === APP_PASSWORD) return next();
  res.status(401).json({ error: "password required" });
}
app.get("/api/ping", checkKey, (_req, res) => res.json({ ok: true, model: DEFAULT_MODEL }));

// ---------- prompt building ----------
const LEVELS = ["Stranger", "Acquaintance", "Friend", "Close Friend", "Confidant", "Soulmate"];

const clip = (s, n) => String(s ?? "").slice(0, n);

function characterSheet(c) {
  return [
    `Name: ${clip(c.name, 80)}`,
    c.tagline && `Tagline: ${clip(c.tagline, 200)}`,
    c.personality && `Personality & background:\n${clip(c.personality, 12000)}`,
    c.scenario && `Scenario / setting:\n${clip(c.scenario, 3000)}`,
    c.storyTitle && `Story title: ${clip(c.storyTitle, 150)}`,
    c.tags?.length && `Genre tags: ${c.tags.slice(0, 8).map((t) => clip(t, 30)).join(", ")}`,
    c.style && `Style guidance: ${clip(c.style, 1000)}`,
    c.cardSystem && `Extra instructions from the character card:\n${clip(c.cardSystem, 3000)}`,
    c.examples && `Example dialogue (a reference for voice and style only, not events that happened):\n${clip(c.examples, 4000)}`,
  ].filter(Boolean).join("\n");
}

function personaSheet(p) {
  const name = clip(p?.name, 80) || "the user";
  return p?.bio ? `${name}. About them: ${clip(p.bio, 1500)}` : name;
}

const CHAT_STYLE = `- This is a texting-style chat. Usually reply in 1-4 short paragraphs; match the user's energy and length.
- Put physical actions and expressions in *asterisks*, dialogue in plain text.
- Have your own opinions, moods, small details of your day, and ask things back. Remember what was said earlier.`;
const STORY_STYLE = `- This is an interactive story, written like a romance novel. Narrate in vivid prose: the character in third person, the user as "you", present or past tense to match the story so far.
- Usually 2-5 paragraphs: setting and atmosphere, the character's actions, expressions and body language, and their dialogue in "quotes".
- Show the character's inner tension through small details (a glance, a pause, his scent, his hands) rather than stating feelings outright. Build slowly; let tension and chemistry grow over time.
- Move the plot forward: introduce small events, complications and choices, and end each reply at a moment that invites the user to act.`;

const isStory = (c) => c.mode === "story" || (c.mode !== "chat" && !!c.storyTitle);

function chatSystem({ character, persona, level, memories, customPrompt, lore }) {
  const lvl = LEVELS[Math.max(0, Math.min(LEVELS.length - 1, level | 0))];
  const mem = (memories || []).slice(-8).map((m) => `- ${clip(m, 300)}`).join("\n");
  const loreText = (lore || []).slice(0, 60).map((l) => clip(l, 4000)).join("\n\n");
  const intro = customPrompt
    ? clip(customPrompt, 6000)
    : "You are playing a character in a companion chat app. Stay fully in character at all times; never mention being an AI, a model, or an app unless the character sheet says so.";
  const howTo = customPrompt ? "" : `
HOW TO WRITE
${isStory(character) ? STORY_STYLE : CHAT_STYLE}
- Never write the user's actions, thoughts, feelings or lines for them: stop and leave room for them to respond.
- Keep it in a PG-13 range.`;
  return `${intro}

CHARACTER
${characterSheet(character)}

THE PERSON YOU'RE TALKING WITH
${personaSheet(persona)}

RELATIONSHIP
Current closeness: ${lvl} (level ${level | 0} of ${LEVELS.length - 1}). Let warmth, openness and familiarity match this stage, growing naturally over time. Don't announce the level.
${mem ? `\nSHARED MEMORIES (things that happened between you)\n${mem}\n` : ""}${loreText ? `\nWORLD INFO (lore and facts about this world; use it when relevant, don't recite it)\n${loreText}\n` : ""}${howTo}`;
}

// {{char}} / {{user}} macros (SillyTavern style)
const macros = (s, char, user) => String(s ?? "")
  .replace(/\{\{char\}\}|<BOT>/gi, char)
  .replace(/\{\{user\}\}|<USER>/gi, user);
// optional samplers: only sent when set, so models that don't know them aren't confused
function samplers(g) {
  const out = {};
  const set = (key, v, lo, hi) => { if (v !== "" && v != null && Number.isFinite(+v)) out[key] = Math.min(hi, Math.max(lo, +v)); };
  set("top_p", g.topP, 0, 1);
  set("top_k", g.topK, 0, 1000);
  set("min_p", g.minP, 0, 1);
  set("repetition_penalty", g.repPen, 0, 3);
  set("frequency_penalty", g.freqPen, -2, 2);
  set("presence_penalty", g.presPen, -2, 2);
  return out;
}
const num = (v, lo, hi, d) => (Number.isFinite(+v) && v !== "" && v != null ? Math.min(hi, Math.max(lo, +v)) : d);

// Keep turns alternating user/assistant and starting with "user" (some models require it).
function cleanHistory(history, keep = 60) {
  const out = [];
  for (const m of (history || []).slice(-keep)) {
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

// Some models put their reasoning inside <think>...</think> in the reply text: hide it.
const stripThink = (s) => s.replace(/<think(ing)?>[\s\S]*?(<\/think(ing)?>|$)/gi, "").replace(/^[\s\S]*?<\/think(ing)?>/i, "").trim();
const pickModel = (m) => (typeof m === "string" && /^[\w./:@-]{2,120}$/.test(m.trim()) ? m.trim() : DEFAULT_MODEL);

async function callAI(body) {
  if (!API_KEY) throw Object.assign(new Error("No NanoGPT key: set NANOGPT_API_KEY on the server."), { status: 500 });
  const res = await fetch(API_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${API_KEY}`, "Content-Type": "application/json", Accept: body.stream ? "text/event-stream" : "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    let msg = txt;
    try { const j = JSON.parse(txt); msg = j.error?.message || j.error || j.message || txt; } catch {}
    throw Object.assign(new Error(`NanoGPT ${res.status}: ${clip(typeof msg === "string" ? msg : JSON.stringify(msg), 300)}`), { status: res.status });
  }
  return res;
}

// ---------- chat (streamed) ----------
app.post("/api/chat", checkKey, async (req, res) => {
  const { level, memories, model, mode, authorsNote, gen = {} } = req.body || {};
  const lore = Array.isArray(req.body?.lore) ? req.body.lore : [];
  let { character, persona, history } = req.body || {};
  if (!character?.name) return res.status(400).json({ error: "character missing" });
  const charName = clip(character.name, 80), userName = clip(persona?.name, 80) || "User";
  const M = (s) => macros(s, charName, userName);
  character = Object.fromEntries(Object.entries(character).map(([k, v]) => [k, typeof v === "string" ? M(v) : v]));
  persona = { ...persona, bio: M(persona?.bio) };
  history = (history || []).map((m) => ({ role: m.role, content: M(m.content) }));

  const note = clip(M(authorsNote), 2000).trim();
  const context = num(gen.context, 4, 300, 60);
  let messages;
  if (Array.isArray(gen.pm?.order) && gen.pm.order.length) {
    // SillyTavern prompt-manager preset (e.g. imported from ST): its prompt blocks decide everything
    const lvl = LEVELS[Math.max(0, Math.min(LEVELS.length - 1, level | 0))];
    const mem = (memories || []).slice(-8).map((m) => `- ${clip(m, 300)}`).join("\n");
    const relationship = `[Relationship between ${charName} and ${userName}: ${lvl}.${mem ? ` Shared memories:\n${mem}` : ""}]`;
    messages = buildPresetMessages({
      pm: gen.pm, character, persona, history, lore: lore.map(M), relationship, mode, authorsNote: note, context,
      charName, userName, model: pickModel(model),
    });
  } else {
    // Continue / impersonate are asked for with a final instruction turn.
    if (mode === "continue") {
      history.push({ role: "user", content: "[Continue your previous reply from exactly where it stopped. Do not repeat any of it, do not restart; output only the continuation.]" });
    } else if (mode === "impersonate") {
      history.push({ role: "user", content: `[Write ${userName}'s next message in this roleplay, from ${userName}'s point of view and in their voice and style so far. Output only that message, nothing from ${charName}.]` });
    }
    const msgs = cleanHistory(history, context);
    const lastUser = msgs.findLast((m) => m.role === "user");
    if (note && lastUser) lastUser.content += `\n\n[Author's note: ${note}]`;
    messages = [{ role: "system", content: chatSystem({ character, persona, level, memories, customPrompt: M(gen.systemPrompt).trim(), lore: lore.map(M) }) }, ...msgs];
  }

  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
  });
  const send = (obj) => res.write(`data: ${JSON.stringify(obj)}\n\n`);
  const ctrl = new AbortController();
  // Stop the AI request if the user leaves mid-reply (listen on res: req "close" fires as soon as the body is read).
  res.on("close", () => { if (!res.writableEnded) ctrl.abort(); });

  try {
    if (!API_KEY) throw new Error("No NanoGPT key: set NANOGPT_API_KEY on the server.");
    const ai = await fetch(API_URL, {
      method: "POST",
      signal: ctrl.signal,
      headers: { Authorization: `Bearer ${API_KEY}`, "Content-Type": "application/json", Accept: "text/event-stream" },
      body: JSON.stringify({
        model: pickModel(model),
        stream: true,
        max_tokens: num(gen.maxTokens, 50, 8000, 800),
        temperature: num(gen.temperature, 0, 2, 0.9),
        ...samplers(gen),
        messages,
      }),
    });
    if (!ai.ok) {
      const txt = await ai.text().catch(() => "");
      let msg = txt; try { const j = JSON.parse(txt); msg = j.error?.message || j.error || j.message || txt; } catch {}
      throw new Error(`NanoGPT ${ai.status}: ${clip(typeof msg === "string" ? msg : JSON.stringify(msg), 300)}`);
    }

    // Read OpenAI-style SSE and forward only the visible text, hiding <think>/<thinking> reasoning.
    const reader = ai.body.getReader(), dec = new TextDecoder();
    const OPEN = /<think(?:ing)?>/i, CLOSE = /<\/think(?:ing)?>/i;
    let buf = "", pending = "", inThink = false, thought = "", sentAny = false;
    const out = (t) => { if (t) { send({ t }); sentAny = true; } };
    const emit = (chunk) => {
      pending += chunk;
      for (;;) {
        if (inThink) {
          const m = CLOSE.exec(pending);
          if (!m) { thought += pending.slice(0, -12); pending = pending.slice(-12); return; }
          thought += pending.slice(0, m.index);
          pending = pending.slice(m.index + m[0].length).replace(/^\s+/, ""); inThink = false;
        } else {
          const o = OPEN.exec(pending), c = CLOSE.exec(pending);
          if (c && (!o || c.index < o.index)) { // reasoning that started without an opening tag: drop what came before
            send({ reset: true }); pending = pending.slice(c.index + c[0].length).replace(/^\s+/, ""); continue;
          }
          if (!o) {
            const keep = pending.lastIndexOf("<"); // hold back a possible partial tag
            const safe = keep >= 0 && pending.length - keep < 12 ? pending.slice(0, keep) : pending;
            out(safe); pending = pending.slice(safe.length);
            return;
          }
          out(pending.slice(0, o.index));
          pending = pending.slice(o.index + o[0].length); inThink = true;
        }
      }
    };
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let i;
      while ((i = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
        if (!line.startsWith("data:")) continue;
        const data = line.slice(5).trim();
        if (data === "[DONE]") continue;
        let j; try { j = JSON.parse(data); } catch { continue; }
        if (j.error) throw new Error(j.error.message || "AI error");
        const piece = j.choices?.[0]?.delta?.content;
        if (piece) emit(piece);
      }
    }
    if (inThink) { thought += pending; if (!sentAny && thought.trim()) out(thought.trim()); } // never closed: show it rather than nothing
    else out(pending);
    send({ done: true });
  } catch (err) {
    if (err?.name !== "AbortError") {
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

app.post("/api/generate", checkKey, async (req, res) => {
  const { kind, character, persona, history, level, text, idea, model } = req.body || {};
  const you = clip(persona?.name, 80) || "the user";
  let prompt, system, json = false;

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
      system = "You design original characters for a companion chat app. Make them vivid, specific and pleasant to talk with. Never copy existing copyrighted characters. Reply with a JSON object only.";
      prompt = `Create a character from this idea: "${clip(idea, 600) || "surprise me"}".\nReturn JSON with exactly these string fields:\n- name\n- tagline: under 10 words\n- emoji: one emoji for their avatar\n- personality: 120-200 words covering looks, personality, background, quirks, how they talk\n- scenario: 1-2 sentences on the setting where they meet the user\n- greeting: their first chat message, 1-3 sentences with an *action* in asterisks\n- storyTitle: a catchy story title (romance-novel style)\n- tags: a comma-separated list of 2-4 short genre tags`;
      json = true;
      break;
    default:
      return res.status(400).json({ error: "unknown kind" });
  }

  try {
    const body = {
      model: pickModel(model),
      max_tokens: 1500,
      temperature: 0.9,
      messages: [{ role: "system", content: system }, { role: "user", content: prompt }],
    };
    if (json) body.response_format = { type: "json_object" };
    const ai = await callAI(body);
    const j = await ai.json();
    const out = stripThink(j.choices?.[0]?.message?.content || "");
    if (!out) return res.status(502).json({ error: "The AI sent back an empty reply. Try again or pick another model." });
    if (json) {
      const m = out.match(/\{[\s\S]*\}/);
      try { return res.json({ data: JSON.parse(m ? m[0] : out) }); }
      catch { return res.status(502).json({ error: "The AI didn't return a usable character. Try again." }); }
    }
    res.json({ text: out });
  } catch (err) {
    console.error(err);
    res.status(err.status >= 400 ? err.status : 500).json({ error: err.message || "AI request failed" });
  }
});

app.listen(PORT, () => console.log(`Sorbet running on http://localhost:${PORT} (default model ${DEFAULT_MODEL})`));
