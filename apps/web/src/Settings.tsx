import {
	Bell,
	Building2,
	Camera,
	CheckCircle2,
	Link2,
	Sparkles,
	User,
	UserCircle,
} from "lucide-react";
import { Push } from "./Push";
import { EditStatus, notify } from "./Feedback";
import { Analyze } from "./Review";
import { Connections } from "./Connections";
import { useState } from "react";
import { request, type Me, type T } from "./client";
import type { Setup } from "../../../packages/shared/settings";
export function Settings({
	ownerSetup = false,
	connections = false,
	me,
	t,
	refresh,
}: {
	ownerSetup?: boolean;
	connections?: boolean;
	me: Me;
	t: T;
	refresh: () => void;
}) {
	const [config, set] = useState(me.config);
	const [own, change] = useState(me.profile);
	const [savedConfig, rememberConfig] = useState(config);
	const [savedProfile, rememberProfile] = useState(own);
	const dirty =
		JSON.stringify(config) !== JSON.stringify(savedConfig) ||
		JSON.stringify(own) !== JSON.stringify(savedProfile);
	const [step, go] = useState(
		connections && me.config
			? 2
			: ownerSetup && me.config
				? 1
				: (me.config?.step ?? 6),
	);
	const [message, report] = useState("");
	const [busy, wait] = useState(false);
	const sections = [
		[t("Company", "الشركة"), Building2],
		[t("Owner", "المالك"), UserCircle],
		[t("Accounts", "الحسابات"), Link2],
		[t("AI", "الذكاء الاصطناعي"), Sparkles],
		[t("Alerts", "التنبيهات"), Bell],
		[t("Review", "المراجعة"), CheckCircle2],
		[t("My profile", "ملفي"), User],
	] as const;
	const update = (v: Partial<Setup>) => config && set({ ...config, ...v });
	const person = step === 6 ? own : config?.owner || own;
	const edit = (v: Partial<typeof own>) =>
		step === 6
			? change({ ...own, ...v })
			: update({ owner: { ...person, ...v } });
	const heroAvatar =
		step === 0
			? config?.logo || own.photo
			: step === 1
				? config?.owner.photo
				: own.photo;
	const heroName =
		step === 0
			? config?.company || me.company || t("Executive Assistant", "المساعد التنفيذي")
			: person.name || me.name;
	const heroSubtitle =
		step === 0
			? config?.industry || config?.timezone || me.timezone
			: person.title ||
				(step === 1
					? t("Workspace Owner", "مالك مساحة العمل")
					: me.role === "admin"
						? t("Workspace Admin", "مدير مساحة العمل")
						: t("Executive Member", "عضو تنفيذي"));
	function field(
		label: string,
		value: string,
		put: (s: string) => void,
		type = "text",
	) {
		return (
			<label>
				{label}
				<input
					type={type}
					value={value}
					onChange={(e) => put(e.target.value)}
				/>
			</label>
		);
	}
	const activePhoto =
		step === 0
			? config?.logo || ""
			: step === 1
				? config?.owner.photo || ""
				: step === 6
					? own.photo
					: "";
	const setActivePhoto =
		step === 0 && config
			? (logo: string) => update({ logo })
			: step === 1 || step === 6
				? (photo: string) => edit({ photo })
				: null;
	function pickPhoto(f: File | undefined) {
		if (!f || !setActivePhoto) return;
		if (f.size > 61440)
			return notify(t("Image too large", "الصورة كبيرة"), "error");
		const r = new FileReader();
		r.onerror = () =>
			notify(t("Image could not be read", "تعذر قراءة الصورة"), "error");
		r.onload = () => setActivePhoto(String(r.result));
		r.readAsDataURL(f);
	}
	function lang(value: string, put: (s: "en" | "ar") => void) {
		return (
			<label>
				{t("Language", "اللغة")}
				<select
					value={value}
					onChange={(e) => put(e.target.value === "ar" ? "ar" : "en")}
				>
					<option value="en">English</option>
					<option value="ar">العربية</option>
				</select>
			</label>
		);
	}
	async function save() {
		if (busy) return;
		report("");
		wait(true);
		try {
			const removed =
				step === 6
					? savedProfile.photo && !own.photo
					: (savedConfig?.logo && !config?.logo) ||
						(savedConfig?.owner.photo && !config?.owner.photo);
			const next = Math.min(step + 1, 5);
			if (step === 6) {
				await request("profile", own, "PUT");
				rememberProfile(own);
			} else {
				await request(
					"setup",
					{ version: me.version, data: { ...config, step: next } },
					"PUT",
				);
				rememberConfig(config);
				go(next);
			}
			refresh();
			if (removed)
				notify(
					t("Image removed successfully", "تم حذف الصورة بنجاح"),
					"removed",
				);
			else notify(t("Saved successfully", "تم الحفظ بنجاح"));
		} catch (e) {
			notify(t("Changes not saved", "لم يتم حفظ التعديلات"), "error");
			report(
				(e as Error).message === "bound"
					? t("Owner identity is bound", "حساب المالك مرتبط")
					: t(
							"Could not save. Check fields or reload.",
							"تعذر الحفظ. راجع البيانات أو أعد التحميل.",
						),
			);
		} finally {
			wait(false);
		}
	}
	return (
		<section className="page-card settings-page profile-card">
			<div className="profile-banner">
				<div className="profile-banner-copy">
					<h1>{sections[step][0]}</h1>
					<p>
						{t(
							"Manage your profile, preferences, and connected tools.",
							"إدارة ملفك الشخصي وتفضيلاتك والأدوات المتصلة.",
						)}
					</p>
				</div>
			</div>
			<div className="profile-identity">
				<div className="profile-avatar-wrap">
					<div className="profile-avatar">
						{heroAvatar ? <img alt="" src={heroAvatar} /> : <UserCircle />}
					</div>
					{setActivePhoto && (
						<label
							className="profile-avatar-badge"
							title={t("Image up to 60 KB", "صورة حتى ٦٠ كيلوبايت")}
						>
							<Camera />
							<input
								className="sr-only"
								type="file"
								aria-label={t("Image up to 60 KB", "صورة حتى ٦٠ كيلوبايت")}
								accept="image/jpeg,image/png,image/webp"
								onChange={(e) => {
									const f = e.target.files?.[0];
									e.target.value = "";
									pickPhoto(f);
								}}
							/>
						</label>
					)}
				</div>
				<strong className="profile-name">{heroName}</strong>
				<span className="profile-role">{heroSubtitle}</span>
				{setActivePhoto && activePhoto && (
					<button
						type="button"
						className="profile-remove-photo"
						onClick={() => setActivePhoto("")}
					>
						{t("Remove image", "إزالة الصورة")}
					</button>
				)}
			</div>
			<div className="profile-stats">
				<div className="profile-stat stat-navy">
					<strong>
						{me.role === "admin" ? t("Admin", "مدير") : t("Owner", "مالك")}
					</strong>
					<span>{t("Account role", "الدور")}</span>
				</div>
				<div className="profile-stat stat-emerald">
					<strong>
						{person.reminders ? t("Active", "مفعّل") : t("Paused", "متوقف")}
					</strong>
					<span>{t("24h Reminders", "تذكير ٢٤ ساعة")}</span>
				</div>
				<div className="profile-stat stat-gold">
					<strong>{person.language === "ar" ? "العربية" : "English"}</strong>
					<span>{t("Language", "اللغة")}</span>
				</div>
			</div>
			{config && (
				<div className="tabs profile-tabs">
					{sections.map(([s, Icon], i) => (
						<button
							type="button"
							key={s}
							aria-pressed={step === i}
							disabled={busy}
							onClick={() => {
								go(i);
								report("");
							}}
						>
							<Icon />
							<span>{s}</span>
						</button>
					))}
				</div>
			)}
			<form
				onInvalid={() =>
					notify(
						t("Not saved. Check the fields.", "لم يتم الحفظ. راجع الحقول."),
						"error",
					)
				}
				onSubmit={(e) => {
					e.preventDefault();
					save();
				}}
			>
				<h2>
					{step < 6 && `${step + 1}/6 · `}
					{sections[step][0]}
				</h2>
				{config && step === 0 && (
					<div className="settings-group">
						<div className="settings-grid">
							{field(
								t("Company name", "اسم الشركة"),
								config.company,
								(company) => update({ company }),
							)}
							{field(t("Industry", "المجال"), config.industry, (industry) =>
								update({ industry }),
							)}
							{field(t("Country", "الدولة"), config.country, (country) =>
								update({ country }),
							)}
							{field(
								t("Contact", "بيانات التواصل"),
								config.contact,
								(contact) => update({ contact }),
							)}
							{field(
								t("Time zone", "المنطقة الزمنية"),
								config.timezone,
								(timezone) => update({ timezone }),
							)}
							{lang(config.language, (language) => update({ language }))}
						</div>
					</div>
				)}
				{step === 1 && config && (
					<div className="settings-group">
						<div className="row settings-subhead">
							<a
								className="btn-secondary"
								href="#owner-preview"
								target="_blank"
								rel="noreferrer"
							>
								{t(
									"Preview saved owner dashboard",
									"معاينة صفحة صاحبة الشركة المحفوظة",
								)}
							</a>
						</div>
						{field(
							t("Authorized Google email", "بريد الدخول المصرح"),
							config.ownerEmail,
							(ownerEmail) => update({ ownerEmail }),
							"email",
						)}
						{/@(googl|google|gmai|gmial)\.com$/i.test(
							config?.ownerEmail || "",
						) && (
							<p role="status">
								{t(
									"Check the login address. Personal Gmail accounts use @gmail.com. Keep this domain only if it matches the Google account.",
									"تأكد من بريد الدخول. حسابات جيميل الشخصية تنتهي بـ ‎@gmail.com‎. احتفظ بالنطاق الحالي فقط إذا كان مطابقًا لحساب جوجل.",
								)}
							</p>
						)}
					</div>
				)}
				{(step === 1 || step === 6) && (
					<div className="settings-group">
						<h3 className="settings-group-title">
							{t("Personal details", "البيانات الشخصية")}
						</h3>
						<div className="settings-grid">
							{field(t("Full name", "الاسم الكامل"), person.name, (name) =>
								edit({ name }),
							)}
							{field(t("Title", "المنصب"), person.title, (title) =>
								edit({ title }),
							)}
							{field(
								"WhatsApp (+971…)",
								person.phone,
								(phone) => edit({ phone }),
								"tel",
							)}
							{field("Gmail", person.gmail, (gmail) => edit({ gmail }), "email")}
							{lang(person.language, (language) => edit({ language }))}
						</div>
						<label className="settings-check">
							<input
								type="checkbox"
								checked={person.reminders}
								onChange={(e) => edit({ reminders: e.target.checked })}
							/>
							{t("24-hour reminders", "التذكير قبل ٢٤ ساعة")}
						</label>
					</div>
				)}
				{step === 6 && (
					<div className="settings-group">
						<h3 className="settings-group-title">
							{t("Push notifications", "إشعارات الدفع")}
						</h3>
						<Push t={t} />
					</div>
				)}
				{(step === 2 || step === 6) && (
					<div className="settings-group">
						<h3 className="settings-group-title">
							{t("Connected accounts", "الحسابات المتصلة")}
						</h3>
						<Connections t={t} />
					</div>
				)}
				{config && step === 3 && (
					<div className="settings-group">
						<Analyze t={t} />
						<p className="page-note">
							{me.geminiPrivacyApproved
								? t(
										"Privacy approval covers shared messages and notes only.",
										"موافقة الخصوصية تشمل الرسائل والملاحظات المشتركة فقط.",
									)
								: t(
										"Test data only. We won’t send messages or notes to Gemini without privacy approval. You can continue setup.",
										"بيانات تجريبية فقط. لن نرسل الرسائل أو الملاحظات إلى جيميني قبل الموافقة على الخصوصية. يمكنك متابعة الإعداد.",
									)}
						</p>
						<div className="settings-grid">
							{field(t("Model", "النموذج"), config.model, (model) =>
								update({ model }),
							)}
							{field(
								t("Daily request limit", "الحد اليومي"),
								String(config.daily),
								(v) => update({ daily: Number(v) }),
								"number",
							)}
						</div>
						<label className="settings-check">
							<input
								type="checkbox"
								checked={config.paused}
								onChange={(e) => update({ paused: e.target.checked })}
							/>
							{t("Pause analysis", "إيقاف التحليل")}
						</label>
					</div>
				)}
				{step === 4 && (
					<div className="settings-group">
						<label className="settings-check">
							<input
								type="checkbox"
								checked={person.reminders}
								onChange={(e) => edit({ reminders: e.target.checked })}
							/>
							{t(
								"Owner reminders 24 hours before events",
								"تذكير المالك قبل الموعد بيوم",
							)}
						</label>
						<Push t={t} />
					</div>
				)}
				{step === 5 && (
					<div className="settings-group">
						<p className="settings-review-summary">
							{config?.company} · {config?.ownerEmail} · {config?.timezone}
						</p>
					</div>
				)}
				{message && <div role="alert">{message}</div>}
				<div className="row form-actions">
					<div className="form-status">
						<EditStatus t={t} dirty={dirty} busy={busy} />
					</div>
					<div className="form-buttons">
						{step > 0 && step < 6 && (
							<button
								type="button"
								className="btn-secondary"
								onClick={() => go(step - 1)}
							>
								{t("Back", "رجوع")}
							</button>
						)}
						<button className="primary" disabled={busy} type="submit">
							{step < 5
								? t("Save & continue", "حفظ ومتابعة")
								: t("Save", "حفظ")}
						</button>
					</div>
				</div>
			</form>
		</section>
	);
}
