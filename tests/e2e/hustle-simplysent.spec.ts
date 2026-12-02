import { test, expect, type Page } from "@playwright/test";

const hustleUrl = "http://127.0.0.1:3009";
const tabNames = ["Build", "Campaigns", "Ads generator", "Metrics", "Engagement", "Products", "Survey questions", "Voucher codes"];

const board = {
  projectId: "6Crg7PXVV4cfG3P2",
  projectName: "🎁 SimplySent",
  columns: [
    { id: "s1", name: "Backlog", tasks: [{ id: "t1", content: "Gift wrapping upsell", description: "Offer wrapping at checkout", priority: 4, labels: ["growth"], due: "2026-12-10", subtaskCount: 2, url: "https://app.todoist.com/app/task/t1" }, { id: "t2", content: "Second backlog task", description: "", priority: 1, labels: [], due: null, subtaskCount: 0, url: "https://app.todoist.com/app/task/t2" }] },
    { id: "s2", name: "Spec", tasks: [] },
    { id: "s3", name: "Build", tasks: [{ id: "t3", content: "Product page v2", description: "", priority: 3, labels: [], due: null, subtaskCount: 0, url: "https://app.todoist.com/app/task/t3" }] },
    { id: "s4", name: "Review", tasks: [] },
    { id: "s5", name: "Approve", tasks: [] },
    { id: "s6", name: "Merged", tasks: [] },
  ],
};

const products = {
  limit: 500,
  products: [
    { id: "p1", title: "Ceramic Plant Pot", merchant: "Garden Co", price: 18, priceDisplay: "£18.00", rating: 4.6, reviews: 1203, image: "", productUrl: "https://example.com/pot", interest: "gardening" },
    { id: "p2", title: "Wine Glasses (Set of 4)", merchant: "Home Store", price: 32.5, priceDisplay: "£32.50", rating: null, reviews: 0, image: "", productUrl: "", interest: "wine" },
  ],
};

async function signIn(page: Page) {
  await page.context().addCookies([{ name: "nomos_hustle_session", value: "local-development", url: hustleUrl }]);
}

async function mockApi(page: Page, name: "board" | "products", body: unknown, status = 200) {
  await page.route(`**/api/simplysent/${name}/`, (route) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) }));
}

