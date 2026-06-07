export const config = {
  api: {
    bodyParser: {
      sizeLimit: '8mb',
    },
  },
};

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  if (!process.env.ANTHROPIC_API_KEY) {
    return res.status(500).json({ error: 'API key not configured' });
  }

  const { image, mediaType, system } = req.body;
  if (!image) {
    return res.status(400).json({ error: 'Missing image data' });
  }

  const supported = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
  const imageMediaType = supported.includes(mediaType) ? mediaType : 'image/jpeg';

  const systemPrompt = system || `You are ZField, an expert agricultural AI for African smallholder farmers.
Diagnose crop diseases, pests, and deficiencies from photos.
Respond ONLY with a valid JSON object, no other text before or after:
{"disease":"disease or problem name","severity":"high|medium|low","crop":"crop name if identifiable else Unknown","description":"2-3 sentences describing what you see and the problem","treatments":["specific action 1","specific action 2","specific action 3","specific action 4"],"confidence":85}
Use locally available treatments. If no disease is visible, give general care advice.`;

  try {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': process.env.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: 'claude-haiku-4-5-20251001',  // cheapest vision model, keep this
        max_tokens: 800,
        system: systemPrompt,
        messages: [
          {
            role: 'user',
            content: [
              {
                type: 'image',
                source: {
                  type: 'base64',
                  media_type: imageMediaType,
                  data: image,
                },
              },
              {
                type: 'text',
                text: 'Diagnose this crop photo. Reply with the JSON object only, no other text.',
              },
            ],
          },
        ],
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      console.error('Anthropic error:', JSON.stringify(data));
      return res.status(response.status).json({ error: data.error?.message || 'Anthropic API error' });
    }

    const text = data.content
      .map(b => b.text || '')
      .join('')
      .replace(/```json|```/g, '')
      .trim();

    try {
      const parsed = JSON.parse(text);
      return res.status(200).json(parsed);
    } catch {
      return res.status(200).json({
        disease: 'Analysis Complete',
        severity: 'medium',
        crop: 'Unknown',
        description: 'Photo received but could not be fully parsed. Try a clearer, well-lit close-up of the affected plant area.',
        treatments: [
          'Ensure the photo clearly shows the affected area — leaves, stem, or fruit',
          'Try again in good natural lighting',
          'Check for visible spots, lesions, wilting, or insects',
          'Contact your nearest agricultural extension office for in-person help'
        ],
        confidence: 50
      });
    }

  } catch (error) {
    console.error('Diagnose function error:', error);
    return res.status(500).json({ error: error.message || 'Internal server error' });
  }
}
