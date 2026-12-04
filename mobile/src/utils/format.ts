export function formatZar(
  cents: number,
  options: { showPlus?: boolean; wholeRands?: boolean } = {}
): string {
  const { showPlus = false, wholeRands = false } = options;
  const negative = cents < 0;
  const absCents = Math.abs(Math.round(cents));
  const rands = absCents / 100;

  const formattedNumber = wholeRands
    ? Math.round(rands).toLocaleString('en-US')
    : rands.toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });

  const prefix = negative ? '-R' : showPlus && cents > 0 ? '+R' : 'R';
  return `${prefix}${formattedNumber.replace(/,/g, ' ')}`;
}

const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

export function formatShortDate(isoDate: string): string {
  if (!isoDate) return '';
  const parts = isoDate.slice(0, 10).split('-');
  if (parts.length !== 3) return isoDate;
  const day = Number(parts[2]);
  const monthIdx = Number(parts[1]) - 1;
  const month = MONTH_NAMES[monthIdx] ?? parts[1];
  return `${day} ${month}`;
}

export function formatDateTime(isoDateTime: string): string {
  if (!isoDateTime) return '';
  const short = formatShortDate(isoDateTime.slice(0, 10));
  const timePart = isoDateTime.length >= 16 ? isoDateTime.slice(11, 16) : '';
  return timePart ? `${short} • ${timePart}` : short;
}

export function formatCycleLabel(cycleKey: string): string {
  const [y, m] = cycleKey.split('-');
  const monthIdx = Number(m) - 1;
  const month = MONTH_NAMES[monthIdx] ?? m;
  return `${month} ${y}`;
}

export function shiftCycleKey(cycleKey: string, deltaMonths: number): string {
  const [yStr, mStr] = cycleKey.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  if (!year || !month) return cycleKey;
  const date = new Date(Date.UTC(year, month - 1 + deltaMonths, 1));
  const nextY = date.getUTCFullYear();
  const nextM = String(date.getUTCMonth() + 1).padStart(2, '0');
  return `${nextY}-${nextM}`;
}

export function suggestRulePattern(description: string): string {
  if (!description) return '';
  return description
    .replace(/^\(Pending\)\s*/i, '')
    .replace(/\s*\(Card \d+\)$/i, '')
    .replace(/\s*\d{4,}$/, '')
    .trim();
}
