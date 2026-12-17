import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
	CalendarDays,
	Check,
	Clock,
	Copy,
	Download,
	Power,
	QrCode,
	RefreshCw,
	ShieldCheck,
} from "lucide-react";
import { toDataURL } from "qrcode";
import { request, type T } from "./client";

// The owner's booking QR: anyone who scans it can request a meeting, which waits for approval.
export function BookingLink({ t }: { t: T }) {
	const link = useQuery({
		queryKey: ["booking-link"],
		queryFn: () => request<{ token: string | null }>("booking-link"),
	});
	const token = link.data?.token;
	const url = token ? location.origin + "/#book/" + token : "";
	const [qr, draw] = useState("");
	const [busy, wait] = useState(false);
	const [copied, copy] = useState(false);
	useEffect(() => {
		if (url) void toDataURL(url, { margin: 1, width: 240 }).then(draw);
	}, [url]);
	async function set(on: boolean, prompt?: string) {
		if (busy || (prompt && !confirm(prompt))) return;
		wait(true);
		try {
			await request("booking-link", { on });
			await link.refetch();
		} finally {
			wait(false);
		}
	}
	return (
		<div className="page-shell">
			<div className="page-hero-band">
				<div className="page-hero-main">
					<span className="page-hero-icon" aria-hidden="true">
						<QrCode />
					</span>
					<div className="page-hero-copy">
						<h1>{t("Booking QR", "رمز الحجز QR")}</h1>
						<p>
							{t(
								"Share your private booking QR or link. Requests wait here for approval and guests never see your calendar.",
								"شارك رمز الحجز أو الرابط. تنتظر الطلبات موافقتك هنا ولا يرى الضيوف تقويمك أبدًا.",
							)}
						</p>
					</div>
				</div>
				<a className="hero-cta" href="#settings">
					<span>{t("Settings", "الإعدادات")}</span>
				</a>
			</div>
			<section className="page-summary">
				<div className="page-summary-item">
					<strong>
						<ShieldCheck className={token ? "sum-emerald" : "sum-rose"} />
						{token ? t("Active", "مفعّل") : t("Off", "متوقف")}
					</strong>
					<span>{t("Status", "الحالة")}</span>
				</div>
				<div className="page-summary-item">
					<strong>
						<Clock className="sum-blue" />
						{t("30 min", "٣٠ دقيقة")}
					</strong>
					<span>{t("Slot length", "مدة الموعد")}</span>
				</div>
				<div className="page-summary-item">
					<strong>
						<CalendarDays className="sum-gold" />
						{t("Sun–Thu · 9–5", "أحد–خميس · ٩–٥")}
					</strong>
					<span>{t("Booking hours", "ساعات الحجز")}</span>
				</div>
			</section>
			<section className="page-body-card booking-link">
				{link.isPending ? null : !token ? (
					<div className="booking-empty">
						<span className="record-icon icon-blue" aria-hidden="true">
							<QrCode />
						</span>
						<h2>{t("Create your booking QR", "أنشئ رمز الحجز الخاص بك")}</h2>
						<p>
							{t(
								"People pick a free 30-minute time (Sunday to Thursday, 9 to 5) and the request waits here for approval. They never see your calendar.",
								"يختار الشخص وقتًا متاحًا لمدة ٣٠ دقيقة (من الأحد إلى الخميس، ٩ إلى ٥) وينتظر الطلب موافقتك هنا. لا يرى تقويمك أبدًا.",
							)}
						</p>
						<button
							type="button"
							className="primary"
							disabled={busy}
							onClick={() => set(true)}
						>
							<QrCode />
							<span>{t("Create booking QR", "إنشاء رمز الحجز")}</span>
						</button>
					</div>
				) : (
					<div className="booking-qr-stage">
						{qr && (
							<div className="booking-qr-frame">
								<img
									className="booking-qr"
									src={qr}
									width={240}
									height={240}
									alt={t("Booking QR code", "رمز QR للحجز")}
								/>
							</div>
						)}
						<div className="booking-copy-row">
							<input
								readOnly
								value={url}
								aria-label={t("Booking link", "رابط الحجز")}
								onFocus={(e) => e.currentTarget.select()}
							/>
							<button
								type="button"
								className="primary"
								onClick={async () => {
									await navigator.clipboard.writeText(url);
									copy(true);
								}}
							>
								{copied ? <Check /> : <Copy />}
								<span>
									{copied ? t("Copied", "تم النسخ") : t("Copy link", "نسخ الرابط")}
								</span>
							</button>
						</div>
						<div className="row booking-actions">
							<a className="btn-secondary" href={qr} download="booking-qr.png">
								<Download />
								<span>{t("Download QR", "تنزيل الرمز")}</span>
							</a>
							<button
								type="button"
								className="btn-secondary"
								disabled={busy}
								onClick={() =>
									set(
										true,
										t(
											"Make a new QR? The old QR and link will stop working.",
											"إنشاء رمز جديد؟ سيتوقف الرمز والرابط القديمان عن العمل.",
										),
									)
								}
							>
								<RefreshCw />
								<span>{t("New QR", "رمز جديد")}</span>
							</button>
							<button
								type="button"
								className="btn-danger"
								disabled={busy}
								onClick={() =>
									set(
										false,
										t(
											"Turn off booking? The QR will stop working.",
											"إيقاف الحجز؟ سيتوقف الرمز عن العمل.",
										),
									)
								}
							>
								<Power />
								<span>{t("Turn off", "إيقاف")}</span>
							</button>
						</div>
					</div>
				)}
			</section>
		</div>
	);
}
