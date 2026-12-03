// Try the live app's chat code (api/chat.js) on this laptop before deploying.
// Needs the Groq key in this window:  $env:GROQ_API_KEY = "paste-key-here"
//   node test-chat.mjs "Ndingabzale liti chimanga ku Dedza?"

import handler from "../api/chat.js";

const question = process.argv.slice(2).join(" ") || "When should I plant maize in Dedza?";
const req = { method: "POST", body: { messages: [{ role: "user", content: question }] } };
const res = {
  statusCode: 200,
  status(code) { this.statusCode = code; return this; },
  json(body) { console.log(`Status ${this.statusCode}`); console.log(body); return this; },
};

await handler(req, res);
