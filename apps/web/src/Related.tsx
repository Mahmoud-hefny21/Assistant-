import { useQuery } from "@tanstack/react-query";
import type { Entry } from "../../../packages/shared/records";
import { type T, request } from "./client";
export function Related({ r, t }: { r: Entry; t: T }) {
	const items = useQuery({
		queryKey: ["children", r.id],
		queryFn: () => request<{ rows: Entry[] }>("items?parent=" + r.id),
	});
	return (
		<div>
			<h2>{t("Related activity", "النشاط المرتبط")}</h2>
			{r.parentId && (
				<a href={"#view/" + r.parentId}>{t("Source", "المصدر")}</a>
			)}
			{items.data?.rows.map((row) => (
				<a className="line" key={row.id} href={"#view/" + row.id}>
					{row.title} · {new Date(row.updated).toLocaleDateString()}
				</a>
			))}
			{items.error && (
				<p>{t("Could not load activity", "تعذر تحميل النشاط")}</p>
			)}
			<div className="tabs">
				<a href={"#new/note/" + r.id + "/" + r.scope}>
					{t("Add note", "إضافة ملاحظة")}
				</a>
				<a href={"#new/task/" + r.id + "/" + r.scope}>
					{t("Add task", "إضافة مهمة")}
				</a>
				<a href={"#new/draft/" + r.id + "/" + r.scope}>
					{t("Draft reply", "مسودة رد")}
				</a>
			</div>
		</div>
	);
}
