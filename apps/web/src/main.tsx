import { useState, useEffect, lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import {
	QueryClient,
	QueryClientProvider,
	useQuery,
} from "@tanstack/react-query";
import {
	Building2,
	Search,
	Bell,
	UserCircle,
	CalendarDays,
	CheckCircle2,
	Mail,
	ClipboardList,
	Sparkles,
	House,
	Plus,
	Activity,
	Trash2,
	UserPlus,
	FolderPlus,
	CalendarPlus,
	Menu,
	ChevronRight,
	Moon,
	LogOut,
	LayoutGrid,
	Settings2,
	Inbox,
	Files,
	CheckSquare,
	Square,
	ShieldCheck,
	Globe,
	Lock,
	QrCode,
	X,
	Clock,
	Send,
	TriangleAlert,
} from "lucide-react";
import { outdated, here, there, request, type Me, type T } from "./client";
import { type Entry, kinds } from "../../../packages/shared/records";
// Every page the app has; a typed address outside this list, or above the user's role, goes home.
const pages = [
	"home",
	"more",
	"settings",
	"connections",
	"qr",
	"search",
	"assistant",
	"alerts",
	"hub",
	"report",
	"trash",
	...kinds.filter((k) => k !== "proposal"),
];
const adminPages = ["operations", "proposal", "owner-preview", "owner-setup"];
function allowed(path: string, admin: boolean) {
	const [page, id, parent, scope, ...rest] = path.split("/");
	if (page === "view") return /^[0-9a-f-]{36}$/.test(id ?? "") && !parent;
	if (page === "new")
		return (
			kinds.some((k) => k === id) &&
			(!parent || /^[0-9a-f-]{36}$/.test(parent)) &&
			(!scope || /^[a-z]+$/.test(scope)) &&
			!rest.length
		);
	return (
		id === undefined &&
		(pages.includes(page) || (admin && adminPages.includes(page)))
	);
}
import "./style.css";
import { SignInNotice } from "./SignInNotice";
import { Feedback, Skeleton } from "./Feedback";
import { midnight, wholeDays } from "../../../packages/shared/day";
document.documentElement.classList.toggle(
	"dark",
	localStorage.theme === "dark",
);
const Settings = lazy(() =>
	import("./Settings").then((m) => ({ default: m.Settings })),
);
const Records = lazy(() => import("./Records"));
const Booking = lazy(() => import("./Booking"));
const BookingLink = lazy(() =>
	import("./BookingLink").then((m) => ({ default: m.BookingLink })),
);
const PushBanner = lazy(() =>
	import("./Push").then((m) => ({ default: m.PushBanner })),
);
const Operations = lazy(() => import("./Operations"));
const cache = new QueryClient({
	defaultOptions: { queries: { retry: false, staleTime: 15000 } },
});
const refresh = () => {
	cache.removeQueries({ type: "inactive" });
	void cache.invalidateQueries();
};
const channel =
	typeof BroadcastChannel === "undefined"
		? undefined
		: new BroadcastChannel("workspace-session");
channel?.addEventListener("message", () => {
	cache.clear();
	sessionStorage.removeItem("chat");
	location.replace("/");
});
window.addEventListener("pageshow", (e) => {
	if (e.persisted) location.reload();
});
function App() {
	const user = useQuery({
		queryKey: ["me"],
		queryFn: () => request<Me>("me"),
		// a waking server can fail the first try; a real sign-out answers "login" and is final
		retry: (n, e) => e.message !== "login" && n < 2,
	});
	const uid = user.data?.id;
	useEffect(() => {
		if (!uid) return;
		if (user.data?.poll) {
			const poll = () => {
				if (!document.hidden && navigator.onLine) refresh();
			};
			const timer = setInterval(poll, 60000);
			document.addEventListener("visibilitychange", poll);
			return () => {
				clearInterval(timer);
				document.removeEventListener("visibilitychange", poll);
			};
		}
		let active = true;
		let close = () => {};
		import("socket.io-client").then(({ io }) => {
			if (!active) return;
			const socket = io({ transports: ["websocket"] });
			socket
				.on("changed", refresh)
				.on("connect", refresh)
				.on("disconnect", (reason) => {
					if (reason === "io server disconnect") location.reload();
				});
			close = () => {
				socket.close();
			};
		});
		return () => {
			active = false;
			close();
		};
	}, [uid, user.data?.poll]);
	const [lang, language] = useState(localStorage.lang);
	const ar = (lang || user.data?.profile.language) === "ar";
	const t: T = (a, b) => (ar ? b : a);
	const [path, route] = useState(location.hash.slice(1) || "home");
	const [compact, collapse] = useState(false);
	const [menuOpen, setMenuOpen] = useState(false);
	useEffect(() => {
		document.documentElement.classList.toggle("menu-open", menuOpen);
		return () => document.documentElement.classList.remove("menu-open");
	}, [menuOpen]);
	useEffect(() => {
		document.documentElement.lang = ar ? "ar" : "en";
		document.documentElement.dir = ar ? "rtl" : "ltr";
	}, [ar]);
	useEffect(() => {
		const go = (event: HashChangeEvent) => {
			if (
				document.querySelector('[data-dirty="true"]') &&
				!confirm(
					document.documentElement.lang === "ar"
						? "مغادرة الصفحة وتجاهل التعديلات غير المحفوظة؟"
						: "Discard unsaved changes and leave?",
				)
			) {
				history.replaceState(null, "", event.oldURL);
				return;
			}
			setMenuOpen(false);
			route(location.hash.slice(1) || "home");
			window.scrollTo(0, 0);
		};
		window.addEventListener("hashchange", go);
		const shortcut = (e: KeyboardEvent) => {
			if (e.key === "Escape") setMenuOpen(false);
			if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
				e.preventDefault();
				location.hash = "search";
				document
					.querySelector<HTMLInputElement>('input[type="search"]')
					?.focus();
			}
		};
		window.addEventListener("keydown", shortcut);
		return () => {
			window.removeEventListener("hashchange", go);
			window.removeEventListener("keydown", shortcut);
		};
	}, []);
	const toggle = (
		<button
			type="button"
			onClick={() => {
				localStorage.lang = ar ? "en" : "ar";
				language(localStorage.lang);
			}}
		>
			{ar ? "EN" : "عربي"}
		</button>
	);
	const me = user.data;
	useEffect(() => {
		if (me && !allowed(path, me.role === "admin")) location.replace("#home");
	}, [path, me]);
	// A cold server can take seconds; don't flash the sign-in page at signed-in users meanwhile.
	if (user.isPending)
		return (
			<main className="boot">
				<section
					className="boot-card"
					role="status"
					aria-label={t("Loading", "جارٍ التحميل")}
				>
					<div className="boot-emblem" aria-hidden="true">
						<Building2 />
					</div>
					<h1>{t("Executive Assistant", "المساعد التنفيذي")}</h1>
					<p>{t("Loading your workspace…", "جارٍ تجهيز مساحة العمل…")}</p>
					<div className="boot-bar" aria-hidden="true">
						<span />
					</div>
				</section>
			</main>
		);
	if (!me || user.error) {
		const isUnavailable = user.error?.message !== "login";
		return (
			<div className="login">
				<header>
					<div className="login-bar">
						<div className="login-brand">
							<span className="login-logo">
								<Building2 />
							</span>
							<span>{t("Executive Assistant", "المساعد التنفيذي")}</span>
						</div>
						<button
							type="button"
							className="lang-pill"
							onClick={() => {
								localStorage.lang = ar ? "en" : "ar";
								language(localStorage.lang);
							}}
						>
							<Globe />
							<span>{ar ? "EN" : "عربي"}</span>
						</button>
					</div>
				</header>
				<div className="login-stage">
					<section className="login-card">
						<div className="login-badge">
							<ShieldCheck />
							<span>{t("Authorized Access", "وصول معتمد")}</span>
						</div>
						<div className="login-emblem" aria-hidden="true">
							<Building2 />
						</div>
						<h1>{t("Private workspace", "مساحة عمل خاصة")}</h1>
						<SignInNotice t={t} />
						<p
							className={isUnavailable ? "login-status error" : "login-status"}
						>
							{!isUnavailable
								? t(
										"Use the Google account authorized by your company to access your executive briefing, schedule, and messages.",
										"استخدم حساب جوجل المعتمد من شركتك للوصول إلى الموجز التنفيذي، جدولك، ورسائلك.",
									)
								: t(
										"Service unavailable. Please retry in a moment.",
										"الخدمة غير متاحة حاليًا. حاول مجددًا بعد قليل.",
									)}
						</p>
						<a className="primary google-btn" href="/api/v1/login">
							<svg
								className="google-mark"
								viewBox="0 0 24 24"
								aria-hidden="true"
							>
								<path
									fill="#4285F4"
									d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65Z"
								/>
								<path
									fill="#34A853"
									d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.29v3.09A12 12 0 0 0 12 24Z"
								/>
								<path
									fill="#FBBC05"
									d="M5.28 14.29A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.38-2.29V6.62H1.29A12 12 0 0 0 0 12c0 1.94.46 3.77 1.29 5.38l3.99-3.09Z"
								/>
								<path
									fill="#EA4335"
									d="M12 4.76c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.29 6.62l3.99 3.09c.95-2.84 3.6-4.95 6.72-4.95Z"
								/>
							</svg>
							<span>{t("Sign in with Google", "تسجيل الدخول مع جوجل")}</span>
						</a>
						<div className="login-highlights">
							<span>
								<CalendarDays />
								{t("Schedule", "الجدول")}
							</span>
							<span>
								<Sparkles />
								{t("AI Briefings", "موجز ذكي")}
							</span>
							<span>
								<Lock />
								{t("Private SSO", "دخول آمن")}
							</span>
						</div>
					</section>
					<p className="login-foot">
						{t(
							"Protected by company-managed Google Workspace authentication.",
							"محمي بواسطة مصادقة Google Workspace المُدارة من شركتك.",
						)}
					</p>
				</div>
			</div>
		);
	}
	const preview = me.role === "admin" && path === "owner-preview";
	const ownerSetup = me.role === "admin" && path === "owner-setup";
	const admin = me.role === "admin" && !preview;
	const profile = preview ? me.config?.owner : me.profile;
	const nav = [
		["home", t("Home", "الرئيسية"), House],
		["proposal", t("Review", "المراجعة"), ClipboardList],
		["event", t("Calendar", "التقويم"), CalendarDays],
		["task", t("Tasks", "المهام"), CheckSquare],
		["message", t("Messages", "الرسائل"), Inbox],
		["assistant", t("Assistant", "المساعد"), Sparkles],
		["hub", t("Business hub", "الأعمال"), LayoutGrid],
		["request", t("Requests", "الطلبات"), Files],
		["settings", t("Settings", "الإعدادات"), Settings2],
		["more", t("More", "المزيد"), Menu],
		["operations", t("Operations", "مركز الإدارة"), Activity],
		["trash", t("Trash", "المحذوفات"), Trash2],
		["qr", t("Booking QR", "رمز الحجز"), QrCode],
	] as const;
	const links = (ids: number[]) =>
		ids.map((i) => {
			const [key, label, Icon] = nav[i];
			const isMore = key === "more";
			return (
				<a
					key={key}
					aria-current={
						isMore
							? menuOpen
								? "page"
								: undefined
							: (preview ? "home" : path) === key
								? "page"
								: undefined
					}
					aria-expanded={isMore ? menuOpen : undefined}
					title={label}
					href={"#" + key}
					onClick={(e) => {
						if (isMore) {
							e.preventDefault();
							setMenuOpen((o) => !o);
						} else {
							setMenuOpen(false);
						}
					}}
				>
					<Icon />
					<span>{label}</span>
				</a>
			);
		});
	return (
		<div className={compact ? "shell compact" : "shell"}>
			<Feedback t={t} />
			<aside inert={preview}>
				<button
					type="button"
					aria-label={t("Navigation", "التنقل")}
					onClick={() => collapse(!compact)}
				>
					<Menu />
					<span>{t("Workspace", "مساحة العمل")}</span>
				</button>
				{links(
					admin
						? [0, 1, 2, 3, 4, 5, 6, 7, 12, 10, 11, 8]
						: [0, 2, 3, 4, 5, 6, 7, 12, 11, 8],
				)}
			</aside>
			<div className="workspace">
				<header>
					<div className="bar">
						<a href="#home" className="brand" inert={preview}>
							{me.logo ? <img alt="" src={me.logo} /> : <Building2 />}
							<strong>
								{me.company || t("Executive Assistant", "المساعد التنفيذي")}
							</strong>
						</a>
						{admin && <UaeClock t={t} />}
						{toggle}
						<a
							href="#search"
							inert={preview}
							aria-label={t("Search", "بحث")}
							aria-keyshortcuts="Control+K"
							title={t("Search (Ctrl+K)", "بحث (Ctrl+K)")}
						>
							<Search />
						</a>
						<a
							href="#alerts"
							inert={preview}
							aria-label={t("Alerts", "تنبيهات")}
						>
							<Bell />
						</a>
						<a
							href="#settings"
							inert={preview}
							aria-label={t("Settings", "الإعدادات")}
						>
							{profile?.photo ? (
								<img alt="" src={profile.photo} />
							) : (
								<UserCircle />
							)}
						</a>
					</div>
					{(path === "home" || preview) && (
						<div className="greeting">
							<h1>
								{greet(here, t)}{" "}
								{preview
									? profile?.name || t("Owner", "صاحبة الشركة")
									: me.name}
							</h1>
							<p>
								{admin
									? t("Your action center", "مركز الإجراءات")
									: t("Your executive briefing", "موجزك التنفيذي")}
							</p>
							{admin && <UaeClock t={t} hero />}
						</div>
					)}
					{admin && path !== "home" && !preview && (
						<div className="uae-row">
							<UaeClock t={t} hero />
						</div>
					)}
				</header>
				<main>
					<Suspense fallback={null}>
						<PushBanner t={t} />
					</Suspense>
					<Suspense fallback={<Skeleton t={t} />}>
						{preview ? (
							<>
								<section className="owner-preview">
									<h2>{t("Owner preview", "معاينة صفحة صاحبة الشركة")}</h2>
									<p>
										{t(
											"Read-only layout. No account data is loaded into the cards.",
											"معاينة فقط. البطاقات لا تعرض بيانات الحساب الفعلية.",
										)}
									</p>
									<div className="row">
										<a className="primary" href="#owner-setup">
											{t("Owner settings", "إعدادات صاحبة الشركة")}
										</a>
										<a href="#home">{t("Back to admin", "العودة للإدارة")}</a>
									</div>
								</section>
								<Dashboard
									t={t}
									admin={false}
									zone={here}
									company={me.timezone}
								/>
							</>
						) : path === "home" ? (
							<Home t={t} me={me} />
						) : path === "operations" && admin ? (
							<Operations t={t} me={me} refresh={refresh} />
						) : path === "qr" ? (
							<BookingLink t={t} />
						) : path === "settings" || ownerSetup || path === "connections" ? (
							<div className="settings-stack">
								<Settings
									key={path}
									ownerSetup={ownerSetup}
									connections={path === "connections"}
									t={t}
									me={me}
									refresh={refresh}
								/>
								<section className="row settings-footer">
									<button
										type="button"
										className="btn-secondary"
										onClick={() => {
											localStorage.theme =
												document.documentElement.classList.toggle("dark")
													? "dark"
													: "light";
										}}
									>
										<Moon />
										{t("Theme", "المظهر")}
									</button>
									<div className="settings-footer-actions">
										<button
											type="button"
											className="btn-danger"
											onClick={async () => {
												await request("logout", {});
												channel?.postMessage("logout");
												cache.clear();
												sessionStorage.removeItem("chat");
												location.replace("/");
											}}
										>
											<LogOut />
											{t("Sign out", "خروج")}
										</button>
										<button
											type="button"
											className="btn-danger"
											onClick={async () => {
												if (
													!confirm(
														t(
															"Sign out on every device?",
															"تسجيل الخروج من كل الأجهزة؟",
														),
													)
												)
													return;
												await request("logout", { all: true });
												channel?.postMessage("logout");
												cache.clear();
												sessionStorage.removeItem("chat");
												location.replace("/");
											}}
										>
											<LogOut />
											{t("Sign out everywhere", "خروج من كل الأجهزة")}
										</button>
									</div>
								</section>
							</div>
						) : path === "more" ? (
							<section className="more menu-sheet">
								<div className="menu-sheet-head">
									<h1>{t("Menu", "القائمة")}</h1>
									<a
										href="#home"
										className="menu-sheet-close"
										aria-label={t("Close", "إغلاق")}
									>
										<X />
									</a>
								</div>
								<div className="menu-sheet-list">
									{(admin
										? [12, 10, 4, 5, 6, 7, 11, 8]
										: [12, 4, 5, 6, 7, 11, 8]
									).map((i) => {
										const [key, label, Icon] = nav[i];
										return (
											<a key={key} href={"#" + key} className="menu-sheet-item">
												<span className="menu-sheet-icon">
													<Icon />
												</span>
												<span className="menu-sheet-label">{label}</span>
												<ChevronRight className="menu-sheet-arrow" />
											</a>
										);
									})}
								</div>
							</section>
						) : (
							<Records key={path} path={path} t={t} me={me} refresh={refresh} />
						)}
					</Suspense>
				</main>
			</div>
			{menuOpen && (
				<>
					<div
						className="menu-backdrop"
						aria-hidden="true"
						onClick={() => setMenuOpen(false)}
					/>
					<section
						className="more menu-sheet menu-popover"
						aria-label={t("Menu", "القائمة")}
					>
						<div className="menu-sheet-head">
							<h2>{t("Menu", "القائمة")}</h2>
							<button
								type="button"
								className="menu-sheet-close"
								aria-label={t("Close", "إغلاق")}
								onClick={() => setMenuOpen(false)}
							>
								<X />
							</button>
						</div>
						<div className="menu-sheet-list">
							{(admin
								? [12, 10, 4, 5, 6, 7, 11, 8]
								: [12, 4, 5, 6, 7, 11, 8]
							).map((i) => {
								const [key, label, Icon] = nav[i];
								return (
									<a
										key={key}
										href={"#" + key}
										className="menu-sheet-item"
										onClick={() => setMenuOpen(false)}
									>
										<span className="menu-sheet-icon">
											<Icon />
										</span>
										<span className="menu-sheet-label">{label}</span>
										<ChevronRight className="menu-sheet-arrow" />
									</a>
								);
							})}
						</div>
					</section>
				</>
			)}
			<nav inert={preview}>
				{links(admin ? [0, 1, 2, 3, 9] : [0, 2, 3, 4, 5])}
			</nav>
		</div>
	);
}
function greet(zone: string, t: T) {
	const hour = Number(
		new Intl.DateTimeFormat("en-GB", {
			timeZone: zone,
			hour: "numeric",
			hourCycle: "h23",
		}).format(new Date()),
	);
	return hour < 12
		? t("Good morning,", "صباح الخير،")
		: hour < 18
			? t("Good afternoon,", "مساء الخير،")
			: t("Good evening,", "مساء الخير،");
}
// the admin works from another country than the owner: the owner's clock stays in sight
// phones show the `hero` copy under the bar, wider screens the one in the bar
function UaeClock({ t, hero }: { t: T; hero?: boolean }) {
	const now = useMinute(1000);
	const parts = new Intl.DateTimeFormat(t("en", "ar"), {
		timeZone: "Asia/Dubai",
		hour: "numeric",
		minute: "2-digit",
		hour12: true,
	}).formatToParts(now);
	return (
		<span className={"uae-clock " + (hero ? "uae-hero" : "uae-bar")}>
			<small>{t("UAE", "الإمارات")}</small>
			<span className="uae-time">
				<b>
					{parts
						.filter((p) => p.type !== "dayPeriod")
						.map((p) => p.value)
						.join("")
						.trim()}
				</b>
				<i>{parts.find((p) => p.type === "dayPeriod")?.value}</i>
			</span>
		</span>
	);
}
function useMinute(every = 60000) {
	const [now, tick] = useState(Date.now());
	useEffect(() => {
		const timer = setInterval(() => tick(Date.now()), every);
		return () => clearInterval(timer);
	}, [every]);
	return now;
}
type HomeData = {
	done?: number;
	due?: number;
	meetings?: number;
	upcoming?: number;
	decisions: Entry[];
	replies: (Entry & { sender: string })[];
	counts: Record<string, number>;
	agenda: Entry[];
	tasks: Entry[];
	busy: { start: string; end: string }[];
	updates: Entry[];
	brief: Entry | null;
	alerts: number;
};
function Home({ me, t }: { me: Me; t: T }) {
	const zone = here;
	const now = new Date();
	const date = new Intl.DateTimeFormat("sv-SE", { timeZone: zone }).format(now);
	const tomorrow = new Date(Date.parse(date) + 86400000)
		.toISOString()
		.slice(0, 10);
	const {
		data: d,
		isPending,
		refetch,
	} = useQuery({
		queryKey: ["home", date, zone],
		queryFn: () =>
			request<HomeData>(
				"home?from=" + midnight(date, zone) + "&to=" + midnight(tomorrow, zone),
			),
	});
	if (!d)
		return (
			<section>
				{isPending ? (
					<Skeleton t={t} />
				) : (
					<button type="button" onClick={() => refetch()}>
						{t("Retry", "إعادة المحاولة")}
					</button>
				)}
			</section>
		);
	// an all-day event belongs to its company-zone dates, not to this device's clock
	const on = (ms: number) =>
		new Intl.DateTimeFormat("sv-SE", { timeZone: me.timezone }).format(ms);
	const agenda = d.agenda.filter(
		(r) =>
			!wholeDays(r.start || "", r.end || "", me.timezone) ||
			(on(Date.parse(r.start!)) <= date && on(Date.parse(r.end!) - 1) >= date),
	);
	return (
		<Dashboard
			t={t}
			admin={me.role === "admin"}
			zone={zone}
			company={me.timezone}
			data={{ ...d, agenda }}
		/>
	);
}
function Dashboard({
	t,
	admin,
	zone,
	company,
	data,
}: {
	t: T;
	admin: boolean;
	zone: string;
	company: string;
	data?: HomeData;
}) {
	const d: HomeData = data ?? {
		decisions: [],
		replies: [],
		counts: {},
		agenda: [],
		tasks: [],
		busy: [],
		updates: [],
		brief: null,
		alerts: 0,
	};
	const time = (s: string) => {
		const mine = new Date(s).toLocaleTimeString(t("en", "ar"), {
			timeZone: zone,
			hour: "numeric",
			minute: "2-digit",
		});
		const other = there(s, company, t("en", "ar"));
		return other ? `${mine} (${other})` : mine;
	};
	const summary = [
		["event", t("Meetings", "اجتماعات"), CalendarDays, d.meetings],
		["task", t("Tasks", "المهام"), CheckCircle2, d.upcoming],
		["alerts", t("Updates", "تحديثات"), Mail, d.alerts],
		admin
			? ([
					"proposal",
					t("Review", "مراجعة"),
					ClipboardList,
					d.counts.proposal,
				] as const)
			: ([
					"request",
					t("Requests", "طلبات"),
					ClipboardList,
					d.counts.request,
				] as const),
	] as const;
	const quick = [
		["event", t("Add meeting", "اجتماع جديد"), CalendarPlus],
		["task", t("New task", "مهمة جديدة"), Plus],
		["contact", t("Add contact", "جهة اتصال"), UserPlus],
		["project", t("New project", "مشروع جديد"), FolderPlus],
	] as const;
	const now = useMinute();
	// all-day events are neither the next meeting nor a clash
	const events = d.agenda.filter(
		(r) =>
			r.kind === "event" &&
			r.start &&
			!wholeDays(r.start, r.end || "", company),
	);
	const next = events.find((r) => Date.parse(r.end || r.start || "") > now);
	const minutes = next?.start
		? Math.max(0, Math.round((Date.parse(next.start) - now) / 60000))
		: 0;
	const clash = events.find(
		(r, i) =>
			i > 0 &&
			r.start &&
			Date.parse(r.start) < Date.parse(events[i - 1].end || ""),
	);
	const doneToday = d.done || 0;
	const planned = doneToday + (d.due || 0);
	const moreTasks = (d.counts.task || 0) - 3;
	function list(rows: Entry[], n = 4) {
		return rows.slice(0, n).map((r) => (
			<a className="line" key={r.id} href={"#view/" + r.id}>
				{r.kind === "event" && r.start ? (
					<b>{time(r.start)}</b>
				) : r.kind === "task" ? (
					<Square />
				) : (
					<Mail />
				)}
				<span>
					{r.title}
					{["task", "request"].includes(r.kind) && (
						<small
							className={
								r.start && Date.parse(r.start) < Date.now()
									? "due-late"
									: undefined
							}
						>
							{r.priority === 3 ? t("Urgent · ", "عاجل · ") : ""}
							{r.start &&
								(Date.parse(r.start) < Date.now()
									? t("Overdue · ", "متأخر · ")
									: "")}
							{r.start
								? new Date(r.start).toLocaleString(t("en", "ar"), {
										timeZone: zone,
										month: "short",
										day: "numeric",
										hour: "numeric",
										minute: "2-digit",
									})
								: t("No due date", "بدون موعد")}
						</small>
					)}
				</span>
				<ChevronRight />
			</a>
		));
	}
	return (
		<div
			className="dashboard"
			inert={!data}
			style={data ? undefined : { marginTop: 0 }}
		>
			<section className="summary">
				{summary.map(([k, l, I, n]) => (
					<a key={k} href={"#" + k}>
						<strong>
							<I />
							{data ? (n || 0).toLocaleString(t("en", "ar")) : "—"}
						</strong>
						{l}
					</a>
				))}
			</section>
			{data && (
				<section className="focus">
					{next ? (
						<a className="line" href={"#view/" + next.id}>
							<Clock />
							<span>
								{t("Next meeting", "الاجتماع القادم")}: {next.title}
								<small>
									{minutes > 0
										? t(
												`in ${Math.floor(minutes / 60)}h ${minutes % 60}m`,
												`بعد ${Math.floor(minutes / 60)} س ${minutes % 60} د`,
											)
										: t("Now", "الآن")}{" "}
									· {time(next.start || "")}
								</small>
							</span>
							<ChevronRight />
						</a>
					) : (
						<p className="line">
							<Clock />
							<span>
								{t("No more meetings today", "لا اجتماعات أخرى اليوم")}
							</span>
						</p>
					)}
					{clash && (
						<a className="line due-late" href={"#view/" + clash.id}>
							<TriangleAlert />
							<span>
								{t("Schedule conflict", "تعارض في المواعيد")}: {clash.title}
							</span>
							<ChevronRight />
						</a>
					)}
					{planned > 0 && (
						<label className="line progress-line">
							<CheckCircle2 />
							<span>
								{t(
									`Today's tasks: ${doneToday} of ${planned} done`,
									`مهام اليوم: ${doneToday} من ${planned} مكتملة`,
								)}
							</span>
							<progress value={doneToday} max={planned} />
						</label>
					)}
				</section>
			)}
			<section className="brief">
				<a
					href={
						d.brief ? "#view/" + d.brief.id : admin ? "#proposal" : "#briefing"
					}
				>
					<Sparkles />
					<div>
						<h2>{t("Today's briefing", "موجز اليوم")}</h2>
						<p>
							{d.brief?.body ||
								t("No approved briefing yet.", "لا يوجد موجز معتمد بعد.")}
						</p>
					</div>
					<ChevronRight />
				</a>
			</section>
			{(d.decisions.length > 0 || d.replies.length > 0) && (
				<section className="decision-list">
					{d.decisions.length > 0 && (
						<>
							<h2>{t("Awaiting your decision", "بانتظار قرارك")}</h2>
							{list(d.decisions)}
						</>
					)}
					{d.replies.length > 0 && (
						<>
							<h2>{t("Replies to review", "ردود للمراجعة")}</h2>
							{d.replies.map((r) => (
								<a className="line" key={r.id} href={"#view/" + r.id}>
									<Mail />
									<span>
										{r.sender}
										<small>{r.title}</small>
									</span>
									<ChevronRight />
								</a>
							))}
						</>
					)}
				</section>
			)}
			<div className="pair">
				<section>
					<h2>
						<CalendarDays />
						{t("Today’s meetings", "اجتماعات اليوم")}
					</h2>
					{list(d.agenda)}
					{d.busy.map((b) => (
						<p key={b.start}>
							{time(b.start)} – {time(b.end)} · {t("Busy", "مشغول")}
						</p>
					))}
					{!d.agenda.length && !d.busy.length && (
						<p>{t("No meetings today", "لا اجتماعات اليوم")}</p>
					)}
					<a className="add" href="#new/event">
						<Plus />
						{t("Meeting", "اجتماع")}
					</a>
				</section>
				<section>
					<h2>
						<CheckCircle2 />
						{t("Top priorities", "أهم الأولويات")}
					</h2>
					{list(d.tasks, 3)}
					{moreTasks > 0 && (
						<a className="add" href="#task">
							{t(`+ ${moreTasks} more`, `+ ${moreTasks} أخرى`)}
						</a>
					)}
					{!d.tasks.length && <p>{t("All caught up", "لا مهام معلقة")}</p>}
					<a className="add" href="#new/task">
						<Plus />
						{t("Task", "مهمة")}
					</a>
				</section>
			</div>
			<section className="dashboard-updates">
				<h2>
					<Mail />
					{t("Important updates", "أهم التحديثات")}
				</h2>
				{list(d.updates)}
				{!d.updates.length && <p>{t("No new updates", "لا تحديثات جديدة")}</p>}
			</section>
			<section className="dashboard-actions">
				<h2>{t("Quick actions", "إجراءات سريعة")}</h2>
				<div className="quick">
					{quick.map(([k, l, I]) => (
						<a key={k} href={"#new/" + k}>
							<I />
							{l}
						</a>
					))}
				</div>
			</section>
			<section className="ask">
				<a href="#report">
					<ClipboardList />
					{t("Daily & weekly reports", "التقارير اليومية والأسبوعية")}
					<ChevronRight />
				</a>
			</section>
			<form
				className="ask ask-form"
				onSubmit={(e) => {
					e.preventDefault();
					const q = String(new FormData(e.currentTarget).get("q") || "").trim();
					if (q) sessionStorage.setItem("ask", q);
					location.hash = "assistant";
				}}
			>
				<Sparkles />
				<input
					name="q"
					maxLength={300}
					aria-label={t("Ask your assistant", "اسأل مساعدك")}
					placeholder={t("Ask your assistant…", "اسأل مساعدك…")}
				/>
				<button type="submit" aria-label={t("Send", "إرسال")}>
					<Send />
				</button>
			</form>
			{admin && (
				<section>
					<a className="line" href="#operations">
						<Settings2 />
						<span>{t("Operations", "مركز الإدارة")}</span>
						<ChevronRight />
					</a>
					<a className="line" href="#owner-preview">
						<UserCircle />
						<span>
							{t("Preview owner dashboard", "معاينة صفحة صاحبة الشركة")}
						</span>
						<ChevronRight />
					</a>
					<a className="line" href="#settings">
						<Building2 />
						<span>
							{t("Manage company & connections", "إدارة الشركة والاتصالات")}
						</span>
						<ChevronRight />
					</a>
				</section>
			)}
		</div>
	);
}
createRoot(document.getElementById("root")!).render(
	<QueryClientProvider client={cache}>
		{/* the owner's QR opens this without signing in */}
		{location.hash.startsWith("#book/") ? (
			<Suspense fallback={null}>
				<Booking />
			</Suspense>
		) : (
			<App />
		)}
	</QueryClientProvider>,
);
if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js");
// a page file from the previous deploy is gone once a new one is live
window.addEventListener("vite:preloadError", outdated);
