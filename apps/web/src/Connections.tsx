import { notify } from "./Feedback";
import { Meta } from "./Meta";
import { useState } from "react";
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
export function Connections({ t }: { t: T }) {
	const [msg, set] = useState("");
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
	return (
		<div className="connections-box">
			<p className="page-note">
				{t(
					"Read-only imports. Only you can see imported content.",
					"استيراد للقراءة فقط. المحتوى المستورد متاح لك وحدك.",
				)}
			</p>
			{["gmail", "calendar", "send"].map((k) => (
				<div key={k} className="connection-card">
					<button
						type="button"
						className="btn-secondary"
						disabled={busy}
						onClick={() => act("connect", k)}
					>
						{t("Connect", "ربط")}{" "}
						{k === "gmail"
							? "Gmail"
							: k === "send"
								? t("Gmail sending", "إرسال جيميل")
								: "Google Calendar"}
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
												disabled={busy}
												aria-pressed={a.automatic}
												onClick={() =>
													act(a.id + (a.automatic ? "/disable" : "/enable"), k)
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
			<p role="status">{q.error ? t("Unavailable", "غير متاح") : msg}</p>
			<Meta t={t} />
		</div>
	);
}
