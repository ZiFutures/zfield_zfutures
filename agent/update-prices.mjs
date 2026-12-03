// Make data/prices.json from the World Food Programme's Malawi market prices.
// WFP publishes them monthly on the Humanitarian Data Exchange (HDX), licence CC BY-IGO.
// Run once a month (around the 25th), check the summary, then commit data/prices.json:
//   node update-prices.mjs

import { writeFile, mkdir } from "node:fs/promises";

const CSV_URL =
  "https://data.humdata.org/dataset/75ecb747-717e-4ce5-b7af-0e13cc95ba63/resource/da3ed5da-d6ad-4a86-b4bc-b77e74d01ab7/download/wfp_food_prices_mwi.csv";

// Farm crops only (the file also has sugar, oil, charcoal and more).
const CROPS = ["Maize", "Beans", "Cowpeas", "Pigeon peas", "Groundnuts", "Soybeans", "Rice", "Tomatoes", "Cassava", "Irish potatoes", "Sweet potatoes"];

function parseCsv(text) {
  const rows = [];
  let row = [], field = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n") { row.push(field.replace(/\r$/, "")); rows.push(row); row = []; field = ""; }
    else field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  const [header, ...body] = rows;
  return body.map((r) => Object.fromEntries(header.map((h, i) => [h, r[i]])));
}

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : Math.round((s[s.length / 2 - 1] + s[s.length / 2]) / 2);
};

function summarise(rows) {
  const out = {};
  for (const crop of CROPS) {
    const r = rows.filter((x) => x.commodity === crop);
    if (!r.length) continue;
    const unit = r[0].unit;
    const prices = r.filter((x) => x.unit === unit).map((x) => Number(x.price)).filter((p) => p > 0);
    if (prices.length) out[crop] = { price: median(prices), unit, markets: prices.length };
  }
  return out;
}

const res = await fetch(CSV_URL);
if (!res.ok) throw new Error(`HDX answered ${res.status}`);
const all = parseCsv(await res.text()).filter((r) => /^\d{4}-\d{2}-\d{2}$/.test(r.date || ""));
const latest = all.map((r) => r.date).sort().at(-1);
const month = all.filter((r) => r.date === latest && r.pricetype === "Retail" && r.currency === "MWK");

const districts = {};
for (const name of [...new Set(month.map((r) => r.admin2))].sort()) {
  districts[name] = summarise(month.filter((r) => r.admin2 === name));
}

const data = {
  source: "World Food Programme market monitoring, via the Humanitarian Data Exchange",
  license: "CC BY-IGO",
  date: latest,
  priceType: "Retail (what buyers pay at the market), median of the markets checked",
  national: summarise(month),
  districts,
};

await mkdir(new URL("../data/", import.meta.url), { recursive: true });
await writeFile(new URL("../data/prices.json", import.meta.url), JSON.stringify(data, null, 1));
console.log(`Prices from ${latest}: ${month.length} rows, ${Object.keys(districts).length} districts`);
for (const [crop, v] of Object.entries(data.national)) console.log(`  ${crop}: MWK ${v.price} per ${v.unit} (${v.markets} markets)`);
