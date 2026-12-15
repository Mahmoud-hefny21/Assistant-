import { notify } from "./Feedback";
import { useState } from "react";
import type { Entry } from "../../../packages/shared/records";
import { request, type T, type Me } from "./client";
export function Grant({
	r,
	t,
	me,
	refresh,
}: {
	r: Entry;
	t: T;
	me: Me;
	refresh: () => void;
}) {
	const [error, set] = useState(false);
	const other = me.people.find((u) => u.id !== me.id);
	if (
		!other ||
		r.author !== me.id ||
		r.scope === "shared" ||
		r.scope === "review"
	)
		return null;
	const label =
		(r.viewerId
			? t("Revoke access for ", "إلغاء صلاحية ")
			: t("Grant read-only access to ", "السماح بالقراءة فقط لـ ")) +
		other.name;
	return (
		<div>
			<button
				type="button"
				onClick={async () => {
					if (!confirm(label + " · " + r.title + "?")) return;
					try {
						await request("grant/" + r.id, {
							version: r.version,
							allow: !r.viewerId,
						});
						set(false);
						notify(
							r.viewerId
								? t("Access revoked", "تم إلغاء الصلاحية")
								: t("Access granted", "تم منح الصلاحية"),
							r.viewerId ? "removed" : "success",
						);
						refresh();
					} catch {
						set(true);
						notify(t("Access change failed", "تعذر تعديل الصلاحية"), "error");
					}
				}}
			>
				{label}
			</button>
			{error && (
				<p role="alert">{t("Access change failed", "تعذر تعديل الصلاحية")}</p>
			)}
		</div>
	);
}
