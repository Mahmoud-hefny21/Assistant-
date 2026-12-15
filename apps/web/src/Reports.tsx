import { useState } from "react";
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
	return (
		<>
			<section>
				<h1>{t("Executive report", "تقرير تنفيذي")}</h1>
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
				<p>
					{t(
						"Live records and approved briefings",
						"السجلات الحالية والموجزات المعتمدة",
					)}{" "}
					· {zone}
				</p>
			</section>
			{q.error ? (
				<p role="alert">{t("Report unavailable", "التقرير غير متاح")}</p>
			) : q.isPending ? (
				<Skeleton t={t} />
			) : (
				(
					[
						["briefings", t("Approved briefings", "موجزات معتمدة")],
						["overdue", t("Overdue", "متأخرة")],
						["meetings", t("Meeting preparation", "التحضير للاجتماعات")],
						["due", t("Upcoming deadlines", "المواعيد النهائية")],
					] as const
				).map(([key, label]) => (
					<section key={key}>
						<h2>{label}</h2>
						{!q.data[key].length && <p>{t("No records", "لا سجلات")}</p>}
						{q.data[key].map((r) => (
							<a key={r.id} className="line" href={"#view/" + r.id}>
								<span>
									{r.title}
									<small>
										{new Date(r.start || r.updated).toLocaleString(
											t("en", "ar"),
											{ timeZone: zone },
										)}
									</small>
								</span>
							</a>
						))}
					</section>
				))
			)}
		</>
	);
}
