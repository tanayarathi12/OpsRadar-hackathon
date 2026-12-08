export function formatCurrency(amount: number, currency = 'INR'): string {
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  const code = currency?.trim().toUpperCase() || 'INR';
  const locale = code === 'INR' ? 'en-IN' : 'en-US';
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: code,
      maximumFractionDigits: 0,
    }).format(safeAmount);
  } catch {
    return `${code} ${safeAmount.toLocaleString(locale, { maximumFractionDigits: 0 })}`;
  }
}

export function formatDate(dateStr: string | null | undefined): string {
  if (!dateStr) return '—';
  const parsed = dateStr.length === 10 ? new Date(`${dateStr}T00:00:00`) : new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatRelativeHours(isoStr: string | null | undefined, now = new Date()): string {
  if (!isoStr) return 'Never contacted';
  const dt = new Date(isoStr);
  if (Number.isNaN(dt.getTime())) return 'Unknown';
  const diffMs = now.getTime() - dt.getTime();
  const diffHours = Math.round(diffMs / (1000 * 60 * 60));
  if (diffHours < 1) return 'Just now';
  if (diffHours < 24) return `${diffHours}h ago`;
  const days = Math.floor(diffHours / 24);
  return `${days}d ago`;
}

export function toISODate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function daysBetweenDates(fromDateISO: string, toDateISO: string): number {
  const from = new Date(`${fromDateISO.slice(0, 10)}T00:00:00Z`);
  const to = new Date(`${toDateISO.slice(0, 10)}T00:00:00Z`);
  return Math.round((to.getTime() - from.getTime()) / (1000 * 60 * 60 * 24));
}
