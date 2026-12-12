// SillyTavern "Prompt Manager" presets: builds the message list the way SillyTavern does for
// chat-completion presets (ordered prompt blocks, markers for character / persona / lore / chat
// history, in-chat injections at a depth, prefills, continue/impersonate prompts) and runs the
// common ST macros, including {{setvar}}/{{getvar}} variables.

const ROLES = new Set(["system", "user", "assistant"]);

// {{setvar::name::value}}, {{getvar::name}} and friends. Values may contain other macros, so braces are matched.
function resolveVars(s, vars) {
  let out = "", i = 0;
  while (i < s.length) {
    const j = s.indexOf("{{", i);
    if (j < 0) { out += s.slice(i); break; }
    out += s.slice(i, j);
    if (!/^\{\{\s*(set|get|add|inc|dec)(global)?var\s*::/i.test(s.slice(j, j + 24))) { out += "{{"; i = j + 2; continue; }
    let depth = 0, k = j;
    for (; k < s.length - 1; k++) {
      if (s[k] === "{" && s[k + 1] === "{") { depth++; k++; continue; }
      if (s[k] === "}" && s[k + 1] === "}") { depth--; if (depth === 0) break; k++; }
    }
    if (k >= s.length - 1) { out += s.slice(j); break; }
    const [cmd, rawName = "", ...rest] = s.slice(j + 2, k).split("::");
    const name = rawName.trim(), val = rest.join("::");
    const c = cmd.trim().toLowerCase().replace("global", "");
    if (c === "setvar") vars[name] = resolveVars(val, vars);
    else if (c === "addvar") vars[name] = (vars[name] ?? "") + resolveVars(val, vars);
    else if (c === "incvar") vars[name] = String((+vars[name] || 0) + 1);
    else if (c === "decvar") vars[name] = String((+vars[name] || 0) - 1);
    else if (c === "getvar") out += vars[name] ?? "";
    i = k + 2;
  }
  return out;
}

export function stMacros(text, ctx, vars = {}) {
  let s = String(text ?? "");
  s = s.replace(/\{\{\/\/[\s\S]*?\}\}/g, ""); // {{// comments}}
  s = s.replace(/<BOT>/gi, ctx.char).replace(/<USER>/gi, ctx.user);
  s = s.replace(/\{\{(random|pick)\s*:{1,2}([\s\S]*?)\}\}/gi, (_, __, list) => {
    const opts = (list.includes("::") ? list.split("::") : list.split(",")).map((x) => x.trim());
    return opts[Math.floor(Math.random() * opts.length)] ?? "";
  });
  s = s.replace(/\{\{roll[:\s]+(\d*)d(\d+)\}\}/gi, (_, n, d) => {
    let t = 0; for (let i = 0; i < (+n || 1); i++) t += 1 + Math.floor(Math.random() * +d); return String(t);
  });
  const now = new Date();
  const simple = {
    char: ctx.char, user: ctx.user, group: ctx.char, charifnotgroup: ctx.char, groupnotmuted: ctx.char,
    description: ctx.description, chardescription: ctx.description, personality: ctx.personality, charpersonality: ctx.personality,
    scenario: ctx.scenario, charscenario: ctx.scenario, persona: ctx.persona, mesexamples: ctx.examples, mesexamplesraw: ctx.examples,
    lastusermessage: ctx.lastUser, lastcharmessage: ctx.lastChar, lastmessage: ctx.lastAny, lastchatmessage: ctx.lastAny,
    input: ctx.lastUser, model: ctx.model, newline: "\n", noop: "", original: "",
    time: now.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }), date: now.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }),
    weekday: now.toLocaleDateString("en-US", { weekday: "long" }), isotime: now.toTimeString().slice(0, 5), isodate: now.toISOString().slice(0, 10),
    idle_duration: "a little while",
  };
  s = s.replace(/\{\{\s*([a-zA-Z_]+)\s*\}\}/g, (m, k) => (k.toLowerCase() in simple ? String(simple[k.toLowerCase()] ?? "") : m));
  s = resolveVars(s, vars);
  s = s.replace(/[ \t]*\{\{trim\}\}\s*/gi, "").replace(/\s*\{\{trim\}\}/gi, "");
  return s;
}

