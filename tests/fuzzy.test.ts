import { test, expect } from "vitest";
import { nearName } from "../packages/shared/fuzzy.ts";
test("bounded one-edit matching for normalized names", () => {
	expect(nearName("Mahmoud Hefny", "mahmud")).toBe(true);
	expect(nearName("مَحمود", "محمود")).toBe(true);
	expect(nearName("Alexandria", "alex")).toBe(false);
	expect(nearName("Anna", "ann")).toBe(false);
});
