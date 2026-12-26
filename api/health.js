export default function handler(_request, response) {
  response.setHeader('Cache-Control', 'no-store');
  response.status(200).json({ ok: true, app: 'stempel', version: '1.0.0' });
}
