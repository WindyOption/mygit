const DAY = 86400000;
export function dayNumber(value: string) {
  const day = (value || '').slice(0, 10);
  const stamp = Date.parse(day + 'T00:00:00Z');
  return /^\d{4}-\d{2}-\d{2}$/.test(day) && Number.isFinite(stamp)
    && new Date(stamp).toISOString().slice(0, 10) === day ? stamp / DAY : null;
}
export const dateLabel = (day: number) => new Date(day * DAY).toISOString().slice(0, 10);
export const weekday = (day: number) => new Date(day * DAY).getUTCDay();

type Dates = { start_date: string; final_date: string; can_see_final: boolean };
export function projectPeriod(project: Dates) {
  if (!project.can_see_final) return { note: '项目周期仅负责人、统筹及管理员可见' };
  const start = dayNumber(project.start_date), end = dayNumber(project.final_date);
  if ((project.start_date && start === null) || (project.final_date && end === null)
      || (start !== null && end !== null && end < start)) return { note: '请核对起止日期' };
  if (start === null && end === null) return { note: '待排期' };
  return {
    start: start ?? end!, end: end ?? start!,
    note: start === null ? '仅填交付日' : end === null ? '仅填开始日' : '',
  };
}

// Keep room to scroll past both ends, including when only one day is scheduled.
export function calendarRange(periods: ReturnType<typeof projectPeriod>[], today: number) {
  let first = today, last = today;
  for (const period of periods) {
    if (period.start === undefined) continue;
    first = Math.min(first, period.start);
    last = Math.max(last, period.end);
  }
  return { first: first - 70, last: last + 100 };
}
