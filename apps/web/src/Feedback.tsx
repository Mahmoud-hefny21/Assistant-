import { useEffect, useState } from "react";
import {
	CheckCircle2,
	CircleAlert,
	Pencil,
	Trash2,
	X,
	LoaderCircle,
} from "lucide-react";
import type { T } from "./client";
import "./feedback.css";

const icons = { success: CheckCircle2, error: CircleAlert, removed: Trash2 };
type Notice = {
	text: string;
	kind: keyof typeof icons;
	undo?: () => Promise<void>;
};
const events = new EventTarget();
export function Skeleton({ t }: { t: T }) {
	return (
		<div
			className="skeleton"
			role="status"
			aria-label={t("Loading", "جارٍ التحميل")}
		>
			<i />
			<i />
			<i />
		</div>
	);
}
export function notify(
	text: string,
	kind: Notice["kind"] = "success",
	undo?: Notice["undo"],
) {
	events.dispatchEvent(
		new CustomEvent<Notice>("notice", { detail: { text, kind, undo } }),
	);
}

export function Feedback({ t }: { t: T }) {
	const [notice, show] = useState<Notice>();
	useEffect(() => {
		const receive = (event: Event) =>
			show((event as CustomEvent<Notice>).detail);
		events.addEventListener("notice", receive);
		return () => events.removeEventListener("notice", receive);
	}, []);
	useEffect(() => {
		if (!notice) return;
		const timer = window.setTimeout(
			() => show(undefined),
			notice.undo ? 8500 : notice.kind === "error" ? 6000 : 3400,
		);
		return () => window.clearTimeout(timer);
	}, [notice]);
	if (!notice) return null;
	const Icon = icons[notice.kind];
	return (
		<div className={"feedback-toast " + notice.kind}>
			<Icon aria-hidden="true" />
			<span role={notice.kind === "error" ? "alert" : "status"}>
				{notice.text}
			</span>
			{notice.undo && (
				<button
					className="undo"
					type="button"
					onClick={() => {
						show(undefined);
						void notice.undo?.();
					}}
				>
					{t("Undo", "تراجع")}
				</button>
			)}
			<button
				type="button"
				aria-label={t("Dismiss notification", "إغلاق الإشعار")}
				onClick={() => show(undefined)}
			>
				<X aria-hidden="true" />
			</button>
		</div>
	);
}

export function EditStatus({
	t,
	dirty,
	busy = false,
}: {
	t: T;
	dirty: boolean;
	busy?: boolean;
}) {
	useEffect(() => {
		if (!dirty) return;
		const warn = (event: BeforeUnloadEvent) => event.preventDefault();
		window.addEventListener("beforeunload", warn);
		return () => {
			window.removeEventListener("beforeunload", warn);
		};
	}, [dirty]);
	if (!busy && !dirty) return null;
	const Icon = busy ? LoaderCircle : Pencil;
	return (
		<span className="edit-status" data-dirty={dirty} role="status">
			<Icon aria-hidden="true" />
			{busy
				? t("Saving…", "جارٍ الحفظ…")
				: t("Unsaved changes", "تعديلات غير محفوظة")}
		</span>
	);
}
