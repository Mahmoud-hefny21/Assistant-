import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import {
	Activity,
	History,
	ShieldCheck,
	RefreshCw,
	TriangleAlert,
} from "lucide-react";
import { request, type T, type Me } from "./client";
import { Skeleton, notify } from "./Feedback";
import { Analyze } from "./Review";
type Link = { id: string; title: string };
type Account = {
	id?: string;
	provider: string;
	status: string;
	mine: boolean;
	synced: string | null;
};
type Snapshot = {
	owner: string;
	sessions: number;
	devices: number;
	review: number;
	fileBytes: number;
	google: boolean;
	push: string;
	background: { finished: string | null; result: string; until: string } | null;
	cloud: boolean;
	meta: boolean;
	ai: {
		model: string;
		key: boolean;
		paused: boolean;
		free: boolean;
		privacy: boolean;
		requests: number;
		limit: number;
		tokens: number;
		failed: number;
		processing: number;
	};
	accounts: Account[];
	uncertain: { itemId: string; state: string }[];
	access: (Link & { version: number })[];
	history: {
		id: string;
		action: string;
		created: string;
		item?: Link;
		synthetic: boolean;
		by: "me" | "owner" | "admin";
		name: string;
		self: boolean;
	}[];
};
export default function Operations({
	t,
	me,
	refresh,
}: {
	t: T;
	me: Me;
	refresh: () => void;
}) {
	const q = useQuery({
		queryKey: ["operations"],
		queryFn: () => request<Snapshot>("operations"),
		retry: false,
	});
	const [busy, set] = useState(false);
	const d = q.data;
	const stamp = (s: string) =>
		new Date(s).toLocaleString(t("en", "ar"), {
			dateStyle: "medium",
			timeStyle: "short",
			timeZone: me.timezone,
		});
	const owner = me.people.find((p) => p.role === "owner");
	async function run(path: string, body: unknown, prompt: string) {
		if (busy || !confirm(prompt)) return;
		set(true);
		try {
			await request(path, body);
			notify(t("Request completed", "تم تنفيذ الطلب"));
		} catch {
			notify(
				t(
					"Request failed. Check access and retry.",
					"تعذر التنفيذ. راجع الصلاحيات وحاول مجددًا.",
				),
				"error",
			);
		} finally {
			refresh();
			set(false);
		}
	}
	const reload = (
		<button
			type="button"
			className="hero-cta"
			disabled={q.isFetching}
			onClick={() => q.refetch()}
		>
			<RefreshCw />
			<span>{t("Refresh", "تحديث")}</span>
		</button>
	);
	if (q.isError)
		return (
			<section role="alert">
				{t("Status unavailable", "تعذر تحميل الحالة")}
				{reload}
			</section>
		);
	if (!d) return <Skeleton t={t} />;
	const { ai } = d;
	const statuses: Record<string, string> = {
		missing: t("Not configured", "غير مُعدّ"),
		invited: t("Awaiting first sign-in", "بانتظار أول دخول"),
		linked: t("Identity verified", "تم ربط الهوية"),
		paused: t("Paused", "متوقف"),
		enabled: t("Enabled", "مفعّل"),
		authorized: t("Authorized", "مصرّح"),
		revoked: t("Disconnected", "غير متصل"),
		synced: t("Synced", "تمت المزامنة"),
		more: t("More to sync", "المزامنة غير مكتملة"),
		error: t("Failed", "تعذر الاتصال"),
		resync: t("Resync required", "إعادة المزامنة مطلوبة"),
	};
	const actions: Record<string, string> = {
		create: t("Created", "إنشاء"),
		edit: t("Edited", "تعديل"),
		setup: t("Settings saved", "حفظ الإعدادات"),
		profile: t("Profile updated", "تحديث الملف الشخصي"),
		grant: t("Granted access", "منح صلاحية"),
		revoke: t("Revoked access", "إلغاء صلاحية"),
		approved: t("Approved", "اعتماد"),
		rejected: t("Rejected", "رفض"),
		snoozed: t("Snoozed", "تأجيل"),
		send: t("Send requested", "طلب إرسال"),
		trash: t("Moved to Trash", "نقل للمحذوفات"),
		restore: t("Restored", "استرجاع"),
		purge: t("Deleted permanently", "حذف نهائي"),
		end_sessions: t("Ended owner sessions", "إنهاء جلسات صاحبة الشركة"),
		analysis_failed: t("Analysis failed", "تعذر التحليل"),
		import: t("Imported", "استيراد"),
		login: t("Signed in", "تسجيل دخول"),
		logout: t("Signed out", "تسجيل خروج"),
		booking_link: t("Booking QR created", "إنشاء رمز الحجز"),
		booking_off: t("Booking QR turned off", "إيقاف رمز الحجز"),
		booking_approved: t("Booking approved", "قبول حجز"),
	};
	const sources = [
		["gmail", "Gmail"],
		["calendar", "Google Calendar"],
		["send", t("Gmail sending", "إرسال Gmail")],
		["meta", "WhatsApp"],
	];
	const issues = d.accounts.filter((a) =>
		["error", "resync", "more"].includes(a.status),
	);
	const failed = d.history.find(
		(h) =>
			h.action === "analysis_failed" &&
			h.created.slice(0, 10) === new Date().toISOString().slice(0, 10),
	);
	const configured = t("Configured", "تم الإعداد");
	return (
		<div className="page-shell operations">
			<div className="page-hero-band">
				<div className="page-hero-main">
					<span className="page-hero-icon" aria-hidden="true">
						<Activity />
					</span>
					<div className="page-hero-copy">
						<h1>{t("Operations", "مركز الإدارة")}</h1>
						<p>
							{t("Last checked", "آخر فحص")} ·{" "}
							{stamp(new Date(q.dataUpdatedAt).toISOString())} · {me.timezone}
						</p>
					</div>
				</div>
				{reload}
			</div>
			<section className="page-summary">
				<div className="page-summary-item">
					<strong>
						<ShieldCheck className="sum-blue" />
						{d.review.toLocaleString(t("en", "ar"))}
					</strong>
					<span>{t("AI review", "مراجعة")}</span>
				</div>
				<div className="page-summary-item">
					<strong>
						<Activity className="sum-emerald" />
						{d.sessions.toLocaleString(t("en", "ar"))}
					</strong>
					<span>{t("Sessions", "الجلسات")}</span>
				</div>
				<div className="page-summary-item">
					<strong>
						<TriangleAlert
							className={issues.length ? "sum-rose" : "sum-gold"}
						/>
						{issues.length.toLocaleString(t("en", "ar"))}
					</strong>
					<span>{t("Issues", "تنبيهات")}</span>
				</div>
			</section>
			<section className="page-body-card">
				<div className="tabs">
					<a className="primary" href="#proposal">
						{t("AI review", "مراجعة المقترحات")} · {d.review}
					</a>
					<a href="#connections">{t("Manage connections", "إدارة الحسابات")}</a>
					<a href="#trash">{t("Trash", "المحذوفات")}</a>
				</div>
			</section>
			<div className="pair">
				<section>
					<h2>
						<Activity />
						{t("Services and sync", "الخدمات والمزامنة")}
					</h2>
					<p>
						{t("Background sync", "المزامنة في الخلفية")} ·{" "}
						{d.background?.finished
							? stamp(d.background.finished) + " · " + d.background.result
							: t("No completed run yet", "لم تكتمل أي دورة بعد")}
					</p>
					<p>Google OAuth · {d.google ? configured : statuses.missing}</p>
					{sources.map(([provider, name]) => {
						const accounts = d.accounts.filter((a) => a.provider === provider);
						return (
							<div className="service" key={provider}>
								<strong>{name}</strong>
								{!accounts.length && (
									<p>
										{provider === "meta" && !d.meta
											? statuses.paused
											: t("Not connected", "غير متصل")}
									</p>
								)}
								{accounts.map((a, i) => (
									<p key={a.id ?? i}>
										{a.mine
											? t("My account", "حسابي")
											: t("Owner", "صاحبة الشركة")}{" "}
										· {statuses[a.status] || a.status}
										{a.synced && (
											<small>
												{t("Last sync", "آخر مزامنة")} · {stamp(a.synced)}
											</small>
										)}
									</p>
								))}
							</div>
						);
					})}
					<p>
						OneSignal · {statuses[d.push]} · {d.devices} {t("devices", "أجهزة")}
					</p>
					<p>
						Cloudinary ·{" "}
						{d.cloud
							? t("Credentials present", "بيانات الاعتماد موجودة")
							: statuses.missing}
					</p>
					<small>
						{t(
							"Database online. Configuration does not confirm provider delivery.",
							"قاعدة البيانات متاحة. إعداد الخدمة لا يؤكد وصول الرسائل.",
						)}
					</small>
				</section>
				<section>
					<h2>AI · {t("Usage today", "استهلاك اليوم")}</h2>
					<p>
						Gemini · {ai.model || statuses.missing} ·{" "}
						{!ai.key || !ai.free
							? t("Configuration required", "الإعداد مطلوب")
							: ai.paused || !ai.limit
								? statuses.paused
								: ai.privacy
									? t("Shared sources only", "المصادر المشتركة فقط")
									: t("Test data only", "بيانات تجريبية فقط")}
					</p>
					<strong>
						{ai.requests} / {ai.limit} {t("requests", "طلب")}
					</strong>
					<progress
						aria-label={t("Daily requests", "طلبات اليوم")}
						max={Math.max(ai.limit, 1)}
						value={ai.requests}
					/>
					<p>
						{ai.tokens} {t("reported tokens", "رمز مُسجّل")} · {ai.processing}{" "}
						{t("processing", "قيد المعالجة")}
					</p>
					<p>
						{t(
							"Free project verification flag",
							"إعداد التحقق من الخطة المجانية",
						)}{" "}
						· {ai.free ? t("Yes", "نعم") : t("No", "لا")}
					</p>
					<small>
						{t(
							"App counters reset at 00:00 UTC. Provider quotas and billing are separate.",
							"عدادات التطبيق تتجدد عند منتصف الليل بتوقيت UTC. حصص وفواتير المزوّد منفصلة.",
						)}
					</small>
					<p>
						{t("Accessible document versions", "إصدارات الملفات المتاحة")} ·{" "}
						{(d.fileBytes / 1048576).toFixed(2)} MB
					</p>
					<a href="#assistant">{t("Usage by provider", "استهلاك كل مزوّد")}</a> ·{" "}
					<a href="#settings">{t("Change settings", "تعديل الإعدادات")}</a>
				</section>
			</div>
			<section>
				<h2>
					<TriangleAlert />
					{t("Issues and retries", "المشاكل وإعادة المحاولة")}
				</h2>
				{!issues.length && !ai.failed && !d.uncertain.length && (
					<p>
						{t(
							"No recorded sync, delivery or analysis issues today.",
							"لا توجد مشكلات مسجلة اليوم في المزامنة أو الإرسال أو التحليل.",
						)}
					</p>
				)}
				{issues.map((a, i) => (
					<div className="row" key={a.id ?? i}>
						{a.provider} · {statuses[a.status]}
						{a.id && ["gmail", "calendar"].includes(a.provider) ? (
							<button
								type="button"
								disabled={busy}
								onClick={() =>
									run(
										"google/" + a.id + "/sync",
										{ provider: a.provider },
										t(
											"Sync the next authorized batch?",
											"مزامنة الدفعة المصرح بها؟",
										),
									)
								}
							>
								{t("Retry sync", "إعادة المزامنة")}
							</button>
						) : a.mine ? (
							<a href="#connections">{t("Reconnect", "إعادة الربط")}</a>
						) : (
							t("Owner action required", "يلزم تدخل صاحبة الشركة")
						)}
					</div>
				))}
				{ai.failed > 0 && (
					<>
						<p>
							{t("Failed analyses today", "محاولات تحليل فاشلة اليوم")} ·{" "}
							{ai.failed}
						</p>
						{failed?.synthetic ? (
							<Analyze t={t} />
						) : failed?.item ? (
							<a href={"#view/" + failed.item.id}>
								{t(
									"Review source before retrying",
									"راجع المصدر قبل إعادة التحليل",
								)}
							</a>
						) : (
							<a href="#settings">
								{t("Review AI settings", "راجع إعدادات التحليل")}
							</a>
						)}
					</>
				)}
				{d.uncertain.map((a) => (
					<a key={a.itemId} href={"#view/" + a.itemId}>
						{t(
							"Check sent items. Delivery unconfirmed.",
							"راجع الرسائل المرسلة. الإرسال غير مؤكد.",
						)}
					</a>
				))}
			</section>
			<section>
				<h2>
					<ShieldCheck />
					{t("Owner and permissions", "صاحبة الشركة والصلاحيات")}
				</h2>
				<p>
					{owner?.name} · {statuses[d.owner]} · {d.sessions}{" "}
					{t("active sessions", "جلسات نشطة")}
				</p>
				<a href="#owner-setup">{t("Manage owner", "إدارة الحساب")}</a>
				{owner && d.sessions > 0 && (
					<button
						type="button"
						disabled={busy}
						onClick={() =>
							run(
								"operations/end-sessions",
								{ id: owner.id, confirm: "end" },
								t(
									"Sign the owner out on every device? Google access remains linked.",
									"إنهاء جميع جلسات صاحبة الشركة؟ سيظل ربط جوجل قائمًا.",
								),
							)
						}
					>
						{t("End owner sessions", "إنهاء جلسات صاحبة الشركة")}
					</button>
				)}
				<h2>{t("Read access you granted", "صلاحيات القراءة التي منحتها")}</h2>
				{!d.access.length && (
					<p>{t("No individual grants", "لا توجد صلاحيات فردية")}</p>
				)}
				{d.access.map((a) => (
					<div className="row" key={a.id}>
						<a href={"#view/" + a.id}>{a.title}</a>
						<button
							type="button"
							disabled={busy}
							onClick={() =>
								run(
									"grant/" + a.id,
									{ version: a.version, allow: false },
									t("Revoke read access?", "إلغاء صلاحية القراءة؟"),
								)
							}
						>
							{t("Revoke", "إلغاء الصلاحية")}
						</button>
					</div>
				))}
			</section>
			<section>
				<h2>
					<History />
					{t("Activity log", "سجل النشاط")}
				</h2>
				{!d.history.length && <p>{t("No actions yet", "لا توجد عمليات")}</p>}
				{d.history.map((h) => (
					<p className="activity" key={h.id}>
						<strong>{h.by === "me" ? t("You", "أنت") : h.name}</strong>
						<span>
							{h.action === "end_sessions" && h.self
								? t("Signed out on all devices", "خروج من كل الأجهزة")
								: (actions[h.action] ?? t("Other action", "عملية أخرى"))}
							{h.item && (
								<>
									{" "}
									<a href={"#view/" + h.item.id}>{h.item.title}</a>
								</>
							)}
						</span>
						<small>{stamp(h.created)}</small>
					</p>
				))}
			</section>
		</div>
	);
}
