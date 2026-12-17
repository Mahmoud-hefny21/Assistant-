import { useQuery } from "@tanstack/react-query";
import { CheckSquare, ChevronRight, FilePlus, Link2, Mail } from "lucide-react";
import type { Entry } from "../../../packages/shared/records";
import { type T, request } from "./client";

export function Related({ r, t }: { r: Entry; t: T }) {
	const items = useQuery({
		queryKey: ["children", r.id],
		queryFn: () => request<{ rows: Entry[] }>("items?parent=" + r.id),
	});
	return (
		<section className="page-body-card editor-related">
			<h2>
				<Link2 />
				{t("Related activity", "النشاط المرتبط")}
			</h2>
			{r.parentId && (
				<a className="record-row" href={"#view/" + r.parentId}>
					<span className="record-icon icon-blue" aria-hidden="true">
						<Link2 />
					</span>
					<span className="record-body">
						<strong className="record-title">{t("Source", "المصدر")}</strong>
					</span>
					<ChevronRight className="record-arrow" />
				</a>
			)}
			{items.data?.rows.length ? (
				<div className="record-list">
					{items.data.rows.map((row) => (
						<a className="record-row" key={row.id} href={"#view/" + row.id}>
							<span className="record-icon icon-indigo" aria-hidden="true">
								<FilePlus />
							</span>
							<span className="record-body">
								<strong className="record-title">{row.title}</strong>
								<small className="record-meta">
									{new Date(row.updated).toLocaleDateString(t("en", "ar"))}
								</small>
							</span>
							<ChevronRight className="record-arrow" />
						</a>
					))}
				</div>
			) : null}
			{items.error && (
				<p role="alert">{t("Could not load activity", "تعذر تحميل النشاط")}</p>
			)}
			<div className="related-actions">
				<a className="btn-secondary" href={"#new/note/" + r.id + "/" + r.scope}>
					<FilePlus />
					<span>{t("Add note", "إضافة ملاحظة")}</span>
				</a>
				<a className="btn-secondary" href={"#new/task/" + r.id + "/" + r.scope}>
					<CheckSquare />
					<span>{t("Add task", "إضافة مهمة")}</span>
				</a>
				<a
					className="btn-secondary"
					href={"#new/draft/" + r.id + "/" + r.scope}
				>
					<Mail />
					<span>{t("Draft reply", "مسودة رد")}</span>
				</a>
			</div>
		</section>
	);
}
