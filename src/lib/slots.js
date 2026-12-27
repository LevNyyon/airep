// Pure: the free appointment times of one day. Opening hours, cut into slotMin steps, minus what is busy, minus what is too soon.
import { toUtc } from './time.js';
import { dowOf } from './time.js';

const PART = { morning: ['00:00', '12:00'], afternoon: ['12:00', '17:00'], evening: ['17:00', '24:00'], any: ['00:00', '24:00'] };
const mins = (hhmm) => +hhmm.slice(0, 2) * 60 + +hhmm.slice(3, 5);
const clock = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

// -> ['YYYY-MM-DDTHH:MM', ...] on the business's clock
export function freeSlots({ hours, tz, slotMin = 30, busy = [], date, part = 'any', now = Date.now(), noticeMin = 120 }) {
  const open = hours && hours[dowOf(date)];
  if (!open) return [];
  const [p0, p1] = PART[part] || PART.any; const out = [];
  for (let m = mins(open[0]); m + slotMin <= mins(open[1]); m += slotMin) {
    const t = clock(m);
    if (t < p0 || t >= p1) continue;
    const start = toUtc(`${date}T${t}`, tz).getTime(), end = start + slotMin * 60000;
    if (start < now + noticeMin * 60000) continue;
    if (busy.some((b) => b.start < end && b.end > start)) continue;
    out.push(`${date}T${t}`);
  }
  return out;
}
