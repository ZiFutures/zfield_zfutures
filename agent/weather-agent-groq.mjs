// ZField step 1, free practice version on Groq.
// The same agent as weather-agent.mjs: a model + tools + a loop.
// Only the model is different (an open Llama model on Groq's free tier).
//
// Run (key only in this PowerShell window, never in a file):
//   $env:GROQ_API_KEY = "paste-key-here"
//   node weather-agent-groq.mjs "Should I apply top-dressing fertilizer on my maize in Kasungu this week?"

import { WEATHER_TOOL, runTool, SYSTEM } from "./weather-tool.mjs";

// Models come and go on Groq. List the ones your key can use with:
//   node weather-agent-groq.mjs --models
// then pick one that supports tool use:  $env:GROQ_MODEL = "model-id"
const MODEL = process.env.GROQ_MODEL || "openai/gpt-oss-120b";

async function listModels() {
  const res = await fetch("https://api.groq.com/openai/v1/models", {
    headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}` },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`Groq answered ${res.status}: ${data.error?.message || "unknown error"}`);
  for (const m of data.data.sort((a, b) => a.id.localeCompare(b.id))) console.log(m.id);
}

// Groq's way of describing a tool. Same name, description and inputs as for Claude.
const tools = [{ type: "function", function: WEATHER_TOOL }];

async function askGroq(messages) {
  const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
    },
    body: JSON.stringify({ model: MODEL, max_tokens: 1000, tools, messages }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`Groq answered ${res.status}: ${data.error?.message || "unknown error"}`);
  return data.choices[0];
}

async function runAgent(question) {
  const messages = [
    { role: "system", content: SYSTEM },
    { role: "user", content: question },
  ];

  for (let turn = 1; turn <= 5; turn++) {          // a limit, so the loop can never run forever
    const choice = await askGroq(messages);
    const msg = choice.message;
    console.log(`\n[turn ${turn}] The model stopped because: ${choice.finish_reason}`);
    messages.push(msg);

    if (msg.tool_calls?.length) {
      for (const call of msg.tool_calls) {
        let input;
        try {
          input = JSON.parse(call.function.arguments || "{}");
        } catch {
          input = {};
        }
        console.log(`[turn ${turn}] The model asked for ${call.function.name}(${JSON.stringify(input)})`);
        const result = await runTool(call.function.name, input);
        messages.push({ role: "tool", tool_call_id: call.id, content: JSON.stringify(result) });
      }
      continue;                                       // back to the top: ask the model again
    }

    console.log("\nZField says:\n" + (msg.content || "(no answer)"));
    return;
  }
  console.log("Stopped after 5 turns without a final answer.");
}

if (!process.env.GROQ_API_KEY) {
  console.log('Set the key in this window first:  $env:GROQ_API_KEY = "paste-key-here"');
  process.exit(1);
}
if (process.argv[2] === "--models") {
  await listModels();
  process.exit(0);
}
console.log(`Using model: ${MODEL}`);
await runAgent(process.argv.slice(2).join(" ") || "Should I apply top-dressing fertilizer on my maize in Kasungu this week?");
