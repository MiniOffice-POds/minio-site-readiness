// Vercel function: GET /api/geocode. Adapts the permitting engine's handler(event) to (req, res).
const { handler } = require('../permitting-engine/netlify/functions/geocode.js');

module.exports = async function (req, res) {
  const out = await handler({ queryStringParameters: req.query });
  for (const [name, value] of Object.entries(out.headers || {})) res.setHeader(name, value);
  res.status(out.statusCode).send(out.body);
};
