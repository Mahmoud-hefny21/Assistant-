import "./isolation.ts";
import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { db } from "../apps/api/src/db.ts";
import { hash } from "../apps/api/src/auth.ts";
import { midnight } from "../packages/shared/day.ts";
import { initial, setup } from "../packages/shared/settings.ts";
test.beforeEach(async ({ page }) => {
	page.setDefaultTimeout(9000);
});
test("stale callback returns to a safe login page", async ({ page }) => {
	await page.setViewportSize({ width: 320, height: 740 });
	await page.goto("/api/v1/callback?state=stale&code=fixture");
	await expect(page).toHaveURL(/\/?\?signin=expired$/);
	await expect(page.getByRole("alert")).toContainText("expired");
	await expect(page.locator('a[href="/api/v1/login"]')).toBeVisible();
	await page.locator(".login header button").click();
	await expect(page.getByRole("alert")).toContainText("انتهت");
	expect(
		await page.evaluate(() => document.documentElement.scrollWidth),
	).toBeLessThanOrEqual(320);
});
for (const role of ["admin", "owner"] as const)
	test(role + " workspace", async ({ page, context, baseURL }) => {
		const user = await db.user.upsert({
			where: { role },
			create: { name: role, role, email: role + "@example.test" },
			update: {},
		});
		const key = randomUUID();
		await db.session.create({
			data: {
				userId: user.id,
				hash: hash(key),
				expires: new Date(Date.now() + 180000),
			},
		});
		await context.addCookies([
			{
				name: "__Host-session",
				value: key,
				url: baseURL!.replace("http:", "https:"),
				httpOnly: true,
				secure: true,
				sameSite: "Lax",
			},
		]);
		const errors: string[] = [];
		page.on("pageerror", (e) => errors.push(e.message));
		await page.goto("/");
		await expect(page.getByText("Quick actions")).toBeVisible();
		const preview = page.locator('a[href="#owner-preview"]');
		if (role === "admin") {
			await page.locator('.dashboard a[href="#operations"]').click();
			await expect(page.locator(".operations")).toContainText(
				"Services and sync",
			);
			await page.screenshot({
				path: "test-results/operations-en.png",
				fullPage: true,
			});
			await page.setViewportSize({ width: 320, height: 760 });
			await page.locator(".bar button").click();
			await expect(page.locator(".operations")).toContainText("مركز الإدارة");
			await page.screenshot({
				path: "test-results/operations-ar.png",
				fullPage: true,
			});
			expect(
				await page.evaluate(() => document.documentElement.scrollWidth),
			).toBeLessThanOrEqual(320);
			await page.locator(".bar button").click();
			await page.locator('.operations a[href="#connections"]').click();
			await expect(
				page.getByRole("button", { name: "Connect Gmail", exact: true }),
			).toBeVisible();
			await page.locator(".brand").click();
			await preview.click();
			await expect(page.locator(".dashboard[inert]")).toBeVisible();
			await expect(page.locator(".summary")).toContainText("Requests");
			await expect(page.locator(".dashboard")).not.toContainText("Review");
			await page.setViewportSize({ width: 320, height: 740 });
			await page.locator(".bar button").click();
			await expect(page.locator(".owner-preview")).toContainText(
				"صاحبة الشركة",
			);
			expect(
				await page.evaluate(() => document.documentElement.scrollWidth),
			).toBeLessThanOrEqual(320);
			await page.locator(".bar button").click();
			await page.locator('a[href="#owner-setup"]').click();
			await expect(page.getByLabel("Authorized Google email")).toBeVisible();
			await page.locator(".brand").click();
		} else {
			await expect(preview).toHaveCount(0);
			await expect(page.locator('a[href="#operations"]')).toHaveCount(0);
			const ask = page.getByLabel("Ask your assistant");
			await ask.fill("What is overdue?");
			await ask.press("Enter");
			await expect(page.locator(".chat-a").first()).toContainText(/overdue/i);
			await page.screenshot({
				path: "test-results/chat-en.png",
				fullPage: true,
			});
			await page.keyboard.press("Control+k");
			await expect(page.getByRole("searchbox")).toBeFocused();
			await page.locator(".brand").click();
		}
		await page.locator(".quick a").nth(1).click();
		const toast = page.locator(".feedback-toast");
		const dirty = page.locator(".edit-status");
		const title = page.getByLabel("Title");
		await title.fill("Temporary");
		await expect(dirty).toHaveText("Unsaved changes");
		page.once("dialog", (d) => d.dismiss());
		await page.locator(".brand").click();
		await expect(page).toHaveURL(/#new\/task$/);
		await expect(title).toHaveValue("Temporary");
		await title.fill("");
		await expect(dirty).toHaveCount(0);
		await page.getByRole("button", { name: "Save", exact: true }).click();
		await expect(toast).toContainText("Not saved");
		await toast.getByRole("button").click();
		await title.fill("Keep this draft");
		await page.route(
			"**/api/v1/items",
			(route) => route.fulfill({ status: 409, json: { error: "conflict" } }),
			{ times: 1 },
		);
		await page.getByRole("button", { name: "Save", exact: true }).click();
		await expect(toast).toContainText("Changes not saved");
		await expect(title).toHaveValue("Keep this draft");
		await expect(dirty).toHaveText("Unsaved changes");
		await toast.getByRole("button").click();
		await page.getByLabel("Title").fill("Fixture • Contract review");
		await page.getByRole("button", { name: "Save", exact: true }).click();
		await expect(toast).toContainText("Saved successfully");
		await page.screenshot({
			path: "test-results/" + role + "-saved.png",
			animations: "disabled",
		});
		await toast.getByRole("button").click();
		await expect(
			page.getByText("Fixture • Contract review", { exact: false }).first(),
		).toBeVisible();
		if (role === "admin") {
			await page.locator('a[href^="#view/"]').first().click();
			page.once("dialog", (d) => d.accept());
			await page.getByRole("button", { name: "Move to Trash" }).click();
			await expect(page).toHaveURL(/#trash$/);
			await expect(
				page.getByRole("button", { name: "Restore", exact: true }),
			).toBeVisible();
			await page.screenshot({
				path: "test-results/trash.png",
				animations: "disabled",
			});
			await toast.getByRole("button", { name: "Undo" }).click();
			await expect(toast).toContainText("Restored");
			await expect(page.getByText("Trash is empty")).toBeVisible();
			await toast.getByRole("button").click();
		}
		await page.locator(".brand").click();
		for (const width of [320, 390, 430, 768, 1024, 1280, 1440, 1920]) {
			await page.setViewportSize({ width, height: 860 });
			for (const lang of ["en", "ar"]) {
				if ((await page.locator("html").getAttribute("lang")) !== lang)
					await page.locator(".bar button").click();
				await expect(page.locator(".quick")).toBeVisible();
				expect(
					await page.evaluate(() => document.documentElement.scrollWidth),
				).toBeLessThanOrEqual(width);
				await page.screenshot({
					path: "test-results/" + role + "-" + lang + "-" + width + ".png",
					fullPage: true,
				});
			}
		}
		await page.setViewportSize({ width: 320, height: 750 });
		await page.locator(".bar button").click();
		await page.locator('nav a[href="#event"]').click();
		await page.getByRole("button", { name: "Month", exact: true }).click();
		await expect(page.locator("input[type=date]")).toBeVisible();
		await page.screenshot({
			path: `test-results/calendar-${role}.png`,
			fullPage: true,
		});
		expect(
			await page.evaluate(() => document.documentElement.scrollWidth),
		).toBeLessThanOrEqual(320);
		await page.locator(".bar a").last().click();
		await expect(page.locator("form")).toBeVisible();
		if (role === "admin") {
			await page.getByLabel("Company name").fill("Fixture Office");
			await expect(dirty).toHaveText("Unsaved changes");
			await page
				.locator("input[type=file]")
				.setInputFiles("public/onesignal-icon.png");
			await expect(
				page.getByRole("button", { name: "Remove image" }),
			).toBeVisible();
			await page.getByRole("button", { name: "Save", exact: true }).click();
			await expect(toast).toContainText("Saved successfully");
			await expect(dirty).toHaveCount(0);
			await toast.getByRole("button").click();
			await page.getByRole("button", { name: "Remove image" }).click();
			await expect(dirty).toHaveText("Unsaved changes");
			await page.getByRole("button", { name: "Save", exact: true }).click();
			await expect(toast).toContainText("Image removed successfully");
			await toast.getByRole("button").click();
			await expect(page.getByLabel("Authorized Google email")).toBeVisible();
			await page.getByLabel("Authorized Google email").fill("owner@googl.com");
			await expect(page.getByText(/Personal Gmail accounts/)).toBeVisible();
			await page.getByLabel("Authorized Google email").fill("");
			await page
				.getByRole("button", { name: "Connections", exact: true })
				.click();
			await page.getByText("AI settings & limits").click();
			await expect(
				page.getByText("Test data only.", { exact: false }),
			).toBeVisible();
			await page.locator('nav a[href="#more"]').click();
			await page.locator('.more a[href="#operations"]').click();
			await expect(page.locator(".activity").first()).toContainText("You");
			await page.locator(".activity").first().scrollIntoViewIfNeeded();
			await page.screenshot({ path: "test-results/activity-admin.png" });
			await page.locator('nav a[href="#more"]').click();
			await page.locator('.more a[href="#assistant"]').click();
			await expect(page.getByRole("searchbox")).toBeVisible();
			const provider = page.getByLabel("AI provider");
			await provider.selectOption("claude");
			await expect(
				page.getByRole("button", { name: "Test with synthetic data" }),
			).toBeDisabled();
			await provider.selectOption("grok");
			await expect(page.getByText(/0.0038/)).toBeVisible();
			await provider.selectOption("gemini");
			await page.screenshot({
				path: "test-results/assistant.png",
				fullPage: true,
			});
			await page
				.getByRole("button", { name: "Test Gemini with synthetic data" })
				.click();
			await expect(page.getByText(/Check the pause setting/)).toBeVisible();
			await toast.getByRole("button").click();
			await page.screenshot({
				path: "test-results/gemini-local.png",
				fullPage: true,
			});
			await page.locator('nav a[href="#more"]').click();
			await page.locator('.more a[href="#trash"]').click();
			await expect(page.getByText("Trash is empty")).toBeVisible();
			await page.locator(".bar a").last().click();
		}
		expect(
			await page.evaluate(() => document.documentElement.scrollWidth),
		).toBeLessThanOrEqual(320);
		expect(errors).toEqual([]);
		await page.getByRole("button", { name: "Theme", exact: true }).click();
		await page.reload();
		await expect(page.locator("html")).toHaveClass(/dark/);
		await page.goto("/#search");
		await page.getByLabel("Record type").selectOption("task");
		await page.getByRole("searchbox").fill("review fixture");
		await expect(page.locator('a[href^="#view/"]').first()).toContainText(
			"Contract review",
		);
		await page.goto("/#new/event");
		await page.locator("[name=title]").fill("Time check");
		await page.locator("[name=start]").fill("2038-05-01T10:00");
		await expect(page.locator("[name=end]")).toHaveValue("2038-05-01T11:00");
		await page.locator("[name=end]").fill("2038-05-01T09:00");
		await page.getByRole("button", { name: "Save", exact: true }).click();
		await expect(toast).toContainText("End must be after start");
		expect(errors).toEqual([]);
	});

test("review an internal briefing and show authorized decisions and replies", async ({
	page,
	context,
	baseURL,
}) => {
	const admin = await db.user.upsert({
		where: { role: "admin" },
		create: { name: "Admin", role: "admin", email: "admin@example.test" },
		update: {},
	});
	const owner = await db.user.upsert({
		where: { role: "owner" },
		create: { name: "Owner", role: "owner", email: "owner@example.test" },
		update: {},
	});
	const login = async (userId: string) => {
		const key = randomUUID();
		await db.session.create({
			data: { userId, hash: hash(key), expires: new Date(Date.now() + 180000) },
		});
		await context.addCookies([
			{
				name: "__Host-session",
				value: key,
				url: baseURL!.replace("http:", "https:"),
				httpOnly: true,
				secure: true,
				sameSite: "Lax",
			},
		]);
		await page.goto("/");
		await page.reload();
		await expect(page.locator(".summary")).toBeVisible();
	};
	const evidence = "Review the lease terms before the afternoon meeting.";
	const source = await db.item.create({
		data: {
			kind: "note",
			scope: "shared",
			title: "Lease meeting",
			author: admin.id,
			body: evidence,
			search: "lease meeting",
		},
	});
	const proposal = await db.item.create({
		data: {
			author: admin.id,
			parentId: source.id,
			kind: "proposal",
			scope: "review",
			state: "pending",
			title: "Executive summary",
			body: evidence,
			search: "executive summary",
			meta: {
				type: "briefing",
				title: "Executive summary",
				fields: { body: evidence, start: null, end: null },
				evidence,
				uncertainties: [],
				confidence: "high",
				sourceVersion: 1,
				clarify: false,
				summary: evidence,
				change: "request",
			},
		},
	});
	const msg = await db.item.create({
		data: {
			author: owner.id,
			scope: "private",
			kind: "message",
			title: "Site visit",
			body: "Please confirm.",
			search: "site visit",
			meta: { sender: "Test client" },
		},
	});
	await db.item.createMany({
		data: [
			{
				author: owner.id,
				scope: "private",
				kind: "draft",
				title: "Confirm site visit",
				body: "Draft",
				search: "confirm",
				parentId: msg.id,
			},
			{
				author: owner.id,
				scope: "private",
				kind: "request",
				title: "Approve the visit",
				body: "",
				search: "approve",
				priority: 3,
				assignee: owner.id,
			},
		],
	});
	await login(admin.id);
	await expect(page.locator(".decision-list")).toHaveCount(0);
	await page.locator('aside a[href="#proposal"]').click();
	await page.getByRole("button", { name: "Pending", exact: true }).click();
	await page.locator('a[href="#view/' + proposal.id + '"]').click();
	await expect(page.locator("blockquote")).toHaveText(evidence);
	await page
		.getByRole("textbox", { name: "Details", exact: true })
		.fill("Review the lease terms this afternoon.");
	await page.getByText("Compare original proposal").click();
	await page.screenshot({ path: "test-results/approval.png", fullPage: true });
	page.once("dialog", (d) => d.accept());
	await page.getByRole("button", { name: "Approve", exact: true }).click();
	await expect(page).toHaveURL(/#proposal$/);
	await page.goto("about:blank");
	await login(owner.id);
	await expect(page.locator(".brief")).toContainText(
		"Review the lease terms this afternoon.",
	);
	await expect(page.locator(".decision-list")).toContainText("Test client");
	await expect(page.locator(".decision-list")).toContainText(
		"Approve the visit",
	);
	await page.setViewportSize({ width: 1280, height: 900 });
	await expect(page.locator(".dashboard-actions")).toBeVisible();
	const updates = await page.locator(".dashboard-updates").boundingBox();
	expect((await page.locator(".dashboard-actions").boundingBox())?.y).toBe(
		updates?.y,
	);
	await page.screenshot({
		path: "test-results/owner-decisions.png",
		fullPage: true,
	});
	await page.setViewportSize({ width: 390, height: 844 });
	await page.locator(".bar button").click();
	await expect(page.locator(".decision-list")).toContainText("ردود للمراجعة");
	await page.screenshot({ path: "test-results/owner-decisions-ar.png" });
	await page.locator(".decision-list a").last().click();
	await expect(page.locator('[name="title"]')).toHaveValue(
		"Confirm site visit",
	);
	await page.locator('nav a[href="#assistant"]').click();
	await expect(page.getByRole("searchbox")).toBeVisible();
	// the owner can chat locally but never start AI analysis
	await expect(page.locator(".provider-panel")).toHaveCount(0);
	await expect(page.locator(".chat")).toBeVisible();
	// the owner connects their own accounts from Settings
	await page.goto("/#settings");
	await expect(page.locator(".connections-box")).toBeVisible();
	// coming back from a cancelled Google connection explains it once
	await page.goto("/?google=cancelled#settings");
	await expect(
		page.getByText(/Google connection was cancelled|تم إلغاء الربط مع جوجل/),
	).toBeVisible();
	await expect(page).toHaveURL(/\/#settings$/);
	// typing an admin page or a made-up page sends the owner home
	for (const typed of ["operations", "proposal", "owner-setup", "nothing"]) {
		await page.goto("/#" + typed);
		await expect(page).toHaveURL(/#home$/);
	}
	// a tab running code from before a deploy reloads when it calls a route that no longer exists
	await page.route(
		"**/api/v1/report*",
		(route) =>
			route.fulfill({
				status: 404,
				contentType: "application/json",
				body: '{"error":"route"}',
			}),
		{ times: 1 },
	);
	const reloaded = page.waitForEvent("load");
	await page.evaluate(() => {
		location.hash = "report";
	});
	await reloaded;
	await page.unroute("**/api/v1/report*");
});
test("week view shows seven days with an all-day event beside a meeting", async ({
	page,
	context,
	baseURL,
}) => {
	const user = await db.user.upsert({
		where: { role: "admin" },
		create: { name: "admin", role: "admin", email: "admin@example.test" },
		update: {},
	});
	const row = await db.setup.findUnique({ where: { id: 1 } });
	const zone = (row ? setup.parse(row.data) : initial).timezone;
	// a week far ahead so it collides with nothing else in the fixtures
	const day = "2034-05-02";
	const ids: string[] = [];
	for (const [title, start, end, meta] of [
		[
			"Fixture holiday",
			midnight(day, zone),
			midnight("2034-05-03", zone),
			{ allDay: "1" },
		],
		[
			"Fixture board meeting",
			new Date(Date.parse(midnight(day, zone)) + 10 * 3600000).toISOString(),
			new Date(Date.parse(midnight(day, zone)) + 11 * 3600000).toISOString(),
			{},
		],
	] as const)
		ids.push(
			(
				await db.item.create({
					data: {
						author: user.id,
						kind: "event",
						scope: "shared",
						title,
						body: "",
						search: title.toLowerCase(),
						start,
						end,
						meta,
					},
				})
			).id,
		);
	const key = randomUUID();
	await db.session.create({
		data: {
			userId: user.id,
			hash: hash(key),
			expires: new Date(Date.now() + 180000),
		},
	});
	await context.addCookies([
		{
			name: "__Host-session",
			value: key,
			url: baseURL!.replace("http:", "https:"),
			httpOnly: true,
			secure: true,
			sameSite: "Lax",
		},
	]);
	try {
		await page.setViewportSize({ width: 1280, height: 800 });
		await page.goto("/#event");
		await page.getByRole("button", { name: "Week", exact: true }).click();
		await page.locator("input[type=date]").fill(day);
		await expect(page.locator(".week-grid .agenda-col")).toHaveCount(7);
		await expect(page.locator(".week-grid")).toContainText("Fixture holiday");
		await expect(page.locator(".week-grid")).toContainText("All day");
		await expect(page.locator(".week-grid")).toContainText(
			"Fixture board meeting",
		);
		await page.screenshot({
			path: "test-results/calendar-week.png",
			fullPage: true,
		});
		await page.setViewportSize({ width: 320, height: 750 });
		expect(
			await page.evaluate(() => document.documentElement.scrollWidth),
		).toBeLessThanOrEqual(320);
	} finally {
		await db.item.deleteMany({ where: { id: { in: ids } } });
	}
});
test("a visitor books through the owner's QR link and the admin sees the QR", async ({
	page,
	context,
	baseURL,
}) => {
	const owner = await db.user.upsert({
		where: { role: "owner" },
		create: { name: "owner", role: "owner", email: "owner@example.test" },
		update: {},
	});
	const token = randomUUID().replaceAll("-", "");
	await db.user.update({ where: { id: owner.id }, data: { booking: token } });
	try {
		await page.setViewportSize({ width: 390, height: 844 });
		await page.goto("/#book/" + token);
		await expect(
			page.getByRole("heading", { name: /Book with/ }),
		).toBeVisible();
		await page.getByLabel(/^Time/).selectOption({ index: 1 });
		await page.getByLabel("Full name").fill("Fixture Visitor");
		await page.getByLabel("Country code").selectOption("+971");
		const phone = page.getByLabel("Phone number");
		await phone.pressSequentially("ab12");
		await expect(phone).toHaveValue("12");
		await phone.blur();
		await page.screenshot({
			path: "test-results/booking-invalid.png",
			fullPage: true,
		});
		// a UAE landline is not a mobile
		await phone.fill("04 123 4567");
		await expect(phone).toHaveJSProperty("validity.valid", false);
		await phone.fill("٥٠ 123 4567");
		await expect(phone).toHaveValue("50 123 4567");
		await expect(phone).toHaveJSProperty("validity.valid", true);
		await page.getByLabel("Topic").fill("Partnership");
		await page.getByLabel("Booking details").fill("Discuss Q3 partnership");
		await page.screenshot({
			path: "test-results/booking-visitor.png",
			fullPage: true,
		});
		await page.getByRole("button", { name: /^Request / }).click();
		await expect(
			page.getByRole("heading", { name: "Request sent" }),
		).toBeVisible();
		await page.setViewportSize({ width: 320, height: 750 });
		expect(
			await page.evaluate(() => document.documentElement.scrollWidth),
		).toBeLessThanOrEqual(320);
		const admin = await db.user.findUniqueOrThrow({ where: { role: "admin" } });
		const key = randomUUID();
		await db.session.create({
			data: {
				userId: admin.id,
				hash: hash(key),
				expires: new Date(Date.now() + 180000),
			},
		});
		await context.addCookies([
			{
				name: "__Host-session",
				value: key,
				url: baseURL!.replace("http:", "https:"),
				httpOnly: true,
				secure: true,
				sameSite: "Lax",
			},
		]);
		await page.setViewportSize({ width: 390, height: 844 });
		await page.goto("/#qr");
		await page.reload();
		await expect(page.locator(".booking-qr")).toBeVisible();
		await expect(page.getByLabel("Booking link")).toHaveValue(/#book\//);
		await page.locator(".booking-link").scrollIntoViewIfNeeded();
		await page.screenshot({ path: "test-results/booking-qr.png" });
	} finally {
		await db.user.update({ where: { id: owner.id }, data: { booking: null } });
		const requests = await db.item.findMany({
			where: { kind: "request", title: "Booking · Fixture Visitor" },
			select: { id: true },
		});
		await db.alert.deleteMany({
			where: { itemId: { in: requests.map((r) => r.id) } },
		});
		await db.item.deleteMany({
			where: { id: { in: requests.map((r) => r.id) } },
		});
	}
});
