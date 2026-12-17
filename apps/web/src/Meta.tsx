import { MessageCircle } from "lucide-react";
import { notify } from "./Feedback";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { type T, request } from "./client";
export function useMeta() {
	return useQuery({
		queryKey: ["meta"],
		queryFn: () =>
			request<{
				account: { id: string; status: string } | null;
				enabled: boolean;
				send: boolean;
			}>("meta"),
	});
}
export function Meta({ t }: { t: T }) {
	const q = useMeta();
	const [msg, set] = useState("");
	const connected = q.data?.account?.status === "authorized";
	return (
		<div className="connection-card">
			<div className="connection-head">
				<span className="record-icon icon-emerald" aria-hidden="true">
					<MessageCircle />
				</span>
				<div className="connection-title">
					<strong>WhatsApp</strong>
					<small>
						{q.error
							? t("Unavailable", "غير متاح")
							: connected
								? t("Authorized", "مصرح")
								: t("Not connected", "غير متصل")}
					</small>
				</div>
			</div>
			{q.data?.enabled && (
				<button
					type="button"
					className={connected ? "btn-danger" : "btn-secondary"}
					onClick={async () => {
						if (
							!confirm(
								connected
									? t(
											"Stop local access? Revoke the token separately at Meta.",
											"إيقاف الوصول المحلي؟ ألغ الرمز أيضًا لدى ميتا.",
										)
									: t(
											"Authorize access to your configured business number?",
											"السماح بالوصول إلى رقم العمل المحدد؟",
										),
							)
						)
							return;
						try {
							await request("meta", { consent: true, disconnect: connected });
							notify(
								connected
									? t("Disconnected", "تم قطع الاتصال")
									: t("Connected", "تم الربط"),
							);
							set("");
							await q.refetch();
						} catch {
							notify(
								t("Connection update failed", "تعذر تحديث الاتصال"),
								"error",
							);
							set(
								t(
									"Check account and phone verification",
									"تحقق من الحساب ورقم الهاتف",
								),
							);
						}
					}}
				>
					{connected
						? t("Disconnect", "قطع الاتصال")
						: t("Test & authorize", "اختبار وتفويض")}
				</button>
			)}
			<p role="status">{msg}</p>
		</div>
	);
}
