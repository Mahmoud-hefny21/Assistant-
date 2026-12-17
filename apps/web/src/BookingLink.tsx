import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { QrCode } from "lucide-react";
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
		<section className="page-card booking-link">
			<h2>
				<QrCode />
				{t("Booking QR", "رمز الحجز QR")}
			</h2>
			<p>
				{t(
					"Share this QR or link. People pick a free 30-minute time (Sunday to Thursday, 9 to 5) and the request waits here for approval. They never see your calendar.",
					"شارك رمز QR أو الرابط. يختار الشخص وقتًا متاحًا لمدة ٣٠ دقيقة (من الأحد إلى الخميس، ٩ إلى ٥) وينتظر الطلب موافقتك هنا. لا يرى تقويمك أبدًا.",
				)}
			</p>
			{link.isPending ? null : !token ? (
				<button
					type="button"
					className="primary"
					disabled={busy}
					onClick={() => set(true)}
				>
					{t("Create booking QR", "إنشاء رمز الحجز")}
				</button>
			) : (
				<>
					{qr && (
						<img
							className="booking-qr"
							src={qr}
							width={240}
							height={240}
							alt={t("Booking QR code", "رمز QR للحجز")}
						/>
					)}
					<input
						readOnly
						value={url}
						aria-label={t("Booking link", "رابط الحجز")}
						onFocus={(e) => e.currentTarget.select()}
					/>
					<div className="row">
						<button
							type="button"
							className="btn-secondary"
							onClick={async () => {
								await navigator.clipboard.writeText(url);
								copy(true);
							}}
						>
							{copied ? t("Copied", "تم النسخ") : t("Copy link", "نسخ الرابط")}
						</button>
						<a className="btn-secondary" href={qr} download="booking-qr.png">
							{t("Download QR", "تنزيل الرمز")}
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
							{t("New QR", "رمز جديد")}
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
							{t("Turn off", "إيقاف")}
						</button>
					</div>
				</>
			)}
		</section>
	);
}
