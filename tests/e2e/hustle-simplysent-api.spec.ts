import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { buildBoard, handleHustleApiRequest, getSimplysentBoard, getSimplysentProducts, toCatalogProduct, SIMPLYSENT_CATALOG_COLLECTION, SIMPLYSENT_PRODUCT_LIMIT, SIMPLYSENT_TODOIST_PROJECT_ID } from "../../apps/hustle/lib/simplysent-api";

// Server-side logic shared by the Hustle dev routes and the hustleApi Firebase Function.

test.describe("Simplysent Todoist board", () => {
  test("orders columns and cards like the Todoist board and counts subtasks", () => {
    const result = buildBoard(
      { id: "p", name: "🎁 SimplySent" },
      [{ id: "b", name: "Build", section_order: 3 }, { id: "a", name: "Backlog", section_order: 1 }, { id: "x", name: "Old", section_order: 2, is_archived: true }],
      [
        { id: "2", content: "Second", section_id: "a", child_order: 2 },
        { id: "1", content: "First", section_id: "a", child_order: 1, priority: 4, labels: ["growth"], due: { date: "2026-12-10" } },
        { id: "1a", content: "Subtask", section_id: "a", parent_id: "1", child_order: 1 },
        { id: "3", content: "Done", section_id: "b", checked: true },
        { id: "4", content: "Loose", section_id: null, child_order: 1 },
      ],
    );
    expect(result.projectName).toBe("🎁 SimplySent");
    expect(result.columns.map((column) => column.name)).toEqual(["No section", "Backlog", "Build"]);
    expect(result.columns[1].tasks.map((task) => task.content)).toEqual(["First", "Second"]);
    expect(result.columns[1].tasks[0]).toMatchObject({ priority: 4, labels: ["growth"], due: "2026-12-10", subtaskCount: 1, url: "https://app.todoist.com/app/task/1" });
    expect(result.columns[2].tasks).toEqual([]);
  });

  test("reads every page from the Todoist API with a bearer token", async () => {
    const calls: { url: string; auth?: string }[] = [];
    const pages: Record<string, unknown> = {
      [`/projects/${SIMPLYSENT_TODOIST_PROJECT_ID}`]: { id: SIMPLYSENT_TODOIST_PROJECT_ID, name: "🎁 SimplySent" },
      [`/sections?project_id=${SIMPLYSENT_TODOIST_PROJECT_ID}&limit=200`]: { results: [{ id: "a", name: "Backlog", section_order: 1 }], next_cursor: null },
      [`/tasks?project_id=${SIMPLYSENT_TODOIST_PROJECT_ID}&limit=200`]: { results: [{ id: "1", content: "One", section_id: "a", child_order: 1 }], next_cursor: "next" },
      [`/tasks?project_id=${SIMPLYSENT_TODOIST_PROJECT_ID}&limit=200&cursor=next`]: { results: [{ id: "2", content: "Two", section_id: "a", child_order: 2 }], next_cursor: null },
    };
    const fetcher = async (url: string, init?: { headers?: Record<string, string> }) => {
      calls.push({ url, auth: init?.headers?.authorization });
      const body = pages[url.replace("https://api.todoist.com/api/v1", "")];
      return { ok: !!body, status: body ? 200 : 404, statusText: "", json: async () => body, text: async () => "" };
    };
    const result = await getSimplysentBoard("secret-token", fetcher);
    expect(result.columns[0].tasks.map((task) => task.content)).toEqual(["One", "Two"]);
    expect(calls).toHaveLength(4);
    expect(calls.every((call) => call.auth === "Bearer secret-token")).toBe(true);
  });

  test("refuses to call Todoist without a token and surfaces API failures", async () => {
    await expect(getSimplysentBoard(undefined)).rejects.toThrow("TODOIST_API_KEY is not configured");
    const failing = async () => ({ ok: false, status: 401, statusText: "Unauthorized", json: async () => ({}), text: async () => "Invalid token" });
    await expect(getSimplysentBoard("bad", failing)).rejects.toThrow("Todoist request failed (401): Invalid token");
  });
});

