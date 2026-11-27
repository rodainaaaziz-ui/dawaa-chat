/* Dawaa Pharmacy Chat — frontend logic.
   Edit js/config.js to set your webhook URL. You shouldn't need to touch this file. */
(() => {
  "use strict";

  const CFG = Object.assign({
    WEBHOOK_URL: "", HEADERS: {}, BOT_NAME: "Dawaa Pharmacy",
    SUGGESTIONS: [], TIMEOUT_MS: 60000, MAX_IMAGE_MB: 5
  }, window.DAWAA_CONFIG || {});
  const DEMO = !CFG.WEBHOOK_URL.trim();

  const $ = (id) => document.getElementById(id);
  const el = {
    chat: $("chat"), messages: $("messages"), welcome: $("welcome"), chips: $("chips"),
    form: $("composer"), input: $("input"), send: $("sendBtn"),
    file: $("fileInput"), att: $("attachment"), attImg: $("attachmentImg"), attName: $("attachmentName"),
    removeAtt: $("removeAttachment"), newChat: $("newChatBtn"),
    profileBtn: $("profileBtn"), dialog: $("profileDialog"), pName: $("profileName"), pPhone: $("profilePhone"),
    statusDot: $("statusDot"), statusText: $("statusText"), botName: $("botName")
  };

  /* ---------- Safe storage (works even when the browser blocks it) ---------- */
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* ignore */ } },
    del(k) { try { localStorage.removeItem(k); } catch { /* ignore */ } }
  };

  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
  let sessionId = store.get("dawaa_session", null) || uid();
  store.set("dawaa_session", sessionId);
  let profile = store.get("dawaa_profile", { name: "", phone: "" });
  let history = store.get("dawaa_history", []);
  let pendingImage = null; // { dataUrl, base64, mime, name }
  let busy = false;

  /* ---------- Rendering ---------- */
  const BOT_ICON = '<svg viewBox="0 0 24 24"><path d="M10 4h4v6h6v4h-6v6h-4v-6H4v-4h6z"/></svg>';
  const time = (ts) => new Date(ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

  function linkify(text) {
    const div = document.createElement("div");
    div.textContent = text;
    return div.innerHTML.replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>');
  }

  function render(msg) {
    el.welcome.hidden = true;
    const row = document.createElement("div");
    row.className = "msg " + msg.role + (msg.error ? " error" : "");
    row.innerHTML = `<div class="avatar">${BOT_ICON}</div><div class="col"><div class="bubble" dir="auto"></div><div class="meta"></div></div>`;
    const bubble = row.querySelector(".bubble");
    if (msg.image) {
      const img = document.createElement("img");
      img.src = msg.image; img.alt = "Attached prescription";
      bubble.appendChild(img);
    }
    if (msg.text) bubble.insertAdjacentHTML("beforeend", linkify(msg.text));
    row.querySelector(".meta").textContent = time(msg.ts);
    if (msg.retry) {
      const b = document.createElement("button");
      b.className = "retry"; b.type = "button"; b.textContent = "Try again";
      b.onclick = () => { row.remove(); sendMessage(msg.retry.text, msg.retry.image, true); };
      bubble.appendChild(document.createElement("br"));
      bubble.appendChild(b);
    }
    el.messages.appendChild(row);
    scrollDown();
    return row;
  }

  function showTyping() {
    const row = document.createElement("div");
    row.className = "msg bot";
    row.innerHTML = `<div class="avatar">${BOT_ICON}</div><div class="bubble"><span class="typing" aria-label="Typing"><span></span><span></span><span></span></span></div>`;
    el.messages.appendChild(row);
    scrollDown();
    return row;
  }

  const scrollDown = () => requestAnimationFrame(() => { el.chat.scrollTop = el.chat.scrollHeight; });

  function setStatus(state) {
    el.statusDot.className = "dot" + (state === "busy" ? " busy" : DEMO ? " demo" : "");
    el.statusText.textContent = state === "busy" ? "Typing…" : DEMO ? "Demo mode — no webhook set" : "Online";
  }

  function save(msg) {
    // Images are not persisted (too large for storage); keep a marker instead.
    history.push({ ...msg, image: msg.image ? null : undefined, hadImage: !!msg.image, retry: undefined });
    history = history.slice(-100);
    store.set("dawaa_history", history);
  }

  function add(msg) { msg.ts = msg.ts || Date.now(); render(msg); if (!msg.retry) save(msg); }

  /* ---------- Payload: mirrors the WhatsApp Cloud API shape your
                 "organize data" node already reads ---------- */
  function buildPayload(text, image) {
    const waId = (profile.phone || "").replace(/\D/g, "") || "web-" + sessionId.slice(0, 12);
    const type = image ? "image" : "text";
    const message = { from: waId, id: "web." + uid(), timestamp: String(Math.floor(Date.now() / 1000)), type };
    if (image) message.image = { id: "", url: "", mime_type: image.mime, caption: text || "", data: image.base64 };
    else message.text = { body: text };
    return {
      source: "web-chat",
      sessionId,
      chatInput: text,                     // convenience field for simple webhook flows
      metadata: { phone_number_id: "web" },
      contacts: [{ profile: { name: profile.name || "Web visitor" }, wa_id: waId }],
      messages: [message]
    };
  }

  /* ---------- Read whatever n8n sends back ---------- */
  function extractReply(data) {
    if (data == null) return "";
    if (typeof data === "string") return data;
    if (Array.isArray(data)) return data.map(extractReply).filter(Boolean).join("\n\n");
    const keys = ["reply", "output", "text", "message", "response", "answer", "textBody", "body"];
    for (const k of keys) {
      const v = data[k];
      if (typeof v === "string" && v.trim()) return v;
      if (v && typeof v === "object") { const r = extractReply(v); if (r) return r; }
    }
    if (data.json) return extractReply(data.json);
    return "";
  }

  async function callWebhook(payload) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), CFG.TIMEOUT_MS);
    try {
      const res = await fetch(CFG.WEBHOOK_URL, {
        method: "POST",
        headers: Object.assign({ "Content-Type": "application/json" }, CFG.HEADERS),
        body: JSON.stringify(payload),
        signal: ctrl.signal
      });
      const raw = await res.text();
      if (!res.ok) throw new Error(`Server returned ${res.status}${raw ? ": " + raw.slice(0, 160) : ""}`);
      let data = raw;
      try { data = JSON.parse(raw); } catch { /* plain text is fine */ }
      const reply = extractReply(data);
      return reply || "✅ Your message was received. The pharmacy will reply shortly.";
    } catch (e) {
      if (e.name === "AbortError") throw new Error("The pharmacy took too long to respond.");
      if (e instanceof TypeError) throw new Error("Couldn't reach the server (network or CORS issue).");
      throw e;
    } finally { clearTimeout(timer); }
  }

  /* ---------- Demo replies (used only when WEBHOOK_URL is empty) ---------- */
  function demoReply(text, image) {
    return new Promise((resolve) => setTimeout(() => {
      if (image) return resolve("📄 Thanks! We received your prescription photo. A pharmacist will review it and confirm availability shortly.");
      const t = (text || "").toLowerCase();
      if (/^(hi|hello|hey|salam|ازيك|السلام|اهلا|أهلا|هاي)/i.test(t)) return resolve("أهلاً بيك ❤️ ابعت اسم الدواء والتركيز والكمية، أو صورة الروشتة.");
      if (/prescription|روشت/i.test(t)) return resolve("Yes — tap the 📎 button to attach a clear photo of your prescription.");
      resolve("✅ Reservation Confirmed! (demo)\nReserved for 2 hours:\n1 x Panadol 500mg = 45 EGP\nTotal 45 EGP\nPick up from the pharmacy.\n\n— This is a demo reply. Set WEBHOOK_URL in js/config.js to connect your n8n workflow.");
    }, 900));
  }

  /* ---------- Send flow ---------- */
  async function sendMessage(text, image, isRetry) {
    if (busy) return;
    text = (text || "").trim();
    if (!text && !image) return;
    if (!isRetry) add({ role: "user", text, image: image && image.dataUrl });
    busy = true; updateSend(); setStatus("busy");
    const typing = showTyping();
    try {
      const reply = DEMO ? await demoReply(text, image) : await callWebhook(buildPayload(text, image));
      typing.remove();
      add({ role: "bot", text: reply });
    } catch (e) {
      typing.remove();
      add({ role: "bot", error: true, text: "⚠️ " + e.message, retry: { text, image } });
    } finally {
      busy = false; updateSend(); setStatus("idle"); el.input.focus();
    }
  }

  function updateSend() { el.send.disabled = busy || (!el.input.value.trim() && !pendingImage); }
  function autosize() { el.input.style.height = "auto"; el.input.style.height = Math.min(el.input.scrollHeight, 160) + "px"; }

  function clearAttachment() { pendingImage = null; el.file.value = ""; el.att.hidden = true; updateSend(); }

  /* ---------- Events ---------- */
  el.form.addEventListener("submit", (e) => {
    e.preventDefault();
    const text = el.input.value, image = pendingImage;
    el.input.value = ""; autosize(); clearAttachment();
    sendMessage(text, image);
  });
  el.input.addEventListener("input", () => { autosize(); updateSend(); });
  el.input.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); el.form.requestSubmit(); }
  });

  el.file.addEventListener("change", () => {
    const f = el.file.files[0];
    if (!f) return;
    if (!f.type.startsWith("image/")) { alert("Please choose an image file."); return clearAttachment(); }
    if (f.size > CFG.MAX_IMAGE_MB * 1024 * 1024) { alert(`Image is too large (max ${CFG.MAX_IMAGE_MB} MB).`); return clearAttachment(); }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result;
      pendingImage = { dataUrl, base64: String(dataUrl).split(",")[1], mime: f.type, name: f.name };
      el.attImg.src = dataUrl; el.attName.textContent = f.name; el.att.hidden = false; updateSend();
    };
    reader.readAsDataURL(f);
  });
  el.removeAtt.addEventListener("click", clearAttachment);

  el.newChat.addEventListener("click", () => {
    if (history.length && !confirm("Start a new chat? The current conversation will be cleared.")) return;
    history = []; store.del("dawaa_history");
    sessionId = uid(); store.set("dawaa_session", sessionId);
    el.messages.innerHTML = ""; el.welcome.hidden = false; clearAttachment(); el.input.focus();
  });

  el.profileBtn.addEventListener("click", () => {
    el.pName.value = profile.name || ""; el.pPhone.value = profile.phone || "";
    if (el.dialog.showModal) el.dialog.showModal();
  });
  el.dialog.addEventListener("close", () => {
    if (el.dialog.returnValue !== "save") return;
    profile = { name: el.pName.value.trim(), phone: el.pPhone.value.replace(/[^\d+]/g, "") };
    store.set("dawaa_profile", profile);
  });

  /* ---------- Init ---------- */
  if (window.matchMedia("(max-width: 480px)").matches) el.input.placeholder = "Medicine name… / اسم الدواء…";
  el.botName.textContent = CFG.BOT_NAME;
  document.title = CFG.BOT_NAME + " Chat";
  CFG.SUGGESTIONS.forEach((s) => {
    const b = document.createElement("button");
    b.type = "button"; b.className = "chip"; b.textContent = s; b.dir = "auto";
    b.onclick = () => sendMessage(s);
    el.chips.appendChild(b);
  });
  history.forEach((m) => render({ ...m, text: m.hadImage ? (m.text ? "📷 " + m.text : "📷 Photo sent") : m.text }));
  setStatus("idle");
  updateSend();
  if (DEMO) console.info("[Dawaa] Demo mode: set WEBHOOK_URL in js/config.js to connect n8n.");
})();
