import { expect, test } from "@playwright/test";

const views = [
  { path: "/", region: "For You" },
  { path: "/events", region: "Latest Events" },
  { path: "/artists", region: "Artist Showcase" },
  { path: "/venues", region: "Venue Signals" },
  { path: "/saved", region: "Saved" },
];

for (const { path, region } of views) {
  test(`${path} renders the ${region} view`, async ({ page }) => {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1, name: "Sound City" })).toBeVisible();
    await expect(page.getByRole("main").getByRole("region", { name: region })).toBeVisible();
  });
}

test("primary navigation moves between views", async ({ page }) => {
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Primary navigation" });

  await nav.getByRole("link", { name: /Venues/ }).click();
  await expect(page).toHaveURL(/\/venues$/);
  await expect(page.getByRole("heading", { level: 3, name: "smartbar" })).toBeVisible();

  await nav.getByRole("link", { name: /Events/ }).click();
  await expect(page).toHaveURL(/\/events$/);
  await expect(page.getByRole("region", { name: "Latest Events" })).toBeVisible();
});

const catalogResponses = [
  { resource: "events", shape: { city: expect.objectContaining({ slug: "chicago" }), events: expect.any(Array) } },
  { resource: "venues", shape: { venues: expect.arrayContaining([expect.objectContaining({ name: "smartbar" })]) } },
  { resource: "artists", shape: { artists: expect.arrayContaining([expect.objectContaining({ name: "Posthuman" })]) } },
  { resource: "showcase", shape: { artist: expect.objectContaining({ name: "Posthuman" }) } },
];

for (const { resource, shape } of catalogResponses) {
  test(`GET /api/catalog/${resource} answers for Chicago`, async ({ request }) => {
    const response = await request.get(`/api/catalog/${resource}?city=chicago`);
    expect(response.status()).toBe(200);
    expect(await response.json()).toMatchObject(shape);
  });
}
