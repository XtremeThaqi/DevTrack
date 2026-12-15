// One date format for the whole app: "8 Jan 2027", with the time added
// ("8 Jan 2027, 16:05") only where it matters. A day-only value
// (YYYY-MM-DD: deadlines, milestone targets, log days) is shown as written,
// never shifted by time zone; a timestamp is shown in the viewer's time zone.
export const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dayOnly = /^(\d{4})-(\d{2})-(\d{2})$/;

function parts(value: string | null | undefined) {
  if (!value) return null;
  const day = dayOnly.exec(value);
  if (day) {
    const [, year, month, date] = day.map(Number);
    if (month < 1 || month > 12 || date < 1 || date > 31) return null;
    return { year, month, date, time: null };
  }
  const instant = new Date(value);
  if (Number.isNaN(instant.getTime())) return null;
  return {
    year: instant.getFullYear(),
    month: instant.getMonth() + 1,
    date: instant.getDate(),
    time: `${String(instant.getHours()).padStart(2, "0")}:${String(instant.getMinutes()).padStart(2, "0")}`,
  };
}

export function formatDay(value: string | null | undefined): string | null {
  const p = parts(value);
  return p ? `${p.date} ${monthNames[p.month - 1]} ${p.year}` : null;
}

export function formatDayTime(value: string | null | undefined): string | null {
  const p = parts(value);
  if (!p) return null;
  const day = `${p.date} ${monthNames[p.month - 1]} ${p.year}`;
  return p.time ? `${day}, ${p.time}` : day;
}
