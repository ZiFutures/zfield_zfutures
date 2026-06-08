// Model routing — best free model for each task
const MODELS = {
  chat: 'llama-3.3-70b-versatile',
  vision: 'meta-llama/llama-4-scout-17b-16e-instruct',
  fast: 'llama-3.1-8b-instant',  // fallback if 70B is rate limited
};

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  if (!process.env.GROQ_API_KEY) {
    return res.status(500).json({ error: 'API key not configured' });
  }

  const { messages, system, model_preference } = req.body;
  if (!messages || !Array.isArray(messages)) {
    return res.status(400).json({ error: 'Missing messages array' });
  }

  // Pick model — frontend can request 'fast' for simple queries
  const model = MODELS[model_preference] || MODELS.chat;

  try {
    const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${process.env.GROQ_API_KEY}`,
      },
      body: JSON.stringify({
        model,
        max_tokens: 1000,
        messages: [
          {
            role: 'system',
            content: system || 'You are ZField, an expert agricultural assistant for African smallholder farmers in Malawi. You understand local crops, soils, pests, and markets. Respond in the same language the farmer uses.',
          },
          ...messages,
        ],
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      // If rate limited on 70B, automatically fall back to 8B
      if (data.error?.code === 'rate_limit_exceeded' && model === MODELS.chat) {
        console.log('70B rate limited, falling back to 8B...');
        const fallback = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${process.env.GROQ_API_KEY}`,
          },
          body: JSON.stringify({
            model: MODELS.fast,
            max_tokens: 1000,
            messages: [
              { role: 'system', content: system || 'You are ZField, an agricultural assistant for Malawi farmers.' },
              ...messages,
            ],
          }),
        });
        const fallbackData = await fallback.json();
        const fallbackText = fallbackData.choices[0].message.content.trim();
        return res.status(200).json({ text: fallbackText, model_used: MODELS.fast });
      }

      console.error('Groq API error:', JSON.stringify(data));
      return res.status(response.status).json({ error: data.error?.message || 'Groq API error' });
    }

    const text = data.choices[0].message.content.trim();
    return res.status(200).json({ text, model_used: model });

  } catch (error) {
    console.error('Chat function error:', error);
    return res.status(500).json({ error: error.message || 'Internal server error' });
  }
}
