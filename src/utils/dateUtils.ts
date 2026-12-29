export function isWeekend(date: Date): boolean {
  const day = date.getUTCDay();
  return day === 0 || day === 6; // Sunday or Saturday
}

export function toISODate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function calculateLeaveDays(
  startDateStr: string,
  endDateStr: string,
  durationType: 'full_day' | 'first_half' | 'second_half',
  holidayDates: Set<string>
): number {
  // Half-day leaves are always 0.5 days on a single working day
  if (durationType !== 'full_day') {
    if (startDateStr !== endDateStr) {
      throw new Error('Half-day leave must have the same start and end date.');
    }
    const d = new Date(`${startDateStr}T00:00:00Z`);
    if (isWeekend(d) || holidayDates.has(startDateStr)) {
      return 0;
    }
    return 0.5;
  }

  let count = 0;
  const current = new Date(`${startDateStr}T00:00:00Z`);
  const end = new Date(`${endDateStr}T00:00:00Z`);

  while (current <= end) {
    const iso = toISODate(current);
    if (!isWeekend(current) && !holidayDates.has(iso)) {
      count += 1;
    }
    current.setUTCDate(current.getUTCDate() + 1);
  }

  return count;
}
