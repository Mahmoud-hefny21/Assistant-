import type { T } from "./client";
export function stateLabel(s: string, t: T) {
	const labels: Record<string, string> = {
		open: "مفتوح",
		pending: "قيد المراجعة",
		completed: "مكتمل",
		rejected: "مرفوض",
		cancelled: "ملغى",
		in_progress: "قيد التنفيذ",
		blocked: "متوقف",
		snoozed: "مؤجل",
		declined: "مرفوض",
		accepted: "مقبول",
		approved: "معتمد",
		conflict: "تعارض",
		read: "مقروء",
		delivered: "تم التسليم",
		failed: "فشل",
		unknown: "نتيجة غير معروفة",
		running: "جارٍ الإرسال",
	};
	return t(s.replaceAll("_", " "), labels[s] || s);
}
