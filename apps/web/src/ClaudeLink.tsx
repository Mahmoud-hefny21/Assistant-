import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, Copy, Link2, RefreshCw, Sparkles, Unlink } from "lucide-react";
import { request, type T } from "./client";

// The admin's Claude (Duet) connector link. Only its hash is stored, so the link is shown once, right after it is made.
export function ClaudeLink({ t }: { t: T }) {
	const link = useQuery({
		queryKey: ["claude-link"],
		queryFn: () => request<{ on: boolean; seen: string | null }>("claude-link"),
		// keep checking until Claude makes its first call
		refetchInterval: (q) =>
			q.state.data?.on && !q.state.data.seen ? 5000 : false,
	});
	const [url, show] = useState("");
	const [busy, wait] = useState(false);
	const [copied, copy] = useState(false);
	async function set(on: boolean, prompt?: string) {
		if (busy || (prompt && !confirm(prompt))) return;
		wait(true);
		try {
			const { token } = await request<{ token: string | null }>("claude-link", {
				on,
			});
			show(token ? location.origin + "/api/v1/mcp/" + token : "");
			copy(false);
			await link.refetch();
		} finally {
			wait(false);
		}
	}
	return (
		<section className="page-card claude-card">
			<div className="claude-head">
				<span className="record-icon icon-indigo" aria-hidden="true">
					<Sparkles />
				</span>
				<div>
					<h2>{t("Claude connector", "ربط Claude")}</h2>
					<p className="page-note">
						{t(
							"Let Claude read your Shared records and send suggestions to Review. Private and confidential records are never shared.",
							"اسمح لـ Claude بقراءة السجلات المشتركة وإرسال الاقتراحات للمراجعة. لا تُشارك السجلات الخاصة أو السرية أبدًا.",
						)}
					</p>
				</div>
			</div>
			{url ? (
				<div className="claude-token-box">
					<p className="claude-warning">
						<strong>
							{t(
								"Copy it now: for safety this link is shown only once. Treat it like a password.",
								"انسخه الآن: لأمانك يظهر هذا الرابط مرة واحدة فقط. تعامل معه ككلمة مرور.",
							)}
						</strong>
					</p>
					<div className="booking-copy-row">
						<input
							readOnly
							value={url}
							aria-label={t("Claude connector link", "رابط ربط Claude")}
							onFocus={(e) => e.currentTarget.select()}
						/>
						<button
							type="button"
							className="primary"
							onClick={async () => {
								await navigator.clipboard.writeText(url);
								copy(true);
							}}
						>
							{copied ? <Check /> : <Copy />}
							<span>
								{copied
									? t("Copied", "تم النسخ")
									: t("Copy link", "نسخ الرابط")}
							</span>
						</button>
					</div>
				</div>
			) : null}
			{link.data?.on ? (
				<p className="page-note" role="status">
					{link.data.seen ? (
						<strong>
							{t("Connected. Last used: ", "متصل. آخر استخدام: ")}
							{new Date(link.data.seen).toLocaleString(t("en", "ar"))}
						</strong>
					) : (
						t(
							"Not connected yet. Ask Claude to search your records.",
							"لم يتصل بعد. اطلب من Claude البحث في سجلاتك.",
						)
					)}
				</p>
			) : null}
			{link.isPending ? null : !link.data?.on ? (
				<div className="claude-actions">
					<button
						type="button"
						className="primary"
						disabled={busy}
						onClick={() => set(true)}
					>
						<Link2 />
						<span>{t("Create Claude link", "إنشاء رابط Claude")}</span>
					</button>
				</div>
			) : (
				<div className="row claude-actions">
					<button
						type="button"
						className="btn-secondary"
						disabled={busy}
						onClick={() =>
							set(
								true,
								t(
									"Make a new link? The old one stops working and Claude needs the new one.",
									"إنشاء رابط جديد؟ سيتوقف الرابط القديم ويحتاج Claude الرابط الجديد.",
								),
							)
						}
					>
						<RefreshCw />
						<span>{t("New link", "رابط جديد")}</span>
					</button>
					<button
						type="button"
						className="btn-danger"
						disabled={busy}
						onClick={() =>
							set(
								false,
								t(
									"Disconnect Claude? It will stop reading and adding here.",
									"فصل Claude؟ سيتوقف عن القراءة والإضافة هنا.",
								),
							)
						}
					>
						<Unlink />
						<span>{t("Disconnect", "فصل")}</span>
					</button>
				</div>
			)}
		</section>
	);
}
