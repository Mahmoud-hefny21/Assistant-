import { useState } from "react";
import { flushSync } from "react-dom";
import { EditStatus, notify } from "./Feedback";
import { request, type T } from "./client";
import type { Entry } from "../../../packages/shared/records";
export function Analyze({ t, id }: { t: T; id?: string }) {
	const [status, set] = useState("");
	const [busy, wait] = useState(false);
	return (
		<div>
			<button
				type="button"
				className="primary"
				disabled={busy}
				onClick={async () => {
					wait(true);
					set(t("Analyzing…", "جارٍ التحليل…"));
					try {
						const r = await request<{ tokens: number; count: number }>(
							"analysis",
							{ id },
						);
						notify(t("Analysis complete", "اكتمل التحليل"));
						set(
							t("Proposals", "مقترحات") +
								" " +
								r.count +
								" · " +
								r.tokens +
								t(" tokens", " رمز"),
						);
					} catch (e) {
						notify(
							t("Analysis blocked or failed", "تعذر إكمال التحليل"),
							"error",
						);
						const reason = (e as Error).message;
						set(
							reason === "paused"
								? t(
										"Check the pause setting, daily limit and free project verification.",
										"راجع إيقاف التحليل والحد اليومي وتأكيد الخطة المجانية.",
									)
								: reason === "limit"
									? t("Daily limit reached.", "تم بلوغ الحد اليومي.")
									: reason === "privacy"
										? t("Privacy approval required.", "موافقة الخصوصية مطلوبة.")
										: t(
												"Analysis unavailable. Check Operations.",
												"تعذر التحليل. راجع مركز الإدارة.",
											),
						);
					} finally {
						wait(false);
					}
				}}
			>
				{id
					? t("Analyze saved source", "تحليل المصدر المحفوظ")
					: t(
							"Test Gemini with synthetic data",
							"اختبار جيميني ببيانات تجريبية",
						)}
			</button>
			<p role="status">{status}</p>
		</div>
	);
}
export function Review({
	t,
	r,
	refresh,
}: {
	t: T;
	r: Entry;
	refresh: () => void;
}) {
	const [msg, set] = useState("");
	const [title, rename] = useState(r.title);
	const [body, edit] = useState(r.body);
	async function decide(action: string) {
		if (
			action === "approved" &&
			!confirm(
				t(
					"I checked the evidence and uncertainties. Create a shared internal record?",
					"راجعت الأدلة والشكوك. هل تريد إنشاء سجل مشترك؟",
				),
			)
		)
			return;
		try {
			await request("review/" + r.id, {
				action,
				version: r.version,
				title,
				body,
				confirmed: action === "approved",
			});
			notify(t("Decision saved", "تم حفظ القرار"));
			flushSync(() => {
				rename(r.title);
				edit(r.body);
			});
			refresh();
			location.hash = "proposal";
		} catch {
			notify(t("Decision not saved", "لم يتم حفظ القرار"), "error");
			set(
				t(
					"Decision failed. Check source and calendar.",
					"تعذر القرار. راجع المصدر والتقويم.",
				),
			);
		}
	}
	return (
		<div>
			<p>
				{r.state} · {r.meta.type} · {r.meta.confidence} · {r.meta.change}
			</p>
			<h2>{t("Source evidence", "الدليل من المصدر")}</h2>
			<blockquote>{r.meta.evidence}</blockquote>
			{r.meta.summary && <p>{r.meta.summary}</p>}
			{Array.isArray(r.meta.uncertainties) &&
				r.meta.uncertainties.length > 0 && (
					<p className="due-late">
						{t("Needs clarification", "يحتاج إلى توضيح")} ·{" "}
						{r.meta.uncertainties.join(" · ")}
					</p>
				)}
			{(title !== r.title || body !== r.body) && (
				<details>
					<summary>
						{t("Compare original proposal", "مقارنة بالمقترح الأصلي")}
					</summary>
					<strong>{r.title}</strong>
					<p>{r.body}</p>
				</details>
			)}
			<p>
				{r.start} {r.end}
			</p>
			{["pending", "snoozed"].includes(r.state) && (
				<>
					<label>
						{t("Proposal", "اقتراح")}
						<input value={title} onChange={(e) => rename(e.target.value)} />
					</label>
					<label>
						{t("Details", "التفاصيل")}
						<textarea value={body} onChange={(e) => edit(e.target.value)} />
					</label>
					<EditStatus t={t} dirty={body !== r.body || title !== r.title} />
					<div className="tabs">
						{[
							["approved", t("Approve", "اعتماد")],
							["rejected", t("Reject", "رفض")],
							["snoozed", t("Snooze", "تأجيل")],
						].map(([key, name]) => (
							<button type="button" key={key} onClick={() => decide(key)}>
								{name}
							</button>
						))}
					</div>
				</>
			)}
			<p role="alert">{msg}</p>
		</div>
	);
}