// Builds the full messages array from a preset's prompt manager.
export function buildPresetMessages({ pm, character, persona, history, lore, relationship, mode, authorsNote, context, charName, userName, model }) {
  const byId = new Map((pm.prompts || []).map((p) => [p.identifier, p]));
  const entries = (pm.order || []).filter((e) => e.enabled !== false).map((e) => byId.get(e.identifier)).filter(Boolean);
  const last = (role) => history.findLast((m) => !role || m.role === role)?.content || "";
  const ctx = {
    char: charName, user: userName, description: character.personality || "", personality: "", scenario: character.scenario || "",
    persona: persona?.bio || "", examples: character.examples || "", lastUser: last("user"), lastChar: last("assistant"), lastAny: last(), model,
  };
  const vars = {};
  const run = (t) => stMacros(t, ctx, vars).trim();

  // Pass 1: every enabled block sets its variables, so earlier blocks can read toggles placed later (ST keeps them between replies).
  for (const p of entries) if (!p.marker && p.content) run(p.content);

  const loreText = (lore || []).join("\n\n");
  const wi = (t) => (pm.wiFormat && pm.wiFormat.includes("{0}") ? pm.wiFormat.replace("{0}", t) : t);
  const hasBefore = entries.some((p) => p.identifier === "worldInfoBefore");
  const out = []; const inject = []; let histAt = -1;

  for (const p of entries) {
    const role = ROLES.has(p.role) ? p.role : "system";
    if (!p.marker && +p.injection_position === 1) {
      const c = run(p.content || "");
      if (c) inject.push({ depth: Math.max(0, +p.injection_depth || 0), order: +p.injection_order || 100, role, content: c });
      continue;
    }
    let content = "";
    switch (p.identifier) {
      case "chatHistory": histAt = out.length; continue;
      case "worldInfoBefore": content = loreText ? wi(loreText) : ""; break;
      case "worldInfoAfter": content = !hasBefore && loreText ? wi(loreText) : ""; break;
      case "charDescription":
        content = [run(character.personality || ""), run(character.cardSystem || ""), relationship].filter(Boolean).join("\n\n"); break;
      case "charPersonality": content = ""; break;
      case "scenario": content = character.scenario ? run((pm.scenarioFormat || "{{scenario}}")) : ""; break;
      case "personaDescription": content = persona?.bio ? run(persona.bio) : ""; break;
      case "dialogueExamples": content = character.examples ? run(character.examples) : ""; break;
      default: content = p.marker ? "" : run(p.content || "");
    }
    if (content) out.push({ role, content });
  }

  // chat history (+ author's note on the last user message)
  let hist = history.slice(-context).filter((m) => m.content?.trim()).map((m) => ({ role: m.role === "assistant" ? "assistant" : "user", content: m.content }));
  if (authorsNote) { const lu = hist.findLast((m) => m.role === "user"); if (lu) lu.content += `\n\n[Author's note: ${authorsNote}]`; }
  let continuePrefill = null;
  if (mode === "continue" && pm.continuePrefill && hist.at(-1)?.role === "assistant") continuePrefill = hist.pop().content;

  // in-chat injections at a depth (0 = after the last message)
  if (inject.length) {
    const n = hist.length, merged = [];
    const at = (d) => inject.filter((x) => Math.min(x.depth, n) === d).sort((a, b) => a.order - b.order).map(({ role, content }) => ({ role, content }));
    for (let i = 0; i < n; i++) { merged.push(...at(n - i), hist[i]); }
    merged.push(...at(0));
    hist = merged;
  }
  if (mode === "continue" && !continuePrefill) hist.push({ role: "system", content: run(pm.continueNudge || "[Continue your last message without repeating its original content.]") });
  if (mode === "impersonate") hist.push({ role: "system", content: run(pm.impersonation || `[Write your next reply from the point of view of ${userName}, using the chat history so far as a guideline for the writing style of ${userName}. Don't write as or describe actions of other characters.]`) });

  let msgs = histAt < 0 ? [...out, ...hist] : [...out.slice(0, histAt), ...hist, ...out.slice(histAt)];
  if (mode === "impersonate" || continuePrefill != null) while (msgs.at(-1)?.role === "assistant" && msgs.length > 1) msgs.pop();
  if (continuePrefill != null) msgs.push({ role: "assistant", content: continuePrefill });

  // merge neighbours with the same role (some models refuse repeated roles)
  const final = [];
  for (const m of msgs) {
    const prev = final.at(-1);
    if (prev && prev.role === m.role) prev.content += "\n\n" + m.content;
    else final.push({ ...m });
  }
  if (final[0]?.role === "assistant") final.unshift({ role: "user", content: "[Start]" });
  return final;
}
