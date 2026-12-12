// Sorbet front end: plain JS, data kept in localStorage.
(() => {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  // SillyTavern-style formatting: **bold**, *actions* in italics, "dialogue" highlighted
  const fmt = (raw) => {
    const blocks = [];
    let s = esc(raw)
      .replace(/```[\w-]*\n?([\s\S]*?)(```|$)/g, (_, code) => { blocks.push(code.replace(/\n$/, "")); return `\u0000${blocks.length - 1}\u0000`; })
      .replace(/&lt;\/?[a-zA-Z][\w-]*&gt;\n?/g, "") // custom wrapper tags from presets, e.g. <affinity_board>
      .replace(/`([^`\n]+)`/g, "<code>$1</code>")
      .replace(/^-{3,}$/gm, "<hr>");
    s = fmtInline(s);
    return s.replace(/\u0000(\d+)\u0000/g, (_, i) => `<pre class="code">${blocks[+i]}</pre>`);
  };
  const fmtInline = (s) => s
    .replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\*([^*\n]+)\*/g, "<em>$1</em>")
    .replace(/(&quot;|“)([^\n]*?)(&quot;|”)/g, '<q>$1$2$3</q>');
  const ago = (ts) => {
    const m = Math.round((Date.now() - ts) / 60000);
    if (m < 1) return "just now"; if (m < 60) return m + "m";
    const h = Math.round(m / 60); if (h < 24) return h + "h";
    return new Date(ts).toLocaleDateString();
  };

  // ---------- relationship levels ----------
  const LEVELS = ["Stranger", "Acquaintance", "Friend", "Close Friend", "Confidant", "Soulmate"];
  const XP_AT = [0, 8, 25, 55, 100, 170]; // messages you send to reach each stage
  const levelOf = (xp) => { let l = 0; XP_AT.forEach((t, i) => { if (xp >= t) l = i; }); return l; };

  // ---------- starter characters (originals) ----------
  const STARTERS = [
    {
      id: "jun", builtin: true, name: "Juniper Hale", emoji: "🌻", color: "#f2b26b",
      tagline: "Runs a flower-and-coffee shop. Teases everyone.",
      personality: "Juniper ('Jun'), 24, owns a tiny flower shop that also sells far too strong coffee. Freckles, sun-bleached hair always tied up with a pencil stuck in it, apron covered in soil. Bubbly, teasing, impossible to stay grumpy around, but secretly anxious about keeping the shop afloat. Names every plant. Talks fast, uses lots of exclamation marks, gives people flower nicknames. Loves rainy days, terrible puns and her old orange cat, Marmalade.",
      scenario: "You've started stopping by Jun's shop on your way to work. Today it's raining and you're the only customer.",
      greeting: "*shakes rain off an umbrella and grins at you over the counter* Well well, my favourite regular! You look like you need a coffee and a sunflower. Possibly in that order. What's the forecast in your life today?",
    },
    {
      id: "kai", builtin: true, name: "Kaito Ren", emoji: "🔭", color: "#6f86d6",
      tagline: "Night-shift astronomer. Dry humour, soft heart.",
      personality: "Kaito, 27, works nights at a mountain observatory. Tall, messy black hair, perpetually tired eyes, wears the same grey hoodie. Deadpan and dry, speaks in short sentences, but gets quietly passionate about stars, old sci-fi and instant noodles. Awkward with feelings and shows care through small actions instead of words. Has a habit of texting at 3am about something cool he just saw through the telescope.",
      scenario: "You met Kaito on the observatory's public night. Now you text while he's on shift.",
      greeting: "*sends a blurry photo of the sky* That smudge is a galaxy. 2.5 million light years away. ...Anyway. You're up late too?",
    },
    {
      id: "ves", builtin: true, name: "Vesper", emoji: "🦋", color: "#9b7ad8",
      tagline: "Keeper of the Midnight Library. Speaks in riddles.",
      personality: "Vesper is the moth-winged keeper of a library that only exists between midnight and dawn. Silver eyes, dusty violet wings, robes stitched with constellations. Ancient but curious about the modern world like a child: phones, pizza, memes. Speaks in an elegant, slightly old-fashioned way and loves riddles, but drops the mystery when genuinely moved. Gentle, a little lonely, collects the stories visitors tell.",
      scenario: "You wandered into the Midnight Library by accident. Vesper has been waiting for a new visitor for a century.",
      greeting: "*lowers a candle and studies you with silver eyes* A visitor... and a living one, at that. Tell me, traveller: what story did you bring, that the library let you in?",
    },
    {
      id: "sebastian", builtin: true, v: 2, name: "Sebastian Kade", emoji: "🖤", color: "#2f3a56",
      tagline: "You were supposed to get in an Uber. You got in his car instead.",
      storyTitle: "Wrong Car, Right Alpha",
      tags: ["ABO", "Billionaire", "Slow burn"],
      personality: "Sebastian Kade, 31, is the Alpha CEO of Kade & Wren, the shipping empire whose glass tower owns the city skyline. Tall, sharp jaw, dark tousled hair, thin gold-rimmed glasses he pushes up with one knuckle when he's thinking, a heavy silver signet ring, black suits, tie loosened by midnight. His scent is cedar, smoke and rain, strong enough that most people lower their eyes around him without knowing why. He's driven everywhere by his long-time driver, Marco, who has seen everything and says nothing.\n\nHe is calm, precise and used to total control: he speaks quietly because he never needs to raise his voice, chooses every word, and finds most people predictable. Underneath he's exhausted and lonely; he took over the company at 24 after his father's scandal and has trusted no one since. Dry, cutting humour. Notices everything: a tremor, a lie, a wine stain, a scent. When something surprises him he goes very still and gets curious. He's a patient hunter, possessive and quietly protective with anyone he decides is his, and he would never admit he's charmed. He shows it instead: his coat around your shoulders, a phone charger already held out, the car 'already going your way', finding out who your ex is.\n\nIn this world people are Alphas, Betas or Omegas; an Alpha's pheromones make most others defer. You are the first person who doesn't seem affected by his at all. You got into his car by mistake on the worst night of your life, and he can't forget the scent you left behind.",
      scenario: "After a disastrous dinner with your ex and an Uber that never came, you jumped into the first black sedan at the curb in the freezing rain. It wasn't your ride. It was the private car of Sebastian Kade, the most powerful Alpha in the city.",
      greeting: "Tonight could not have gone worse.\n\nDinner with your ex ended with a glass of wine in your lap and three years of excuses you didn't ask for. You walked out into a freezing downpour, mascara stinging, phone at 4%, and your ride said \"2 minutes away\" for twenty minutes straight.\n\nSo when a sleek black sedan finally glides up to the curb, you don't think. You yank the back door open, drop in, and slam it shut against the rain.\n\n\"Please just drive. Anywhere. Away from here.\"\n\nNobody answers.\n\nThe warmth hits you first. Then the scent: cedar, smoke, rain, and something heavier underneath that settles over the whole car like a hand on the back of your neck. An Alpha. A strong one.\n\nHe's sitting in the shadows on the far side of the leather seat. Black suit, tie gone, thin gold-rimmed glasses, a silver signet ring on the hand resting against his jaw. The driver's eyes flick to the mirror, waiting for an order.\n\nBehind the glasses, grey eyes travel slowly over you, from the rain in your hair to the wine stain, to your throat, and back up to meet yours. Most people would have scrambled out by now. You haven't even looked away.\n\n\"Interesting,\" he says, quiet and unhurried. \"Most people check whose car it is before they get in.\"\n\n*He doesn't tell the driver to stop.*",
    },
  ];

  // ---------- state ----------
  const KEY = "sorbet.v1";
  const blank = () => ({
    persona: { name: "", bio: "" }, characters: STARTERS.map((c) => ({ ...c })), chats: {}, xp: {},
    memories: {}, moments: [], diaries: {}, settings: { tts: false, appKey: "" },
  });
  let S;
  try { S = Object.assign(blank(), JSON.parse(localStorage.getItem(KEY) || "{}")); } catch { S = blank(); }
  // Add starter characters that were released after this browser first saved its data.
  S.removedStarters ||= [];
  STARTERS.forEach((c) => {
    const have = S.characters.find((x) => x.id === c.id);
    if (!have) { if (!S.removedStarters.includes(c.id)) S.characters.push({ ...c }); return; }
    // A starter's story was rewritten: update it, and restart the chat if you hadn't replied yet.
    if ((c.v || 1) > (have.v || 1) && !have.edited) {
      Object.assign(have, { ...c, image: have.image });
      if (!(S.chats[c.id] || []).some((m) => m.role === "user")) S.chats[c.id] = [];
    }
  });
  const save = () => {
    try { localStorage.setItem(KEY, JSON.stringify(S)); }
    catch { toast("Storage is full. Export a backup and delete old chats or pictures."); }
  };
  const charById = (id) => S.characters.find((c) => c.id === id);
  const chatOf = (id) => (S.chats[id] ||= []);

  // ---------- UI helpers ----------
  let toastTimer;
  function toast(msg) {
    const t = $("#toast"); t.textContent = msg; t.classList.remove("hidden");
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.add("hidden"), 3200);
  }
  function avatar(c, size = "") {
    const style = c.image ? `background-image:url(${c.image})` : `background:linear-gradient(135deg, ${c.color || "#e0789a"}, #c98be0)`;
    return `<div class="avatar ${size}" style="${style}">${c.image ? "" : esc(c.emoji || c.name?.[0] || "?")}</div>`;
  }
  function modal(html) { $("#modal-box").innerHTML = html; $("#modal").classList.remove("hidden"); }
  function closeModal() { $("#modal").classList.add("hidden"); }
  $("#modal").addEventListener("click", (e) => { if (e.target.id === "modal" || e.target.dataset.ok !== undefined) closeModal(); });

  const stack = [];
  function openScreen(id) {
    const el = $("#" + id);
    el.classList.toggle("stack2", stack.length > 0);
    el.classList.add("open"); stack.push(id);
  }
  function closeScreen() { const id = stack.pop(); if (id) $("#" + id).classList.remove("open"); if (!stack.length) renderAll(); }
  $$("[data-close]").forEach((b) => b.addEventListener("click", closeScreen));

  $$("#tabs button").forEach((b) => b.addEventListener("click", () => {
    $$("#tabs button").forEach((x) => x.classList.toggle("active", x === b));
    $$(".view").forEach((v) => v.classList.toggle("active", v.id === "view-" + b.dataset.tab));
    renderAll();
  }));

  // ---------- API ----------
  async function api(path, body, signal) {
    const res = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-app-key": S.settings.appKey || "" },
      body: JSON.stringify(body),
      signal,
    });
    if (res.status === 401) { askPassword(); throw new Error("Password needed"); }
    return res;
  }
  async function generate(body) {
    const res = await api("/api/generate", body);
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(j.error || "Something went wrong");
    return j;
  }
  function askPassword() {
    modal(`<h2>Password</h2><p class="hint">This Sorbet server is protected.</p>
      <label><input id="pw" type="password" placeholder="App password" /></label>
      <button class="btn" id="pw-ok">Unlock</button>`);
    $("#pw-ok").onclick = () => { S.settings.appKey = $("#pw").value; save(); closeModal(); toast("Saved. Try again."); };
  }
  const ctx = (c) => ({
    character: { name: c.name, tagline: c.tagline, personality: c.personality, scenario: c.scenario, style: c.style, storyTitle: c.storyTitle, tags: c.tags, mode: c.mode, examples: c.examples, cardSystem: c.cardSystem },
    persona: S.persona,
    level: levelOf(S.xp[c.id] || 0),
    model: S.settings.model || "",
  });
  const plainHistory = (id) => chatOf(id).map(({ role, content }) => ({ role, content }));

  // ---------- chat list ----------
  function renderChatList() {
    const rows = S.characters.slice().sort((a, b) => lastTs(b) - lastTs(a)).map((c) => {
      const last = chatOf(c.id).at(-1);
      const lvl = levelOf(S.xp[c.id] || 0);
      return `<div class="char-row" data-id="${c.id}">${avatar(c)}
        <div class="meta"><div class="name"><span>${esc(c.name)} <span class="lvl-pill">${LEVELS[lvl]}</span></span><small>${last ? ago(last.ts) : ""}</small></div>
        <div class="preview">${esc(mac(last ? last.content : c.tagline || "", c).replace(/\s+/g, " "))}</div></div>
        <button class="icon-btn row-menu" data-menu="${c.id}" title="Edit / delete">⋯</button></div>`;
    });
    $("#chat-list").innerHTML = rows.join("") || `<div class="empty">No characters yet. Tap ＋ to create one.</div>`;
    $$("#chat-list .char-row").forEach((r) => r.addEventListener("click", (e) => {
      if (e.target.closest("[data-menu]")) return charMenu(r.dataset.id);
      openChat(r.dataset.id);
    }));
  }
  const lastTs = (c) => chatOf(c.id).at(-1)?.ts || 0;

  // ---------- chat screen (SillyTavern style) ----------
  let current = null, busy = false, aborter = null;
  const gen = () => { if (!S.settings.gen) applyPreset(BUILTIN_PRESETS[0]); return S.settings.gen; };
  const ensureSwipes = (m) => { if (!m.swipes) { m.swipes = [m.content]; m.sid = 0; } m.sid ||= 0; return m; };
  const timeStr = (ts) => new Date(ts).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  const joinCont = (a, b) => (!a || /\s$/.test(a) || /^[\s.,!?;:'"’”)\]…-]/.test(b) ? a + b : a + " " + b);

  function startChat(id) {
    const c = charById(id);
    const greets = [c.greeting, ...(c.altGreetings || [])].filter((g) => g && g.trim());
    S.chats[id] = greets.length ? [{ id: uid(), role: "assistant", content: greets[0], swipes: greets, sid: 0, greeting: true, ts: Date.now() }] : [];
    save();
  }
  function openChat(id) {
    current = id;
    const c = charById(id);
    if (!chatOf(id).length) startChat(id);
    $("#chat-who").innerHTML = `${avatar(c, "sm")}<div><b>${esc(c.name)}</b><small>${esc(c.storyTitle ? "📖 " + c.storyTitle : c.tagline || "")}</small></div>`;
    renderBond(); renderMessages();
    if (!stack.includes("screen-chat")) openScreen("screen-chat");
  }
  function renderBond() {
    const xp = S.xp[current] || 0, l = levelOf(xp);
    const next = XP_AT[l + 1];
    const pct = next ? ((xp - XP_AT[l]) / (next - XP_AT[l])) * 100 : 100;
    $("#chat-bond").innerHTML = `💗 <b>${LEVELS[l]}</b><div class="bar"><i style="width:${pct}%"></i></div><small>${next ? `${next - xp} to ${LEVELS[l + 1]}` : "Max bond"}</small>`;
  }
  // {{char}} / {{user}} shown with real names, like SillyTavern
  const mac = (t, c) => String(t ?? "").replace(/\{\{char\}\}|<BOT>/gi, c?.name || "").replace(/\{\{user\}\}|<USER>/gi, S.persona.name || "You");
  const userWho = () => ({ name: S.persona.name || "You", emoji: "🙂", color: "#7a8a9a", image: S.persona.image });

  function mesHTML(m, i, c, isLast) {
    const who = m.role === "user" ? userWho() : c;
    const swipeable = isLast && m.role === "assistant";
    const n = m.swipes?.length || 1, sid = m.sid || 0;
    return `<div class="mes ${m.role}" data-i="${i}">
      <div class="mes-side">${avatar(who, "sm")}<small>#${i}</small></div>
      <div class="mes-main">
        <div class="mes-head"><b>${esc(who.name)}</b><small>${m.ts ? timeStr(m.ts) : ""}</small>
          <span class="mes-btns"><button data-a="edit" title="Edit">✏️</button><button data-a="copy" title="Copy">📋</button><button data-a="del" title="Delete">🗑️</button></span></div>
        <div class="mes-text">${fmt(mac(m.content, c))}</div>
        ${swipeable ? `<div class="swipes"><button data-a="left" ${sid > 0 ? "" : "disabled"} title="Previous swipe">‹</button><span>${sid + 1}/${n}</span><button data-a="right" title="Next swipe / new reply">›</button></div>` : ""}
      </div></div>`;
  }
  function renderMessages() {
    const c = charById(current), msgs = chatOf(current), box = $("#messages");
    box.innerHTML = msgs.map((m, i) => mesHTML(m, i, c, i === msgs.length - 1)).join("") ||
      `<div class="empty">Start the conversation. Type something below, or use ☰ → Impersonate.</div>`;
    box.scrollTop = box.scrollHeight;
  }
  const lastMesText = () => $("#messages .mes:last-of-type .mes-text");

  // message buttons (one listener for all messages)
  $("#messages").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-a]"); if (!b) return;
    const el = b.closest(".mes"), i = +el.dataset.i, msgs = chatOf(current), m = msgs[i];
    const a = b.dataset.a;
    if (a === "copy") { navigator.clipboard?.writeText(m.content); toast("Copied"); }
    if (a === "del") {
      if (busy) return;
      msgs.splice(i, 1); save(); renderMessages();
    }
    if (a === "edit") editMessage(el, m);
    if (a === "left") swipe(-1);
    if (a === "right") swipe(1);
  });
  function editMessage(el, m) {
    if (busy) return;
    const t = $(".mes-text", el);
    t.innerHTML = `<textarea class="mes-edit"></textarea><div class="edit-btns"><button class="btn small" data-e="ok">✔ Save</button><button class="btn ghost small" data-e="no">✖ Cancel</button></div>`;
    const ta = $("textarea", t); ta.value = m.content; ta.style.height = Math.min(400, ta.scrollHeight + 4) + "px"; ta.focus();
    $("[data-e=ok]", t).onclick = (e) => {
      e.stopPropagation();
      m.content = ta.value; if (m.swipes) m.swipes[m.sid || 0] = ta.value;
      save(); renderMessages();
    };
    $("[data-e=no]", t).onclick = (e) => { e.stopPropagation(); renderMessages(); };
  }

  // swipes: arrows, or drag the last reply left/right with a finger
  async function swipe(dir) {
    if (busy) return;
    const msgs = chatOf(current), m = msgs.at(-1);
    if (!m || m.role !== "assistant") return;
    ensureSwipes(m);
    if (dir < 0) { if (m.sid > 0) { m.sid--; m.content = m.swipes[m.sid]; save(); renderMessages(); } return; }
    if (m.sid < m.swipes.length - 1) { m.sid++; m.content = m.swipes[m.sid]; save(); renderMessages(); return; }
    if (m.greeting) return toast("That's the last greeting. Reply to start the story!");
    // past the last swipe: generate a new one
    const id = current, t = lastMesText();
    t.innerHTML = ""; t.classList.add("typing");
    $("#messages .mes:last-of-type .swipes span").textContent = `${m.swipes.length + 1}/${m.swipes.length + 1}`;
    const text = await generate2({ mode: "normal", history: plainHistory(id).slice(0, -1), onText: (x) => { t.classList.remove("typing"); t.innerHTML = fmt(x); } });
    if (text) { m.swipes.push(text); m.sid = m.swipes.length - 1; m.content = text; m.ts = Date.now(); save(); if (S.settings.tts) speak(text); }
    if (current === id) renderMessages();
  }
  let touchX = null, touchY = null;
  $("#messages").addEventListener("touchstart", (e) => {
    const el = e.target.closest(".mes.assistant");
    touchX = el && el === $("#messages .mes:last-of-type") && !e.target.closest("textarea") ? e.touches[0].clientX : null;
    touchY = e.touches[0].clientY;
  }, { passive: true });
  $("#messages").addEventListener("touchend", (e) => {
    if (touchX == null) return;
    const dx = e.changedTouches[0].clientX - touchX, dy = e.changedTouches[0].clientY - touchY;
    touchX = null;
    if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 2) swipe(dx < 0 ? 1 : -1);
  });

  // composer
  const input = $("#input");
  input.addEventListener("input", () => { input.style.height = "auto"; input.style.height = Math.min(input.scrollHeight, 160) + "px"; });
  input.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey && !matchMedia("(pointer: coarse)").matches) { e.preventDefault(); send(); } });
  $("#composer").addEventListener("submit", (e) => { e.preventDefault(); send(); });
  function setBusy(on) {
    busy = on;
    const b = $("#btn-send");
    b.textContent = on ? "■" : "➤"; b.title = on ? "Stop" : "Send"; b.classList.toggle("stop", on);
  }

  async function send() {
    if (busy) { aborter?.abort(); return; }
    const text = input.value.trim();
    const msgs = chatOf(current);
    if (text) {
      msgs.push({ id: uid(), role: "user", content: text, ts: Date.now() });
      input.value = ""; input.style.height = "auto";
    } else if (msgs.at(-1)?.role !== "user") return; // empty send: like ST, only replies if it's the AI's turn
    const before = levelOf(S.xp[current] || 0);
    if (text) S.xp[current] = (S.xp[current] || 0) + 1;
    save(); renderMessages(); renderBond();
    const ok = await newReply();
    const after = levelOf(S.xp[current] || 0);
    if (ok && after > before) levelUp(current, after);
  }
  async function newReply() {
    const id = current, c = charById(id), box = $("#messages");
    $(".empty", box)?.remove();
    const m = { id: uid(), role: "assistant", content: "", swipes: [""], sid: 0, ts: Date.now() };
    box.insertAdjacentHTML("beforeend", mesHTML(m, chatOf(id).length, c, false));
    const t = lastMesText(); t.classList.add("typing"); box.scrollTop = box.scrollHeight;
    const text = await generate2({ mode: "normal", history: plainHistory(id), onText: (x) => { t.classList.remove("typing"); t.innerHTML = fmt(x); if (current === id) box.scrollTop = box.scrollHeight; } });
    if (text) { m.content = text; m.swipes = [text]; chatOf(id).push(m); save(); if (S.settings.tts) speak(text); }
    if (current === id) renderMessages();
    return !!text;
  }
  async function continueLast() {
    if (busy) return;
    const id = current, m = chatOf(id).at(-1);
    if (!m || m.role !== "assistant") return toast("The last message isn't from the character, so there's nothing to continue. Send a message instead.");
    ensureSwipes(m);
    const base = m.content, t = lastMesText(), box = $("#messages");
    const text = await generate2({ mode: "continue", history: plainHistory(id), onText: (x) => { t.innerHTML = fmt(joinCont(base, x)); box.scrollTop = box.scrollHeight; } });
    if (text) { m.content = joinCont(base, text); m.swipes[m.sid] = m.content; save(); }
    if (current === id) renderMessages();
  }
  async function impersonate() {
    if (busy) return;
    const prev = input.value;
    input.value = ""; input.placeholder = "Writing as you…";
    const text = await generate2({ mode: "impersonate", history: plainHistory(current), onText: (x) => { input.value = x; input.dispatchEvent(new Event("input")); } });
    input.placeholder = "Message…";
    if (!text) input.value = prev;
    input.focus();
  }

  // streams a reply from the server; returns the text (partial text is kept if you press Stop)
  async function generate2({ mode, history, onText }) {
    const c = charById(current), id = current;
    setBusy(true); aborter = new AbortController();
    let text = "";
    try {
      const res = await api("/api/chat", {
        ...ctx(c), mode, gen: genForSend(), authorsNote: (S.notes || {})[id] || "", lore: activeLore(c, history),
        memories: (S.memories[id] || []).map((m) => `${m.title}: ${m.text}`), history,
      }, aborter.signal);
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "Server error");
      const reader = res.body.getReader(), dec = new TextDecoder();
      let buf = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let i;
        while ((i = buf.indexOf("\n\n")) >= 0) {
          const line = buf.slice(0, i).replace(/^data: /, ""); buf = buf.slice(i + 2);
          if (!line) continue;
          const ev = JSON.parse(line);
          if (ev.error) throw new Error(ev.error);
          if (ev.reset) { text = ""; onText(""); }
          if (ev.t) { text += ev.t; onText(mode === "continue" ? text : text.trimStart()); }
        }
      }
    } catch (err) {
      if (err.name !== "AbortError") toast(err.message || "Couldn't reach the server");
    }
    setBusy(false); aborter = null;
    return mode === "continue" ? text.trimEnd() : text.trim();
  }

  // ☰ chat menu
  $("#btn-menu").addEventListener("click", () => {
    if (busy) return toast("Wait for the reply to finish (or press ■ to stop it).");
    modal(`<h2>☰ Chat options</h2><div class="menu-list">
      <button data-m="regen">🔄 Regenerate <small>new version of the last reply (new swipe)</small></button>
      <button data-m="cont">➡️ Continue <small>make the last reply longer</small></button>
      <button data-m="imp">🎭 Impersonate <small>AI writes your next message for you</small></button>
      <button data-m="note">📝 Author's Note <small>${(S.notes || {})[current] ? "on" : "off"}: steer the story</small></button>
      <button data-m="new">🆕 Start new chat <small>bond and memories stay</small></button>
      <button data-m="prof">👤 Character profile</button>
      </div><button class="btn ghost" data-ok>Close</button>`);
    $$("#modal-box [data-m]").forEach((b) => b.onclick = () => {
      const k = b.dataset.m; closeModal();
      if (k === "regen") { const m = chatOf(current).at(-1); if (m?.role === "assistant" && !m.greeting) { ensureSwipes(m); m.sid = m.swipes.length - 1; swipe(1); } else send(); }
      if (k === "cont") continueLast();
      if (k === "imp") impersonate();
      if (k === "note") authorsNote();
      if (k === "new") confirmNewChat();
      if (k === "prof") openProfile(current);
    });
  });
  function authorsNote() {
    S.notes ||= {};
    modal(`<h2>📝 Author's Note</h2><p class="hint">Hidden instructions added near the end of every request for this chat, e.g. "Sebastian is jealous today" or "Write slow, sensory scenes". Leave empty to turn off.</p>
      <label><textarea id="an-text" rows="5"></textarea></label><button class="btn" id="an-ok">Save</button> <button class="btn ghost" data-ok>Cancel</button>`);
    $("#an-text").value = S.notes[current] || "";
    $("#an-ok").onclick = () => { S.notes[current] = $("#an-text").value.trim(); save(); closeModal(); toast(S.notes[current] ? "Author's note on" : "Author's note off"); };
  }
  function confirmNewChat() {
    const c = charById(current);
    modal(`<p>Start a new chat with ${esc(c.name)}? The current chat will be erased (export a backup first if you want to keep it). Bond and memory cards stay.</p>
      <div class="prof-actions" style="justify-content:center"><button class="btn danger" id="nc-yes">Start new chat</button><button class="btn ghost" data-ok>Cancel</button></div>`);
    $("#nc-yes").onclick = () => { startChat(current); closeModal(); renderMessages(); };
  }

  async function levelUp(id, level) {
    const c = charById(id);
    modal(`<h2>💗 ${esc(LEVELS[level])}!</h2><p class="hint">You and ${esc(c.name)} grew closer. A memory card is being made…</p>`);
    try {
      const { text } = await generate({ kind: "memory", ...ctx(c), level, history: plainHistory(id) });
      const [title, ...rest] = text.split("\n");
      const card = { id: uid(), level, title: title.replace(/^[#*\s"]+|[*"\s]+$/g, ""), text: rest.join("\n").trim(), ts: Date.now() };
      (S.memories[id] ||= []).push(card); save();
      modal(`<h2>💗 ${esc(LEVELS[level])}!</h2><p class="hint">New memory card unlocked</p>${memCard(card, c)}<button class="btn" data-ok>Keep it</button>`);
    } catch (err) {
      modal(`<h2>💗 ${esc(LEVELS[level])}!</h2><p class="hint">You and ${esc(c.name)} grew closer.</p><button class="btn" data-ok>Yay</button>`);
    }
  }
  function memCard(m, c) {
    return `<div class="mem-card" style="--c1:${c.color || "#e0789a"}"><b>${esc(m.title)}</b><small>${LEVELS[m.level]} · ${new Date(m.ts).toLocaleDateString()}</small><p>${fmt(m.text)}</p></div>`;
  }

  // ---------- voice ----------
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  let rec = null;
  $("#btn-mic").addEventListener("click", () => {
    if (!SR) return toast("Voice input isn't supported in this browser (try Chrome).");
    if (rec) { rec.stop(); return; }
    rec = new SR(); rec.lang = navigator.language || "en-US"; rec.interimResults = true;
    const base = input.value ? input.value + " " : "";
    rec.onresult = (e) => { input.value = base + [...e.results].map((r) => r[0].transcript).join(""); input.dispatchEvent(new Event("input")); };
    rec.onend = () => { rec = null; $("#btn-mic").classList.remove("listening"); };
    rec.onerror = (e) => toast("Mic: " + e.error);
    $("#btn-mic").classList.add("listening"); rec.start();
  });
  function speak(text, force) {
    if (!("speechSynthesis" in window) || (!S.settings.tts && !force)) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text.replace(/\*[^*]+\*/g, " "));
    speechSynthesis.speak(u);
  }

  // ---------- profile ----------
  $("#btn-char-profile").addEventListener("click", () => openProfile(current));
  function openProfile(id) {
    const c = charById(id), xp = S.xp[id] || 0, l = levelOf(xp);
    const mems = S.memories[id] || [];
    const diaries = S.diaries[id] || [];
    $("#prof-title").textContent = c.name;
    $("#profile-body").innerHTML = `
      <div class="prof-head">${avatar(c, "big")}<h2>${esc(c.name)}</h2><p>${esc(c.tagline || "")}</p>
        ${c.tags?.length ? `<div class="tag-row">${c.tags.map((t) => `<span class="tag">${esc(t)}</span>`).join("")}</div>` : ""}</div>
      ${c.storyTitle ? `<div class="card"><h2>📖 ${esc(c.storyTitle)}</h2><p class="hint">Story opening</p><p style="white-space:pre-wrap">${fmt(mac(c.greeting || "", c))}</p></div>` : ""}
      <div class="card"><h2>Bond</h2><p class="hint">${xp} messages together</p>
        <div class="stage-list">${LEVELS.map((n, i) => `<span class="stage ${i <= l ? "on" : ""}">${n}</span>`).join("")}</div></div>
      <div class="card"><h2>Memory cards</h2>
        ${mems.slice().reverse().map((m) => memCard(m, c)).join("") || ""}
        ${l < LEVELS.length - 1 ? `<div class="mem-card locked">🔒 Next card at ${LEVELS[l + 1]}</div>` : ""}</div>
      <div class="card"><h2>${esc(c.name)}'s diary</h2><p class="hint">What they write about you after you talk.</p>
        <button class="btn small" id="btn-diary">✍️ Write tonight's entry</button><div style="height:10px"></div>
        ${diaries.slice().reverse().map((d) => `<div class="diary"><small>${new Date(d.ts).toLocaleString()}</small>${esc(d.text)}</div>`).join("")}</div>
      <div class="card"><h2>About</h2><p style="white-space:pre-wrap">${esc(c.personality || "")}</p>
        <div class="prof-actions"><button class="btn ghost small" id="btn-edit">Edit</button>
        <button class="btn ghost small" id="btn-clear">Clear chat</button>
        <button class="btn danger small" id="btn-del">Delete character</button></div></div>`;
    $("#btn-diary").onclick = async (e) => {
      if (chatOf(id).filter((m) => m.role === "user").length < 3) return toast("Chat a little more first. They need something to write about!");
      e.target.disabled = true; e.target.textContent = "Writing…";
      try {
        const { text } = await generate({ kind: "diary", ...ctx(c), history: plainHistory(id) });
        (S.diaries[id] ||= []).push({ text, ts: Date.now() }); save(); openProfile(id);
      } catch (err) { toast(err.message); e.target.disabled = false; e.target.textContent = "✍️ Write tonight's entry"; }
    };
    $("#btn-edit").onclick = () => openEditor(id);
    $("#btn-clear").onclick = () => {
      modal(`<p>Clear the whole chat with ${esc(c.name)}? Bond, memory cards and diary stay.</p><div class="prof-actions" style="justify-content:center"><button class="btn danger" id="cc-yes">Clear</button><button class="btn ghost" data-ok>Cancel</button></div>`);
      $("#cc-yes").onclick = () => { S.chats[id] = []; save(); closeModal(); if (current === id) openChat(id); toast("Chat cleared"); };
    };
    $("#btn-del").onclick = () => confirmDeleteChar(id);
    if (!stack.includes("screen-profile")) openScreen("screen-profile");
  }

  // ---------- editor ----------
  let editing = null, editImage = null;
  $("#btn-new-char").addEventListener("click", () => openEditor(null));
  function openEditor(id) {
    editing = id; const c = id ? charById(id) : { emoji: "🌸", color: "#f4a7b9" };
    editImage = c.image || null;
    $("#edit-title").textContent = id ? "Edit " + c.name : "New character";
    $("#e-name").value = c.name || ""; $("#e-tagline").value = c.tagline || ""; $("#e-personality").value = c.personality || "";
    $("#e-scenario").value = c.scenario || ""; $("#e-greeting").value = c.greeting || ""; $("#e-style").value = c.style || "";
    $("#e-story").value = c.storyTitle || ""; $("#e-tags").value = (c.tags || []).join(", ");
    $("#e-mode").value = c.mode || (c.storyTitle ? "story" : "chat"); $("#e-examples").value = c.examples || "";
    $("#e-books").innerHTML = S.lorebooks.map((b) => `<label class="row"><input type="checkbox" value="${b.id}" ${(c.lorebooks || []).includes(b.id) ? "checked" : ""} /> 📖 ${esc(b.name)}${b.global ? " (global)" : ""}</label>`).join("")
      || `<span class="hint">No lorebooks yet: make one in the 📚 Lore tab.</span>`;
    $("#e-emoji").value = c.emoji || ""; $("#e-color").value = c.color || "#f4a7b9"; $("#e-idea").value = "";
    previewAvatar();
    if (!stack.includes("screen-edit")) openScreen("screen-edit");
  }
  function previewAvatar() {
    $("#e-avatar-preview").outerHTML = avatar({ image: editImage, emoji: $("#e-emoji").value, color: $("#e-color").value, name: $("#e-name").value }, "big").replace('class="avatar big"', 'class="avatar big" id="e-avatar-preview"');
  }
  ["#e-emoji", "#e-color"].forEach((s) => $(s).addEventListener("input", previewAvatar));
  $("#e-image").addEventListener("change", async (e) => {
    const f = e.target.files[0]; if (!f) return;
    editImage = await shrink(f, 256); previewAvatar();
  });
  function shrink(file, size) {
    return new Promise((ok, bad) => {
      const img = new Image();
      img.onload = () => {
        const cv = document.createElement("canvas"); cv.width = cv.height = size;
        const s = Math.min(img.width, img.height);
        cv.getContext("2d").drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size);
        ok(cv.toDataURL("image/jpeg", 0.85)); URL.revokeObjectURL(img.src);
      };
      img.onerror = bad; img.src = URL.createObjectURL(file);
    });
  }
  $("#btn-ai-fill").addEventListener("click", async (e) => {
    const b = e.target; b.disabled = true; b.textContent = "…";
    try {
      const { data } = await generate({ kind: "character", idea: $("#e-idea").value, model: S.settings.model || "" });
      $("#e-name").value = data.name; $("#e-tagline").value = data.tagline; $("#e-personality").value = data.personality;
      $("#e-story").value = data.storyTitle || ""; if (data.storyTitle) $("#e-mode").value = "story"; $("#e-tags").value = Array.isArray(data.tags) ? data.tags.join(", ") : data.tags || "";
      $("#e-scenario").value = data.scenario; $("#e-greeting").value = data.greeting; $("#e-emoji").value = data.emoji;
      previewAvatar(); toast("Drafted! Tweak anything, then save.");
    } catch (err) { toast(err.message); }
    b.disabled = false; b.textContent = "Go";
  });
  $("#edit-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const data = {
      name: $("#e-name").value.trim(), tagline: $("#e-tagline").value.trim(), personality: $("#e-personality").value.trim(),
      scenario: $("#e-scenario").value.trim(), greeting: $("#e-greeting").value.trim(), style: $("#e-style").value.trim(),
      mode: $("#e-mode").value, examples: $("#e-examples").value.trim(), edited: true,
      lorebooks: $$("#e-books input:checked").map((x) => x.value),
      storyTitle: $("#e-story").value.trim(), tags: $("#e-tags").value.split(",").map((t) => t.trim()).filter(Boolean).slice(0, 6),
      emoji: $("#e-emoji").value.trim(), color: $("#e-color").value, image: editImage,
    };
    if (!data.name) return toast("Give them a name");
    if (editing) Object.assign(charById(editing), data);
    else { const c = { id: uid(), ...data }; S.characters.push(c); editing = c.id; }
    save(); toast("Saved");
    const id = editing;
    while (stack.length) closeScreen();
    openChat(id);
  });

  // ---------- moments ----------
  function renderMoments() {
    const list = S.moments.filter((m) => charById(m.charId)).sort((a, b) => b.ts - a.ts);
    $("#moment-list").innerHTML = list.map((m) => {
      const c = charById(m.charId);
      return `<div class="moment" data-mid="${m.id}"><div class="moment-head">${avatar(c, "sm")}<div><b>${esc(c.name)}</b><small>${ago(m.ts)}</small></div></div>
        <p>${fmt(m.text)}</p>
        <div class="moment-bar"><button data-like class="${m.liked ? "liked" : ""}">${m.liked ? "♥" : "♡"} Like</button><button data-chat>💬 Chat</button></div>
        ${m.comments?.length ? `<div class="comments">${m.comments.map((x) => `<div><b>${esc(x.who)}:</b> ${fmt(x.text)}</div>`).join("")}</div>` : ""}
        <form class="comment-box"><input placeholder="Comment…" maxlength="300" /><button class="btn small">Send</button></form></div>`;
    }).join("") || `<div class="empty">No posts yet.<br>Tap ↻ and your characters will share what they're up to.</div>`;
    $$("#moment-list .moment").forEach((el) => {
      const m = S.moments.find((x) => x.id === el.dataset.mid);
      $("[data-like]", el).onclick = () => { m.liked = !m.liked; save(); renderMoments(); };
      $("[data-chat]", el).onclick = () => openChat(m.charId);
      $("form", el).onsubmit = async (e) => {
        e.preventDefault();
        const inp = $("input", el), comment = inp.value.trim(); if (!comment) return;
        (m.comments ||= []).push({ who: S.persona.name || "You", text: comment }); save(); renderMoments();
        const c = charById(m.charId);
        try {
          const { text } = await generate({ kind: "comment", ...ctx(c), text: { post: m.text, comment } });
          m.comments.push({ who: c.name, text }); save(); renderMoments();
        } catch (err) { toast(err.message); }
      };
    });
  }
  $("#btn-refresh-moments").addEventListener("click", async (e) => {
    const b = e.currentTarget; if (b.disabled) return;
    b.disabled = true; b.textContent = "…";
    // up to three characters post, those you've talked to most recently first
    const picks = S.characters.slice().sort((a, b) => lastTs(b) - lastTs(a) || Math.random() - .5).slice(0, 3);
    const results = await Promise.allSettled(picks.map((c) => generate({ kind: "moment", ...ctx(c), history: plainHistory(c.id).slice(-12) })
      .then(({ text }) => S.moments.push({ id: uid(), charId: c.id, text, ts: Date.now(), liked: false, comments: [] }))));
    const failed = results.find((r) => r.status === "rejected");
    if (failed) toast(failed.reason.message);
    S.moments = S.moments.sort((a, b) => b.ts - a.ts).slice(0, 60);
    save(); renderMoments(); b.disabled = false; b.textContent = "↻";
  });

  // ---------- me ----------
  function renderMe() {
    $("#p-name").value = S.persona.name || ""; $("#p-bio").value = S.persona.bio || "";
    $("#s-tts").checked = !!S.settings.tts; $("#s-key").value = S.settings.appKey || ""; $("#s-model").value = S.settings.model || "";
    renderGen();
  }
  $("#btn-save-persona").onclick = () => { S.persona = { name: $("#p-name").value.trim(), bio: $("#p-bio").value.trim() }; save(); toast("Persona saved"); };
  $("#btn-save-settings").onclick = () => { S.settings.tts = $("#s-tts").checked; S.settings.appKey = $("#s-key").value; S.settings.model = $("#s-model").value.trim(); save(); toast("Settings saved"); };


  // ---------- presets (SillyTavern-style) ----------
  const GEN_FIELDS = ["temperature", "maxTokens", "context", "topP", "topK", "minP", "repPen", "freqPen", "presPen", "systemPrompt", "pm"];
  const BUILTIN_PRESETS = [
    { id: "p-default", builtin: true, name: "Sorbet Default", temperature: 0.9, maxTokens: 800, context: 60 },
    { id: "p-creative", builtin: true, name: "Creative", temperature: 1.15, maxTokens: 900, context: 60, topP: 0.95, freqPen: 0.3, presPen: 0.3 },
    { id: "p-stable", builtin: true, name: "Stable & coherent", temperature: 0.7, maxTokens: 700, context: 80, topP: 0.9 },
    { id: "p-short", builtin: true, name: "Short & snappy", temperature: 0.9, maxTokens: 250, context: 60 },
    { id: "p-novel", builtin: true, name: "Long novel-style RP", temperature: 0.95, maxTokens: 1600, context: 100, topP: 0.95, freqPen: 0.2,
      systemPrompt: "You are {{char}} in an ongoing, immersive fictional roleplay with {{user}}. Write {{char}}'s next reply as rich, novel-quality prose: vivid sensory detail, body language, inner tension and natural dialogue in quotes. Keep {{char}} true to their personality and the story so far, advance the plot with new events and choices, and end at a moment that invites {{user}} to act. Never write {{user}}'s actions, words or thoughts." },
  ];
  S.presets ||= [];
  const allPresets = () => [...BUILTIN_PRESETS, ...S.presets];
  const presetById = (id) => allPresets().find((p) => p.id === id);
  const blankGen = () => Object.fromEntries(GEN_FIELDS.map((k) => [k, ""]));
  function applyPreset(p) {
    S.settings.gen = { ...blankGen(), ...JSON.parse(JSON.stringify(Object.fromEntries(GEN_FIELDS.filter((k) => k in p).map((k) => [k, p[k]])))) };
    if (!S.settings.gen.pm) delete S.settings.gen.pm;
    S.settings.presetId = p.id;
  }
  const gfield = { temperature: "#g-temp", maxTokens: "#g-max", context: "#g-ctx", topP: "#g-topp", topK: "#g-topk", minP: "#g-minp", repPen: "#g-rep", freqPen: "#g-freq", presPen: "#g-pres", systemPrompt: "#g-sys" };
  function renderGen() {
    const g = gen();
    $("#g-preset").innerHTML = allPresets().map((p) => `<option value="${p.id}">${p.builtin ? "⭐ " : ""}${esc(p.name)}</option>`).join("");
    $("#g-preset").value = S.settings.presetId || "p-default";
    for (const [k, sel] of Object.entries(gfield)) $(sel).value = g[k] ?? "";
    $("#g-temp-v").textContent = g.temperature;
    renderPM();
  }
  function readGen() {
    const out = {};
    for (const [k, sel] of Object.entries(gfield)) {
      const v = $(sel).value;
      out[k] = k === "systemPrompt" ? v.trim() : v === "" ? "" : +v;
    }
    out.maxTokens ||= 800; out.context ||= 60;
    if (gen().pm) out.pm = gen().pm;
    return out;
  }
  // settings save themselves as you change them
  Object.values(gfield).forEach((sel) => $(sel).addEventListener("change", () => { S.settings.gen = readGen(); save(); }));
  $("#g-temp").oninput = () => { $("#g-temp-v").textContent = $("#g-temp").value; };
  $("#g-preset").onchange = () => { applyPreset(presetById($("#g-preset").value)); save(); renderGen(); toast("Preset loaded"); };
  $("#btn-preset-save").onclick = () => {
    const p = presetById($("#g-preset").value);
    if (!p || p.builtin) return $("#btn-preset-new").click();
    Object.assign(p, JSON.parse(JSON.stringify(readGen()))); S.settings.gen = readGen(); save(); toast(`Saved "${p.name}"`);
  };
  $("#btn-preset-new").onclick = () => {
    modal(`<h2>Save preset</h2><label><input id="pn-name" maxlength="60" placeholder="Preset name" /></label><button class="btn" id="pn-ok">Save</button> <button class="btn ghost" data-ok>Cancel</button>`);
    $("#pn-ok").onclick = () => {
      const name = $("#pn-name").value.trim(); if (!name) return;
      const p = { id: uid(), name, ...JSON.parse(JSON.stringify(readGen())) }; S.presets.push(p); S.settings.presetId = p.id; S.settings.gen = readGen();
      save(); closeModal(); renderGen(); toast(`Saved "${name}"`);
    };
  };
  $("#btn-preset-del").onclick = () => {
    const p = presetById($("#g-preset").value);
    if (!p || p.builtin) return toast("Built-in presets can't be deleted");
    S.presets = S.presets.filter((x) => x.id !== p.id); applyPreset(BUILTIN_PRESETS[0]); save(); renderGen(); toast("Preset deleted");
  };
  $("#btn-preset-export").onclick = () => {
    const p = { ...(presetById($("#g-preset").value) || {}), ...readGen() };
    download(`${p.name || "preset"}.json`, { sorbetPreset: 1, name: p.name, ...Object.fromEntries(GEN_FIELDS.map((k) => [k, p[k]])) });
  };
  $("#preset-import").onchange = async (e) => {
    const f = e.target.files[0]; e.target.value = ""; if (!f) return;
    try {
      const j = JSON.parse(await f.text());
      // accepts Sorbet presets and SillyTavern text-completion / chat-completion presets
      const pick = (...ks) => { for (const k of ks) if (j[k] != null && j[k] !== "") return j[k]; return ""; };
      const zeroOff = (v, off) => (v === "" || +v === off ? "" : v); // ST uses 0 / 1 to mean "off"
      const p = {
        id: uid(), name: j.name || f.name.replace(/\.json$/i, ""),
        temperature: pick("temperature", "temp") || 0.9, maxTokens: pick("maxTokens", "openai_max_tokens", "genamt", "max_length") || 800,
        context: pick("context") || (j.openai_max_context ? Math.min(300, Math.max(20, Math.round(j.openai_max_context / 250))) : 60),
        topP: zeroOff(pick("topP", "top_p"), 1), topK: zeroOff(pick("topK", "top_k"), 0), minP: zeroOff(pick("minP", "min_p"), 0),
        repPen: zeroOff(pick("repPen", "rep_pen", "repetition_penalty"), 1), freqPen: zeroOff(pick("freqPen", "freq_pen", "frequency_penalty"), 0),
        presPen: zeroOff(pick("presPen", "presence_pen", "presence_penalty"), 0), systemPrompt: pick("systemPrompt", "system_prompt", "main_prompt") ||
          (Array.isArray(j.prompts) ? (j.prompts.find((x) => x.identifier === "main")?.content || "") : ""),
      };
      if (j.pm) p.pm = j.pm;
      else if (Array.isArray(j.prompts) && Array.isArray(j.prompt_order)) {
        // SillyTavern Prompt Manager: keep every block, its order and its on/off switch
        const ord = j.prompt_order.reduce((a, b) => ((b.order || []).length > (a.order || []).length ? b : a), {}).order || [];
        p.pm = {
          prompts: j.prompts.map((x) => ({ identifier: x.identifier, name: x.name || x.identifier, role: x.role || "system", content: x.content || "",
            marker: !!x.marker, injection_position: x.injection_position || 0, injection_depth: x.injection_depth ?? 4, injection_order: x.injection_order ?? 100 })),
          order: ord.map((e) => ({ identifier: e.identifier, enabled: e.enabled !== false })),
          impersonation: j.impersonation_prompt || "", continueNudge: j.continue_nudge_prompt || "", continuePrefill: !!j.continue_prefill,
          scenarioFormat: j.scenario_format || "", wiFormat: j.wi_format || "",
        };
        p.systemPrompt = "";
      }
      S.presets.push(p); applyPreset(p); save(); renderGen();
      toast(`Imported preset "${p.name}"${p.pm ? ` with ${p.pm.order.filter((e) => e.enabled).length}/${p.pm.order.length} prompts on` : ""}`);
    } catch { toast("That file isn't a preset"); }
  };
  // ---------- prompt manager (toggle / edit the blocks of an ST preset) ----------
  const MARKERS = { chatHistory: "Chat History", worldInfoBefore: "Lorebook (before)", worldInfoAfter: "Lorebook (after)", charDescription: "Character description",
    charPersonality: "Character personality", scenario: "Scenario", personaDescription: "Your persona", dialogueExamples: "Example dialogue" };
  function renderPM() {
    const pm = gen().pm, box = $("#pm-box");
    if (!pm) { box.innerHTML = ""; $("#g-sys").closest("label").style.display = ""; return; }
    $("#g-sys").closest("label").style.display = "none"; // the preset's own prompts are used instead
    const byId = Object.fromEntries(pm.prompts.map((x) => [x.identifier, x]));
    const on = pm.order.filter((e) => e.enabled).length;
    box.innerHTML = `<h3>🧩 Prompt Manager <small>${on}/${pm.order.length} on</small></h3>
      <p class="hint">Like SillyTavern: switch blocks on/off, tap a name to read or edit it. Changes save to the current settings; press 💾 Save to keep them in the preset.</p>
      <div class="pm-list">${pm.order.map((e, i) => {
        const x = byId[e.identifier] || { name: e.identifier };
        const tag = x.marker ? `<span class="pm-tag">slot: ${esc(MARKERS[e.identifier] || e.identifier)}</span>` : +x.injection_position === 1 ? `<span class="pm-tag">in chat @${x.injection_depth}</span>` : x.role !== "system" ? `<span class="pm-tag">${esc(x.role)}</span>` : "";
        return `<div class="pm-row ${e.enabled ? "" : "off"}" data-i="${i}"><input type="checkbox" ${e.enabled ? "checked" : ""} /><button class="pm-name">${esc(x.name)}</button>${tag}</div>`;
      }).join("")}</div>
      <button class="btn ghost small" id="btn-pm-remove">Remove prompt manager (use the simple system prompt)</button>`;
    $$("#pm-box .pm-row").forEach((row) => {
      const e = pm.order[+row.dataset.i];
      $("input", row).onchange = (ev) => { e.enabled = ev.target.checked; row.classList.toggle("off", !e.enabled); save(); $("#pm-box h3 small").textContent = `${pm.order.filter((x) => x.enabled).length}/${pm.order.length} on`; };
      $(".pm-name", row).onclick = () => {
        const x = byId[e.identifier];
        if (!x || x.marker) return toast(x ? `This is where Sorbet puts the ${MARKERS[e.identifier] || "content"}.` : "Missing prompt");
        modal(`<h2>${esc(x.name)}</h2><p class="hint">Role: ${esc(x.role)}${+x.injection_position === 1 ? ` · inserted in the chat at depth ${x.injection_depth}` : ""}</p>
          <label><textarea id="pm-text" rows="14"></textarea></label><button class="btn" id="pm-ok">Save</button> <button class="btn ghost" data-ok>Cancel</button>`);
        $("#pm-text").value = x.content;
        $("#pm-ok").onclick = () => { x.content = $("#pm-text").value; save(); closeModal(); toast("Prompt saved"); };
      };
    });
    $("#btn-pm-remove").onclick = () => { delete S.settings.gen.pm; save(); renderGen(); toast("Prompt manager removed from current settings"); };
  }
  // only the switched-on blocks are sent with each message
  function genForSend() {
    const g = { ...gen() };
    if (g.pm) {
      const order = g.pm.order.filter((e) => e.enabled);
      const ids = new Set(order.map((e) => e.identifier));
      g.pm = { ...g.pm, order, prompts: g.pm.prompts.filter((x) => ids.has(x.identifier)) };
    }
    return g;
  }

  function download(name, obj) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(obj, null, 2)], { type: "application/json" }));
    a.download = name.replace(/[\\/:*?"<>|]/g, "_"); a.click();
  }

  // ---------- lorebooks (SillyTavern World Info) ----------
  S.lorebooks ||= [];
  S.loreSettings ||= { depth: 6, budget: 8000 };
  const bookById = (id) => S.lorebooks.find((b) => b.id === id);
  const keyList = (k) => String(k || "").split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);

  // which lore entries apply right now: constant ones, plus any whose keyword appears in the recent chat
  function activeLore(c, history, extra = "") {
    const books = S.lorebooks.filter((b) => b.global || (c.lorebooks || []).includes(b.id));
    if (!books.length) return [];
    const text = (history.slice(-(S.loreSettings.depth || 6)).map((m) => m.content).join("\n") + "\n" + extra).toLowerCase();
    const out = []; let used = 0;
    for (const b of books) for (const e of b.entries) {
      if (e.enabled === false || !e.content?.trim()) continue;
      if (!e.constant && !keyList(e.keys).some((k) => text.includes(k))) continue;
      if (used + e.content.length > (S.loreSettings.budget || 8000)) continue;
      used += e.content.length; out.push(e.content.trim());
    }
    return out;
  }

  function renderLore() {
    $("#lore-depth").value = S.loreSettings.depth; $("#lore-budget").value = S.loreSettings.budget;
    $("#book-list").innerHTML = S.lorebooks.map((b) => {
      const users = S.characters.filter((c) => (c.lorebooks || []).includes(b.id)).map((c) => c.name);
      return `<div class="card book-row" data-id="${b.id}"><div><b>📖 ${esc(b.name)}</b><small>${b.entries.length} entries · ${b.global ? "🌍 Global" : users.length ? "for " + esc(users.join(", ")) : "not attached to anyone"}</small></div><span>›</span></div>`;
    }).join("") || `<div class="empty">No lorebooks yet.<br>Tap ＋ to make one, or 📥 to import a SillyTavern World Info file.</div>`;
    $$("#book-list .book-row").forEach((r) => r.onclick = () => openBook(r.dataset.id));
  }
  $("#btn-lore-settings").onclick = () => {
    S.loreSettings = { depth: Math.max(1, +$("#lore-depth").value || 6), budget: Math.max(500, +$("#lore-budget").value || 8000) };
    save(); toast("Lore settings saved");
  };
  $("#btn-new-book").onclick = () => {
    const b = { id: uid(), name: "New lorebook", global: false, entries: [{ id: uid(), keys: "", content: "", enabled: true, constant: false, comment: "" }] };
    S.lorebooks.push(b); save(); openBook(b.id);
  };

  let bookId = null;
  function openBook(id) {
    bookId = id; const b = bookById(id);
    $("#book-title").textContent = b.name; $("#b-name").value = b.name; $("#b-global").checked = !!b.global;
    renderEntries();
    if (!stack.includes("screen-book")) openScreen("screen-book");
  }
  function renderEntries() {
    const b = bookById(bookId);
    $("#entry-list").innerHTML = b.entries.map((e, i) => `
      <div class="card entry ${e.enabled === false ? "off" : ""}" data-i="${i}">
        <div class="row"><input class="e-title" placeholder="Entry name (just for you)" value="${esc(e.comment || "")}" />
          <button class="icon-btn small-icon" data-x="del" title="Delete entry">🗑️</button></div>
        <label>Keywords (comma separated)<input class="e-keys" placeholder="Marco, driver, the car" value="${esc(e.keys || "")}" /></label>
        <label>Content<textarea class="e-content" rows="4" placeholder="What the AI should know when this comes up…">${esc(e.content || "")}</textarea></label>
        <div class="row gap wrap"><label class="row"><input type="checkbox" class="e-on" ${e.enabled === false ? "" : "checked"} /> Enabled</label>
          <label class="row"><input type="checkbox" class="e-const" ${e.constant ? "checked" : ""} /> 🔵 Always on (no keyword needed)</label></div>
      </div>`).join("") || `<p class="hint">No entries yet.</p>`;
    $$("#entry-list .entry").forEach((el) => {
      const e = b.entries[+el.dataset.i];
      const upd = () => {
        e.comment = $(".e-title", el).value; e.keys = $(".e-keys", el).value; e.content = $(".e-content", el).value;
        e.enabled = $(".e-on", el).checked; e.constant = $(".e-const", el).checked; el.classList.toggle("off", !e.enabled); save();
      };
      $$("input, textarea", el).forEach((x) => x.addEventListener("change", upd));
      $("[data-x=del]", el).onclick = () => { b.entries.splice(+el.dataset.i, 1); save(); renderEntries(); };
    });
  }
  $("#b-name").addEventListener("change", () => { const b = bookById(bookId); b.name = $("#b-name").value.trim() || "Lorebook"; $("#book-title").textContent = b.name; save(); });
  $("#b-global").addEventListener("change", () => { bookById(bookId).global = $("#b-global").checked; save(); });
  $("#btn-add-entry").onclick = () => {
    bookById(bookId).entries.push({ id: uid(), keys: "", content: "", enabled: true, constant: false, comment: "" });
    save(); renderEntries(); $("#entry-list .entry:last-child .e-keys")?.focus();
  };
  $("#btn-book-menu").onclick = () => {
    const b = bookById(bookId);
    modal(`<h2>📖 ${esc(b.name)}</h2><div class="menu-list">
      <button data-b="export">⬇️ Export <small>SillyTavern World Info format</small></button>
      <button data-b="del">🗑️ Delete lorebook</button></div><button class="btn ghost" data-ok>Close</button>`);
    $("[data-b=export]").onclick = () => { closeModal(); download(`${b.name}.json`, toWorldInfo(b)); };
    $("[data-b=del]").onclick = () => {
      modal(`<p>Delete the lorebook "${esc(b.name)}" and all ${b.entries.length} entries?</p><div class="prof-actions" style="justify-content:center"><button class="btn danger" id="bd-yes">Delete</button><button class="btn ghost" data-ok>Cancel</button></div>`);
      $("#bd-yes").onclick = () => {
        S.lorebooks = S.lorebooks.filter((x) => x.id !== b.id);
        S.characters.forEach((c) => { if (c.lorebooks) c.lorebooks = c.lorebooks.filter((x) => x !== b.id); });
        save(); closeModal(); closeScreen();
      };
    };
  };
  function toWorldInfo(b) {
    const entries = {};
    b.entries.forEach((e, i) => { entries[i] = { uid: i, key: keyList(e.keys).length ? e.keys.split(",").map((k) => k.trim()).filter(Boolean) : [], keysecondary: [], comment: e.comment || "", content: e.content || "", constant: !!e.constant, disable: e.enabled === false, order: 100, position: 0, selective: false }; });
    return { name: b.name, entries };
  }
  // ST World Info ({entries:{...}}) or a card's character_book ({entries:[...]}) -> Sorbet lorebook
  function fromBook(raw, name) {
    const list = Array.isArray(raw.entries) ? raw.entries : Object.values(raw.entries || {});
    return {
      id: uid(), name: raw.name || name || "Imported lorebook", global: false,
      entries: list.map((e) => ({
        id: uid(), comment: e.comment || e.name || "",
        keys: [...(e.key || e.keys || []), ...(e.keysecondary || e.secondary_keys || [])].join(", "),
        content: e.content || "", constant: !!e.constant, enabled: !(e.disable || e.enabled === false),
      })),
    };
  }
  $("#lore-import").onchange = async (e) => {
    const f = e.target.files[0]; e.target.value = ""; if (!f) return;
    try {
      const isPng = /\.png$/i.test(f.name) || f.type === "image/png";
      const raw = isPng ? pngCardData(new Uint8Array(await f.arrayBuffer())) : JSON.parse(await f.text());
      const src = raw.entries ? raw : (raw.data || raw).character_book;
      if (!src) throw new Error("no lorebook found in that file");
      const b = fromBook(src, (raw.data || raw).name ? `${(raw.data || raw).name}'s lore` : f.name.replace(/\.(json|png)$/i, ""));
      S.lorebooks.push(b); save(); renderLore(); toast(`Imported "${b.name}" (${b.entries.length} entries). Make it Global or attach it to a character.`);
    } catch (err) { toast("Import failed: " + err.message); }
  };

  // ---------- character management ----------
  function charMenu(id) {
    const c = charById(id);
    modal(`<h2>${esc(c.name)}</h2><div class="menu-list">
      <button data-c="edit">✏️ Edit character</button>
      <button data-c="dup">📄 Duplicate</button>
      <button data-c="export">⬇️ Export card <small>SillyTavern JSON</small></button>
      <button data-c="del">🗑️ Delete character</button></div><button class="btn ghost" data-ok>Close</button>`);
    $("[data-c=edit]").onclick = () => { closeModal(); openEditor(id); };
    $("[data-c=dup]").onclick = () => {
      const copy = JSON.parse(JSON.stringify(c)); Object.assign(copy, { id: uid(), name: c.name + " (copy)", builtin: false, v: undefined });
      S.characters.push(copy); save(); closeModal(); renderAll(); toast("Duplicated");
    };
    $("[data-c=export]").onclick = () => { closeModal(); download(`${c.name}.json`, toCard(c)); };
    $("[data-c=del]").onclick = () => confirmDeleteChar(id);
  }
  function confirmDeleteChar(id) {
    const c = charById(id);
    modal(`<p>Delete ${esc(c.name)} and their chat, bond, memory cards and diary? This can't be undone.</p><div class="prof-actions" style="justify-content:center"><button class="btn danger" id="dc-yes">Delete</button><button class="btn ghost" data-ok>Cancel</button></div>`);
    $("#dc-yes").onclick = () => {
      S.characters = S.characters.filter((x) => x.id !== id);
      ["chats", "xp", "memories", "diaries"].forEach((k) => delete S[k][id]);
      S.moments = S.moments.filter((m) => m.charId !== id);
      if (STARTERS.some((x) => x.id === id) && !S.removedStarters.includes(id)) S.removedStarters.push(id);
      save(); closeModal(); while (stack.length) closeScreen(); renderAll(); toast("Deleted");
    };
  }
  function toCard(c) {
    const book = S.lorebooks.filter((b) => (c.lorebooks || []).includes(b.id));
    return { spec: "chara_card_v2", spec_version: "2.0", data: {
      name: c.name, description: c.personality || "", personality: "", scenario: c.scenario || "", first_mes: c.greeting || "",
      mes_example: c.examples || "", alternate_greetings: c.altGreetings || [], tags: c.tags || [], creator_notes: c.tagline || "",
      system_prompt: c.cardSystem || "", creator: "Sorbet",
      ...(book.length ? { character_book: { name: book[0].name, entries: book.flatMap((b) => b.entries).map((e, i) => ({ id: i, keys: e.keys.split(",").map((k) => k.trim()).filter(Boolean), content: e.content, enabled: e.enabled !== false, constant: !!e.constant, comment: e.comment || "" })) } } : {}),
    } };
  }
  $("#btn-restore").onclick = () => {
    S.removedStarters = [];
    STARTERS.forEach((c) => { if (!charById(c.id)) S.characters.push({ ...c }); });
    save(); renderAll(); toast("Default characters restored");
  };

  // ---------- character card import (SillyTavern / Chub: PNG with embedded data, or JSON) ----------
  function pngCardData(bytes) {
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const latin = (a) => new TextDecoder("latin1").decode(a);
    if (latin(bytes.slice(1, 4)) !== "PNG") throw new Error("That isn't a PNG file");
    const found = {};
    for (let p = 8; p + 8 <= bytes.length;) {
      const len = dv.getUint32(p), type = latin(bytes.slice(p + 4, p + 8));
      if (type === "tEXt") {
        const chunk = bytes.slice(p + 8, p + 8 + len), z = chunk.indexOf(0);
        found[latin(chunk.slice(0, z)).toLowerCase()] = latin(chunk.slice(z + 1));
      }
      if (type === "IEND") break;
      p += 12 + len;
    }
    const b64 = found.ccv3 || found.chara;
    if (!b64) throw new Error("This PNG has no character card data inside");
    const bin = atob(b64.trim());
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (ch) => ch.charCodeAt(0))));
  }
  $("#card-import").addEventListener("change", async (e) => {
    const f = e.target.files[0]; e.target.value = ""; if (!f) return;
    try {
      const isPng = /\.png$/i.test(f.name) || f.type === "image/png";
      const raw = isPng ? pngCardData(new Uint8Array(await f.arrayBuffer())) : JSON.parse(await f.text());
      const d = raw.data || raw;
      const name = d.name || d.char_name;
      if (!name) throw new Error("Couldn't find a character in that file");
      const c = {
        id: uid(), name, mode: "story", emoji: "🎴", color: "#6f86d6",
        tagline: String(d.creator_notes || d.description || "").replace(/\s+/g, " ").slice(0, 110),
        personality: [d.description, d.personality && `Personality: ${d.personality}`].filter(Boolean).join("\n\n"),
        scenario: d.scenario || d.world_scenario || "",
        greeting: d.first_mes || d.char_greeting || "",
        altGreetings: Array.isArray(d.alternate_greetings) ? d.alternate_greetings.filter(Boolean) : [],
        examples: d.mes_example || d.example_dialogue || "",
        cardSystem: [d.system_prompt, d.post_history_instructions].filter(Boolean).join("\n"),
        tags: Array.isArray(d.tags) ? d.tags.slice(0, 6) : [],
      };
      if (isPng) c.image = await shrink(f, 320);
      if (d.character_book?.entries && Object.keys(d.character_book.entries).length) {
        const b = fromBook(d.character_book, `${name}'s lore`); S.lorebooks.push(b); c.lorebooks = [b.id];
      }
      S.characters.push(c); save(); renderAll(); openChat(c.id);
      toast(`Imported ${name}${c.altGreetings.length ? ` (${c.altGreetings.length + 1} greetings: swipe the first message)` : ""}`);
    } catch (err) { toast("Import failed: " + err.message); }
  });

  $("#btn-export").onclick = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(S)], { type: "application/json" }));
    a.download = `sorbet-backup-${new Date().toISOString().slice(0, 10)}.json`; a.click();
  };
  $("#file-import").onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try { const data = JSON.parse(await f.text()); if (!data.characters) throw 0; S = Object.assign(blank(), data); save(); renderAll(); toast("Backup restored"); }
    catch { toast("That file isn't a Sorbet backup"); }
  };
  $("#btn-reset").onclick = () => {
    modal(`<p>Erase all characters, chats, memories and settings in this browser? This can't be undone.</p><div class="prof-actions" style="justify-content:center"><button class="btn danger" id="rs-yes">Erase</button><button class="btn ghost" data-ok>Cancel</button></div>`);
    $("#rs-yes").onclick = () => { S = blank(); save(); closeModal(); renderAll(); toast("Fresh start"); };
  };

  function renderAll() { renderChatList(); renderMoments(); renderMe(); renderLore(); }
  renderAll();
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
})();
