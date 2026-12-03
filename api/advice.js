// Today's advice card on the home screen.
// This is a workflow, not an agent: the advice always needs the weather, so the code
// fetches it first and then asks the model once. Agents are for when the model must choose.

import { getWeather, DISTRICT_NAMES } from '../agent/weather-tool.mjs';

const MODEL = process.env.GROQ_MODEL || 'openai/gpt-oss-120b';

const CROPS = ['maize', 'groundnuts', 'soybeans', 'beans', 'cassava', 'irish-potatoes', 'tomatoes', 'sweet-potatoes', 'vegetables'];

const LANGUAGE_NAMES = {
  en: 'English',
  ny: 'Chichewa (as spoken in Malawi, no Swahili)',
  tum: 'Chitumbuka',
  yao: 'Yao (as spoken in Malawi, no Swahili)',
  lom: 'Lomwe',
};

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (!process.env.GROQ_API_KEY) return res.status(500).json({ error: 'API key not configured' });

  // Only accept known values, so nobody can use this to send their own prompts.
  const { district, crop, plantingDate, language } = req.body || {};
  if (!DISTRICT_NAMES.includes(String(district || '').toLowerCase())) {
    return res.status(400).json({ error: 'Unknown district' });
  }
  const cropName = CROPS.includes(crop) ? crop.replace('-', ' ') : 'their crops';
  const lang = LANGUAGE_NAMES[language] ? language : 'en';
  const planted = new Date(plantingDate);
  const week = isNaN(planted) ? null : Math.max(0, Math.floor((Date.now() - planted) / 604800000));

  const weather = await getWeather(district);
  if (weather.error) return res.status(502).json({ error: 'Weather not available right now' });

  const system = `You are ZField, a farming helper for smallholder farmers in Malawi.
Write ONE short piece of advice for today (at most 3 sentences) based only on the forecast you are given.
Say what to do or not do this week, and why, using the rain and temperature numbers.
Do not invent pest outbreaks, prices or soil readings. Do not give chemical doses.
Write in ${LANGUAGE_NAMES[lang]}.`;

  const question = `Farmer in ${district}, growing ${cropName}${week !== null ? `, planted ${week} weeks ago` : ''}.
7-day forecast (${weather.source}):
${weather.days.map((d) => `${d.date}: rain ${d.rain_mm} mm (${d.rain_chance_pct}% chance), ${d.min_c}-${d.max_c} °C`).join('\n')}`;

  try {
    const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.GROQ_API_KEY}` },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 1500,
        messages: [{ role: 'system', content: system }, { role: 'user', content: question }],
      }),
    });
    const data = await response.json();
    const text = data.choices?.[0]?.message?.content?.trim();
    if (!response.ok || !text) {
      console.error('Advice error:', JSON.stringify(data));
      return res.status(502).json({ error: 'Advice not available right now', weather });
    }
    return res.status(200).json({ text, weather, model_used: MODEL, created: new Date().toISOString() });
  } catch (error) {
    console.error('Advice function error:', error);
    return res.status(500).json({ error: 'Advice not available right now' });
  }
}
