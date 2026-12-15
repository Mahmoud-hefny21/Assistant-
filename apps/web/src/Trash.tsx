import { useInfiniteQuery } from "@tanstack/react-query";
import { Trash2, RotateCcw } from "lucide-react";
import { request, type T } from "./client";
import { notify } from "./Feedback";
import type { Entry } from "../../../packages/shared/records";
type Row = Pick<Entry, "id" | "title" | "version" | "updated">;
export async function recycle(
	row: Row,
	restore: boolean,
	t: T,
	refresh: () => void,
	undo = false,
) {
	if (
		!restore &&
		!undo &&
		!confirm(
			t(
				"Move this record to Trash? Linked records remain in place.",
				"نقل السجل إلى المحذوفات؟ ستبقى السجلات المرتبطة في مكانها.",
			),
		)
	)
		return;
	try {
		const { version } = await request<{ version: number }>("trash/" + row.id, {
			version: row.version,
			action: restore ? "restore" : "trash",
		});
		refresh();
		notify(
			restore
				? t("Restored", "تم الاسترجاع")
				: t("Moved to Trash", "تم النقل إلى المحذوفات"),
			restore ? "success" : "removed",
			undo
				? undefined
				: async () => {
						await recycle({ ...row, version }, !restore, t, refresh, true);
					},
		);
		if (!restore && location.hash === "#view/" + row.id)
			location.hash = "trash";
	} catch (e) {
		notify(
			(e as Error).message === "conflict"
				? t(
						"Record changed or time unavailable. Refresh and check the calendar.",
						"تغيّر السجل أو تعارض الموعد. حدّث الصفحة وراجع التقويم.",
					)
				: (e as Error).message === "parent"
					? t("Restore the parent first.", "استرجع السجل الرئيسي أولاً.")
					: t("Could not update Trash.", "تعذر تحديث المحذوفات."),
			"error",
		);
	}
}
export function Trash({ t, refresh }: { t: T; refresh: () => void }) {
	const q = useInfiniteQuery({
		queryKey: ["trash"],
		initialPageParam: "",
		queryFn: ({ pageParam }) =>
			request<{ rows: Row[]; next: string | null }>(
				"trash" + (pageParam ? "?cursor=" + pageParam : ""),
			),
		getNextPageParam: (p) => p.next,
	});
	const rows = q.data?.pages.flatMap((p) => p.rows) ?? [];
	return (
		<section>
			<h1>
				<Trash2 /> {t("Trash", "المحذوفات")}
			</h1>
			<p>
				{t(
					"Only your local records appear here.",
					"تظهر هنا سجلاتك المحلية فقط.",
				)}
			</p>
			{q.isPending ? (
				t("Loading…", "تحميل…")
			) : q.error ? (
				<button type="button" onClick={() => q.refetch()}>
					{t("Retry", "إعادة المحاولة")}
				</button>
			) : !rows.length ? (
				t("Trash is empty", "المحذوفات فارغة")
			) : (
				rows.map((r) => (
					<div className="row" key={r.id}>
						<span>
							{r.title}
							<small>
								{new Date(r.updated).toLocaleDateString(t("en", "ar"))}
							</small>
						</span>
						<button type="button" onClick={() => recycle(r, true, t, refresh)}>
							<RotateCcw />
							{t("Restore", "استرجاع")}
						</button>
					</div>
				))
			)}
			{q.hasNextPage && (
				<button type="button" onClick={() => q.fetchNextPage()}>
					{t("More", "المزيد")}
				</button>
			)}
		</section>
	);
}
