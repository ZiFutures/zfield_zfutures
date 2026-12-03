// ZField step 1: the smallest agent, on Claude.
// An agent = a model + tools + a loop.
//   model: Claude
//   tool:  get_weather (weather-tool.mjs, real data from Open-Meteo, free, no key)
//   loop:  ask Claude -> if it wants a tool, run it and send back the result -> ask again
//
// Try the tool alone first (free, no API key):
//   node weather-agent.mjs --tool Lilongwe
// Then the full agent (needs Anthropic credit and a key or an ant sign-in):
//   node weather-agent.mjs "Ndiyenera kuthira feteleza liti ku Kasungu sabata ino?"

import Anthropic from "@anthropic-ai/sdk";
import { getWeather, WEATHER_TOOL, runTool, SYSTEM } from "./weather-tool.mjs";

// What Claude is told about the tool. Claude never runs code; it only asks us to.
const tools = [
  {
    name: WEATHER_TOOL.name,
    description: WEATHER_TOOL.description,
    input_schema: WEATHER_TOOL.parameters,
    strict: true,
  },
];

async function runAgent(question) {
  const client = new Anthropic(); // reads ANTHROPIC_API_KEY or an ant sign-in
  const messages = [{ role: "user", content: question }];

  for (let turn = 1; turn <= 5; turn++) {          // a limit, so the loop can never run forever
    const response = await client.beta.messages.create({
      model: "claude-opus-5-5",
      max_tokens: 4000,
      system: SYSTEM,
      tools,
      messages,
      output_config: { effort: "medium" },
      // If Claude's safety check declines, the API retries on a fallback model by itself.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
    });

    console.log(`\n[turn ${turn}] Claude stopped because: ${response.stop_reason}`);
    messages.push({ role: "assistant", content: response.content });

    if (response.stop_reason === "tool_use") {
      const results = [];
      for (const block of response.content) {
        if (block.type !== "tool_use") continue;
        console.log(`[turn ${turn}] Claude asked for ${block.name}(${JSON.stringify(block.input)})`);
        const result = await runTool(block.name, block.input);
        results.push({
          type: "tool_result",
          tool_use_id: block.id,
          content: JSON.stringify(result),
          is_error: Boolean(result.error),
        });
      }
      messages.push({ role: "user", content: results }); // all results in one message
      continue;                                         // back to the top: ask Claude again
    }

    if (response.stop_reason === "pause_turn") continue;

    if (response.stop_reason === "refusal") {
      console.log("Claude declined to answer this one.");
      return;
    }

    // end_turn (finished) or max_tokens (ran out of room): print what we have.
    const text = response.content.filter((b) => b.type === "text").map((b) => b.text).join("\n");
    console.log("\nZField says:\n" + text);
    return;
  }
  console.log("Stopped after 5 turns without a final answer.");
}

// ---------- run ----------

const args = process.argv.slice(2);
if (args[0] === "--tool") {
  console.log(JSON.stringify(await getWeather(args.slice(1).join(" ") || "Lilongwe"), null, 2));
} else {
  await runAgent(args.join(" ") || "Should I apply top-dressing fertilizer on my maize in Kasungu this week?");
}
