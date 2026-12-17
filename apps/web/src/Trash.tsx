import { useInfiniteQuery } from "@tanstack/react-query";
import { Lock, RotateCcw, Trash2 } from "lucide-react";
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
export async function purge(id: string, t: T, refresh: () => void) {
	if (
		!confirm(
			t(
				"Delete forever? This cannot be undone.",
				"حذف نهائي؟ لا يمكن التراجع.",
			),
		)
	)
		return false;
	try {
		await request("trash/" + id, undefined, "DELETE");
		refresh();
		notify(t("Deleted permanently", "تم الحذف نهائيًا"), "removed");
		return true;
	} catch (e) {
		notify(
			(e as Error).message === "linked"
				? t(
						"Other records are linked to this one. Delete them first.",
						"توجد سجلات مرتبطة بهذا السجل. احذفها أولاً.",
					)
				: (e as Error).message === "delivery"
					? t(
							"This has a send history, so it is kept.",
							"له سجل إرسال، لذلك يتم الاحتفاظ به.",
						)
					: t("Could not delete.", "تعذر الحذف."),
			"error",
		);
		return false;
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
		<div className="page-shell">
			<div className="page-hero-band">
				<div className="page-hero-main">
					<span className="page-hero-icon" aria-hidden="true">
						<Trash2 />
					</span>
					<div className="page-hero-copy">
						<h1>{t("Trash", "المحذوفات")}</h1>
						<p>{t("Deleted items", "العناصر المحذوفة")}</p>
					</div>
				</div>
			</div>
			<section className="page-summary">
				<div className="page-summary-item">
					<strong>
						<Trash2 className="sum-rose" />
						{rows.length.toLocaleString(t("en", "ar"))}
						{q.hasNextPage ? "+" : ""}
					</strong>
					<span>{t("In Trash", "في المحذوفات")}</span>
				</div>
				<div className="page-summary-item">
					<strong>
						<RotateCcw className="sum-emerald" />
						{t("Instant", "فوري")}
					</strong>
					<span>{t("Restore", "الاسترجاع")}</span>
				</div>
				<div className="page-summary-item">
					<strong>
						<Lock className="sum-blue" />
						{t("Private", "خاص")}
					</strong>
					<span>{t("Local only", "محلي فقط")}</span>
				</div>
			</section>
			<section className="page-body-card">
				{q.isPending ? (
					<p className="empty-state">{t("Loading…", "تحميل…")}</p>
				) : q.error ? (
					<div className="empty-state">
						<button
							type="button"
							className="btn-secondary"
							onClick={() => q.refetch()}
						>
							{t("Retry", "إعادة المحاولة")}
						</button>
					</div>
				) : !rows.length ? (
					<p className="empty-state">
						{t("Trash is empty", "المحذوفات فارغة")}
					</p>
				) : (
					<div className="record-list">
						{rows.map((r) => (
							<div className="record-row trash-row" key={r.id}>
								<span className="record-icon icon-rose" aria-hidden="true">
									<Trash2 />
								</span>
								<span className="record-body">
									<strong className="record-title">{r.title}</strong>
									<small className="record-meta">
										<span>
											{new Date(r.updated).toLocaleDateString(t("en", "ar"))}
										</span>
									</small>
								</span>
								<button
									type="button"
									className="btn-secondary"
									onClick={() => recycle(r, true, t, refresh)}
								>
									<RotateCcw />
									<span>{t("Restore", "استرجاع")}</span>
								</button>
								<button
									type="button"
									className="btn-danger"
									onClick={() => purge(r.id, t, refresh)}
								>
									<Trash2 />
									<span>{t("Delete forever", "حذف نهائي")}</span>
								</button>
							</div>
						))}
					</div>
				)}
				{q.hasNextPage && (
					<button
						type="button"
						className="btn-secondary load-more"
						onClick={() => q.fetchNextPage()}
					>
						{t("More", "المزيد")}
					</button>
				)}
			</section>
		</div>
	);
}
