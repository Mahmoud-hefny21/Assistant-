import { useEffect, useRef, useState } from "react";
import { ChevronRight, Send, Sparkles } from "lucide-react";
import { request, type T } from "./client";
import { midnight } from "../../../packages/shared/day";

type Hit = {
	id: string;
	title: string;
	start: string | null;
	kind: string;
};
type Answer = {
	intent:
		| "today"
		| "tomorrow"
		| "overdue"
		| "waiting"
		| "week"
		| "period"
		| "upcoming"
		| "remind"
		| "search";
	items: Hit[];
	from?: string;
	to?: string;
	title?: string;
	stats?: { completed: number; meetings: number; messages: number };
};
type Turn = { id: string; q: string; a?: Answer; failed?: boolean };

function say(a: Answer, t: T, zone: string) {
	const n = a.items.length;
	const date = (ms: number) =>
		new Date(ms).toLocaleDateString(t("en", "ar"), {
			timeZone: zone,
			weekday: "short",
			month: "short",
			day: "numeric",
		});
	// `to` is the midnight after the last day
	const first = a.from ? date(Date.parse(a.from)) : "";
	const last = a.to ? date(Date.parse(a.to) - 3600000) : "";
	const range =
		first === last
			? t(`On ${first}`, `يوم ${first}`)
			: t(`From ${first} to ${last}`, `من ${first} إلى ${last}`);
	const s = a.stats;
	return {
		today: n
			? t(`Today you have ${n} item(s):`, `النهارده عندك ${n} عنصر:`)
			: t("Nothing is scheduled for today.", "لا شيء مجدول اليوم."),
		tomorrow: n
			? t(`Tomorrow you have ${n} item(s):`, `غدًا لديك ${n} عنصر:`)
			: t("Nothing is scheduled for tomorrow.", "لا شيء مجدول غدًا."),
		overdue: n
			? t(`${n} item(s) are overdue:`, `${n} عنصر متأخر:`)
			: t("Nothing is overdue.", "لا شيء متأخر."),
		waiting: n
			? t(
					"These are waiting for your reply or action:",
					"هذه بانتظار ردك أو إجراءك:",
				)
			: t("Nobody is waiting on you.", "لا أحد ينتظر ردك."),
		week: s
			? t(
					`Last 7 days: ${s.completed} tasks completed, ${s.meetings} meetings, ${s.messages} new messages.`,
					`آخر ٧ أيام: ${s.completed} مهمة مكتملة، ${s.meetings} اجتماعات، ${s.messages} رسائل جديدة.`,
				)
			: "",
		remind: t(
			"I can open a task for you to confirm. Nothing is created until you save it.",
			"يمكنني فتح مهمة لتأكيدها. لن يتم إنشاء شيء قبل أن تحفظها.",
		),
		period: n
			? t(`${range}: ${n} item(s):`, `${range}: ${n} عنصر:`)
			: t(`${range}: nothing is scheduled.`, `${range}: لا شيء مجدول.`),
		upcoming: n
			? t("Coming up:", "القادم:")
			: t("Nothing is coming up.", "لا شيء قادم."),
		search: n
			? t("I found these records:", "وجدت هذه السجلات:")
			: t("No matching records.", "لا توجد سجلات مطابقة."),
	}[a.intent];
}

