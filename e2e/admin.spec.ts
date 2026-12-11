import { expect, test } from "@playwright/test";

test("admin stays locked until the maintainer secret is entered", async ({ page }) => {
  await page.goto("/admin");
  const unlock = page.getByRole("form", { name: "Unlock admin" });
  await expect(unlock).toBeVisible();

  await unlock.getByRole("textbox", { name: "Admin secret" }).fill("wrong-secret");
  await unlock.getByRole("button", { name: "Unlock admin" }).click();
  await expect(unlock).toBeVisible();

  await unlock.getByRole("textbox", { name: "Admin secret" }).fill("e2e-admin-secret");
  await unlock.getByRole("button", { name: "Unlock admin" }).click();
  await expect(unlock).toBeHidden();
  await expect(page.getByRole("region", { name: "Admin locked" })).toBeHidden();
});
