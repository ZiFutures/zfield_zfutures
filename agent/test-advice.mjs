// Try the home screen's advice code (api/advice.js) on this laptop before deploying.
// Needs the Groq key in this window:  $env:GROQ_API_KEY = "paste-key-here"
//   node test-advice.mjs Kasungu maize ny

import handler from "../api/advice.js";

const [district = "Kasungu", crop = "maize", language = "en"] = process.argv.slice(2);
const req = { method: "POST", body: { district, crop, language, plantingDate: "2026-09-20" } };
const res = {
  statusCode: 200,
  status(code) { this.statusCode = code; return this; },
  json(body) {
    console.log(`Status ${this.statusCode}`);
    console.log(body.text || body.error);
    return this;
  },
};

await handler(req, res);
