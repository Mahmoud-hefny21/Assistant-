import { notify } from "./Feedback";
import { useMeta } from "./Meta";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { type T, request } from "./client";
import type { Entry } from "../../../packages/shared/records";
export function SendDraft({ r, t }: { r: Entry; t: T }) {
	const meta = useMeta();
	const source = useQuery({
		queryKey: ["item", r.parentId],
		enabled: !!r.parentId,
		queryFn: () => request<Entry>("item/" + r.parentId),
	});
	const [to, address] = useState("");
	const [status, set] = useState("");
	const [busy, wait] = useState(false);
	const accounts = useQuery({
		queryKey: ["google"],
		queryFn: () =>
			request<
				{ id: string; address: string; provider: string; status: string }[]
			>("google"),
	});
	const history = useQuery({
		queryKey: ["sent", r.id],
		queryFn: () =>
			request<
				{ id: string; state: string; recipient: string; version: number }[]
			>("deliveries/" + r.id),
	});
	const eligible = accounts.data?.filter(
		(a) => a.provider === "send" && a.status === "authorized",
	);
	async function send(account: string, from: string, recipient = to) {
		if (
			!confirm(
				t("Send this saved version now?", "إرسال هذه النسخة المحفوظة الآن؟") +
					"\n" +
					from +
					" → " +
					recipient +
					"\n" +
					r.title +
					"\n" +
					r.body,
			)
		)
			return;
		wait(true);
		try {
			await request("send", {
				id: r.id,
				version: r.version,
				account,
				to: recipient,
				confirm: "send",
			});
			set(t("Accepted by provider", "تم قبول الطلب"));
			notify(t("Accepted by provider", "تم قبول طلب الإرسال"));
		} catch {
			notify(
				t(
					"Delivery unconfirmed. Check before retrying.",
					"الإرسال غير مؤكد. تحقق قبل إعادة المحاولة.",
				),
				"error",
			);
			set(
				t(
					"Could not verify delivery. Check sent mail before retrying.",
					"تعذر التحقق من الإرسال. راجع البريد المرسل.",
				),
			);
		} finally {
			wait(false);
			await history.refetch();
		}
	}
	return (
		<div>
			<h2>{t("Saved draft", "المسودة المحفوظة")}</h2>
			<p className="original">
				{r.title} · {r.body}
			</p>
			{meta.data?.send &&
				meta.data.account?.status === "authorized" &&
				source.data?.meta.channel === "WhatsApp" && (
					<button
						type="button"
						disabled={busy}
						onClick={() =>
							send(meta.data!.account!.id, "WhatsApp", source.data!.meta.sender)
						}
					>
						{t("Send WhatsApp reply", "إرسال رد واتساب")}
					</button>
				)}
			{eligible?.length ? (
				<>
					<label>
						{t("Recipient", "المستلم")}
						<input
							type="email"
							value={to}
							onChange={(e) => address(e.target.value)}
						/>
					</label>
					{eligible.map((a) => (
						<button
							key={a.id}
							className="primary"
							type="button"
							disabled={
								busy ||
								!to ||
								history.data?.some(
									(h) => h.version === r.version || h.state !== "accepted",
								)
							}
							onClick={() => send(a.id, a.address)}
						>
							{t("Send via", "إرسال من")} {a.address}
						</button>
					))}
				</>
			) : (
				<p>
					{t(
						"Authorize Gmail sending in Settings.",
						"اسمح بالإرسال من الإعدادات.",
					)}
				</p>
			)}
			<p role="status">{status}</p>
			{history.data?.map((h) => (
				<p key={h.id}>
					{h.state} · {h.recipient}
				</p>
			))}
		</div>
	);
}
