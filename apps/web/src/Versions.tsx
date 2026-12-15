import { notify } from "./Feedback";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { request, type T } from "./client";
export function Versions({
	id,
	t,
	readOnly,
}: {
	id: string;
	t: T;
	readOnly?: boolean;
}) {
	const [error, set] = useState(false);
	const q = useQuery({
		queryKey: ["versions", id],
		queryFn: () =>
			request<{ id: string; created: string; mime: string; bytes: number }[]>(
				"files/" + id,
			),
	});
	return (
		<div>
			<h2>{t("Versions", "الإصدارات")}</h2>
			{!readOnly && (
				<label>
					{t(
						"Add PDF or UTF-8 text up to 8 MB",
						"إضافة ملف PDF أو نص حتى ٨ ميجابايت",
					)}
					<input
						type="file"
						accept="text/plain,application/pdf"
						onChange={async (e) => {
							const f = e.target.files?.[0];
							if (!f) return;
							try {
								set(false);
								if (f.size > 8388608) throw Error();
								const r = await fetch("/api/v1/files/" + id, {
									method: "POST",
									headers: { "X-Workspace": "1", "Content-Type": f.type },
									body: f,
								});
								if (!r.ok) throw Error();
								notify(t("File uploaded successfully", "تم رفع الملف بنجاح"));
								await q.refetch();
							} catch {
								set(true);
								notify(t("Upload failed", "تعذر رفع الملف"), "error");
							}
						}}
					/>
				</label>
			)}
			{(error || q.error) && (
				<p role="alert">
					{t("File operation failed", "تعذر التعامل مع الملف")}
				</p>
			)}
			{q.data?.map((v) => (
				<a
					key={v.id}
					target="_blank"
					rel="noreferrer"
					href={"/api/v1/files/" + id + "/" + v.id}
				>
					{new Date(v.created).toLocaleString()} · {v.mime} · {v.bytes} B
				</a>
			))}
		</div>
	);
}
