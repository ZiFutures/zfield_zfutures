// The weather tool: plain code, no AI. Both agents (Claude and Groq) use it.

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

export const DISTRICT_NAMES = Object.keys(DISTRICTS);

export async function getWeather(district) {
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

// Same words for both models: what the tool does and what it needs.
export const WEATHER_TOOL = {
  name: "get_weather",
  description:
    "Get the 7-day weather forecast (rain in mm, chance of rain, temperature) for a district in Malawi. " +
    "Use it whenever the answer depends on rain or heat, for example when to plant, spray or apply fertilizer.",
  parameters: {
    type: "object",
    properties: {
      district: { type: "string", description: "Malawi district name, for example Lilongwe or Kasungu" },
    },
    required: ["district"],
    additionalProperties: false,
  },
};

export async function runTool(name, input) {
  if (name === "get_weather") return getWeather(input.district);
  return { error: `No tool called ${name}` };
}

export const SYSTEM = `You are ZField, a farming helper for smallholder farmers in Malawi.
Use the get_weather tool for anything that depends on rain or heat. Never guess the weather.
Answer in the language the farmer writes in. Keep it short: one clear thing to do, and why.
If you are not sure, say so and suggest the local agriculture extension worker.`;