test.describe("Simplysent product catalog", () => {
  test("shapes catalog documents and drops unsafe links", () => {
    expect(toCatalogProduct("p1", { title: " Pot ", merchant: "Garden Co", price: 18, price_display: "£18.00", rating: 4.6, reviews: 12, image: "https://img/1.jpg", product_url: "https://shop/pot", interest: "gardening" })).toEqual({ id: "p1", title: "Pot", merchant: "Garden Co", price: 18, priceDisplay: "£18.00", rating: 4.6, reviews: 12, image: "https://img/1.jpg", productUrl: "https://shop/pot", interest: "gardening" });
    expect(toCatalogProduct("p2", { price: 5, image: "javascript:alert(1)", product_url: "http://insecure" })).toMatchObject({ title: "Untitled product", priceDisplay: "£5.00", image: "", productUrl: "", rating: null, reviews: 0 });
  });

  test("reads only curated products from google_shopping, capped, sorted by title", async () => {
    let read: { path: string; filter: [string, string, unknown]; limit: number } | null = null;
    const docs = [{ id: "b", data: () => ({ title: "Zebra mug", curated: true }) }, { id: "a", data: () => ({ title: "Apron", curated: true }) }];
    const db = { collection: (path: string) => ({ where: (field: string, op: "==", value: unknown) => ({ limit: (limit: number) => ({ get: async () => { read = { path, filter: [field, op, value], limit }; return { docs }; } }) }) }) };
    const result = await getSimplysentProducts(db);
    expect(read).toEqual({ path: SIMPLYSENT_CATALOG_COLLECTION, filter: ["curated", "==", true], limit: SIMPLYSENT_PRODUCT_LIMIT });
    expect(SIMPLYSENT_CATALOG_COLLECTION).toBe("google_shopping");
    expect(SIMPLYSENT_PRODUCT_LIMIT).toBeGreaterThanOrEqual(1000);
    expect(result.products.map((product) => product.title)).toEqual(["Apron", "Zebra mug"]);
  });
});

test.describe("hustleApi Function routing", () => {
  const board = { projectId: "p", projectName: "Board", columns: [] };
  const products = { products: [], limit: 500 };
  const deps = (approved = true) => ({ isApproved: async () => approved, loadBoard: async () => board, loadProducts: async () => products });

  test("rejects requests without an approved session before doing anything else", async () => {
    let loaded = false;
    const result = await handleHustleApiRequest("GET", "/api/simplysent/board", { isApproved: async () => false, loadBoard: async () => { loaded = true; return board; }, loadProducts: async () => { loaded = true; return products; } });
    expect(result).toEqual({ status: 401, body: { error: "Authentication required" } });
    expect(loaded).toBe(false);
  });

  test("routes the board and products with or without a trailing slash", async () => {
    for (const path of ["/api/simplysent/board", "/api/simplysent/board/"]) expect(await handleHustleApiRequest("GET", path, deps())).toEqual({ status: 200, body: board });
    for (const path of ["/api/simplysent/products", "/api/simplysent/products/"]) expect(await handleHustleApiRequest("GET", path, deps())).toEqual({ status: 200, body: products });
  });

  test("is read-only, 404s unknown paths, and reports upstream failures as 502", async () => {
    expect((await handleHustleApiRequest("POST", "/api/simplysent/board", deps())).status).toBe(405);
    expect((await handleHustleApiRequest("GET", "/api/simplysent/other", deps())).status).toBe(404);
    expect(await handleHustleApiRequest("GET", "/api/simplysent/board", { ...deps(), loadBoard: async () => { throw new Error("Todoist down"); } })).toEqual({ status: 502, body: { error: "Todoist down" } });
  });

  test("the Function and Hosting are wired to the shared handler", () => {
    const source = readFileSync("apps/hustle/functions/src/index.ts", "utf8");
    expect(source).toContain("handleHustleApiRequest(req.method, req.path");
    expect(source).toContain("isApproved: () => isApprovedRequest(req)");
    const config = JSON.parse(readFileSync("firebase.json", "utf8")) as { functions: { source: string; codebase: string }[]; hosting: { target: string; rewrites?: { source: string; function?: { functionId: string; region: string } }[] }[] };
    expect(config.functions).toContainEqual(expect.objectContaining({ source: "apps/hustle/functions", codebase: "hustle" }));
    const hustle = config.hosting.find((site) => site.target === "hustle");
    expect(hustle?.rewrites?.[0]).toEqual({ source: "/api/simplysent/**", function: { functionId: "hustleApi", region: "europe-west2" } });
  });
});
