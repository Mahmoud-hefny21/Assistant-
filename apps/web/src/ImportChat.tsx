import { notify } from "./Feedback";
import { useState } from "react";
import { preview, type Imported } from "../../../packages/shared/import.ts";
import { request, type T } from "./client";
export function ImportChat({ t, refresh }: { t: T; refresh: () => void }) {
	const [text, load] = useState("");
	const [mdy, format] = useState(false);
	const [rows, set] = useState<Imported[]>([]);
	const [label, name] = useState("");
	const [status, report] = useState("");
	const [shared, share] = useState(false);
	function check() {
		try {
			set(preview(text, mdy));
			report("");
		} catch {
			set([]);
			report(
				t(
					"Check date format and limit of 200 messages.",
					"راجع صيغة التاريخ وحد ٢٠٠ رسالة.",
				),
			);
		}
	}
	async function save() {
		if (
			!confirm(
				shared
					? t(
							"Share this authorized chat with both users?",
							"مشاركة هذه المحادثة مع المستخدمين؟",
						)
					: t(
							"Import this authorized chat privately?",
							"استيراد هذه المحادثة بشكل خاص؟",
						),
			)
		)
			return;
		try {
			const r = await request<{ count: number }>("import", {
				text,
				mdy,
				label,
				shared,
			});
			report(t("Added", "تمت إضافة") + " " + r.count);
			notify(t("Import complete", "اكتمل الاستيراد"));
			set([]);
			load("");
			refresh();
		} catch {
			report(t("Import failed", "تعذر الاستيراد"));
			notify(t("Import failed", "تعذر الاستيراد"), "error");
		}
	}
	return (
		<details className="import-box">
			<summary>
				{t("Import WhatsApp text export", "استيراد نص محادثة واتساب")}
			</summary>
			<div className="import-body">
				<label>
					{t("Chat name", "اسم المحادثة")}
					<input
						maxLength={90}
						value={label}
						onChange={(e) => name(e.target.value)}
					/>
				</label>
				<label>
					{t(
						"Dubai time · UTF-8 text · 100 KB",
						"توقيت دبي · نص UTF-8 · ١٠٠ كيلوبايت",
					)}
					<input
						type="file"
						accept=".txt"
						onChange={async (e) => {
							const file = e.target.files?.[0];
							set([]);
							load("");
							if (!file || file.size > 100000) {
								report(t("Invalid size", "حجم غير صالح"));
								return;
							}
							load(await file.text());
						}}
					/>
				</label>
				<label>
					<select
						value={mdy ? "mdy" : "dmy"}
						onChange={(e) => {
							format(e.target.value === "mdy");
							set([]);
						}}
					>
						<option value="dmy">DD/MM/YYYY</option>
						<option value="mdy">MM/DD/YYYY</option>
					</select>
				</label>
				<button type="button" className="btn-secondary" onClick={check}>
					{t("Preview", "معاينة")}
				</button>
				{rows.length > 0 && (
					<>
						<div className="preview">
							{rows.map((row) => (
								<p key={row.stamp + row.original}>
									{row.original} · {row.stamp}
								</p>
							))}
						</div>
						<label>
							<input
								type="checkbox"
								checked={shared}
								onChange={(e) => share(e.target.checked)}
							/>
							{t("Shared business", "مشترك للعمل")}
						</label>
						<button
							type="button"
							className="primary"
							disabled={!label.trim()}
							onClick={save}
						>
							{t("Import", "استيراد")} ({rows.length})
						</button>
					</>
				)}
				<p role="status">{status}</p>
			</div>
		</details>
	);
}
