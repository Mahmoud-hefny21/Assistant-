export function midnight(day: string, zone: string) {
	return zoned(day + "T00:00", zone);
}
// Local wall-clock "YYYY-MM-DDTHH:mm[:ss]" in `zone` → UTC ISO string.
export function zoned(local: string, zone: string) {
	const target = Date.parse(local.slice(0, 16) + "Z"); // whole minutes: the clock below has no seconds
	const clock = new Intl.DateTimeFormat("en-GB", {
		timeZone: zone,
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
		hour: "2-digit",
		minute: "2-digit",
		hourCycle: "h23",
	});
	let instant = target;
	for (let i = 0; i < 3; i++) {
		const parts = Object.fromEntries(
			clock.formatToParts(instant).map((p) => [p.type, Number(p.value)]),
		);
		const delta =
			target -
			Date.UTC(
				parts.year,
				parts.month - 1,
				parts.day,
				parts.hour,
				parts.minute,
			);
		if (!delta) break;
		instant += delta;
	}
	return new Date(instant).toISOString();
}
// All-day events are stored as whole local days, midnight to midnight.
export function wholeDays(start: string, end: string, zone: string) {
	const local = (s: string) =>
		midnight(
			new Intl.DateTimeFormat("sv-SE", { timeZone: zone }).format(new Date(s)),
			zone,
		) === new Date(s).toISOString();
	if (!(Date.parse(end) > Date.parse(start))) return false;
	return local(start) && local(end);
}
