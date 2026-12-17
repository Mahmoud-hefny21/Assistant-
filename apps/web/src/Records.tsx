import { SendDraft } from "./SendDraft";
import { Grant } from "./Grant";
import { flushSync } from "react-dom";
import { Trash, recycle } from "./Trash";
import { Reports } from "./Reports";
import { stateLabel } from "./state";
import { ImportChat } from "./ImportChat";
import { Agenda } from "./Agenda";
import { Versions } from "./Versions";
import { Related } from "./Related";
import { Analyze, Review } from "./Review";
import Chat from "./Chat";
import { useState, useRef, useCallback, useEffect } from "react";
import { Skeleton } from "./Feedback";
import { EditStatus, notify } from "./Feedback";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import {
	Bell,
	CalendarDays,
	CheckCircle2,
	CheckSquare,
	ChevronRight,
	ClipboardList,
	Files,
	Inbox,
	LayoutGrid,
	Lock,
	Mail,
	Plus,
	Search,
	ShieldCheck,
	Sparkles,
} from "lucide-react";
import { request, type Me, type T } from "./client";
import type { Entry, Kind } from "../../../packages/shared/records";
type Props = { me: Me; t: T; path: string; refresh: () => void };
export default function Records(props: Props) {
	const { path, t, me, refresh } = props;
	const [page, id] = path.split("/");
	const [q, set] = useState("");
	const [term, searchFor] = useState("");
	const [category, choose] = useState("");
	useEffect(() => {
		const timer = setTimeout(() => searchFor(q.trim()), 220);
		return () => clearTimeout(timer);
	}, [q]);
	const [filter, filterBy] = useState("");
	const hub = [
		"contact",
		"company",
		"project",
		"document",
		"note",
		"fact",
		"briefing",
	];
	const kind = (
		page === "hub" ? "contact" : page === "new" ? id : page
	) as Kind;
	const labels = {
		event: t("Calendar", "التقويم"),
		task: t("Tasks", "المهام"),
		request: t("Requests", "الطلبات"),
		contact: t("Contacts", "جهات الاتصال"),
		company: t("Companies", "الشركات"),
		project: t("Projects", "المشروعات"),
		document: t("Documents", "الوثائق"),
		note: t("Notes", "الملاحظات"),
		message: t("Messages", "الرسائل"),
		draft: t("Drafts", "المسودات"),
		proposal: t("AI review", "المراجعة"),
		briefing: t("Briefings", "الموجزات"),
		fact: t("Memory", "الذاكرة"),
	};
	const search = ["search", "assistant"].includes(page);
	const item = useQuery({
		queryKey: ["item", id],
		enabled: page === "view",
		queryFn: () => request<Entry>("item/" + id),
	});
	const alerts = useQuery({
		queryKey: ["alerts"],
		enabled: page === "alerts",
		queryFn: () =>
			request<
				{ id: string; itemId: string; read: boolean; item: { title: string } }[]
			>("alerts"),
	});
	const list = useInfiniteQuery({
		queryKey: ["list", kind, term, category, filter],
		initialPageParam: "",
		enabled: !["view", "new", "alerts", "event", "report", "trash"].includes(
			page,
		),
		getNextPageParam: (r: { rows: Entry[]; next: string | null }) => r.next,
		queryFn: ({ pageParam }) =>
			request<{ rows: Entry[]; next: string | null }>("search", {
				kind: search ? category || undefined : kind,
				q: term,
				filter: filter || undefined,
				...(pageParam ? { cursor: pageParam } : {}),
			}),
	});
	const rows = list.data?.pages.flatMap((p) => p.rows) || [];
	const empty = (
		<p className="empty-state">{t("Nothing here yet", "لا توجد عناصر")}</p>
	);
	const loading = <Skeleton t={t} />;
	const error = (
		<p role="alert">
			{t("Unavailable or access denied", "غير متاح أو غير مصرح")}
		</p>
	);
	if (page === "alerts") {
		const unread = alerts.data?.filter((a) => !a.read).length ?? 0;
		return (
			<div className="page-shell">
				<div className="page-hero-band">
					<div className="page-hero-main">
						<span className="page-hero-icon" aria-hidden="true">
							<Bell />
						</span>
						<div className="page-hero-copy">
							<h1>{t("Notifications", "الإشعارات")}</h1>
							<p>
								{t(
									"Stay on top of approvals, updates, and reminders.",
									"تابع الموافقات والتحديثات والتذكيرات أولًا بأول.",
								)}
							</p>
						</div>
					</div>
				</div>
				<section className="page-summary">
					<div className="page-summary-item">
						<strong>
							<Bell className="sum-blue" />
							{(alerts.data?.length ?? 0).toLocaleString(t("en", "ar"))}
						</strong>
						<span>{t("Total", "الكل")}</span>
					</div>
					<div className="page-summary-item">
						<strong>
							<Sparkles className="sum-rose" />
							{unread.toLocaleString(t("en", "ar"))}
						</strong>
						<span>{t("Unread", "غير مقروء")}</span>
					</div>
					<div className="page-summary-item">
						<strong>
							<CheckCircle2 className="sum-emerald" />
							{unread ? t("Attention", "تحتاج مراجعة") : t("Caught up", "مكتمل")}
						</strong>
						<span>{t("Status", "الحالة")}</span>
					</div>
				</section>
				<section className="page-body-card">
					{alerts.isPending ? (
						loading
					) : alerts.error ? (
						error
					) : alerts.data?.length ? (
						<div className="record-list">
							{alerts.data.map((a) => (
								<button
									key={a.id}
									type="button"
									className="record-row alert-row"
									onClick={async () => {
										try {
											await request("alerts/" + a.id, {});
										} catch {
											return notify(
												t(
													"Could not mark as read",
													"تعذر تحديد الإشعار كمقروء",
												),
												"error",
											);
										}
										if (!a.read)
											notify(t("Marked as read", "تم التحديد كمقروء"));
										refresh();
										location.hash = "view/" + a.itemId;
									}}
								>
									<span
										className={
											"record-icon " + (a.read ? "icon-blue" : "icon-rose")
										}
										aria-hidden="true"
									>
										<Bell />
									</span>
									<span className="record-body">
										<strong className="record-title">
											{!a.read && "● "}
											{a.item.title}
										</strong>
										<small className="record-meta">
											{a.read ? t("Read", "مقروء") : t("New", "جديد")}
										</small>
									</span>
									<ChevronRight className="record-arrow" />
								</button>
							))}
						</div>
					) : (
						empty
					)}
				</section>
			</div>
		);
	}
	if (page === "trash") return <Trash t={t} refresh={refresh} />;
	if (page === "report") return <Reports t={t} zone={me.timezone} />;
	if (page === "event") return <Agenda t={t} zone={me.timezone} />;
	if (page === "view")
		return item.isPending ? (
			loading
		) : item.error ? (
			error
		) : (
			<Editor {...props} kind={item.data.kind} entry={item.data} />
		);
	if (page === "new") return <Editor {...props} kind={kind} />;
	const pageTitle = search
		? page === "assistant"
			? t("Assistant", "المساعد")
			: t("Search", "بحث")
		: labels[kind];
	const pageSubtitle =
		page === "assistant"
			? t(
					"Run AI diagnostics and search your authorized workspace sources.",
					"تشغيل تحليلات الذكاء الاصطناعي والبحث في مصادرك المصرح بها.",
				)
			: page === "search"
				? t(
						"Search across your authorized records, tasks, and messages.",
						"ابحث في السجلات والمهام والرسائل المصرح بها.",
					)
				: kind === "task"
					? t(
							"Track priorities, deadlines, and assigned action items.",
							"تابع الأولويات والمواعيد النهائية والمهام المسندة.",
						)
					: kind === "request"
						? t(
								"Manage incoming requests, approvals, and follow-ups.",
								"إدارة الطلبات الواردة والموافقات والمتابعات.",
							)
						: ["message", "draft"].includes(kind)
							? t(
									"Review executive messages, drafts, and WhatsApp imports.",
									"راجع الرسائل والمسودات واستيراد محادثات واتساب.",
								)
							: kind === "proposal"
								? t(
										"Review AI-generated proposals before publishing.",
										"راجع المقترحات المولّدة بالذكاء الاصطناعي قبل الاعتماد.",
									)
								: t(
										"Organize contacts, companies, projects, documents, and memory.",
										"نظّم جهات الاتصال والشركات والمشروعات والوثائق والذاكرة.",
									);
	const HeroIcon =
		page === "assistant"
			? Sparkles
			: page === "search"
				? Search
				: kind === "task"
					? CheckSquare
					: kind === "request"
						? Files
						: ["message", "draft"].includes(kind)
							? Inbox
							: kind === "proposal"
								? ClipboardList
								: LayoutGrid;
	const activeFilterLabel =
		kind === "proposal"
			? (
					{
						"": t("All", "الكل"),
						pending: t("Pending", "بانتظار المراجعة"),
						snoozed: t("Snoozed", "مؤجل"),
						approved: t("Approved", "معتمد"),
						rejected: t("Rejected", "مرفوض"),
					} as Record<string, string>
				)[filter] || t("All", "الكل")
			: ["task", "request"].includes(kind)
				? (
						{
							"": t("All", "الكل"),
							mine: t("Assigned to me", "مسندة إلي"),
							overdue: t("Overdue", "متأخرة"),
							completed: t("Completed", "مكتملة"),
						} as Record<string, string>
					)[filter] || t("All", "الكل")
				: search && category
					? labels[category as Kind]
					: labels[kind] || t("All", "الكل");
	const rowVisual = (r: Entry) => {
		if (r.scope !== "shared") return [Lock, "icon-gold"] as const;
		if (r.kind === "event") return [CalendarDays, "icon-blue"] as const;
		if (r.kind === "task") return [CheckSquare, "icon-emerald"] as const;
		if (r.kind === "message" || r.kind === "draft")
			return [Mail, "icon-indigo"] as const;
		if (r.kind === "request") return [Files, "icon-gold"] as const;
		if (r.kind === "proposal") return [Sparkles, "icon-indigo"] as const;
		return [LayoutGrid, "icon-blue"] as const;
	};
	return (
		<div className="page-shell">
			<div className="page-hero-band">
				<div className="page-hero-main">
					<span className="page-hero-icon" aria-hidden="true">
						<HeroIcon />
					</span>
					<div className="page-hero-copy">
						<h1>{pageTitle}</h1>
						<p>{pageSubtitle}</p>
					</div>
				</div>
				{!search &&
					!["proposal", "fact", "briefing", "message"].includes(kind) && (
						<a className="hero-cta" href={"#new/" + kind}>
							<Plus />
							<span>{t("Add", "إضافة")}</span>
						</a>
					)}
			</div>
			<section className="page-summary">
				<div className="page-summary-item">
					<strong>
						<HeroIcon className="sum-blue" />
						{rows.length.toLocaleString(t("en", "ar"))}
						{list.hasNextPage ? "+" : ""}
					</strong>
					<span>{t("Items shown", "العناصر المعروضة")}</span>
				</div>
				<div className="page-summary-item">
					<strong>
						<CheckCircle2 className="sum-emerald" />
						{activeFilterLabel}
					</strong>
					<span>{t("Current view", "العرض الحالي")}</span>
				</div>
				<div className="page-summary-item">
					<strong>
						<ShieldCheck className="sum-rose" />
						{q.trim()
							? t("Filtered", "مُصفّى")
							: me.role === "admin"
								? t("Admin", "مدير")
								: t("Owner", "مالك")}
					</strong>
					<span>{q.trim() ? t("Search", "بحث") : t("Access", "الصلاحية")}</span>
				</div>
			</section>
			<section className="page-body-card records-page">
				{hub.includes(kind) && (
					<div className="tabs">
						{hub.map((k) => (
							<a
								key={k}
								aria-current={k === kind ? "page" : undefined}
								href={"#" + k}
							>
								{labels[k as Kind]}
							</a>
						))}
					</div>
				)}
				{kind === "message" && <ImportChat t={t} refresh={refresh} />}
				{["message", "draft"].includes(kind) && (
					<div className="tabs">
						<a
							aria-current={kind === "message" ? "page" : undefined}
							href="#message"
						>
							{labels.message}
						</a>
						<a
							aria-current={kind === "draft" ? "page" : undefined}
							href="#draft"
						>
							{labels.draft}
						</a>
					</div>
				)}
				{page === "assistant" && (
					<>
						<Chat t={t} zone={me.timezone} uid={me.id} />
						{me.role === "admin" && (
							<section className="brief assistant-gemini">
								<div className="assistant-gemini-head">
									<span className="record-icon icon-indigo" aria-hidden="true">
										<Sparkles />
									</span>
									<div>
										<h2>{t("AI analysis", "التحليل الذكي")}</h2>
										<p>
											{me.geminiPrivacyApproved
												? t(
														"Shared messages and notes only.",
														"الرسائل والملاحظات المشتركة فقط.",
													)
												: t(
														"Test data only. Your records stay out of this test.",
														"بيانات تجريبية فقط. لن تُرسل سجلاتك في هذا الاختبار.",
													)}
										</p>
									</div>
								</div>
								<div className="assistant-actions">
									<Analyze t={t} />
									<a className="btn-secondary" href="#operations">
										{t("Usage and limits", "الاستهلاك والحدود")}
									</a>
								</div>
							</section>
						)}
						<p className="page-note">
							{t(
								"Search your authorized sources without sending this query to Gemini.",
								"ابحث في المصادر المصرح بها دون إرسال البحث إلى جيميني.",
							)}
						</p>
					</>
				)}
				<div className={search ? "filter-bar" : "search-bar"}>
					<div className="search-field">
						<Search className="search-icon" aria-hidden="true" />
						<input
							type="search"
							// Ctrl+K lands here
							// biome-ignore lint/a11y/noAutofocus: opened on purpose by the shortcut
							autoFocus={page === "search"}
							aria-label={t("Search", "بحث")}
							placeholder={t("Search…", "بحث…")}
							value={q}
							maxLength={150}
							onChange={(e) => set(e.target.value)}
						/>
					</div>
					{search && (
						<label>
							{t("Record type", "نوع السجل")}
							<select value={category} onChange={(e) => choose(e.target.value)}>
								<option value="">{t("All types", "كل الأنواع")}</option>
								{Object.entries(labels)
									.filter(([k]) => me.role === "admin" || k !== "proposal")
									.map(([k, l]) => (
										<option key={k} value={k}>
											{l}
										</option>
									))}
							</select>
						</label>
					)}
				</div>
				{kind === "proposal" && (
					<div className="tabs">
						{[
							["", t("All", "الكل")],
							["pending", t("Pending", "بانتظار المراجعة")],
							["snoozed", t("Snoozed", "مؤجل")],
							["approved", t("Approved", "معتمد")],
							["rejected", t("Rejected", "مرفوض")],
						].map(([k, label]) => (
							<button
								type="button"
								key={k}
								aria-pressed={filter === k}
								onClick={() => filterBy(k)}
							>
								{label}
							</button>
						))}
					</div>
				)}
				{["task", "request"].includes(kind) && (
					<div className="tabs">
						{[
							["", t("All", "الكل")],
							["mine", t("Assigned to me", "مسندة إلي")],
							["overdue", t("Overdue", "متأخرة")],
							["completed", t("Completed", "مكتملة")],
						].map(([key, label]) => (
							<button
								key={key}
								type="button"
								aria-pressed={filter === key}
								onClick={() => filterBy(key)}
							>
								{label}
							</button>
						))}
					</div>
				)}
				{list.isPending || term !== q.trim() ? (
					loading
				) : list.error ? (
					error
				) : rows.length ? (
					<div className="record-list">
						{rows.map((r) => {
							const [RowIcon, tone] = rowVisual(r);
							return (
								<a className="record-row" href={"#view/" + r.id} key={r.id}>
									<span className={"record-icon " + tone} aria-hidden="true">
										<RowIcon />
									</span>
									<span className="record-body">
										<strong className="record-title">{r.title}</strong>
										<small className="record-meta">
											<span className="meta-pill">{labels[r.kind]}</span>
											<span className="meta-pill">
												{stateLabel(r.state, t)}
											</span>
											{r.start && (
												<span>
													{new Date(r.start).toLocaleString(t("en", "ar"), {
														timeZone: me.timezone,
													})}
												</span>
											)}
										</small>
									</span>
									<ChevronRight className="record-arrow" />
								</a>
							);
						})}
					</div>
				) : (
					empty
				)}
				{list.hasNextPage && (
					<button
						type="button"
						className="btn-secondary load-more"
						onClick={() => list.fetchNextPage()}
					>
						{t("More", "المزيد")}
					</button>
				)}
			</section>
		</div>
	);
}
function Editor({
	path,
	entry: r,
	kind,
	me,
	t,
	refresh,
}: Props & { entry?: Entry; kind: Kind }) {
	const [msg, report] = useState("");
	const [busy, wait] = useState(false);
	const [dirty, mark] = useState(false);
	// the assistant hands over a suggested task title once
	const [prefill] = useState(() => {
		if (r || kind !== "task") return "";
		const v = sessionStorage.getItem("prefill") || "";
		sessionStorage.removeItem("prefill");
		return v;
	});
	const initial = useRef("");
	const revision = useRef(r?.version ?? 0);
	const [repeat, setRepeat] = useState(false);
	const capture = useCallback((form: HTMLFormElement | null) => {
		if (form) initial.current = JSON.stringify([...new FormData(form)]);
	}, []);
	const event = kind === "event",
		task = kind === "task" || kind === "request";
	const date = (s: string | null | undefined) =>
		s
			? new Date(+new Date(s) - new Date(s).getTimezoneOffset() * 60000)
					.toISOString()
					.slice(0, 16)
			: "";
	const [, , parent, inherited] = path.split("/");
	const [scope, visibility] = useState(r?.scope || inherited || "shared");
	const readOnly = r && r.author !== me.id && r.scope !== "shared";
	if (readOnly || ["message", "briefing", "fact", "proposal"].includes(kind))
		return (
			<section>
				<h1>{r?.title}</h1>
				{readOnly && <p>{t("Read only", "قراءة فقط")}</p>}
				{readOnly && r.kind === "document" && (
					<Versions id={r.id} t={t} readOnly />
				)}
				{r && <Grant r={r} t={t} me={me} refresh={refresh} />}
				{readOnly && r.start && (
					<p>
						{new Date(r.start).toLocaleString()} –{" "}
						{r.end && new Date(r.end).toLocaleString()}
					</p>
				)}
				{r && kind === "proposal" && <Review r={r} t={t} refresh={refresh} />}
				{!readOnly && kind === "message" && r && <Related r={r} t={t} />}
				{me.role === "admin" && kind === "message" && r?.scope === "shared" && (
					<Analyze t={t} id={r.id} />
				)}
				{r?.sourceAt && (
					<p>
						{String(r.meta.channel || r.meta.sender || "")} ·{" "}
						{new Date(r.sourceAt).toLocaleString(t("en", "ar"), {
							timeZone: me.timezone,
						})}
					</p>
				)}
				<p className="original">{r?.body}</p>
				{r?.meta.original && (
					<details>
						<summary>{t("Original", "الأصل")}</summary>
						<p className="original">{r.meta.original}</p>
					</details>
				)}
				{r?.parentId && (
					<a href={"#view/" + r.parentId}>{t("Source", "المصدر")}</a>
				)}
			</section>
		);
	async function save(form: HTMLFormElement) {
		if (busy) return;
		const f = new FormData(form);
		const value = (s: string) => String(f.get(s) || "");
		if (event && Date.parse(value("end")) <= Date.parse(value("start"))) {
			const problem = t(
				"End must be after start.",
				"يجب أن تكون النهاية بعد البداية.",
			);
			report(problem);
			notify(problem, "error");
			return;
		}
		const timestamp = (s: string) =>
			value(s) ? new Date(value(s)).toISOString() : null;
		if (
			value("state") === "cancelled" &&
			!confirm(t("Confirm cancellation?", "تأكيد الإلغاء؟"))
		)
			return;
		report("");
		wait(true);
		try {
			await request("items" + (r ? "/" + r.id : ""), {
				kind,
				title: value("title"),
				body: value("body"),
				scope,
				state: value("state") || "open",
				priority: Number(value("priority") || 1),
				start: timestamp("start"),
				end: timestamp("end"),
				assignee: value("assignee") || null,
				parentId: r?.parentId || parent || null,
				version: revision.current,
				repeat: value("repeat")
					? { frequency: value("repeat"), count: Number(value("count")) }
					: undefined,
			});
			flushSync(() => mark(false));
			notify(
				value("state") === "cancelled"
					? t("Cancelled successfully", "تم الإلغاء بنجاح")
					: t("Saved successfully", "تم الحفظ بنجاح"),
			);
			refresh();
			location.hash = kind;
		} catch (e) {
			notify(t("Changes not saved", "لم يتم حفظ التعديلات"), "error");
			report(
				(e as Error).message === "conflict"
					? t(
							"Time overlap or newer revision. Check the calendar and reload.",
							"تعارض موعد أو إصدار أحدث. راجع التقويم وأعد التحميل.",
						)
					: t(
							"Could not save. Check your input.",
							"تعذر الحفظ. راجع البيانات.",
						),
			);
		} finally {
			wait(false);
		}
	}
	return (
		<section>
			{r && <Grant r={r} t={t} me={me} refresh={refresh} />}
			{r && kind === "document" && <Versions id={r.id} t={t} />}
			<form
				ref={capture}
				onChange={(e) => {
					report("");
					mark(
						JSON.stringify([...new FormData(e.currentTarget)]) !==
							initial.current,
					);
				}}
				onInvalid={() =>
					notify(
						t("Not saved. Check the fields.", "لم يتم الحفظ. راجع الحقول."),
						"error",
					)
				}
				onSubmit={(e) => {
					e.preventDefault();
					save(e.currentTarget);
				}}
			>
				<h1>{r ? t("Details", "التفاصيل") : t("New entry", "إضافة جديدة")}</h1>
				<label>
					{t("Title", "العنوان")}
					<input
						required
						name="title"
						maxLength={180}
						defaultValue={r ? r.title : prefill}
					/>
				</label>
				<label>
					{t("Notes", "ملاحظات")}
					<textarea
						rows={5}
						name="body"
						maxLength={20000}
						defaultValue={r?.body}
					/>
				</label>
				<label>
					{t("Visibility", "الخصوصية")}
					<select
						disabled={!!r || !!parent}
						name="scope"
						value={scope}
						onChange={(e) => visibility(e.target.value)}
					>
						<option value="confidential">{t("Confidential", "سري")}</option>
						<option value="shared">{t("Shared", "مشترك")}</option>
						<option value={me.role === "admin" ? "internal" : "private"}>
							{t("Only me", "أنا فقط")}
						</option>
					</select>
				</label>
				{(event || task || kind === "document") && (
					<label>
						{event ? t("Start", "البداية") : t("Due date", "الاستحقاق")} ·{" "}
						{Intl.DateTimeFormat().resolvedOptions().timeZone}
						<input
							type="datetime-local"
							name="start"
							required={event || repeat}
							onChange={(e) => {
								const start = e.currentTarget.value;
								const end = e.currentTarget.form?.elements.namedItem("end");
								if (
									event &&
									start &&
									end instanceof HTMLInputElement &&
									!end.value &&
									!r
								)
									end.value = date(
										new Date(Date.parse(start) + 3600000).toISOString(),
									);
							}}
							defaultValue={date(r?.start)}
						/>
					</label>
				)}
				{event && (
					<label>
						{t("End", "النهاية")}
						<input
							type="datetime-local"
							name="end"
							required
							defaultValue={date(r?.end)}
						/>
					</label>
				)}
				{(task || event) && !r && (
					<div className="pair">
						<label>
							{t("Repeat in Dubai time", "التكرار بتوقيت دبي")}
							<select
								name="repeat"
								onChange={(e) => setRepeat(!!e.target.value)}
							>
								<option value="">{t("Once", "مرة واحدة")}</option>
								<option value="daily">{t("Daily", "يومي")}</option>
								<option value="weekly">{t("Weekly", "أسبوعي")}</option>
							</select>
						</label>
						<label>
							{t("Occurrences", "عدد المرات")}
							<input
								type="number"
								name="count"
								disabled={!repeat}
								required={repeat}
								defaultValue={2}
								min={2}
								max={26}
							/>
						</label>
					</div>
				)}
				{r?.meta.series && (
					<p>
						{t("Edit this occurrence only", "تعديل هذا الموعد فقط")} ·{" "}
						{r.meta.occurrence}/{r.meta.count}
					</p>
				)}
				{task && (
					<>
						<label>
							{t("Assign to", "إسناد إلى")}
							<select name="assignee" defaultValue={r?.assignee || ""}>
								<option value="">—</option>
								{me.people
									.filter((u) => scope === "shared" || u.id === me.id)
									.map((u) => (
										<option key={u.id} value={u.id}>
											{u.name}
										</option>
									))}
							</select>
						</label>
						<label>
							{t("Priority", "الأولوية")}
							<select name="priority" defaultValue={r?.priority ?? 1}>
								{[
									t("Low", "منخفضة"),
									t("Normal", "عادية"),
									t("High", "عالية"),
									t("Urgent", "عاجلة"),
								].map((p, i) => (
									<option key={p} value={i}>
										{p}
									</option>
								))}
							</select>
						</label>
					</>
				)}
				<label>
					{t("Status", "الحالة")}
					<select name="state" defaultValue={r?.state}>
						{[
							"open",
							...(task ? ["in_progress", "blocked", "completed"] : []),
							...(kind === "request" ? ["accepted", "declined"] : []),
							"cancelled",
						].map((s) => (
							<option key={s} value={s}>
								{stateLabel(s, t)}
							</option>
						))}
					</select>
				</label>
				{r &&
					me.role === "admin" &&
					kind === "note" &&
					r.scope === "shared" && <Analyze t={t} id={r.id} />}
				{r?.kind === "request" &&
					r.meta.booking === "1" &&
					r.state === "open" && (
						<button
							type="button"
							className="primary"
							disabled={busy}
							onClick={async () => {
								wait(true);
								try {
									await request("bookings/" + r.id + "/approve", {});
									notify(
										t(
											"Meeting added to the calendar",
											"تمت إضافة الموعد إلى التقويم",
										),
									);
									refresh();
									location.hash = "event";
								} catch {
									report(
										t(
											"This time now clashes with another meeting. Decline it or contact the person.",
											"هذا الوقت يتعارض الآن مع موعد آخر. ارفض الطلب أو تواصل مع الشخص.",
										),
									);
								} finally {
									wait(false);
								}
							}}
						>
							{t("Approve booking", "قبول الحجز")}
						</button>
					)}
				<EditStatus t={t} dirty={dirty} busy={busy} />
				{msg && <p role="alert">{msg}</p>}
				<div className="row">
					<a href={"#" + kind}>{t("Back", "رجوع")}</a>
					{r?.canTrash && (
						<button
							type="button"
							disabled={busy || dirty}
							onClick={() => recycle(r, false, t, refresh)}
						>
							{t("Move to Trash", "نقل إلى المحذوفات")}
						</button>
					)}
					<button type="submit" className="primary" disabled={busy}>
						{t("Save", "حفظ")}
					</button>
				</div>
			</form>
			{r && kind === "draft" && r.state === "open" && <SendDraft r={r} t={t} />}
			{r && <Related r={r} t={t} />}
		</section>
	);
}
