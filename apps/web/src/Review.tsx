import { useState } from "react";
import { flushSync } from "react-dom";
import { EditStatus, notify } from "./Feedback";
import { here, request, type T } from "./client";
import type { Entry } from "../../../packages/shared/records";
import { useQuery } from "@tanstack/react-query";
import {
	keys,
	providers,
	type Provider,
	estimate,
} from "../../../packages/shared/providers";
type Usage = {
	key: Provider;
	enabled: boolean;
	privacy: boolean;
	input: number;
	output: number;
	tokens: number;
	requests: number;
};
export function Analyze({ t, id }: { t: T; id?: string }) {
	const [provider, choose] = useState<Provider>("gemini");
	const usage = useQuery({
		queryKey: ["providers"],
		queryFn: () => request<Usage[]>("providers"),
	});
	const selected = usage.data?.find((p) => p.key === provider);
	const paid = provider !== "gemini";
	const [status, set] = useState("");
	const [found, setFound] = useState(0);
	const [busy, wait] = useState(false);
	return (
		<div className="provider-panel">
			<label>
				{t("AI provider", "مزوّد الذكاء الاصطناعي")}
				<select
					disabled={busy}
					value={provider}
					onChange={(e) => {
						choose(e.target.value as Provider);
						set("");
					}}
				>
					{keys.map((key) => (
						<option key={key} value={key}>
							{providers[key].name}
						</option>
					))}
				</select>
			</label>
			{usage.isError && (
				<p role="alert">{t("Usage unavailable", "تعذر عرض الاستهلاك")}</p>
			)}
			{selected && (
				<p>
					{t("Today (UTC)", "اليوم (UTC)")} · {selected.requests}{" "}
					{t("requests", "طلب")} · {selected.tokens} {t("tokens", "رمز")}
					<br />
					{t("Input", "الدخل")} {selected.input} · {t("Output", "الخرج")}{" "}
					{selected.output} · ≈ $
					{estimate(provider, selected.input, selected.output).toFixed(4)}
				</p>
			)}
			{paid && (
				<p>
					{t(
						"Paid API. Estimated USD per 1,000 input and 300 output tokens",
						"خدمة مدفوعة. التكلفة التقديرية بالدولار لكل ١٠٠٠ رمز دخل و٣٠٠ رمز خرج",
					)}{" "}
					· ${estimate(provider, 1000, 300).toFixed(4)}
					{!selected?.enabled && t(" · Disabled", " · متوقفة")}
				</p>
			)}
			{id && !selected?.privacy && (
				<p>{t("Privacy approval required.", "موافقة الخصوصية مطلوبة.")}</p>
			)}
			<button
				type="button"
				className="primary"
				disabled={
					busy || (paid && !selected?.enabled) || (!!id && !selected?.privacy)
				}
				onClick={async () => {
					if (
						paid &&
						!confirm(
							providers[provider].name +
								" · " +
								t(
									"This request may incur charges. Continue?",
									"قد يتم خصم رسوم لهذا الطلب. متابعة؟",
								),
						)
					)
						return;
					wait(true);
					setFound(0);
					set(t("Analyzing…", "جارٍ التحليل…"));
					try {
						const r = await request<{ tokens: number; count: number }>(
							"analysis",
							{ id, provider, confirmed: paid },
						);
						notify(t("Analysis complete", "اكتمل التحليل"));
						setFound(r.count);
						set(
							r.count
								? t(
										`Found ${r.count} suggestion(s). Nothing is created until you approve.`,
										`وجدنا ${r.count} اقتراحًا. لن يُنشأ أي شيء قبل موافقتك.`,
									)
								: t(
										"No tasks, dates or decisions found.",
										"لا توجد مهام أو مواعيد أو قرارات في هذا النص.",
									),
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
						void usage.refetch();
						wait(false);
					}
				}}
			>
				{id
					? t(
							"Find tasks, dates and decisions with AI",
							"استخرج المهام والمواعيد والقرارات بالذكاء الاصطناعي",
						)
					: paid
						? t("Test with synthetic data", "اختبار ببيانات تجريبية")
						: t(
								"Test Gemini with synthetic data",
								"اختبار جيميني ببيانات تجريبية",
							)}
			</button>
			<p role="status">{status}</p>
			{found > 0 && (
				<a className="btn-secondary" href="#proposal">
					{t("Review suggestions", "راجع الاقتراحات")}
				</a>
			)}
		</div>
	);
}
export function Review({
	t,
	r,
	refresh,
	zone,
}: {
	t: T;
	r: Entry;
	refresh: () => void;
	zone: string;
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
			const { calendar } = await request<{ calendar: string }>(
				"review/" + r.id,
				{
					action,
					version: r.version,
					title,
					body,
					confirmed: action === "approved",
				},
			);
			if (calendar === "failed")
				notify(
					t(
						"Saved here, but not added to Google Calendar. Reconnect Google Calendar in Settings.",
						"تم الحفظ هنا، لكن لم يُضف إلى تقويم Google. أعد ربط تقويم Google من الإعدادات.",
					),
					"error",
				);
			else
				notify(
					calendar === "added"
						? t(
								"Saved and added to Google Calendar",
								"تم الحفظ والإضافة إلى تقويم Google",
							)
						: t("Decision saved", "تم حفظ القرار"),
				);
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
	const names: Record<string, string> = {
		pending: t("Waiting for you", "بانتظارك"),
		snoozed: t("Snoozed", "مؤجل"),
		approved: t("Approved", "معتمد"),
		rejected: t("Rejected", "مرفوض"),
		event: t("Meeting", "اجتماع"),
		task: t("Task", "مهمة"),
		draft: t("Reply draft", "مسودة رد"),
		briefing: t("Briefing", "موجز"),
		fact: t("Fact", "معلومة"),
		note: t("Note", "ملاحظة"),
		high: t("High confidence", "ثقة عالية"),
		medium: t("Medium confidence", "ثقة متوسطة"),
		low: t("Low confidence", "ثقة ضعيفة"),
	};
	const day = (s: string) =>
		new Date(s).toLocaleDateString(t("en", "ar"), {
			weekday: "long",
			day: "numeric",
			month: "long",
			year: "numeric",
		});
	const time = (s: string) =>
		new Date(s).toLocaleTimeString(t("en", "ar"), {
			hour: "numeric",
			minute: "2-digit",
		});
	return (
		<div className="review-detail">
			<p className="record-meta">
				{[r.state, String(r.meta.type), String(r.meta.confidence)].map(
					(k) =>
						names[k] && (
							<span className="meta-pill" key={k}>
								{names[k]}
							</span>
						),
				)}
			</p>
			{r.start && (
				<>
					<h2>{t("When", "الموعد")}</h2>
					<p>
						<strong>{day(r.start)}</strong>
						<br />
						{time(r.start)}
						{r.end &&
							` – ${day(r.end) === day(r.start) ? "" : day(r.end) + " "}${time(r.end)}`}
						<br />
						<small className="page-note">{here}</small>
					</p>
					{zone !== here && (
						<p className="page-note">
							{zone}:{" "}
							{new Date(r.start).toLocaleString(t("en", "ar"), {
								timeZone: zone,
								weekday: "short",
								hour: "numeric",
								minute: "2-digit",
							})}
						</p>
					)}
				</>
			)}
			{Array.isArray(r.meta.uncertainties) &&
				r.meta.uncertainties.length > 0 && (
					<p className="due-late">
						{t("Needs clarification", "يحتاج إلى توضيح")} ·{" "}
						{r.meta.uncertainties.join(" · ")}
					</p>
				)}
			{["pending", "snoozed"].includes(r.state) ? (
				<>
					<label>
						{t("Title", "العنوان")}
						<input value={title} onChange={(e) => rename(e.target.value)} />
					</label>
					<label>
						{t("Details", "التفاصيل")}
						<textarea value={body} onChange={(e) => edit(e.target.value)} />
					</label>
					<EditStatus t={t} dirty={body !== r.body || title !== r.title} />
					{(title !== r.title || body !== r.body) && (
						<details>
							<summary>
								{t("Compare original proposal", "مقارنة بالمقترح الأصلي")}
							</summary>
							<strong>{r.title}</strong>
							<p>{r.body}</p>
						</details>
					)}
				</>
			) : (
				<p className="original">{r.body}</p>
			)}
			<h2>{t("Source evidence", "الدليل من المصدر")}</h2>
			<blockquote>{r.meta.evidence}</blockquote>
			{r.meta.summary && <p className="page-note">{r.meta.summary}</p>}
			{["pending", "snoozed"].includes(r.state) && (
				<div className="row">
					{(
						[
							["approved", t("Approve", "اعتماد"), "primary"],
							["snoozed", t("Snooze", "تأجيل"), "btn-secondary"],
							["rejected", t("Reject", "رفض"), "btn-danger"],
						] as const
					).map(([key, name, style]) => (
						<button
							type="button"
							className={style}
							key={key}
							onClick={() => decide(key)}
						>
							{name}
						</button>
					))}
				</div>
			)}
			<p role="alert">{msg}</p>
		</div>
	);
}
