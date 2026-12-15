import { notify } from "./Feedback";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { type T, request } from "./client";
type SDK = {
	init: (o: object) => Promise<void>;
	Notifications: { requestPermission: () => Promise<void> };
	User: {
		PushSubscription: {
			id?: string;
			optIn: () => Promise<void>;
			optOut: () => Promise<void>;
		};
	};
};
let ready: Promise<SDK> | undefined;
function setup(appId: string) {
	ready ??= new Promise<SDK>((resolve, reject) => {
		const scope = window as unknown as {
			OneSignalDeferred: ((s: SDK) => Promise<void>)[];
		};
		scope.OneSignalDeferred = scope.OneSignalDeferred || [];
		scope.OneSignalDeferred.push(async (sdk) => {
			try {
				await sdk.init({
					appId,
					allowLocalhostAsSecureOrigin:
						location.protocol === "http:" &&
						["localhost", "127.0.0.1"].includes(location.hostname),
					serviceWorkerPath: "push/OneSignalSDKWorker.js",
					serviceWorkerParam: { scope: "/push/" },
					notifyButton: { enable: false },
				});
				resolve(sdk);
			} catch (e) {
				reject(e);
			}
		});
		const script = document.createElement("script");
		script.src = "https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js";
		script.onerror = () => reject(Error("SDK"));
		document.head.append(script);
	});
	return ready;
}
export function Push({ t }: { t: T }) {
	const [status, set] = useState("");
	const q = useQuery({
		queryKey: ["push"],
		queryFn: () => request<{ appId: string | null }>("push"),
	});
	const appId = q.data?.appId;
	if (!appId)
		return (
			<p className="connection-card connection-meta">
				OneSignal ·{" "}
				{q.error
					? t("Unavailable", "غير متاح")
					: t("Not configured", "غير مهيأ")}
			</p>
		);
	async function run(action: string) {
		try {
			const sdk = await setup(String(appId));
			const subscription = sdk.User.PushSubscription;
			if (action === "subscribe") {
				await sdk.Notifications.requestPermission();
				if (Notification.permission !== "granted") {
					set(t("Permission denied", "تم رفض الإذن"));
					notify(t("Permission denied", "تم رفض الإذن"), "error");
					return;
				}
				await subscription.optIn();
			}
			if (!subscription.id) {
				set(
					t(
						"Waiting for subscription. Try again.",
						"بانتظار الاشتراك. حاول مرة أخرى.",
					),
				);
				return;
			}
			await request("push", { action, id: subscription.id });
			if (action === "unsubscribe") await subscription.optOut();
			set(t("Request completed", "تم تنفيذ الطلب"));
			notify(t("Request completed", "تم تنفيذ الطلب"));
		} catch {
			set(t("Could not update push notifications", "تعذر تحديث الإشعارات"));
			notify(
				t("Could not update push notifications", "تعذر تحديث الإشعارات"),
				"error",
			);
		}
	}
	return (
		<div>
			<div className="tabs">
				{[
					["subscribe", t("Enable push", "تفعيل الإشعارات")],
					["unsubscribe", t("Disable push", "إيقاف الإشعارات")],
					["test", t("Send test", "اختبار الإشعارات")],
				].map(([k, l]) => (
					<button type="button" key={k} onClick={() => run(k)}>
						{l}
					</button>
				))}
			</div>
			<p role="status">{status}</p>
		</div>
	);
}