test.describe("Simplysent tabs", () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page);
    await mockApi(page, "board", board);
    await mockApi(page, "products", products);
  });

  test("shows exactly the eight Simplysent tabs in order, opening on Build", async ({ page }) => {
    await page.goto(`${hustleUrl}/simplysent/`);
    const tablist = page.getByRole("tablist", { name: "Simplysent project pages" });
    await expect(tablist.getByRole("tab")).toHaveText(tabNames);
    await expect(page.getByRole("tab", { name: "Build" })).toHaveAttribute("aria-selected", "true");
    for (const removed of ["Factory", "Ads", "Funnel", "Onboarding"]) await expect(page.getByRole("tab", { name: removed, exact: true })).toHaveCount(0);
  });

  test("Build mirrors the Todoist SimplySent board columns and cards", async ({ page }) => {
    await page.goto(`${hustleUrl}/simplysent/`);
    const columns = page.getByTestId("board-column");
    await expect(columns).toHaveCount(6);
    for (const [index, name] of ["Backlog", "Spec", "Build", "Review", "Approve", "Merged"].entries()) await expect(columns.nth(index)).toContainText(name);
    await expect(page.getByRole("heading", { name: "🎁 SimplySent" })).toBeVisible();
    await expect(page.getByTestId("simplysent-build-board").getByTestId("resource-count")).toHaveText("3");
    await expect(page.getByTestId("simplysent-build-board").getByTestId("resource-toolbar")).toHaveText("🎁 SimplySent3Refresh");
    await expect(page.getByText(/Synced from Todoist|open tasks?|Updated /)).toHaveCount(0);
    const backlog = columns.filter({ hasText: "Backlog" });
    await expect(backlog.getByTestId("board-task")).toHaveText([/Gift wrapping upsell/, /Second backlog task/]);
    await expect(backlog.getByText("P1", { exact: true })).toBeVisible();
    await expect(backlog.getByText("2 subtasks")).toBeVisible();
    await expect(backlog.getByText("@growth")).toBeVisible();
    await expect(backlog.getByRole("link", { name: /Gift wrapping upsell/ })).toHaveAttribute("href", "https://app.todoist.com/app/task/t1");
    await expect(columns.filter({ hasText: "Spec" }).getByText("No tasks")).toBeVisible();
    await expect(columns.nth(2)).toContainText("Product page v2");
    await expect(columns.nth(2)).toContainText("P2");
  });

  test("Build shows the cached board when a refresh fails", async ({ page }) => {
    await page.goto(`${hustleUrl}/simplysent/`);
    await expect(page.getByTestId("board-task")).toHaveCount(3);
    await page.unroute("**/api/simplysent/board/");
    await mockApi(page, "board", { error: "Todoist request failed (503)" }, 502);
    await page.reload();
    await expect(page.getByTestId("simplysent-build-board").getByRole("alert")).toContainText("Showing the last saved copy. Todoist request failed (503)");
    await expect(page.getByTestId("board-task")).toHaveCount(3);
  });

  test("Build explains a failure when there is no cached board", async ({ page }) => {
    await page.unroute("**/api/simplysent/board/");
    await mockApi(page, "board", { error: "TODOIST_API_KEY is not configured" }, 502);
    await page.goto(`${hustleUrl}/simplysent/`);
    await expect(page.getByTestId("simplysent-build-board").getByRole("alert")).toHaveText("TODOIST_API_KEY is not configured");
    await expect(page.getByTestId("board-column")).toHaveCount(0);
    await expect(page.locator("body")).not.toContainText("Application error");
  });

  test("placeholder tabs show an empty state", async ({ page }) => {
    await page.goto(`${hustleUrl}/simplysent/`);
    for (const [tab, title] of [["Campaigns", "No campaigns yet"], ["Ads generator", "Ads generator"], ["Survey questions", "No survey questions yet"], ["Voucher codes", "No voucher codes yet"]]) {
      await page.getByRole("tab", { name: tab }).click();
      const panel = page.getByRole("tabpanel");
      await expect(panel.locator("[data-nomos-empty-state]")).toBeVisible();
      await expect(panel.getByRole("heading", { name: title })).toBeVisible();
    }
  });

  test("Metrics combines the Ads manager and Funnel sections", async ({ page }) => {
    await page.goto(`${hustleUrl}/simplysent/`);
    await page.getByRole("tab", { name: "Metrics" }).click();
    const panel = page.getByRole("tabpanel");
    await expect(panel.getByRole("heading", { name: "Ads manager", exact: true })).toBeVisible();
    await expect(panel.getByRole("heading", { name: "Funnel", exact: true })).toBeVisible();
    await expect(panel.getByTestId("ads-manager")).toBeVisible();
    for (const metric of ["CTR", "CPC", "Views", "CPR", "Result rate", "Cost per engaged visitor"]) await expect(panel.getByTestId("ads-manager").getByText(metric, { exact: true }).first()).toBeVisible();
    await expect(panel.getByText("Gift guide · UK prospecting")).toBeVisible();
    await expect(panel.getByTestId("simplysent-funnel")).toBeVisible();
    await expect(panel.getByText("Clicked through to retailer")).toBeVisible();
  });

  test("Engagement keeps the engagement dashboard", async ({ page }) => {
    await page.goto(`${hustleUrl}/simplysent/`);
    await page.getByRole("tab", { name: "Engagement" }).click();
    const dashboard = page.getByRole("tabpanel").getByTestId("engagement-dashboard");
    for (const metric of ["Engagement visit rate", "Time to first recommendation", "Recommendation exploration depth", "Recommendation interaction rate"]) await expect(dashboard.getByText(metric, { exact: true })).toBeVisible();
    await expect(dashboard.getByText("Engagement over time")).toBeVisible();
  });

  test("Products lists the google_shopping catalog", async ({ page }) => {
    await page.goto(`${hustleUrl}/simplysent/`);
    await page.getByRole("tab", { name: "Products" }).click();
    const table = page.getByRole("table", { name: "Simplysent products" });
    await expect(table.getByRole("columnheader")).toHaveText(["Product", "Merchant", "Price", "Rating", "Interest"]);
    await expect(page.getByTestId("product-row")).toHaveCount(2);
    await expect(page.getByRole("heading", { name: "Curated products" })).toBeVisible();
    await expect(page.getByTestId("simplysent-products").getByTestId("resource-count")).toHaveText("2");
    await expect(page.getByText(/Firebase|google_shopping|first 500|Updated /)).toHaveCount(0);
    const first = page.getByTestId("product-row").first();
    await expect(first.getByRole("link", { name: "Ceramic Plant Pot" })).toHaveAttribute("href", "https://example.com/pot");
    await expect(first).toContainText("Garden Co");
    await expect(first).toContainText("£18.00");
    await expect(first).toContainText("4.6");
    await expect(first).toContainText("(1,203)");
    await expect(page.getByTestId("product-row").nth(1).getByRole("link")).toHaveCount(0);
  });

  test("Products shows an empty state for an empty catalog", async ({ page }) => {
    await page.unroute("**/api/simplysent/products/");
    await mockApi(page, "products", { limit: 500, products: [] });
    await page.goto(`${hustleUrl}/simplysent/`);
    await page.getByRole("tab", { name: "Products" }).click();
    await expect(page.getByTestId("simplysent-products").locator("[data-nomos-empty-state]")).toHaveText("No curated products");
  });

  test("live data only loads when its tab is opened", async ({ page }) => {
    const requested: string[] = [];
    page.on("request", (request) => { if (request.url().includes("/api/simplysent/")) requested.push(new URL(request.url()).pathname); });
    await page.goto(`${hustleUrl}/simplysent/`);
    await expect(page.getByTestId("board-task")).toHaveCount(3);
    expect(requested).not.toContain("/api/simplysent/products/");
    await page.getByRole("tab", { name: "Products" }).click();
    await expect(page.getByTestId("product-row")).toHaveCount(2);
    expect(requested).toContain("/api/simplysent/products/");
  });

  test("Build and Products stay inside the page at phone, tablet, and desktop widths", async ({ page }) => {
    for (const viewport of [{ width: 390, height: 844 }, { width: 768, height: 1024 }, { width: 1024, height: 1366 }, { width: 1440, height: 900 }]) {
      await page.setViewportSize(viewport);
      await page.goto(`${hustleUrl}/simplysent/`);
      await expect(page.getByTestId("board-column")).toHaveCount(6);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
      await page.getByRole("tab", { name: "Products" }).click();
      await expect(page.getByTestId("product-row")).toHaveCount(2);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
    }
  });

  test("toolbar actions share one height with phone, iPad, and desktop layouts", async ({ page }) => {
    const measure = () => page.evaluate(() => {
      const toolbar = document.querySelector("[data-nomos-tabs-toolbar]")!.getBoundingClientRect();
      const tabs = document.querySelector("[data-nomos-tabs-toolbar] [role=tablist]")!.getBoundingClientRect();
      const buttons = [...document.querySelectorAll("[data-nomos-toolbar-actions] button")].map((button) => button.getBoundingClientRect());
      return { toolbar: { left: toolbar.left, right: toolbar.right, width: toolbar.width }, tabs: { top: tabs.top, bottom: tabs.bottom }, buttons: buttons.map((box) => ({ x: box.x, y: box.y, width: box.width, height: box.height })) };
    });
    for (const viewport of [{ width: 390, height: 844 }, { width: 768, height: 1024 }, { width: 1024, height: 1366 }, { width: 1440, height: 900 }]) {
      await page.setViewportSize(viewport);
      await page.goto(`${hustleUrl}/simplysent/`);
      await expect(page.getByRole("button", { name: "Project details" })).toBeVisible();
      const { toolbar, tabs, buttons } = await measure();
      expect(buttons).toHaveLength(3);
      for (const button of buttons) expect(Math.abs(button.height - buttons[0].height)).toBeLessThanOrEqual(0.5);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
      const [details, date, segment] = buttons;
      if (viewport.width === 390) {
        expect(Math.abs(details.width - toolbar.width)).toBeLessThanOrEqual(1);
        expect(Math.abs(date.y - segment.y)).toBeLessThanOrEqual(0.5);
        expect(date.y).toBeGreaterThan(details.y);
        expect(Math.abs(date.width - segment.width)).toBeLessThanOrEqual(1);
        expect(segment.y + segment.height).toBeLessThanOrEqual(tabs.top);
      } else if (viewport.width < 1440) {
        for (const button of buttons) expect(Math.abs(button.y - details.y)).toBeLessThanOrEqual(0.5);
        expect(Math.abs(segment.x + segment.width - toolbar.right)).toBeLessThanOrEqual(1);
        expect(details.y + details.height).toBeLessThanOrEqual(tabs.top);
      } else {
        for (const button of buttons) {
          expect(button.y).toBeGreaterThanOrEqual(tabs.top);
          expect(button.y + button.height).toBeLessThanOrEqual(tabs.bottom);
        }
        expect(Math.abs(segment.x + segment.width - toolbar.right)).toBeLessThanOrEqual(1);
      }
    }
  });

  test("Build shows the cached board during a slow refresh, then replaces it with fresh data", async ({ page }) => {
    await page.goto(`${hustleUrl}/simplysent/`);
    await expect(page.getByTestId("board-task")).toHaveCount(3);
    await page.unroute("**/api/simplysent/board/");
    let release!: () => void;
    const released = new Promise<void>((resolve) => { release = resolve; });
    const fresh = { ...board, columns: [{ id: "s1", name: "Backlog", tasks: [{ ...board.columns[0].tasks[0], id: "t9", content: "Fresh task from Todoist", url: "https://app.todoist.com/app/task/t9" }] }] };
    await page.route("**/api/simplysent/board/", async (route) => { await released; await route.fulfill({ contentType: "application/json", body: JSON.stringify(fresh) }); });
    await page.reload();
    await expect(page.getByText("Gift wrapping upsell")).toBeVisible();
    const refresh = page.getByRole("button", { name: "Refresh 🎁 SimplySent" });
    await expect(refresh).toHaveAttribute("aria-busy", "true");
    await expect(refresh).toBeDisabled();
    await expect(refresh.locator("svg")).toHaveClass(/animate-spin/);
    release();
    await expect(page.getByText("Fresh task from Todoist")).toBeVisible();
    await expect(page.getByText("Gift wrapping upsell")).toHaveCount(0);
    await expect(page.getByTestId("board-column")).toHaveCount(1);
    await expect(refresh).toHaveAttribute("aria-busy", "false");
    await expect(refresh).toBeEnabled();
    await expect(refresh.locator("svg")).not.toHaveClass(/animate-spin/);
  });

  test("Products keeps the cached catalog when a refresh fails", async ({ page }) => {
    await page.goto(`${hustleUrl}/simplysent/`);
    await page.getByRole("tab", { name: "Products" }).click();
    await expect(page.getByTestId("product-row")).toHaveCount(2);
    await page.unroute("**/api/simplysent/products/");
    await mockApi(page, "products", { error: "Firestore permission denied" }, 502);
    await page.reload();
    await page.getByRole("tab", { name: "Products" }).click();
    await expect(page.getByTestId("simplysent-products").getByRole("alert")).toHaveText("Showing the last saved copy. Firestore permission denied");
    await expect(page.getByTestId("product-row")).toHaveCount(2);
  });

  test("Products explains a failure when there is no cached catalog", async ({ page }) => {
    await page.unroute("**/api/simplysent/products/");
    await mockApi(page, "products", { error: "Firestore permission denied" }, 502);
    await page.goto(`${hustleUrl}/simplysent/`);
    await page.getByRole("tab", { name: "Products" }).click();
    await expect(page.getByTestId("simplysent-products").getByRole("alert")).toHaveText("Firestore permission denied");
    await expect(page.getByTestId("product-row")).toHaveCount(0);
    await expect(page.locator("body")).not.toContainText("Application error");
  });

  test("Products shows the cached catalog during a slow refresh, then the fresh catalog", async ({ page }) => {
    await page.goto(`${hustleUrl}/simplysent/`);
    await page.getByRole("tab", { name: "Products" }).click();
    await expect(page.getByTestId("product-row")).toHaveCount(2);
    await page.unroute("**/api/simplysent/products/");
    let release!: () => void;
    const released = new Promise<void>((resolve) => { release = resolve; });
    await page.route("**/api/simplysent/products/", async (route) => { await released; await route.fulfill({ contentType: "application/json", body: JSON.stringify({ limit: 500, products: [{ ...products.products[0], id: "p9", title: "Fresh Candle" }] }) }); });
    await page.reload();
    await page.getByRole("tab", { name: "Products" }).click();
    await expect(page.getByText("Ceramic Plant Pot")).toBeVisible();
    const refresh = page.getByRole("button", { name: "Refresh Curated products" });
    await expect(refresh).toHaveAttribute("aria-busy", "true");
    await expect(refresh).toBeDisabled();
    await expect(refresh.locator("svg")).toHaveClass(/animate-spin/);
    release();
    await expect(page.getByText("Fresh Candle")).toBeVisible();
    await expect(refresh).toBeEnabled();
    await expect(refresh.locator("svg")).not.toHaveClass(/animate-spin/);
    await expect(page.getByTestId("product-row")).toHaveCount(1);
  });

  test("Products never shows a catalog cached before the curated-only change", async ({ page }) => {
    await page.addInitScript(() => {
      if (sessionStorage.getItem("seeded")) return;
      sessionStorage.setItem("seeded", "1");
      localStorage.setItem("nomos.cache.v1.hustle.simplysent.products", JSON.stringify({ savedAt: "2026-12-01T00:00:00.000Z", value: { limit: 500, products: [{ id: "old", title: "Uncurated Old Product", merchant: "", price: null, priceDisplay: "", rating: null, reviews: 0, image: "", productUrl: "", interest: "" }] } }));
    });
    await page.unroute("**/api/simplysent/products/");
    let release!: () => void;
    const released = new Promise<void>((resolve) => { release = resolve; });
    await page.route("**/api/simplysent/products/", async (route) => { await released; await route.fulfill({ contentType: "application/json", body: JSON.stringify(products) }); });
    await page.goto(`${hustleUrl}/simplysent/`);
    await page.getByRole("tab", { name: "Products" }).click();
    await expect(page.getByRole("status", { name: "Loading products" })).toBeVisible();
    await expect(page.getByText("Uncurated Old Product")).toHaveCount(0);
    release();
    await expect(page.getByTestId("product-row")).toHaveCount(2);
    await expect(page.getByText("Uncurated Old Product")).toHaveCount(0);
  });
});
