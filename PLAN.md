# ZField: where it stands and what comes next

December 2026

## What ZField is today

ZField is a web app at zfieldzfutures.vercel.app. A farmer picks a crop, planting date, district, soil and language. They can then chat with an AI advisor and upload a crop photo for a diagnosis.

| Part | Real or not | Notes |
|---|---|---|
| Onboarding and farm profile | Real | Saved only in the phone's browser |
| Weather on the home screen | Real, but stale | Open-Meteo, fetched once at sign-up and never again |
| Chat advice | Real AI | Groq (Llama 3.3). The weather is **not** passed to the chat, so advice is not weather-driven yet |
| Photo diagnosis | Real AI | Groq vision model. Not tested on Malawi crop photos, so accuracy is unknown |
| Pest alert, fertilizer tip, market update | **Made up** | Fixed text in app.html |
| Market prices | **Made up** | Fixed numbers, labelled as ADMARC |
| Community | **Made up** | Sample posts with invented names. "Trains AI" is not true: posts are not saved or sent anywhere |
| RAG backend (backend/) | **Not used** | The app never calls it. Not running on Render |
| Chichewa, Chitumbuka, Yao, Lomwe | Partly | We ask the model to answer in them. Nobody has checked the quality. The Yao welcome text is actually Swahili |

## Fix first (before anyone else uses it)

1. **The Groq key is public.** backend/.env was pushed to GitHub on 29 July 2026. Revoke that key in Groq today, make a new one, and set it only in Vercel and Render settings. Then remove .env from the repo.
2. **Anyone can use our AI for free.** /api/chat and /api/diagnose accept any `system` prompt from the browser, with no limit. The prompt must live on the server only, with a rate limit per user.
3. **Unsafe display.** Chat replies and diagnosis results are put into the page as HTML. Show them as text.
4. **Say what is real.** Remove made-up prices, alerts and community posts, or label them "example". The portfolio must not call them live.
5. **The RAG backend saves every AI answer as knowledge**, so wrong answers become "facts". Anyone can add text to it. If we bring it back: vetted sources only, no auto-saving, add requires a password.

## The plan, in stages

Each stage is small, works on its own and is honest about what it does.

**Stage 1: Safe and honest (1 week)**
The fixes above. A clear note in the app: "ZField gives general advice. For pesticides and doses, check with your extension worker."

**Stage 2: Advice that really uses the weather (1 to 2 weeks)**
Fetch the weather fresh each time on the server and give it to the AI together with the crop and the crop's week. This is where the agent comes in (see below). Test 20 real farming questions and read every answer.

**Stage 3: Real data, one source at a time**
- Prices: find a source we may use (for example published market price bulletins). Show the date and the source. If we have no price, say so.
- Pest alerts: only from a named source, with a date. No invented outbreaks.
- Knowledge: a small set of vetted farming guides (planting, fertilizer, Fall Armyworm), each with its source.

**Stage 4: Reach farmers where they are**
Most farmers will not open a web app. Test with a small group first. Then WhatsApp, and later SMS for basic phones. Speakers check each language before we claim it.

**Stage 5: Show it**
A short demo of one farmer's question going through the agent: question, weather tool, answer. A portfolio page that only lists what works.

## What an agent is

An agent is **a model + tools + a loop**.

- **Model**: the AI that reads and writes (Claude).
- **Tools**: normal code the model can ask us to run, for example "get the weather for Kasungu". The model never runs code itself. It only asks.
- **Loop**: we ask the model. If it asks for a tool, we run it, send back the result and ask again. We stop when it gives a final answer.

Why it helps ZField: today the AI guesses about rain. With a weather tool it looks it up first. Later we add more tools (prices, crop calendar, vetted guides), one at a time.

## Learning by building

| Step | What I build | What I learn |
|---|---|---|
| 1 | Run the weather tool alone | A tool is just a function |
| 2 | Run the agent with one tool | The loop: question, tool call, answer |
| 3 | Add a crop-calendar tool (week of the crop, from planting date) | The model picks which tool to use |
| 4 | Move the agent into /api/chat on Vercel | Running it for real users |
| 5 | A test list of 20 questions, checked after every change | Knowing if a change made it better |

Step 1 and 2 are in the agent folder. See agent/README.md.

## Open decisions

- Stay on Groq, or move the chat to Claude? The first agent uses Claude. Cost and quality need comparing before switching the live app.
- Which price and pest sources can we use?
- Who checks Chitumbuka, Yao and Lomwe?
- Which repo is the real one? ZiFutures/zfield_zfutures is what is live. ZiFutures/ZField is an older copy of three pages.
