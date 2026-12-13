export type Imported = {
	stamp: string;
	sender: string;
	body: string;
	original: string;
};
export function preview(text: string, mdy: boolean) {
	const rows: Imported[] = [];
	let current: Imported | undefined;
	for (const line of text.split(/\r?\n/)) {
		const header = line
			.replace(/[\u200e\u200f\u202f]/g, (m) => (m === "\u202f" ? " " : ""))
			.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632))
			.match(
				/^\[?(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2,4})[,،]?\s+(\d{1,2}):(\d\d)(?::(\d\d))?\s*(AM|PM|ص|م)?\]?\s+(?:-\s+)?(.+)$/i,
			);
		if (!header) {
			if (current) {
				current.body += "\n" + line;
				current.original += "\n" + line;
			} else if (line.trim()) throw Error("format");
			continue;
		}
		const [, first, second, y, h, min, s, period, rest] = header;
		const day = Number(mdy ? second : first),
			month = Number(mdy ? first : second),
			year = Number(y) + (y.length === 2 ? 2000 : 0);
		const hour = period
			? (Number(h) % 12) + (/pm|م/i.test(period) ? 12 : 0)
			: Number(h);
		const date = new Date(
			Date.UTC(year, month - 1, day, hour, Number(min), Number(s || 0)),
		);
		if (
			year < 2000 ||
			month < 1 ||
			month > 12 ||
			day < 1 ||
			date.getUTCDate() !== day ||
			Number(h) > (period ? 12 : 23) ||
			(period && !Number(h)) ||
			Number(min) > 59 ||
			Number(s || 0) > 59
		)
			throw Error("date");

		const pos = rest.indexOf(": ");
		const originalBody =
			pos < 0 ? line.slice(-rest.length) : line.slice(-(rest.length - pos - 2));
		current = {
			stamp: new Date(+date - 14400000).toISOString(),
			sender: pos < 0 ? "" : rest.slice(0, pos),
			body: originalBody,
			original: line,
		};
		rows.push(current);
		if (rows.length > 200) throw Error("limit");
	}
	if (!rows.length) throw Error("empty");
	return rows;
}
