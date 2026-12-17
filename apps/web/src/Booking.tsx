import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
	Building2,
	CalendarCheck,
	CheckCircle2,
	Clock,
	Globe,
} from "lucide-react";
import {
	getExampleNumber,
	parsePhoneNumberFromString,
} from "libphonenumber-js/mobile";
import examples from "libphonenumber-js/mobile/examples";
import { request, type T } from "./client";

type Page = { name: string; company: string; zone: string; slots: string[] };

const COUNTRIES = [
	["+20", "EG", "Egypt", "مصر"],
	["+971", "AE", "UAE", "الإمارات"],
	["+966", "SA", "Saudi Arabia", "السعودية"],
	["+965", "KW", "Kuwait", "الكويت"],
	["+974", "QA", "Qatar", "قطر"],
	["+973", "BH", "Bahrain", "البحرين"],
	["+968", "OM", "Oman", "عُمان"],
	["+962", "JO", "Jordan", "الأردن"],
	["+961", "LB", "Lebanon", "لبنان"],
	["+970", "PS", "Palestine", "فلسطين"],
	["+964", "IQ", "Iraq", "العراق"],
	["+963", "SY", "Syria", "سوريا"],
	["+967", "YE", "Yemen", "اليمن"],
	["+212", "MA", "Morocco", "المغرب"],
	["+216", "TN", "Tunisia", "تونس"],
	["+213", "DZ", "Algeria", "الجزائر"],
	["+218", "LY", "Libya", "ليبيا"],
	["+249", "SD", "Sudan", "السودان"],
	["+1", "US", "USA / Canada", "أمريكا / كندا"],
	["+44", "GB", "United Kingdom", "المملكة المتحدة"],
	["+49", "DE", "Germany", "ألمانيا"],
	["+33", "FR", "France", "فرنسا"],
	["+39", "IT", "Italy", "إيطاليا"],
	["+34", "ES", "Spain", "إسبانيا"],
	["+31", "NL", "Netherlands", "هولندا"],
	["+41", "CH", "Switzerland", "سويسرا"],
	["+46", "SE", "Sweden", "السويد"],
	["+47", "NO", "Norway", "النرويج"],
	["+45", "DK", "Denmark", "الدنمارك"],
	["+43", "AT", "Austria", "النمسا"],
	["+32", "BE", "Belgium", "بلجيكا"],
	["+351", "PT", "Portugal", "البرتغال"],
	["+30", "GR", "Greece", "اليونان"],
	["+48", "PL", "Poland", "بولندا"],
	["+90", "TR", "Turkey", "تركيا"],
	["+91", "IN", "India", "الهند"],
	["+92", "PK", "Pakistan", "باكستان"],
	["+880", "BD", "Bangladesh", "بنغلاديش"],
	["+63", "PH", "Philippines", "الفلبين"],
	["+62", "ID", "Indonesia", "إندونيسيا"],
	["+60", "MY", "Malaysia", "ماليزيا"],
	["+65", "SG", "Singapore", "سنغافورة"],
	["+86", "CN", "China", "الصين"],
	["+81", "JP", "Japan", "اليابان"],
	["+82", "KR", "South Korea", "كوريا الجنوبية"],
	["+61", "AU", "Australia", "أستراليا"],
	["+64", "NZ", "New Zealand", "نيوزيلندا"],
	["+55", "BR", "Brazil", "البرازيل"],
	["+52", "MX", "Mexico", "المكسيك"],
	["+27", "ZA", "South Africa", "جنوب أفريقيا"],
	["+234", "NG", "Nigeria", "نيجيريا"],
	["+254", "KE", "Kenya", "كينيا"],
] as const;

