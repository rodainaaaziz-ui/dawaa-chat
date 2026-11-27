/* =====================================================================
   DAWAA CHAT — CONFIGURATION
   This is the ONLY file you need to edit.
   ===================================================================== */
window.DAWAA_CONFIG = {

  // 👉 PASTE YOUR n8n WEBHOOK URL HERE (Production URL, not the Test URL)
  // Example: "https://your-n8n-domain.com/webhook/dawaa-chat"
  // Leave empty ("") to run in DEMO MODE (no backend, sample replies).
  WEBHOOK_URL: "",

  // Optional extra headers, e.g. if you protect the webhook with Header Auth:
  // HEADERS: { "X-Api-Key": "your-secret" }
  HEADERS: {},

  // Branding
  BOT_NAME: "Dawaa Pharmacy",

  // Quick-start suggestion chips shown on the welcome screen
  SUGGESTIONS: [
    "Do you have Panadol 500mg?",
    "عايز 2 علبة أوجمنتين 1 جرام",
    "I want to reserve Cataflam 50mg",
    "Can I send a prescription photo?"
  ],

  // How long to wait for n8n to answer (milliseconds)
  TIMEOUT_MS: 60000,

  // Max image size for prescription photos (MB)
  MAX_IMAGE_MB: 5
};
