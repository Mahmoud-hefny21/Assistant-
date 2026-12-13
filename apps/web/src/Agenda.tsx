import { stateLabel } from "./state";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { request, type T } from "./client";
import type { Entry } from "../../../packages/shared/records";
import { Plus } from "lucide-react";
export function Agenda({ t, zone }: { t: T; zone: string }) {
	const day = (s: Date) =>
		new Intl.DateTimeFormat("sv-SE", { timeZone: zone }).format(s);
	const [date, set] = useState(day(new Date()));
	const [mode, view] = useState("agenda");
	const midnight = (d: Date) => {
		const local = new Date(d.toLocaleString("en-US", { timeZone: zone }));
		return new Date(2 * d.getTime() - local.getTime());
	};
	const start = new Date(date + "T00:00:00Z");
	if (mode === "month") start.setUTCDate(1);
	if (mode === "week") start.setUTCDate(start.getUTCDate() - start.getUTCDay());
	const end = new Date(start);
	if (mode === "month") end.setUTCMonth(end.getUTCMonth() + 1);
	else
		end.setUTCDate(
			end.getUTCDate() + (mode === "day" ? 1 : mode === "week" ? 7 : 30),
		);
	const result = useQuery({
		queryKey: ["agenda", date, zone, mode],
		queryFn: () =>
			request<{
				events: Entry[];
				busy: { start: string; end: string }[];
				limited: boolean;
			}>(
				"agenda?from=" +
					midnight(start).toISOString() +
					"&to=" +
					midnight(end).toISOString(),
			),
	});
	const local = (s: string) =>
		new Date(s).toLocaleString(t("en", "ar"), {
			timeZone: zone,
			month: "short",
			day: "numeric",
			hour: "numeric",
			minute: "2-digit",
		});
	function move(n: number) {
		const d = new Date(start);
		if (mode === "month") d.setUTCMonth(d.getUTCMonth() + n);
		else
			d.setUTCDate(
				d.getUTCDate() + n * (mode === "week" ? 7 : mode === "day" ? 1 : 30),
			);
		set(d.toISOString().slice(0, 10));
	}
	const rows = [
		...(result.data?.events || []),
		...(result.data?.busy || []),
	].sort((a, b) => String(a.start).localeCompare(String(b.start)));
	return (
		<section>
			<div className="row">
				<h1>{t("Calendar", "التقويم")}</h1>
				<a href="#new/event" className="primary">
					<Plus />
					{t("Meeting", "اجتماع")}
				</a>
			</div>
			<div className="tabs">
				{[
					["agenda", t("Agenda", "الأجندة")],
					["day", t("Day", "يوم")],
					["week", t("Week", "أسبوع")],
					["month", t("Month", "شهر")],
				].map(([m, label]) => (
					<button
						type="button"
						key={m}
						aria-pressed={m === mode}
						onClick={() => view(m)}
					>
						{label}
					</button>
				))}
			</div>
			<label>
				{zone}
				<input
					type="date"
					value={date}
					onChange={(e) => {
						if (e.target.value) set(e.target.value);
					}}
				/>
			</label>
			<div className="row">
				<button type="button" onClick={() => move(-1)}>
					{t("Previous", "السابق")}
				</button>
				<button type="button" onClick={() => set(day(new Date()))}>
					{t("Today", "اليوم")}
				</button>
				<button type="button" onClick={() => move(1)}>
					{t("Next", "التالي")}
				</button>
			</div>
			{result.error ? (
				<p role="alert">{t("Unavailable", "غير متاح")}</p>
			) : result.isPending ? (
				<p>…</p>
			) : rows.length ? (
				rows.map((r) =>
					"id" in r ? (
						<a key={r.id} className="line" href={"#view/" + r.id}>
							<span>
								<small>
									{local(r.start!)} – {local(r.end!)}
								</small>
								{r.title} · {stateLabel(r.state, t)}
							</span>
						</a>
					) : (
						<p key={r.start}>
							{local(r.start)} – {local(r.end)} · {t("Busy", "مشغول")}
						</p>
					),
				)
			) : (
				<p>{t("No meetings", "لا اجتماعات")}</p>
			)}
			{result.data?.limited && (
				<p>{t("Select a shorter range", "حدد فترة أقصر")}</p>
			)}
		</section>
	);
}
