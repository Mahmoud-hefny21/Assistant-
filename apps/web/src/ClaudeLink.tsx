import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Sparkles } from "lucide-react";
import { request, type T } from "./client";

// The admin's Claude (Duet) connector link. Only its hash is stored, so the link is shown once, right after it is made.
export function ClaudeLink({ t }: { t: T }) {
	const link = useQuery({
		queryKey: ["claude-link"],
		queryFn: () => request<{ on: boolean }>("claude-link"),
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
		<section className="page-card booking-link">
			<h2>
				<Sparkles />
				{t("Claude connector", "ربط Claude")}
			</h2>
			<p>
				{t(
					"Let Claude (with your own Claude account) read your emails and calendar and add suggestions here. In Claude: Settings → Connectors → Add custom connector, then paste this link. Claude only sees Shared records, never private or confidential ones, and everything it adds waits in Review for your approval.",
					"خلّي Claude (بحسابك العادي) يقرأ إيميلاتك وتقويمك ويضيف اقتراحات هنا. في Claude: الإعدادات ← Connectors ← Add custom connector، والصق هذا الرابط. لا يرى Claude إلا السجلات المشتركة، ولا يرى الخاص أو السري أبدًا، وكل ما يضيفه ينتظر موافقتك في المراجعة.",
				)}
			</p>
			{url ? (
				<>
					<p>
						<strong>
							{t(
								"Copy it now: for safety this link is shown only once. Treat it like a password.",
								"انسخه الآن: لأمانك يظهر هذا الرابط مرة واحدة فقط. تعامل معه ككلمة مرور.",
							)}
						</strong>
					</p>
					<input
						readOnly
						value={url}
						aria-label={t("Claude connector link", "رابط ربط Claude")}
						onFocus={(e) => e.currentTarget.select()}
					/>
					<div className="row">
						<button
							type="button"
							className="primary"
							onClick={async () => {
								await navigator.clipboard.writeText(url);
								copy(true);
							}}
						>
							{copied ? t("Copied", "تم النسخ") : t("Copy link", "نسخ الرابط")}
						</button>
					</div>
				</>
			) : null}
			{link.isPending ? null : !link.data?.on ? (
				<button
					type="button"
					className="primary"
					disabled={busy}
					onClick={() => set(true)}
				>
					{t("Create Claude link", "إنشاء رابط Claude")}
				</button>
			) : (
				<div className="row">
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
						{t("New link", "رابط جديد")}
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
						{t("Disconnect", "فصل")}
					</button>
				</div>
			)}
		</section>
	);
}
