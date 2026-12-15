import "./isolation.ts";
import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { db } from "../apps/api/src/db.ts";
import { hash } from "../apps/api/src/auth.ts";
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
			await page.setViewportSize({ width: 320, height: 760 });
			await page.locator(".bar button").click();
			await expect(page.locator(".operations")).toContainText("مركز الإدارة");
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
		await toast.getByRole("button").click();
		await expect(
			page.getByText("Fixture • Contract review", { exact: false }).first(),
		).toBeVisible();
		if (role === "admin") {
			await page.locator('a[href^="#view/"]').first().click();
			page.once("dialog", (d) => d.accept());
			await page.getByRole("button", { name: "Move to Trash" }).click();
			await expect(page).toHaveURL(/#trash$/);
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
			await page.getByRole("button", { name: "Save & continue" }).click();
			await expect(toast).toContainText("Saved successfully");
			await expect(dirty).toHaveCount(0);
			await toast.getByRole("button").click();
			await page.getByRole("button", { name: "Back", exact: true }).click();
			await page.getByRole("button", { name: "Remove image" }).click();
			await expect(dirty).toHaveText("Unsaved changes");
			await page.getByRole("button", { name: "Save & continue" }).click();
			await expect(toast).toContainText("Image removed successfully");
			await toast.getByRole("button").click();
			await expect(page.getByLabel("Authorized Google email")).toBeVisible();
			await page.getByLabel("Authorized Google email").fill("owner@googl.com");
			await expect(page.getByText(/Personal Gmail accounts/)).toBeVisible();
			await page.getByLabel("Authorized Google email").fill("");
			await page.getByRole("button", { name: "AI", exact: true }).click();
			await expect(
				page.getByText("Test data only.", { exact: false }),
			).toBeVisible();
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
