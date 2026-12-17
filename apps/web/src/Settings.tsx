import {
	Activity,
	Bell,
	Building2,
	Camera,
	Globe,
	Link2,
	QrCode,
	Settings2,
	ShieldCheck,
	User,
	UserCircle,
} from "lucide-react";
import { Push } from "./Push";
import { EditStatus, notify } from "./Feedback";
import { Analyze } from "./Review";
import { Connections } from "./Connections";
import { ClaudeLink } from "./ClaudeLink";
import { useState } from "react";
import { request, type Me, type T } from "./client";
import type { Setup } from "../../../packages/shared/settings";

type Tab = "workspace" | "integrations" | "profile";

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
	const isAdmin = !!config;
	const dirty =
		JSON.stringify(config) !== JSON.stringify(savedConfig) ||
		JSON.stringify(own) !== JSON.stringify(savedProfile);
	const [tab, setTab] = useState<Tab>(
		!isAdmin
			? "profile"
			: connections
				? "integrations"
				: ownerSetup
					? "workspace"
					: "workspace",
	);
	const [message, report] = useState("");
	const [busy, wait] = useState(false);

	const update = (v: Partial<Setup>) => config && set({ ...config, ...v });
	const updateOwner = (v: Partial<typeof own>) =>
		config && update({ owner: { ...config.owner, ...v } });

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

	const activePhoto =
		tab === "workspace" && config ? config.logo : own.photo;
	const setActivePhoto =
		tab === "workspace" && config
			? (logo: string) => update({ logo })
			: (photo: string) => change({ ...own, photo });

	function pickPhoto(f: File | undefined) {
		if (!f) return;
		if (f.size > 61440)
			return notify(t("Image too large", "الصورة كبيرة"), "error");
		const r = new FileReader();
		r.onerror = () =>
			notify(t("Image could not be read", "تعذر قراءة الصورة"), "error");
		r.onload = () => setActivePhoto(String(r.result));
		r.readAsDataURL(f);
	}

	async function save() {
		if (busy) return;
		report("");
		wait(true);
		try {
			const removed =
				tab === "profile" || !config
					? savedProfile.photo && !own.photo
					: (savedConfig?.logo && !config.logo) ||
						(savedConfig?.owner.photo && !config.owner.photo);
			if (tab === "profile" || !config) {
				await request("profile", own, "PUT");
				rememberProfile(own);
			} else {
				await request(
					"setup",
					{ version: me.version, data: { ...config, step: 5 } },
					"PUT",
				);
				rememberConfig(config);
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

	const tabs = [
		["workspace", t("Workspace", "مساحة العمل"), Building2],
		["integrations", t("Connections", "الاتصالات"), Link2],
		["profile", t("My profile", "ملفي"), User],
	] as const;

	return (
		<div className="page-shell settings-shell">
			<div className="page-hero-band">
				<div className="page-hero-main">
					<span className="page-hero-icon" aria-hidden="true">
						<Settings2 />
					</span>
					<div className="page-hero-copy">
						<h1>{t("Settings", "الإعدادات")}</h1>
						<p>
							{isAdmin
								? t(
										"Simple control center for your company, owner, and connected apps.",
										"تحكم بسيط في الشركة والمالك والتطبيقات المتصلة من مكان واحد.",
									)
								: t(
										"Your personal preferences and quick shortcuts.",
										"تفضيلاتك الشخصية والاختصارات السريعة.",
									)}
						</p>
					</div>
				</div>
				<a className="hero-cta" href="#qr">
					<QrCode />
					<span>{t("Booking QR", "رمز الحجز")}</span>
				</a>
			</div>

			<section className="page-summary">
				<div className="page-summary-item">
					<strong>
						<ShieldCheck className="sum-blue" />
						{me.role === "admin" ? t("Admin", "مدير") : t("Owner", "مالك")}
					</strong>
					<span>{t("Role", "الدور")}</span>
				</div>
				<div className="page-summary-item">
					<strong>
						<Bell className="sum-emerald" />
						{own.reminders ? t("Active", "مفعّل") : t("Off", "متوقف")}
					</strong>
					<span>{t("Reminders", "التذكيرات")}</span>
				</div>
				<div className="page-summary-item">
					<strong>
						<Globe className="sum-gold" />
						{own.language === "ar" ? "العربية" : "English"}
					</strong>
					<span>{t("Language", "اللغة")}</span>
				</div>
			</section>

			<section className="page-body-card settings-body">
				{isAdmin && (
					<div className="tabs settings-simple-tabs">
						{tabs.map(([id, label, Icon]) => (
							<button
								type="button"
								key={id}
								aria-pressed={tab === id}
								disabled={busy}
								onClick={() => {
									setTab(id);
									report("");
								}}
							>
								<Icon />
								<span>{label}</span>
							</button>
						))}
					</div>
				)}

				{tab !== "integrations" ? (
					<form
						className="settings-simple-form"
						onInvalid={() =>
							notify(
								t(
									"Not saved. Check the fields.",
									"لم يتم الحفظ. راجع الحقول.",
								),
								"error",
							)
						}
						onSubmit={(e) => {
							e.preventDefault();
							save();
						}}
					>
						<div className="settings-avatar-row">
							<div className="profile-avatar-wrap">
								<div className="profile-avatar">
									{activePhoto ? (
										<img alt="" src={activePhoto} />
									) : tab === "workspace" ? (
										<Building2 />
									) : (
										<UserCircle />
									)}
								</div>
								<label
									className="profile-avatar-badge"
									title={t("Image up to 60 KB", "صورة حتى ٦٠ كيلوبايت")}
								>
									<Camera />
									<input
										className="sr-only"
										type="file"
										aria-label={t(
											"Image up to 60 KB",
											"صورة حتى ٦٠ كيلوبايت",
										)}
										accept="image/jpeg,image/png,image/webp"
										onChange={(e) => {
											const f = e.target.files?.[0];
											e.target.value = "";
											pickPhoto(f);
										}}
									/>
								</label>
							</div>
							<div className="settings-avatar-info">
								<strong>
									{tab === "workspace" && config
										? config.company ||
											me.company ||
											t("Executive Assistant", "المساعد التنفيذي")
										: own.name || me.name}
								</strong>
								<small>
									{tab === "workspace"
										? t(
												"Tap the camera icon to update the company logo.",
												"اضغط على أيقونة الكاميرا لتغيير شعار الشركة.",
											)
										: t(
												"Tap the camera icon to update your profile photo.",
												"اضغط على أيقونة الكاميرا لتغيير صورتك الشخصية.",
											)}
								</small>
								{activePhoto && (
									<button
										type="button"
										className="profile-remove-photo"
										onClick={() => setActivePhoto("")}
									>
										{t("Remove image", "إزالة الصورة")}
									</button>
								)}
							</div>
						</div>

						{tab === "workspace" && config && (
							<>
								<div className="settings-grid">
									{field(
										t("Company name", "اسم الشركة"),
										config.company,
										(company) => update({ company }),
									)}
									{field(
										t("Authorized Google email", "بريد الدخول المصرح"),
										config.ownerEmail,
										(ownerEmail) => update({ ownerEmail }),
										"email",
									)}
									{field(
										t("Time zone", "المنطقة الزمنية"),
										config.timezone,
										(timezone) => update({ timezone }),
									)}
									{lang(config.language, (language) => update({ language }))}
								</div>
								{/@(googl|google|gmai|gmial)\.com$/i.test(
									config.ownerEmail || "",
								) && (
									<p role="status">
										{t(
											"Check the login address. Personal Gmail accounts use @gmail.com. Keep this domain only if it matches the Google account.",
											"تأكد من بريد الدخول. حسابات جيميل الشخصية تنتهي بـ ‎@gmail.com‎. احتفظ بالنطاق الحالي فقط إذا كان مطابقًا لحساب جوجل.",
										)}
									</p>
								)}
								<label className="settings-check">
									<input
										type="checkbox"
										checked={config.owner.reminders}
										onChange={(e) =>
											updateOwner({ reminders: e.target.checked })
										}
									/>
									{t(
										"Owner reminders 24 hours before events",
										"تذكير المالك قبل الموعد بيوم",
									)}
								</label>
								<details className="import-box settings-more">
									<summary>
										{t(
											"More company & owner details (optional)",
											"تفاصيل إضافية للشركة والمالك (اختياري)",
										)}
									</summary>
									<div className="import-body">
										<div className="settings-grid">
											{field(
												t("Owner name", "اسم المالك"),
												config.owner.name,
												(name) => updateOwner({ name }),
											)}
											{field(
												t("Owner title", "منصب المالك"),
												config.owner.title,
												(title) => updateOwner({ title }),
											)}
											{field(
												t("Industry", "المجال"),
												config.industry,
												(industry) => update({ industry }),
											)}
											{field(
												t("Country", "الدولة"),
												config.country,
												(country) => update({ country }),
											)}
											{field(
												t("Contact", "بيانات التواصل"),
												config.contact,
												(contact) => update({ contact }),
											)}
											{field(
												"WhatsApp (+971…)",
												config.owner.phone,
												(phone) => updateOwner({ phone }),
												"tel",
											)}
										</div>
										<a
											className="btn-secondary"
											href="#owner-preview"
											target="_blank"
											rel="noreferrer"
										>
											{t(
												"Preview saved owner dashboard",
												"معاينة صفحة المالك المحفوظة",
											)}
										</a>
									</div>
								</details>
							</>
						)}

						{tab === "profile" && (
							<>
								<div className="settings-grid">
									{field(t("Full name", "الاسم الكامل"), own.name, (name) =>
										change({ ...own, name }),
									)}
									{field(t("Title", "المنصب"), own.title, (title) =>
										change({ ...own, title }),
									)}
									{lang(own.language, (language) =>
										change({ ...own, language }),
									)}
								</div>
								<label className="settings-check">
									<input
										type="checkbox"
										checked={own.reminders}
										onChange={(e) =>
											change({ ...own, reminders: e.target.checked })
										}
									/>
									{t("24-hour reminders", "التذكير قبل ٢٤ ساعة")}
								</label>
							</>
						)}

						{message && <div role="alert">{message}</div>}
						<div className="row form-actions">
							<div className="form-status">
								<EditStatus t={t} dirty={dirty} busy={busy} />
							</div>
							<div className="form-buttons">
								<button className="primary" disabled={busy} type="submit">
									{t("Save", "حفظ")}
								</button>
							</div>
						</div>
					</form>
				) : (
					config && (
						<div className="settings-integrations">
							<Connections t={t} />
							<ClaudeLink t={t} />
							<div className="settings-group">
								<h3 className="settings-group-title">
									{t("Push notifications", "إشعارات الدفع")}
								</h3>
								<Push t={t} />
							</div>
							<details className="import-box settings-more">
								<summary>{t("AI settings & limits", "إعدادات الذكاء الاصطناعي")}</summary>
								<form
									className="import-body"
									onSubmit={(e) => {
										e.preventDefault();
										save();
									}}
								>
									<Analyze t={t} />
									<p className="page-note">
										{me.geminiPrivacyApproved
											? t(
													"Privacy approval covers shared messages and notes only.",
													"موافقة الخصوصية تشمل الرسائل والملاحظات المشتركة فقط.",
												)
											: t(
													"Test data only. We won’t send messages or notes to Gemini without privacy approval.",
													"بيانات تجريبية فقط. لن نرسل الرسائل أو الملاحظات إلى جيميني قبل الموافقة على الخصوصية.",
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
									<div className="row form-actions">
										<EditStatus t={t} dirty={dirty} busy={busy} />
										<button className="primary" disabled={busy} type="submit">
											{t("Save", "حفظ")}
										</button>
									</div>
								</form>
							</details>
						</div>
					)
				)}

				{/* the owner has no tabs, so their own accounts and notifications sit under the profile */}
				{!isAdmin && (
					<div className="settings-integrations">
						<div className="settings-group">
							<h3 className="settings-group-title">
								{t("Connected accounts", "الحسابات المتصلة")}
							</h3>
							<Connections t={t} />
						</div>
						<div className="settings-group">
							<h3 className="settings-group-title">
								{t("Push notifications", "إشعارات الدفع")}
							</h3>
							<Push t={t} />
						</div>
					</div>
				)}
			</section>

			{isAdmin && (
				<section className="page-body-card">
					<h2>{t("Quick links", "اختصارات سريعة")}</h2>
					<div className="quick settings-quick">
						<a href="#qr">
							<QrCode />
							{t("Booking QR", "رمز الحجز")}
						</a>
						<a href="#operations">
							<Activity />
							{t("Operations", "مركز الإدارة")}
						</a>
						<a href="#proposal">
							<ShieldCheck />
							{t("AI review", "المراجعة")}
						</a>
						<a href="#trash">
							<Building2 />
							{t("Trash", "المحذوفات")}
						</a>
					</div>
				</section>
			)}
		</div>
	);
}
