import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Building2, CalendarCheck, Globe } from "lucide-react";
import { request, type T } from "./client";

type Page = { name: string; company: string; zone: string; slots: string[] };

// Public page behind the owner's QR: pick a free time, leave name and phone, wait for confirmation.
export default function Booking() {
	const token = location.hash.split("/")[1] || "";
	const [ar, setAr] = useState(
		(localStorage.lang || navigator.language).startsWith("ar"),
	);
	const t: T = (a, b) => (ar ? b : a);
	useEffect(() => {
		document.documentElement.lang = ar ? "ar" : "en";
		document.documentElement.dir = ar ? "rtl" : "ltr";
	}, [ar]);
	const page = useQuery({
		queryKey: ["book", token],
		queryFn: () => request<Page>("book/" + token),
	});
	const [start, pick] = useState("");
	const [busy, wait] = useState(false);
	const [done, finish] = useState(false);
	const [error, fail] = useState("");
	const d = page.data;
	const day = (s: string) =>
		new Date(s).toLocaleDateString(t("en", "ar"), {
			timeZone: d?.zone,
			weekday: "long",
			month: "short",
			day: "numeric",
		});
	const time = (s: string) =>
		new Date(s).toLocaleTimeString(t("en", "ar"), {
			timeZone: d?.zone,
			hour: "numeric",
			minute: "2-digit",
		});
	const days = new Map<string, string[]>();
	for (const s of d?.slots || [])
		days.set(day(s), [...(days.get(day(s)) || []), s]);
	const [chosen, choose] = useState("");
	const shown = days.has(chosen) ? chosen : [...days.keys()][0];
	return (
		<div className="login">
			<header>
				<div className="login-bar">
					<div className="login-brand">
						<span className="login-logo">
							<Building2 />
						</span>
						<span>{d?.company || t("Book a meeting", "احجز موعدًا")}</span>
					</div>
					<button
						type="button"
						className="lang-pill"
						onClick={() => {
							localStorage.lang = ar ? "en" : "ar";
							setAr(!ar);
						}}
					>
						<Globe />
						<span>{ar ? "EN" : "عربي"}</span>
					</button>
				</div>
			</header>
			<div className="login-stage">
				<section className="login-card booking-card">
					<div className="login-emblem" aria-hidden="true">
						<CalendarCheck />
					</div>
					{page.isPending ? (
						<p role="status">{t("Loading…", "جارٍ التحميل…")}</p>
					) : !d ? (
						<p role="alert">
							{t(
								"This booking link is no longer active.",
								"رابط الحجز هذا لم يعد فعالًا.",
							)}
						</p>
					) : done ? (
						<>
							<h1>{t("Request sent", "تم إرسال الطلب")}</h1>
							<p role="status">
								{t(
									`${day(start)} · ${time(start)}. You will be contacted to confirm.`,
									`${day(start)} · ${time(start)}. سيتم التواصل معك للتأكيد.`,
								)}
							</p>
						</>
					) : (
						<form
							onSubmit={async (e) => {
								e.preventDefault();
								const f = new FormData(e.currentTarget);
								wait(true);
								fail("");
								try {
									await request("book/" + token, {
										name: String(f.get("name")),
										phone: String(f.get("phone")),
										note: String(f.get("note")),
										start,
									});
									finish(true);
								} catch (err) {
									const reason = (err as Error).message;
									if (reason === "taken") {
										pick("");
										void page.refetch();
									}
									fail(
										reason === "taken"
											? t(
													"That time was just taken. Please choose another.",
													"تم حجز هذا الوقت للتو. اختر وقتًا آخر.",
												)
											: reason === "limit"
												? t(
														"Too many requests. Please try again later.",
														"طلبات كثيرة. حاول لاحقًا.",
													)
												: t(
														"Please check your name and phone number.",
														"تحقق من الاسم ورقم الهاتف.",
													),
									);
								} finally {
									wait(false);
								}
							}}
						>
							<h1>{t(`Book with ${d.name}`, `احجز موعدًا مع ${d.name}`)}</h1>
							<p>
								{t(
									"Choose a free time. Each meeting is 30 minutes and is confirmed after review.",
									"اختر وقتًا متاحًا. مدة الموعد ٣٠ دقيقة ويتم تأكيده بعد المراجعة.",
								)}
							</p>
							{!days.size && (
								<p>
									{t(
										"No free times in the next two weeks.",
										"لا توجد أوقات متاحة خلال الأسبوعين القادمين.",
									)}
								</p>
							)}
							{shown && (
								<>
									<fieldset className="book-day">
										<legend>{t("Day", "اليوم")}</legend>
										<div className="tabs book-slots">
											{[...days.keys()].map((label) => (
												<button
													key={label}
													type="button"
													aria-pressed={label === shown}
													onClick={() => {
														choose(label);
														pick("");
													}}
												>
													{label}
												</button>
											))}
										</div>
									</fieldset>
									<fieldset className="book-day">
										<legend>{t("Time", "الوقت")}</legend>
										<div className="tabs book-slots">
											{days.get(shown)!.map((s) => (
												<button
													key={s}
													type="button"
													aria-pressed={s === start}
													onClick={() => pick(s)}
												>
													{time(s)}
												</button>
											))}
										</div>
									</fieldset>
								</>
							)}
							{start && (
								<>
									<label>
										{t("Your name", "اسمك")}
										<input name="name" required minLength={2} maxLength={80} />
									</label>
									<label>
										{t("Phone", "رقم الهاتف")}
										<input
											name="phone"
											type="tel"
											required
											pattern="\+?[0-9 ()\-]{7,20}"
											autoComplete="tel"
										/>
									</label>
									<label>
										{t("Reason (optional)", "سبب الموعد (اختياري)")}
										<textarea name="note" maxLength={500} rows={3} />
									</label>
									<button type="submit" className="primary" disabled={busy}>
										{t(
											`Request ${day(start)} · ${time(start)}`,
											`اطلب ${day(start)} · ${time(start)}`,
										)}
									</button>
								</>
							)}
							{error && <p role="alert">{error}</p>}
						</form>
					)}
				</section>
			</div>
		</div>
	);
}
