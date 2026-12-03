// ZField step 1: the smallest agent.
// An agent = a model + tools + a loop.
//   model: Claude
//   tool:  get_weather (real data from Open-Meteo, free, no key)
//   loop:  ask Claude -> if it wants a tool, run it and send back the result -> ask again
//
// Try the tool alone first (free, no API key):
//   node weather-agent.mjs --tool Lilongwe
// Then the full agent (needs ANTHROPIC_API_KEY):
//   node weather-agent.mjs "Ndiyenera kuthira feteleza liti ku Kasungu sabata ino?"

import Anthropic from "@anthropic-ai/sdk";

// ---------- 1. THE TOOL: plain code, no AI ----------

const DISTRICTS = {
  lilongwe: [-13.9669, 33.7873], blantyre: [-15.7861, 35.0058], mzuzu: [-11.4656, 34.0207],
  zomba: [-15.3833, 35.3167], kasungu: [-13.0333, 33.4833], dedza: [-14.3667, 34.3333],
  mchinji: [-13.7961, 32.8883], salima: [-13.7833, 34.45], ntcheu: [-14.8167, 34.6333],
  ntchisi: [-13.3833, 33.8833], dowa: [-13.65, 33.9333], nkhotakota: [-12.9258, 34.2961],
  balaka: [-14.9833, 34.9667], chiradzulu: [-15.6667, 35.1667], machinga: [-15.1833, 35.5167],
  mangochi: [-14.4769, 35.2647], mulanje: [-15.9667, 35.5], mwanza: [-15.6078, 34.52],
  neno: [-15.3667, 34.65], nsanje: [-16.9167, 35.2667], phalombe: [-15.8, 35.65],
  thyolo: [-16.0667, 35.1333], chikwawa: [-16.0333, 34.8], rumphi: [-11.0167, 33.8667],
  mzimba: [-11.9, 33.6], "nkhata bay": [-11.6, 34.2833], karonga: [-9.9333, 33.9333],
  chitipa: [-9.7, 33.2667],
};

async function getWeather(district) {
  const key = String(district || "").trim().toLowerCase();
  const coords = DISTRICTS[key];
  if (!coords) {
    return { error: `Unknown district "${district}". Known: ${Object.keys(DISTRICTS).join(", ")}` };
  }
  const [lat, lon] = coords;
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
    `&daily=precipitation_sum,precipitation_probability_max,temperature_2m_max,temperature_2m_min` +
    `&timezone=Africa%2FBlantyre&forecast_days=7`;
  const res = await fetch(url);
  if (!res.ok) return { error: `Weather service answered ${res.status}` };
  const d = (await res.json()).daily;
  return {
    district,
    source: "Open-Meteo forecast",
    days: d.time.map((date, i) => ({
      date,
      rain_mm: d.precipitation_sum[i],
      rain_chance_pct: d.precipitation_probability_max[i],
      max_c: d.temperature_2m_max[i],
      min_c: d.temperature_2m_min[i],
    })),
  };
}

// What Claude is told about the tool. Claude never runs code; it only asks us to.
const tools = [
  {
    name: "get_weather",
    description:
      "Get the 7-day weather forecast (rain in mm, chance of rain, temperature) for a district in Malawi. " +
      "Use it whenever the answer depends on rain or heat, for example when to plant, spray or apply fertilizer.",
    input_schema: {
      type: "object",
      properties: {
        district: { type: "string", description: "Malawi district name, for example Lilongwe or Kasungu" },
      },
      required: ["district"],
      additionalProperties: false,
    },
    strict: true,
  },
];

async function runTool(name, input) {
  if (name === "get_weather") return getWeather(input.district);
  return { error: `No tool called ${name}` };
}

// ---------- 2 + 3. THE MODEL AND THE LOOP ----------

const SYSTEM = `You are ZField, a farming helper for smallholder farmers in Malawi.
Use the get_weather tool for anything that depends on rain or heat. Never guess the weather.
Answer in the language the farmer writes in. Keep it short: one clear thing to do, and why.
If you are not sure, say so and suggest the local agriculture extension worker.`;

async function runAgent(question) {
  const client = new Anthropic(); // reads ANTHROPIC_API_KEY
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
  if (!process.env.ANTHROPIC_API_KEY) {
    console.log("Set ANTHROPIC_API_KEY first, or try the tool alone: node weather-agent.mjs --tool Lilongwe");
    process.exit(1);
  }
  await runAgent(args.join(" ") || "Should I apply top-dressing fertilizer on my maize in Kasungu this week?");
}
