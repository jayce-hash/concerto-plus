// netlify/functions/itinerary.js
export async function handler(event) {
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type'
  };
  if (event.httpMethod === 'OPTIONS') return { statusCode: 200, headers, body: '' };
  if (event.httpMethod !== 'POST') return { statusCode: 405, headers, body: 'Method Not Allowed' };

  let body;
  try { body = JSON.parse(event.body || '{}'); }
  catch { return { statusCode: 400, headers, body: JSON.stringify({ error: 'Bad JSON' }) }; }

  const cohereKey = "kxE2lKagSTxP2b5JVYwlPeFtl6VIFpp5i9yGv7R2";
  const model = body.model || 'command';
  const temperature = typeof body.temperature === 'number' ? body.temperature : 0.6;
  const prompt = String(body.prompt || '');
  if (!prompt) return { statusCode: 400, headers, body: JSON.stringify({ error: 'Missing prompt' }) };

  try {
    const resp = await fetch('https://api.cohere.ai/v1/chat', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${cohereKey}`, 'Content-Type':'application/json' },
      body: JSON.stringify({ model, temperature, messages: [{ role:'user', content: prompt }] })
    });
    const txt = await resp.text();
    try { return { statusCode: resp.status, headers, body: JSON.stringify(JSON.parse(txt)) }; }
    catch { return { statusCode: resp.status, headers, body: JSON.stringify({ text: txt }) }; }
  } catch (e) {
    return { statusCode: 500, headers, body: JSON.stringify({ error: e.message }) };
  }
}
