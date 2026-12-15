export function midnight(day: string, zone: string) {
	const target = Date.parse(day + "T00:00:00Z");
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
