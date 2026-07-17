import { query } from './db.js';

// Channel "frequencies" are cosmetic, not real radio spectrum -- format
// NNN.NN in the 100.00-999.99 range, purely to give channels a walkie-talkie feel.
function randomFrequency() {
  const whole = Math.floor(100 + Math.random() * 900);
  const frac = Math.floor(Math.random() * 100);
  return `${whole}.${frac.toString().padStart(2, '0')}`;
}

export async function generateUniqueFrequency() {
  for (let attempt = 0; attempt < 50; attempt++) {
    const candidate = randomFrequency();
    const { rows } = await query('SELECT 1 FROM channels WHERE frequency = $1', [candidate]);
    if (rows.length === 0) return candidate;
  }
  throw new Error('Could not find a free frequency, please try again');
}

export function isValidFrequency(value) {
  return /^\d{3}\.\d{2}$/.test(String(value));
}