export default function Chat({
	t,
	zone,
	uid,
}: {
	t: T;
	zone: string;
	uid: string;
}) {
	// Kept for this tab only and tied to the user; sign-out removes it.
	const [turns, setTurns] = useState<Turn[]>(() => {
		try {
			const saved = JSON.parse(sessionStorage.getItem("chat") || "{}");
			return saved.uid === uid ? saved.turns : [];
		} catch {
			return [];
		}
	});
	const [q, setQ] = useState("");
	const [busy, wait] = useState(false);
	const end = useRef<HTMLDivElement>(null);
	async function ask(text: string) {
		const question = text.trim();
		if (!question || busy) return;
		setQ("");
		wait(true);
		const id = crypto.randomUUID();
		setTurns((x) => [...x, { id, q: question }]);
		const day = new Intl.DateTimeFormat("sv-SE", { timeZone: zone }).format(
			new Date(),
		);
		let turn: Turn;
		try {
			turn = {
				id,
				q: question,
				a: await request<Answer>("ask", {
					q: question,
					from: midnight(day, zone),
				}),
			};
		} catch {
			turn = { id, q: question, failed: true };
		}
		setTurns((x) => [...x.slice(0, -1), turn]);
		wait(false);
	}
	// the home screen hands over its question once through sessionStorage
	const pending = useRef(sessionStorage.getItem("ask"));
	// biome-ignore lint/correctness/useExhaustiveDependencies: runs once on mount
	useEffect(() => {
		sessionStorage.removeItem("ask");
		if (pending.current) {
			ask(pending.current);
			pending.current = null;
		}
	}, []);
	useEffect(() => {
		if (turns.length) end.current?.scrollIntoView?.({ block: "nearest" });
		sessionStorage.setItem(
			"chat",
			JSON.stringify({ uid, turns: turns.filter((x) => x.a).slice(-20) }),
		);
	}, [turns, uid]);
	const prompts = [
		t("What do I have today?", "عندي إيه النهارده؟"),
		t("What do I have tomorrow?", "عندي إيه بكرة؟"),
		t("What do I have next week?", "عندي إيه الأسبوع الجاي؟"),
		t("Who is waiting for my reply?", "مين مستني مني رد؟"),
		t("What is overdue?", "إيه الحاجات اللي اتأخرت؟"),
		t("Summarize last week", "لخصلي آخر أسبوع"),
	];
	return (
		<section className="chat brief">
			<h2>
				<Sparkles />
				{t("Ask your assistant", "اسأل مساعدك")}
			</h2>
			<p className="chat-note">
				{t(
					"Answers come only from records you can access. Nothing is sent to an AI provider.",
					"الإجابات من السجلات المتاحة لك فقط. لا يُرسل شيء إلى أي مزوّد ذكاء اصطناعي.",
				)}
			</p>
			<div className="chat-prompts">
				{prompts.map((p) => (
					<button key={p} type="button" disabled={busy} onClick={() => ask(p)}>
						{p}
					</button>
				))}
			</div>
			<div className="chat-log" aria-live="polite">
				{turns.map((turn) => (
					<div key={turn.id}>
						<p className="chat-q">{turn.q}</p>
						{turn.a ? (
							<div className="chat-a">
								<p>{say(turn.a, t, zone)}</p>
								{turn.a.intent === "remind" && (
									<button
										type="button"
										className="primary"
										onClick={() => {
											sessionStorage.setItem("prefill", turn.a?.title || "");
											location.hash = "new/task";
										}}
									>
										{t("Open new task", "فتح مهمة جديدة")}
									</button>
								)}
								{turn.a.items.map((r) => (
									<a className="line" key={r.id} href={"#view/" + r.id}>
										<span>
											{r.title}
											{r.start && (
												<small>
													{new Date(r.start).toLocaleString(t("en", "ar"), {
														timeZone: zone,
														month: "short",
														day: "numeric",
														hour: "numeric",
														minute: "2-digit",
													})}
												</small>
											)}
										</span>
										<ChevronRight />
									</a>
								))}
							</div>
						) : turn.failed ? (
							<p className="chat-a" role="alert">
								{t(
									"Could not answer. Please try again.",
									"تعذرت الإجابة. حاول مرة أخرى.",
								)}
							</p>
						) : (
							<p className="chat-a">…</p>
						)}
					</div>
				))}
				<div ref={end} />
			</div>
			<form
				className="chat-form"
				onSubmit={(e) => {
					e.preventDefault();
					ask(q);
				}}
			>
				<input
					value={q}
					maxLength={300}
					aria-label={t("Ask your assistant", "اسأل مساعدك")}
					placeholder={t("Ask your assistant…", "اسأل مساعدك…")}
					onChange={(e) => setQ(e.target.value)}
				/>
				<button
					type="submit"
					className="primary"
					disabled={busy || !q.trim()}
					aria-label={t("Send", "إرسال")}
				>
					<Send />
				</button>
			</form>
		</section>
	);
}
