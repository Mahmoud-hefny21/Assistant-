import { Bell, X } from "lucide-react";
import { notify } from "./Feedback";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { type Me, type T, request } from "./client";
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
// Subscribe, unsubscribe or test; returns the status line and shows it as a toast.
async function act(appId: string, action: string, t: T) {
	const fail = (m: string) => (notify(m, "error"), m);
	try {
		const sdk = await setup(appId);
		const subscription = sdk.User.PushSubscription;
		if (action === "subscribe") {
			await sdk.Notifications.requestPermission();
			if (Notification.permission !== "granted")
				return fail(t("Permission denied", "تم رفض الإذن"));
			await subscription.optIn();
		}
		if (!subscription.id)
			return t(
				"Waiting for subscription. Try again.",
				"بانتظار الاشتراك. حاول مرة أخرى.",
			);
		await request("push", { action, id: subscription.id });
		if (action === "unsubscribe") await subscription.optOut();
		notify(t("Request completed", "تم تنفيذ الطلب"));
		return t("Request completed", "تم تنفيذ الطلب");
	} catch {
		return fail(
			t("Could not update push notifications", "تعذر تحديث الإشعارات"),
		);
	}
}
// the app id comes with the signed-in user, which the page has already loaded
const usePush = () => {
	const q = useQuery({ queryKey: ["me"], queryFn: () => request<Me>("me") });
	return { ...q, data: q.data && { appId: q.data.push } };
};
// Shown once per device on opening the site: browsers only ask for permission after a tap, so this is one tap.
export function PushBanner({ t }: { t: T }) {
	const appId = usePush().data?.appId;
	const [hidden, hide] = useState(
		() =>
			!("Notification" in window) ||
			Notification.permission !== "default" ||
			localStorage.pushAsked === "1",
	);
	if (!appId || hidden) return null;
	const close = () => {
		localStorage.pushAsked = "1";
		hide(true);
	};
	return (
		<section
			className="push-banner"
			aria-label={t("Notifications", "الإشعارات")}
		>
			<div className="push-banner-top">
				<span className="push-banner-icon" aria-hidden="true">
					<Bell />
				</span>
				<div className="push-banner-copy">
					<strong>{t("Stay updated", "ابقَ على اطلاع")}</strong>
					<p>
						{t(
							"Turn on notifications to hear about approvals and meetings right away.",
							"فعّل الإشعارات عشان توصلك الموافقات والمواعيد أول بأول.",
						)}
					</p>
				</div>
				<button
					type="button"
					className="push-banner-close"
					aria-label={t("Dismiss", "إغلاق")}
					onClick={close}
				>
					<X />
				</button>
			</div>
			<div className="push-banner-actions">
				<button
					type="button"
					className="push-banner-cta"
					onClick={async () => {
						close();
						await act(appId, "subscribe", t);
					}}
				>
					{t("Turn on notifications", "تفعيل الإشعارات")}
				</button>
				<button type="button" className="push-banner-skip" onClick={close}>
					{t("Not now", "ليس الآن")}
				</button>
			</div>
		</section>
	);
}
export function Push({ t }: { t: T }) {
	const [status, set] = useState("");
	const q = usePush();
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
	const run = async (action: string) =>
		set(await act(String(appId), action, t));
	return (
		<div className="push-box">
			<div className="push-controls">
				<button
					type="button"
					className="primary"
					onClick={() => run("subscribe")}
				>
					<Bell />
					<span>{t("Enable push", "تفعيل الإشعارات")}</span>
				</button>
				<button
					type="button"
					className="btn-secondary"
					onClick={() => run("unsubscribe")}
				>
					<span>{t("Disable push", "إيقاف الإشعارات")}</span>
				</button>
				<button
					type="button"
					className="btn-secondary"
					onClick={() => run("test")}
				>
					<span>{t("Send test", "اختبار الإشعارات")}</span>
				</button>
			</div>
			<p role="status">{status}</p>
		</div>
	);
}
