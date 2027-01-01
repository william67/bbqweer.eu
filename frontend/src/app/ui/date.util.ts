// Dates in the calendar are local calendar days; the time of day does not matter
export const day = (year: number, month: number, date: number) => new Date(year, month, date);
export const startOfDay = (d: Date) => day(d.getFullYear(), d.getMonth(), d.getDate());
export const addDays = (d: Date, n: number) => day(d.getFullYear(), d.getMonth(), d.getDate() + n);
export const sameDay = (a: Date | null, b: Date | null) => !!a && !!b && startOfDay(a).getTime() === startOfDay(b).getTime();

// Same day in another month; 31 January plus one month is the last day of February
export function addMonths(d: Date, n: number): Date {
    const last = day(d.getFullYear(), d.getMonth() + n + 1, 0).getDate();
    return day(d.getFullYear(), d.getMonth() + n, Math.min(d.getDate(), last));
}

export function formatDate(d: Date | null): string {
    if (!d) return '';
    const two = (n: number) => String(n).padStart(2, '0');
    return `${two(d.getDate())}-${two(d.getMonth() + 1)}-${d.getFullYear()}`;
}

// dd-mm-yyyy (also with / . or space); null for anything that is not an existing date
export function parseDate(text: string): Date | null {
    const m = text.trim().match(/^(\d{1,2})[-/. ](\d{1,2})[-/. ](\d{4})$/);
    if (!m) return null;
    const date = day(+m[3], +m[2] - 1, +m[1]);
    return date.getMonth() === +m[2] - 1 && date.getDate() === +m[1] ? date : null;
}
