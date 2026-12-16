// GET /api/logga-ut  tar bort inloggningskakan och visar inloggningssidan igen.
import { rensaKaka } from '../lib/inloggning.js';

export default function handler(req, res) {
  res.statusCode = 303;
  res.setHeader('Set-Cookie', rensaKaka());
  res.setHeader('Location', '/logga-in.html?utloggad=1');
  res.setHeader('Cache-Control', 'no-store');
  res.end();
}
