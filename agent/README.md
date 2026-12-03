# ZField agent, step 1

The smallest agent: Claude + one weather tool + a loop. All code is in weather-agent.mjs.

## Step 1: run the tool alone (free, no key)

```
cd C:\Users\EDGI\zfield_zfutures\agent
npm install
node weather-agent.mjs --tool Kasungu
```

You get 7 days of real forecast. This is all a tool is: a function that returns data.

## Step 2: run the agent

You need an Anthropic API key (console.anthropic.com). Each question costs a few cents at most. Put the key in this window only, never in a file in the repo:

```
$env:ANTHROPIC_API_KEY = "paste-key-here"
node weather-agent.mjs "Should I apply top-dressing fertilizer on my maize in Kasungu this week?"
```

Watch the lines that start with [turn ...]:
- turn 1: Claude stops with `tool_use` and asks for get_weather("Kasungu")
- our code runs the tool and sends the forecast back
- turn 2: Claude stops with `end_turn` and gives the answer

Try it in Chichewa too, and try a question with no weather in it (does it skip the tool?).

## Step 2, free practice on Groq

Same tool, same loop, a different model (an open Llama model on Groq's free tier). Use this until Anthropic payment works.

```
$env:GROQ_API_KEY = "paste-key-here"
node weather-agent-groq.mjs "Should I apply top-dressing fertilizer on my maize in Kasungu this week?"
```

The tool lives in weather-tool.mjs, and both agents use it. Only the model changes.

## What to change next

Add a second tool, `crop_week`, that takes a planting date and returns the week of the crop. Add it to `tools`, add it to `runTool`, and ask a question that needs both.
