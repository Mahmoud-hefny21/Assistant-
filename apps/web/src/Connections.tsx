import { CalendarDays, Mail, Send } from "lucide-react";
import { notify } from "./Feedback";
import { Meta } from "./Meta";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { type T, request } from "./client";
type Account = {
	id: string;
	provider: string;
	address: string;
	synced: string | null;
	automatic: boolean;
	status: string;
};
// read once when the page returns from Google, so a remount can't lose or repeat the message
let google = new URLSearchParams(location.search).get("google");
if (google) history.replaceState(null, "", "/" + location.hash);
export function Connections({ t }: { t: T }) {
	const [msg, set] = useState("");
	useEffect(() => {
		if (!google) return;
		notify(
			google === "cancelled"
				? t("Google connection was cancelled.", "تم إلغاء الربط مع جوجل.")
				: t(
						"Google connection failed. Choose your own Google account and allow access.",
						"فشل الربط مع جوجل. اختار حساب جوجل بتاعك واسمح بالوصول.",
					),
			"error",
		);
		google = null;
	}, [t]);
	const [busy, wait] = useState(false);
	const q = useQuery({
		queryKey: ["google"],
		queryFn: () => request<Account[]>("google"),
	});
	async function act(path: string, provider: string) {
		if (
			path.endsWith("disconnect") &&
			!confirm(t("Revoke Google access?", "إلغاء الوصول لحساب جوجل؟"))
		)
			return;
		wait(true);
		set("");
		try {
			const r = await request<{ url?: string }>("google/" + path, { provider });
			if (r.url) location.assign(r.url);
			else
				notify(
					path.endsWith("disconnect")
						? t("Disconnected", "تم قطع الاتصال")
						: /\/(enable|disable)$/.test(path)
							? t("Saved successfully", "تم الحفظ")
							: t("Sync request completed", "اكتمل طلب المزامنة"),
				);
		} catch {
			notify(t("Google request failed", "تعذر تنفيذ طلب جوجل"), "error");
			set(
				t(
					"Check Google authorization and server configuration.",
					"تحقق من إعدادات الخادم وتفويض جوجل.",
				),
			);
		} finally {
			await q.refetch();
			wait(false);
		}
	}
	const providers = [
		["gmail", "Gmail", Mail, "icon-blue"],
		["calendar", "Google Calendar", CalendarDays, "icon-emerald"],
		["send", t("Gmail sending", "إرسال جيميل"), Send, "icon-indigo"],
	] as const;
	return (
		<div className="connections-box">
			<p className="page-note">
				{t(
					"Only you can see imported content. Gmail is read-only; approved meetings are also added to Google Calendar.",
					"المحتوى المستورد متاح لك وحدك. Gmail للقراءة فقط، والاجتماعات المعتمدة تُضاف أيضًا إلى تقويم Google.",
				)}
			</p>
			<div className="connections-grid">
				{providers.map(([k, label, Icon, tone]) => (
					<div key={k} className="connection-card">
						<div className="connection-head">
							<span className={"record-icon " + tone} aria-hidden="true">
								<Icon />
							</span>
							<div className="connection-title">
								<strong>{label}</strong>
								<small>
									{q.data?.some(
										(a) => a.provider === k && a.status !== "revoked",
									)
										? t("Connected", "متصل")
										: t("Not connected", "غير متصل")}
								</small>
							</div>
						</div>
						<button
							type="button"
							className="btn-secondary"
							disabled={busy}
							onClick={() => act("connect", k)}
						>
							{t("Connect", "ربط")} {label}
						</button>
						{q.data
							?.filter((a) => a.provider === k)
							.map((a) => (
								<div key={a.id} className="connection-account">
									<span className="connection-meta">
										{a.address} · {a.status}{" "}
										{a.synced && new Date(a.synced).toLocaleString()}
									</span>
									{a.status !== "revoked" && (
										<div className="row connection-actions">
											<button
												type="button"
												className="btn-secondary"
												hidden={k === "send"}
												disabled={busy}
												onClick={() => act(a.id + "/sync", k)}
											>
												{t("Sync next batch", "مزامنة الدفعة التالية")}
											</button>
											{k !== "send" && (
												<button
													type="button"
													className="btn-secondary"
													disabled={busy}
													aria-pressed={a.automatic}
													onClick={() =>
														act(
															a.id + (a.automatic ? "/disable" : "/enable"),
															k,
														)
													}
												>
													{a.automatic
														? t(
																"Stop background sync",
																"إيقاف المزامنة في الخلفية",
															)
														: t(
																"Enable background sync",
																"تفعيل المزامنة في الخلفية",
															)}
												</button>
											)}
											<button
												type="button"
												className="btn-danger"
												disabled={busy}
												onClick={() => act(a.id + "/disconnect", k)}
											>
												{t("Disconnect", "قطع الاتصال")}
											</button>
										</div>
									)}
								</div>
							))}
					</div>
				))}
				<Meta t={t} />
			</div>
			<p role="status">{q.error ? t("Unavailable", "غير متاح") : msg}</p>
		</div>
	);
}
