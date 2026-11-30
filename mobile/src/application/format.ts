/** "42 min", "1 h 05 min", "6.5 h" */
export function formatAutonomy(hours: number | undefined): string {
  if (hours === undefined || !Number.isFinite(hours)) return '—';
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))} min`;
  if (hours < 10) {
    const h = Math.floor(hours);
    const m = Math.round((hours - h) * 60);
    return m === 60 ? `${h + 1} h` : `${h} h ${String(m).padStart(2, '0')} min`;
  }
  return `${Math.round(hours)} h`;
}

export function timeAgo(iso: string | number, now: number): string {
  const ms = now - (typeof iso === 'number' ? iso : Date.parse(iso));
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 5) return 'ahora mismo';
  if (s < 60) return `hace ${s} s`;
  const m = Math.round(s / 60);
  if (m < 60) return `hace ${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `hace ${h} h`;
  return `hace ${Math.round(h / 24)} d`;
}

export function fuelTone(percent: number): 'ok' | 'warn' | 'bad' {
  if (percent < 15) return 'bad';
  if (percent < 35) return 'warn';
  return 'ok';
}
