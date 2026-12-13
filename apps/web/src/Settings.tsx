import { Push } from "./Push";
import { Analyze } from "./Review";
import { Connections } from "./Connections";
import { useState } from "react";
import { request, type Me, type T } from "./client";
import type { Setup } from "../../../packages/shared/settings";
export function Settings({
	ownerSetup = false,
	me,
	t,
	refresh,
}: {
	ownerSetup?: boolean;
	me: Me;
	t: T;
	refresh: () => void;
}) {
	const [config, set] = useState(me.config);
	const [own, change] = useState(me.profile);
	const [step, go] = useState(
		ownerSetup && me.config ? 1 : (me.config?.step ?? 6),
	);
	const [message, report] = useState("");
	const [busy, wait] = useState(false);
	const sections = [
		t("Company", "الشركة"),
		t("Owner", "المالك"),
		t("Accounts", "الحسابات"),
		t("AI", "الذكاء الاصطناعي"),
		t("Alerts", "التنبيهات"),
		t("Review", "المراجعة"),
		t("My profile", "ملفي"),
	];
	const update = (v: Partial<Setup>) => config && set({ ...config, ...v });
	const person = step === 6 ? own : config?.owner || own;
	const edit = (v: Partial<typeof own>) =>
		step === 6
			? change({ ...own, ...v })
			: update({ owner: { ...person, ...v } });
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
	function photo(value: string, put: (s: string) => void) {
		return (
			<label>
				{t("Image up to 60 KB", "صورة حتى ٦٠ كيلوبايت")}
				{value && <img alt="" src={value} width="56" />}
				<input
					type="file"
					accept="image/jpeg,image/png,image/webp"
					onChange={(e) => {
						const f = e.target.files?.[0];
						if (!f) return;
						if (f.size > 61440)
							return report(t("Image too large", "الصورة كبيرة"));
						const r = new FileReader();
						r.onload = () => put(String(r.result));
						r.readAsDataURL(f);
					}}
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
	async function save() {
		wait(true);
		try {
			const next = Math.min(step + 1, 5);
			if (step === 6) await request("profile", own, "PUT");
			else {
				await request(
					"setup",
					{ version: me.version, data: { ...config, step: next } },
					"PUT",
				);
				go(next);
			}
			refresh();
			report(t("Saved", "تم الحفظ"));
		} catch (e) {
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
		<section>
			<div className="tabs">
				{sections.map(
					(s, i) =>
						(config || i === 6) && (
							<button
								type="button"
								key={s}
								aria-pressed={step === i}
								onClick={() => {
									go(i);
									report("");
								}}
							>
								{s}
							</button>
						),
				)}
			</div>
			<form
				onSubmit={(e) => {
					e.preventDefault();
					save();
				}}
			>
				<h2>
					{step < 6 && `${step + 1}/6 · `}
					{sections[step]}
				</h2>
				{config && step === 0 && (
					<>
						{field(t("Company name", "اسم الشركة"), config.company, (company) =>
							update({ company }),
						)}
						{photo(config.logo, (logo) => update({ logo }))}
						{field(t("Industry", "المجال"), config.industry, (industry) =>
							update({ industry }),
						)}
						{field(t("Country", "الدولة"), config.country, (country) =>
							update({ country }),
						)}
						{field(t("Contact", "بيانات التواصل"), config.contact, (contact) =>
							update({ contact }),
						)}
						{field(
							t("Time zone", "المنطقة الزمنية"),
							config.timezone,
							(timezone) => update({ timezone }),
						)}
						{lang(config.language, (language) => update({ language }))}
					</>
				)}
				{step === 1 && config && (
					<a href="#owner-preview" target="_blank" rel="noreferrer">
						{t(
							"Preview saved owner dashboard",
							"معاينة صفحة صاحبة الشركة المحفوظة",
						)}
					</a>
				)}
				{step === 1 &&
					config &&
					field(
						t("Authorized Google email", "بريد الدخول المصرح"),
						config.ownerEmail,
						(ownerEmail) => update({ ownerEmail }),
						"email",
					)}
				{(step === 1 || step === 6) && (
					<>
						{field(t("Full name", "الاسم الكامل"), person.name, (name) =>
							edit({ name }),
						)}
						{photo(person.photo, (photo) => edit({ photo }))}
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
						<label>
							<input
								type="checkbox"
								checked={person.reminders}
								onChange={(e) => edit({ reminders: e.target.checked })}
							/>
							{t("24-hour reminders", "التذكير قبل ٢٤ ساعة")}
						</label>
					</>
				)}
				{step === 6 && <Push t={t} />}
				{(step === 2 || step === 6) && <Connections t={t} />}
				{config && step === 3 && <Analyze t={t} />}
				{config && step === 3 && (
					<>
						<p>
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
						{field(t("Model", "النموذج"), config.model, (model) =>
							update({ model }),
						)}
						{field(
							t("Daily request limit", "الحد اليومي"),
							String(config.daily),
							(v) => update({ daily: Number(v) }),
							"number",
						)}
						<label>
							<input
								type="checkbox"
								checked={config.paused}
								onChange={(e) => update({ paused: e.target.checked })}
							/>
							{t("Pause analysis", "إيقاف التحليل")}
						</label>
					</>
				)}
				{step === 4 && (
					<>
						<label>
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
					</>
				)}
				{step === 5 && (
					<p>
						{config?.company} · {config?.ownerEmail} · {config?.timezone}
					</p>
				)}
				<div role="status">{message}</div>
				<div className="row">
					{step > 0 && step < 6 && (
						<button type="button" onClick={() => go(step - 1)}>
							{t("Back", "رجوع")}
						</button>
					)}
					<button className="primary" disabled={busy} type="submit">
						{step < 5 ? t("Save & continue", "حفظ ومتابعة") : t("Save", "حفظ")}
					</button>
				</div>
			</form>
		</section>
	);
}
