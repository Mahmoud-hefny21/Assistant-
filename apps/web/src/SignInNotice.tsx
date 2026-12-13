import type { T } from "./client";

export function SignInNotice({ t }: { t: T }) {
	const reason = new URLSearchParams(location.search).get("signin");
	const message =
		reason === "expired"
			? t(
					"This sign-in attempt expired or lost its cookie. Start again in this browser.",
					"انتهت محاولة الدخول أو فُقد ملف تعريف الارتباط. ابدأ من جديد في نفس المتصفح.",
				)
			: reason === "cancelled"
				? t(
						"Google sign-in was cancelled. Try again to continue.",
						"تم إلغاء تسجيل الدخول عبر جوجل. حاول مرة أخرى للمتابعة.",
					)
				: reason === "account"
					? t(
							"This Google account was denied access. Choose the authorized account.",
							"رُفض دخول حساب جوجل ده. اختار الحساب المصرّح له بالدخول.",
						)
					: reason === "verification"
						? t(
								"Google sign-in could not be verified. Retry or contact your administrator.",
								"تعذّر التحقق من تسجيل الدخول عبر جوجل. حاول مجددًا أو تواصل مع المسؤول.",
							)
						: null;
	return message ? (
		<p className="login-status error" role="alert">
			{message}
		</p>
	) : null;
}