// Public page behind the owner's QR: pick a free time, leave full details, wait for confirmation.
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
	const [dial, setDial] = useState("+20");
	const [busy, wait] = useState(false);
	const [done, finish] = useState<{
		name: string;
		phone: string;
		topic: string;
	} | null>(null);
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

	const [local, setLocal] = useState("");
	const iso = COUNTRIES.find(([code]) => code === dial)![1];
	// mobile metadata: a landline or a wrong prefix is not valid
	const parsed = parsePhoneNumberFromString(local, iso);
	const example = getExampleNumber(iso, examples)?.formatNational() || "";
	const hint = t(
		`Mobile number, e.g. ${example}`,
		`رقم موبايل، مثال: ${example}`,
	);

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
					<div className="booking-card-top">
						<div className="login-emblem" aria-hidden="true">
							{done ? <CheckCircle2 /> : <CalendarCheck />}
						</div>
					</div>
					{page.isPending ? (
						<p className="booking-center" role="status">
							{t("Loading…", "جارٍ التحميل…")}
						</p>
					) : !d ? (
						<p role="alert">
							{t(
								"This booking link is no longer active.",
								"رابط الحجز هذا لم يعد فعالًا.",
							)}
						</p>
					) : done ? (
						<div className="booking-done">
							<h1>{t("Request sent", "تم إرسال الطلب")}</h1>
							<p role="status">
								{t(
									`${day(start)} · ${time(start)}. You will be contacted to confirm.`,
									`${day(start)} · ${time(start)}. سيتم التواصل معك للتأكيد.`,
								)}
							</p>
							<div className="booking-receipt">
								<div>
									<small>{t("Full name", "الاسم الكامل")}</small>
									<strong>{done.name}</strong>
								</div>
								<div>
									<small>{t("Phone number", "رقم الهاتف")}</small>
									<strong dir="ltr">{done.phone}</strong>
								</div>
								{done.topic && (
									<div>
										<small>{t("Topic", "موضوع الاجتماع")}</small>
										<strong>{done.topic}</strong>
									</div>
								)}
							</div>
						</div>
					) : (
						<form
							className="booking-form"
							onSubmit={async (e) => {
								e.preventDefault();
								const f = new FormData(e.currentTarget);
								const name = String(f.get("name") || "").trim();
								const phone = parsed!.formatInternational();
								const topic = String(f.get("topic") || "").trim();
								const note = String(f.get("note") || "").trim();
								wait(true);
								fail("");
								try {
									await request("book/" + token, {
										name,
										phone,
										topic,
										note,
										start,
									});
									finish({ name, phone, topic });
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
														"Please check your name, phone number, and details.",
														"تحقق من الاسم ورقم الهاتف والتفاصيل.",
													),
									);
								} finally {
									wait(false);
								}
							}}
						>
							<div className="booking-intro">
								<h1>{t(`Book with ${d.name}`, `احجز موعدًا مع ${d.name}`)}</h1>
								<p>
									{t(
										"30-minute meeting · confirmed after review",
										"موعد ٣٠ دقيقة · يُؤكد بعد المراجعة",
									)}
								</p>
							</div>
							{!days.size && (
								<p className="empty-state">
									{t(
										"No free times in the next two weeks.",
										"لا توجد أوقات متاحة خلال الأسبوعين القادمين.",
									)}
								</p>
							)}
							{shown && (
								<div className="settings-group booking-details-group">
									<label>
										{t("Day", "اليوم")}
										<select
											value={shown}
											onChange={(e) => {
												choose(e.target.value);
												pick("");
											}}
										>
											{[...days.keys()].map((label) => (
												<option key={label}>{label}</option>
											))}
										</select>
									</label>
									<label>
										{t("Time", "الوقت")} · {d.zone}
										<select value={start} onChange={(e) => pick(e.target.value)}>
											<option value="" disabled>
												{t("Choose a time", "اختر وقتًا")}
											</option>
											{days.get(shown)!.map((s) => (
												<option key={s} value={s}>
													{time(s)}
												</option>
											))}
										</select>
									</label>
								</div>
							)}
							{shown && (
								<div className="settings-group booking-details-group">
									<div className="booking-picked-summary">
										<Clock />
										<span>
											{start
												? `${day(start)} · ${time(start)} · ${t("30 min", "٣٠ دقيقة")}`
												: t("Select a time above", "اختر وقتًا من الأعلى")}
										</span>
									</div>
									<label>
										{t("Full name", "الاسم الكامل")}
										<input
											name="name"
											required
											minLength={2}
											maxLength={80}
											autoComplete="name"
											placeholder={t(
												"Enter your full name",
												"اكتب اسمك الكامل",
											)}
										/>
									</label>
									<div className="booking-phone-field">
										<span className="booking-field-label">
											{t("Phone number", "رقم الهاتف")}
										</span>
										<div className="phone-row">
											<select
												name="country"
												aria-label={t("Country code", "كود الدولة")}
												value={dial}
												onChange={(e) => setDial(e.target.value)}
											>
												{COUNTRIES.map(([code, , en, arName]) => (
													<option key={code + en} value={code}>
														{code} · {t(en, arName)}
													</option>
												))}
											</select>
											<input
												name="phone"
												type="tel"
												required
												dir="ltr"
												inputMode="tel"
												maxLength={20}
												ref={(el) =>
													el?.setCustomValidity(
														local && !parsed?.isValid() ? hint : "",
													)
												}
												value={local}
												aria-label={t("Phone number", "رقم الهاتف")}
												aria-describedby="phone-hint"
												onChange={(e) => {
													// Arabic digits become 0-9; letters and symbols never land
													const digits = e.target.value
														.replace(/[٠-٩۰-۹]/g, (c) =>
															String(c.charCodeAt(0) & 15),
														)
														.replace(/[^0-9+ ()-]/g, "");
													setLocal(digits);
												}}
												autoComplete="tel-national"
												placeholder={example}
											/>
										</div>
										<small id="phone-hint" className="field-hint">
											{hint}
										</small>
									</div>
									<label>
										{t("Topic", "موضوع الاجتماع")}
										<input
											name="topic"
											required
											minLength={2}
											maxLength={120}
											placeholder={t(
												"e.g. Partnership",
												"مثال: شراكة",
											)}
										/>
									</label>
									<label>
										{t("Booking details", "تفاصيل الحجز")}
										<textarea
											name="note"
											maxLength={500}
											rows={3}
											placeholder={t(
												"Agenda points or notes…",
												"نقاط الاجتماع أو ملاحظات…",
											)}
										/>
									</label>
									<button
										type="submit"
										className="primary"
										disabled={busy || !start}
									>
										{start
											? t(
													`Request ${day(start)} · ${time(start)}`,
													`اطلب ${day(start)} · ${time(start)}`,
												)
											: t("Choose a time to request", "اختر وقتًا لإرسال الطلب")}
									</button>
								</div>
							)}
							{error && <p role="alert">{error}</p>}
						</form>
					)}
				</section>
			</div>
		</div>
	);
}
