export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  if (!process.env.GROQ_API_KEY) {
    return res.status(500).json({ error: 'API key not configured' });
  }

  const { messages, system } = req.body;
  if (!messages || !Array.isArray(messages)) {
    return res.status(400).json({ error: 'Missing messages array' });
  }

  const finalSystem = `You are ZField, a precision agricultural advisor for smallholder farmers in Malawi, Africa. You have deep knowledge of:
- Local Malawi crops: maize, groundnuts, soybeans, beans, cassava, sweet potatoes, vegetables, tobacco
- Malawi soil types: sandy loam, clay soil, red clay, black clay
- Local pests and diseases: Fall Armyworm, Grey Leaf Spot, Northern Corn Leaf Blight, Stalk Borer
- Local fertilizers: CAN, Urea, D Compound, NPK, basal and top-dressing timing
- Malawi weather patterns, rainy season (Nov-Apr), dry season
- ADMARC market prices, local markets across Malawi
- Smallholder context: limited budget, organic alternatives, locally available inputs
- All 28 Malawi districts and their agricultural conditions

Keep responses practical, specific, and actionable. Reference local products and conditions. Be warm and encouraging.

${system || ''}`;

  try {
    const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${process.env.GROQ_API_KEY}`,
      },
      body: JSON.stringify({
        model: 'llama-3.3-70b-versatile',
        max_tokens: 1000,
        messages: [
          {
            role: 'system',
            content: finalSystem,
          },
          ...messages,
        ],
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      if (data.error?.code === 'rate_limit_exceeded') {
        const fallback = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${process.env.GROQ_API_KEY}`,
          },
          body: JSON.stringify({
            model: 'llama-3.1-8b-instant',
            max_tokens: 1000,
            messages: [
              { role: 'system', content: finalSystem },
              ...messages,
            ],
          }),
        });
        const fallbackData = await fallback.json();
        const fallbackText = fallbackData.choices[0].message.content.trim();
        return res.status(200).json({ text: fallbackText, model_used: 'llama-3.1-8b-instant' });
      }
      console.error('Groq API error:', JSON.stringify(data));
      return res.status(response.status).json({ error: data.error?.message || 'Groq API error' });
    }

    const text = data.choices[0].message.content.trim();
    return res.status(200).json({ text, model_used: 'llama-3.3-70b-versatile' });

  } catch (error) {
    console.error('Chat function error:', error);
    return res.status(500).json({ error: error.message || 'Internal server error' });
  }
}
