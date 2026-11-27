# Dawaa Pharmacy — Chat Frontend

A static, responsive chat website for your Dawaa Pharmacy bot.
Plain HTML, CSS and JavaScript. No build step, no server code, no dependencies.

```
dawaa-chat/
├── index.html        ← the page
├── css/styles.css    ← design (light + dark mode, mobile-friendly)
├── js/config.js      ← ⭐ THE ONLY FILE YOU EDIT (webhook URL goes here)
├── js/app.js         ← chat logic
└── README.md
```

---

## 1. Where to put your webhook URL

Open **`js/config.js`** and paste your URL:

```js
WEBHOOK_URL: "https://YOUR-N8N-DOMAIN/webhook/dawaa-chat",
```

* Use the **Production URL** from the n8n Webhook node, not the "Test URL".
* If you leave it empty (`""`), the site runs in **Demo mode**: sample replies, with an amber dot in the header.
  This lets you publish and preview the design before the backend is ready.

## 2. Important: your current workflows have no webhook yet

I inspected both exports. **I did not change them.**

| Workflow | Entry point | Can a website call it? |
|---|---|---|
| `dawaa 1` (41 nodes) | **WhatsApp Trigger**; replies go out through **WhatsApp "Send message" nodes** | ❌ No URL to call, and replies go to WhatsApp, not back to the browser |
| `dawaa 2` (15 nodes) | Schedule Triggers + Error Trigger | ❌ Background jobs only, no chat input |

So the website **cannot get replies from your current workflow as it is.** That isn't a frontend limitation.
For a browser to talk to n8n, the workflow needs an HTTP entry point (a Webhook node) and a way to send the answer back (a "Respond to Webhook" node).

### How the frontend is prepared for that

Every message the site sends is shaped **exactly like a WhatsApp Trigger message**,
so your existing **`organize data`** node reads it with no changes:

```json
{
  "source": "web-chat",
  "sessionId": "…",
  "chatInput": "Do you have Panadol 500mg?",
  "metadata": { "phone_number_id": "web" },
  "contacts": [{ "profile": { "name": "Ahmed" }, "wa_id": "2010xxxxxxxx" }],
  "messages": [{ "from": "2010xxxxxxxx", "type": "text", "text": { "body": "Do you have Panadol 500mg?" } }]
}
```

(The name and number come from the 👤 "Your details" button. Without them, the site uses `Web visitor` and a session ID.)

The site displays whatever n8n returns. Any of these work:
plain text, `{ "reply": "…" }`, `{ "output": "…" }`, `{ "text": "…" }`, `{ "message": "…" }`, or an array of those.

### Your options (decide whenever you're ready)

**Option A (recommended, keeps your original 100% untouched):** in n8n, **duplicate** `dawaa 1`
(⋯ menu → Duplicate) and make the web changes only in the copy:
1. Add a **Webhook** node (POST, path e.g. `dawaa-chat`, Respond: *Using 'Respond to Webhook' node*) and connect it to `organize data`, alongside the WhatsApp Trigger.
2. Where the copy currently ends in a WhatsApp **Send message** node, add a **Respond to Webhook** node that returns `{ "reply": "<the same text>" }`.
3. In the Webhook node → Options → **Allowed Origins (CORS)**, add your website's domain (or `*` while testing).
4. Activate the copy and paste its Production URL into `js/config.js`.

**Option B:** keep everything as is and use the site as a **demo/landing page** (Demo mode), pointing real customers to WhatsApp.

### Known limitation: prescription photos
Your workflow downloads photos through WhatsApp's media API (`Get photo URL` → `Download photo`), using a WhatsApp media ID.
Web uploads don't have one. The site sends the photo as base64 in `messages[0].image.data`,
but your image path would need to read that field instead of calling WhatsApp. Text messages need no such change.

---

## 3. Deploy (pick one, all free)

### Netlify Drop (easiest, about 1 minute, no account setup needed)
1. Go to **https://app.netlify.com/drop**
2. Unzip `dawaa-chat.zip` and drag the **`dawaa-chat` folder** onto the page.
3. You get a live link like `https://dawaa-chat-123.netlify.app`. Rename it under Site settings.

### Vercel
1. Install: `npm i -g vercel`
2. In the `dawaa-chat` folder run `vercel` and accept the defaults (framework: **Other**, no build command).

### GitHub Pages
1. Create a repository and upload the contents of `dawaa-chat` (so `index.html` is at the root).
2. Settings → Pages → Source: *Deploy from a branch* → `main` / root → Save.

### Cloudflare Pages
Workers & Pages → Create → Pages → **Upload assets** → drag the folder.

### Any web host / cPanel
Upload the folder contents to `public_html` (or any folder). That's it.

> **Test locally first:** open `index.html` directly in a browser.
> If your browser blocks requests from `file://`, run `python3 -m http.server 8080` in the folder and open http://localhost:8080.

---

## 4. Troubleshooting

| You see | Cause | Fix |
|---|---|---|
| "Demo mode — no webhook set" | `WEBHOOK_URL` is empty | Paste your URL in `js/config.js` |
| "Couldn't reach the server (network or CORS issue)" | n8n blocks requests from your domain, or the URL is wrong | Set *Allowed Origins (CORS)* on the Webhook node; check that the URL is the **Production** one and the workflow is **active** |
| "Server returned 404" | Workflow not active, or Test URL used | Activate the workflow; use the Production URL |
| "✅ Your message was received…" but no real answer | The webhook replied immediately with no content | Set the Webhook to respond via a **Respond to Webhook** node |
| "took too long to respond" | The AI + Sheets steps take longer than 60 s | Increase `TIMEOUT_MS` in `js/config.js` |

## 5. Customize
* **Name / suggestions:** `BOT_NAME`, `SUGGESTIONS` in `js/config.js`
* **Colors:** the variables at the top of `css/styles.css` (`--brand` is the main teal)
* **Webhook auth:** if you protect the webhook with Header Auth, add `HEADERS: { "X-Api-Key": "…" }` in `config.js`.
  Note that anything in frontend files is visible to visitors, so treat it as a light guard, not a real secret.
