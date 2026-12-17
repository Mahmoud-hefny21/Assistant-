// Which days a question is about, for the local assistant. `text` is normalize()d; `from` is today's local midnight.
// shortcut: fixed 24h days and a rolling 7-day week; use the setup timezone and its week start if that matters.
const day = 86400000;
const numbers: Record<string, number> = {
	a: 1,
	one: 1,
	two: 2,
	three: 3,
	four: 4,
	تلت: 3,
	تلات: 3,
	ثلاث: 3,
	اربع: 4,
};
const weekdays = [
	/sunday|الاحد/,
	/monday|الاتنين|الاثنين/,
	/tuesday|التلات|الثلاثا/,
	/wednesday|الاربع/,
	/thursday|الخميس/,
	/friday|الجمع[هة]/,
	/saturday|السبت/,
];
const months = [
	"jan|يناير",
	"feb|فبراير",
	"mar|مارس",
	"apr|ابريل",
	"may|مايو",
	"jun|يونيو",
	"jul|يوليو",
	"aug|اغسطس",
	"sep|سبتمبر",
	"oct|اكتوبر",
	"nov|نوفمبر",
	"dec|ديسمبر",
];
export function period(text: string, from: number) {
	const t = text.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
	// the local calendar date, as a UTC midnight
	const date = Math.round(from / day) * day;
	const today = new Date(date);
	const [y, m] = [today.getUTCFullYear(), today.getUTCMonth()];
	const days = (first: number, count = 1) => ({
		from: from + first * day,
		to: from + (first + count) * day,
	});
	const on = (utc: number, count = 1) => days((utc - date) / day, count);

	if (/day after tomorrow|بعد بكر[هة]|بعد غد/.test(t)) return days(2);
	const count = "(\\d{1,3}|a|one|two|three|four|تلت|تلات|ثلاث|اربع)";
	const value = (s: string) => numbers[s] ?? Number(s);
	const unit = (s: string) => (/week|اسبوع|اسابيع/.test(s) ? 7 : 1);
	const units = "(days?|weeks?|يوم|ايام|اسبوع|اسابيع)";
	// "after 2 weeks" is that week; "next 2 weeks" is everything until then
	let hit = t.match(
		new RegExp(`(?:\\bin|\\bafter|بعد)\\s+${count}\\s+${units}`),
	);
	if (hit) return days(value(hit[1]) * unit(hit[2]), unit(hit[2]));
	hit = t.match(/بعد\s+(يومين|اسبوعين|اسبوع)/);
	if (hit)
		return hit[1] === "يومين" ? days(2) : days(hit[1] === "اسبوع" ? 7 : 14, 7);
	hit = t.match(new RegExp(`(?:next|coming)\\s+${count}\\s+${units}`));
	if (hit) return days(0, value(hit[1]) * unit(hit[2]));
	hit = t.match(
		new RegExp(`${count}\\s+${units}\\s+(?:الجاي|القادم|اللي جاي)`),
	);
	if (hit) return days(0, value(hit[1]) * unit(hit[2]));
	if (/الاسبوعين|يومين الجاي/.test(t))
		return days(0, /اسبوعين/.test(t) ? 14 : 2);

	hit = t.match(/(?<!\d)(\d{1,2})[/-](\d{1,2})(?!\d)/);
	let d = hit ? Number(hit[1]) : 0,
		month = hit ? Number(hit[2]) - 1 : -1;
	for (const [i, names] of months.entries()) {
		const named =
			t.match(new RegExp(`(\\d{1,2})\\s*(?:${names})`)) ||
			t.match(new RegExp(`(?:${names})[a-z]*\\s*(\\d{1,2})`));
		if (named) [d, month] = [Number(named[1]), i];
	}
	if (month < 0) {
		hit = t.match(/(?:يوم|on the)\s+(\d{1,2})(?!\d)/);
		if (hit) {
			d = Number(hit[1]);
			month = d < today.getUTCDate() ? m + 1 : m;
		}
	}
	if (month >= 0 && d >= 1 && d <= 31) {
		// a date well behind us means next year
		const at = Date.UTC(y, month, d);
		return on(at < date - 180 * day ? Date.UTC(y + 1, month, d) : at);
	}

	const weekday = weekdays.findIndex((w) => w.test(t));
	if (weekday >= 0) return days((weekday - today.getUTCDay() + 7) % 7);
	if (/next month|الشهر الجاي|الشهر القادم|الشهر اللي جاي/.test(t))
		return on(
			Date.UTC(y, m + 1, 1),
			(Date.UTC(y, m + 2, 1) - Date.UTC(y, m + 1, 1)) / day,
		);
	if (/month|الشهر/.test(t))
		return days(0, (Date.UTC(y, m + 1, 1) - date) / day);
	if (/next week|الاسبوع الجاي|الاسبوع القادم|الاسبوع اللي جاي/.test(t))
		return days(1, 7);
	if (/week|اسبوع|السبوع/.test(t)) return days(0, 7);
	if (/tomorrow|بكر[هة]|بكرا|غدا/.test(t)) return days(1);
	if (/today|النهارد[هة]|انهارد[هة]|اليوم/.test(t)) return days(0);
	return null;
}
