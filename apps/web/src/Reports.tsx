import { useState } from "react";
import {
	CalendarDays,
	CheckCircle2,
	ChevronRight,
	ClipboardList,
	Sparkles,
	TriangleAlert,
} from "lucide-react";
import { Skeleton } from "./Feedback";
import { useQuery } from "@tanstack/react-query";
import { request, type T } from "./client";
import type { Entry } from "../../../packages/shared/records";

type Data = {
	due: Entry[];
	meetings: Entry[];
	overdue: Entry[];
	briefings: Entry[];
};

export function Reports({ t, zone }: { t: T; zone: string }) {
	const [days, select] = useState(1);
	const q = useQuery({
		queryKey: ["report", days],
		queryFn: () => request<Data>("report?days=" + days),
	});
	const sections = [
		[
			"briefings",
			t("Approved briefings", "موجزات معتمدة"),
			Sparkles,
			"icon-indigo",
		],
		["overdue", t("Overdue", "متأخرة"), TriangleAlert, "icon-rose"],
		[
			"meetings",
			t("Meeting preparation", "التحضير للاجتماعات"),
			CalendarDays,
			"icon-blue",
		],
		[
			"due",
			t("Upcoming deadlines", "المواعيد النهائية"),
			CheckCircle2,
			"icon-emerald",
		],
	] as const;

	return (
		<div className="page-shell">
			<div className="page-hero-band">
				<div className="page-hero-main">
					<span className="page-hero-icon" aria-hidden="true">
						<ClipboardList />
					</span>
					<div className="page-hero-copy">
						<h1>{t("Executive report", "تقرير تنفيذي")}</h1>
						<p>
							{t(
								"Live records and approved briefings",
								"السجلات الحالية والموجزات المعتمدة",
							)}{" "}
							· {zone}
						</p>
					</div>
				</div>
			</div>
			<section className="page-summary">
				<div className="page-summary-item">
					<strong>
						<CalendarDays className="sum-blue" />
						{(q.data?.meetings.length ?? 0).toLocaleString(t("en", "ar"))}
					</strong>
					<span>{t("Meetings", "اجتماعات")}</span>
				</div>
				<div className="page-summary-item">
					<strong>
						<CheckCircle2 className="sum-emerald" />
						{(q.data?.due.length ?? 0).toLocaleString(t("en", "ar"))}
					</strong>
					<span>{t("Deadlines", "مواعيد نهائية")}</span>
				</div>
				<div className="page-summary-item">
					<strong>
						<TriangleAlert className="sum-rose" />
						{(q.data?.overdue.length ?? 0).toLocaleString(t("en", "ar"))}
					</strong>
					<span>{t("Overdue", "متأخرة")}</span>
				</div>
			</section>
			<section className="page-body-card">
				<div className="tabs">
					{[1, 7].map((n) => (
						<button
							key={n}
							type="button"
							aria-pressed={n === days}
							onClick={() => select(n)}
						>
							{n === 1
								? t("Next 24 hours", "خلال ٢٤ ساعة")
								: t("Next 7 days", "خلال ٧ أيام")}
						</button>
					))}
				</div>
				{q.error ? (
					<p role="alert">{t("Report unavailable", "التقرير غير متاح")}</p>
				) : q.isPending ? (
					<Skeleton t={t} />
				) : (
					<div className="report-grid">
						{sections.map(([key, label, Icon, tone]) => (
							<div className="settings-group" key={key}>
								<h2>
									<Icon />
									{label}
								</h2>
								{!q.data[key].length ? (
									<p className="empty-state">{t("No records", "لا سجلات")}</p>
								) : (
									<div className="record-list">
										{q.data[key].map((r) => (
											<a
												key={r.id}
												className="record-row"
												href={"#view/" + r.id}
											>
												<span
													className={"record-icon " + tone}
													aria-hidden="true"
												>
													<Icon />
												</span>
												<span className="record-body">
													<strong className="record-title">{r.title}</strong>
													<small className="record-meta">
														{new Date(r.start || r.updated).toLocaleString(
															t("en", "ar"),
															{ timeZone: zone },
														)}
													</small>
												</span>
												<ChevronRight className="record-arrow" />
											</a>
										))}
									</div>
								)}
							</div>
						))}
					</div>
				)}
			</section>
		</div>
	);
}
