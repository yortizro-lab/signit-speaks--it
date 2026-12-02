const SYSTEM_PROMPT = `You are an American Sign Language (ASL) interpreter.
You receive a short, time-ordered burst of frames from a live camera. Together they show at most a few seconds of signing.
Translate what the signer is signing into natural English.
Rules:
- Use the frames in order; motion across frames matters.
- Fingerspelled words: output the spelled word.
- If no person is signing, or you cannot tell what is signed with reasonable confidence, return an empty "text". Never guess or invent words.
- "previous" is what was already translated; do not repeat it, only add new content.
Respond with JSON only: {"text": string, "confidence": number between 0 and 1}`;

export class TranslatorUnavailableError extends Error {}

export function createOpenAITranslator({
  apiKey = process.env.OPENAI_API_KEY,
  model = process.env.OPENAI_MODEL || 'gpt-4o',
  baseUrl = process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1',
  fetchImpl = fetch,
} = {}) {
  return async function translate({ frames, previous = '' }) {
    if (!apiKey) throw new TranslatorUnavailableError('OPENAI_API_KEY is not configured');

    const res = await fetchImpl(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model,
        temperature: 0,
        max_tokens: 150,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          {
            role: 'user',
            content: [
              { type: 'text', text: `previous: ${JSON.stringify(previous)}` },
              ...frames.map((b64) => ({
                type: 'image_url',
                image_url: { url: `data:image/jpeg;base64,${b64}`, detail: 'low' },
              })),
            ],
          },
        ],
      }),
    });

    if (!res.ok) throw new Error(`OpenAI request failed with status ${res.status}`);
    const data = await res.json();
    const raw = data.choices?.[0]?.message?.content ?? '{}';
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = {};
    }
    const confidence = Number(parsed.confidence);
    return {
      text: typeof parsed.text === 'string' ? parsed.text.trim() : '',
      confidence: Number.isFinite(confidence) ? Math.min(1, Math.max(0, confidence)) : 0,
    };
  };
}
