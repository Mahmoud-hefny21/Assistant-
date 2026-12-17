import { stateLabel } from "./state";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { there, request, type T } from "./client";
import type { Entry } from "../../../packages/shared/records";
import { CalendarDays, ChevronRight, Clock, Globe, Plus } from "lucide-react";
import { midnight, wholeDays } from "../../../packages/shared/day";
import { Skeleton } from "./Feedback";
export function Agenda({
	t,
	zone,
	company,
}: {
	t: T;
	zone: string;
	company: string;
}) {
	const day = (s: Date) =>
		new Intl.DateTimeFormat("sv-SE", { timeZone: zone }).format(s);
	const [date, set] = useState(day(new Date()));
	const [mode, view] = useState("agenda");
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
					midnight(start.toISOString().slice(0, 10), zone) +
					"&to=" +
					midnight(end.toISOString().slice(0, 10), zone),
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
	const clock = (s: string) => {
		const mine = new Date(s).toLocaleTimeString(t("en", "ar"), {
			timeZone: zone,
			hour: "numeric",
			minute: "2-digit",
		});
		const other = there(s, company, t("en", "ar"));
		return other ? `${mine} (${other})` : mine;
	};
	const today = day(new Date());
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
	const when = (from: string, to: string) =>
		wholeDays(from, to, company)
			? t("All day", "طوال اليوم")
			: clock(from) +
				" – " +
				(day(new Date(from)) === day(new Date(to)) ? clock(to) : local(to));
	// shortcut: an event lists under its start day only, spread multi-day events if that matters
	const byDay = new Map<string, typeof rows>();
	for (const r of rows) {
		// all-day events keep their company-zone date on every device
		const key = wholeDays(r.start!, r.end || "", company)
			? new Intl.DateTimeFormat("sv-SE", { timeZone: company }).format(
					new Date(r.start!),
				)
			: day(new Date(r.start!));
		byDay.set(key, [...(byDay.get(key) || []), r]);
	}
	// the week view shows all seven days, empty ones too
	const days =
		mode === "week"
			? Array.from({ length: 7 }, (_, i) =>
					new Date(+start + i * 86400000).toISOString().slice(0, 10),
				)
			: [...byDay.keys()];
	const modeLabels: Record<string, string> = {
		agenda: t("Agenda", "الأجندة"),
		day: t("Day", "يوم"),
		week: t("Week", "أسبوع"),
		month: t("Month", "شهر"),
	};
	return (
		<div className="page-shell tone-blue">
			<div className="page-hero-band">
				<div className="page-hero-main">
					<span className="page-hero-icon" aria-hidden="true">
						<CalendarDays />
					</span>
					<div className="page-hero-copy">
						<h1>{t("Calendar", "التقويم")}</h1>
						<p>{t("Your schedule", "جدولك اليومي")}</p>
					</div>
				</div>
				<a href="#new/event" className="hero-cta">
					<Plus />
					<span>{t("Meeting", "اجتماع")}</span>
				</a>
			</div>
			<section className="page-summary">
				<div className="page-summary-item">
					<strong>
						<CalendarDays className="sum-blue" />
						{(result.data?.events.length ?? 0).toLocaleString(t("en", "ar"))}
					</strong>
					<span>{t("Meetings", "اجتماعات")}</span>
				</div>
				<div className="page-summary-item">
					<strong>
						<Clock className="sum-emerald" />
						{modeLabels[mode]}
					</strong>
					<span>{t("View mode", "طريقة العرض")}</span>
				</div>
				<div className="page-summary-item">
					<strong>
						<Globe className="sum-gold" />
						{zone}
					</strong>
					<span>{t("Time zone", "المنطقة الزمنية")}</span>
				</div>
			</section>
			<section className="page-body-card agenda-page">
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
				<div className="agenda-toolbar">
					<label className="agenda-date">
						{zone}
						<input
							type="date"
							value={date}
							onChange={(e) => {
								if (e.target.value) set(e.target.value);
							}}
						/>
					</label>
					<div className="row agenda-nav">
						<button
							type="button"
							className="btn-secondary"
							onClick={() => move(-1)}
						>
							{t("Previous", "السابق")}
						</button>
						<button
							type="button"
							className="btn-secondary"
							onClick={() => set(day(new Date()))}
						>
							{t("Today", "اليوم")}
						</button>
						<button
							type="button"
							className="btn-secondary"
							onClick={() => move(1)}
						>
							{t("Next", "التالي")}
						</button>
					</div>
				</div>
				{result.error ? (
					<p role="alert">{t("Unavailable", "غير متاح")}</p>
				) : result.isPending ? (
					<Skeleton t={t} />
				) : rows.length || mode === "week" ? (
					<div className={mode === "week" ? "week-grid" : "record-list"}>
						{days.map((key) => (
							<div className="agenda-col" key={key}>
								<h3
									className="agenda-day"
									aria-current={key === today ? "date" : undefined}
								>
									{new Date(midnight(key, zone)).toLocaleDateString(
										t("en", "ar"),
										{
											timeZone: zone,
											weekday: mode === "week" ? "short" : "long",
											month: "short",
											day: "numeric",
										},
									)}
									{key === today && " · " + t("Today", "اليوم")}
								</h3>
								{(byDay.get(key) || []).map((r) =>
									"id" in r ? (
										<a key={r.id} className="record-row" href={"#view/" + r.id}>
											<span
												className="record-icon icon-blue"
												aria-hidden="true"
											>
												<CalendarDays />
											</span>
											<span className="record-body">
												<strong className="record-title">{r.title}</strong>
												<small className="record-meta">
													<span>{when(r.start!, r.end!)}</span>
													<span className="meta-pill">
														{stateLabel(r.state, t)}
													</span>
												</small>
											</span>
											<ChevronRight className="record-arrow" />
										</a>
									) : (
										<div key={r.start + r.end} className="agenda-busy">
											<Clock />
											<span>
												{when(r.start, r.end)} · {t("Busy", "مشغول")}
											</span>
										</div>
									),
								)}
							</div>
						))}
					</div>
				) : (
					<p className="empty-state">{t("No meetings", "لا اجتماعات")}</p>
				)}
				{result.data?.limited && (
					<p className="page-note">
						{t("Select a shorter range", "حدد فترة أقصر")}
					</p>
				)}
			</section>
		</div>
	);
}
