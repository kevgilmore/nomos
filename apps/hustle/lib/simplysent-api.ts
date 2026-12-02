/**
 * Server-side Simplysent integrations shared by the Next dev routes and the
 * hustle Firebase Function (copied into apps/hustle/functions/src at build).
 * Keep this file free of imports so both runtimes can compile it unchanged.
 */

export const SIMPLYSENT_TODOIST_PROJECT_ID = "6Crg7PXVV4cfG3P2";
export const SIMPLYSENT_FIREBASE_PROJECT_ID = "simplysentai";
export const SIMPLYSENT_CATALOG_DATABASE_ID = "product-catalog";
export const SIMPLYSENT_CATALOG_COLLECTION = "google_shopping";
// Curated gift-guide products (set by simplysent scripts/ingest_curated.py); a safety cap, not a page size.
export const SIMPLYSENT_PRODUCT_LIMIT = 2000;

const TODOIST_API = "https://api.todoist.com/api/v1";

export type BoardTask = {
  id: string;
  content: string;
  description: string;
  priority: 1 | 2 | 3 | 4;
  labels: string[];
  due: string | null;
  subtaskCount: number;
  url: string;
};
export type BoardColumn = { id: string; name: string; tasks: BoardTask[] };
export type SimplysentBoard = { projectId: string; projectName: string; columns: BoardColumn[] };

export type CatalogProduct = {
  id: string;
  title: string;
  merchant: string;
  price: number | null;
  priceDisplay: string;
  rating: number | null;
  reviews: number;
  image: string;
  productUrl: string;
  interest: string;
};
export type SimplysentProducts = { products: CatalogProduct[]; limit: number };

type TodoistProject = { id: string; name: string };
type TodoistSection = { id: string; name: string; section_order?: number; is_archived?: boolean };
type TodoistTask = { id: string; content: string; description?: string; priority?: number; labels?: string[]; due?: { date?: string } | null; section_id?: string | null; parent_id?: string | null; child_order?: number; checked?: boolean; is_deleted?: boolean };
type Page<T> = { results: T[]; next_cursor: string | null };

type Fetch = (input: string, init?: { headers?: Record<string, string> }) => Promise<{ ok: boolean; status: number; statusText: string; json(): Promise<unknown>; text(): Promise<string> }>;

async function todoistGet<T>(fetcher: Fetch, token: string, path: string): Promise<T> {
  const response = await fetcher(TODOIST_API + path, { headers: { authorization: `Bearer ${token}` } });
  if (!response.ok) throw new Error(`Todoist request failed (${response.status}): ${(await response.text()) || response.statusText}`);
  return response.json() as Promise<T>;
}

async function todoistList<T>(fetcher: Fetch, token: string, path: string): Promise<T[]> {
  const results: T[] = [];
  let cursor: string | null = null;
  do {
    const separator = path.includes("?") ? "&" : "?";
    const page: Page<T> = await todoistGet<Page<T>>(fetcher, token, `${path}${separator}limit=200${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`);
    results.push(...page.results);
    cursor = page.next_cursor;
  } while (cursor);
  return results;
}

function priority(value: number | undefined): BoardTask["priority"] {
  return value === 2 || value === 3 || value === 4 ? value : 1;
}

/** Mirrors the Todoist board: one column per section in board order, top-level open tasks in board order. */
export function buildBoard(project: TodoistProject, sections: TodoistSection[], tasks: TodoistTask[]): SimplysentBoard {
  const open = tasks.filter((task) => !task.checked && !task.is_deleted);
  const subtasks = new Map<string, number>();
  for (const task of open) if (task.parent_id) subtasks.set(task.parent_id, (subtasks.get(task.parent_id) ?? 0) + 1);
  const toCard = (task: TodoistTask): BoardTask => ({
    id: task.id,
    content: task.content,
    description: task.description ?? "",
    priority: priority(task.priority),
    labels: task.labels ?? [],
    due: task.due?.date ?? null,
    subtaskCount: subtasks.get(task.id) ?? 0,
    url: `https://app.todoist.com/app/task/${encodeURIComponent(task.id)}`,
  });
  const topLevel = open.filter((task) => !task.parent_id).sort((a, b) => (a.child_order ?? 0) - (b.child_order ?? 0));
  const columns: BoardColumn[] = [...sections]
    .filter((section) => !section.is_archived)
    .sort((a, b) => (a.section_order ?? 0) - (b.section_order ?? 0))
    .map((section) => ({ id: section.id, name: section.name, tasks: topLevel.filter((task) => task.section_id === section.id).map(toCard) }));
  const unsectioned = topLevel.filter((task) => !task.section_id || !columns.some((column) => column.id === task.section_id));
  if (unsectioned.length) columns.unshift({ id: "no-section", name: "No section", tasks: unsectioned.map(toCard) });
  return { projectId: project.id, projectName: project.name, columns };
}

export async function getSimplysentBoard(token: string | undefined, fetcher: Fetch = fetch as unknown as Fetch): Promise<SimplysentBoard> {
  if (!token) throw new Error("TODOIST_API_KEY is not configured");
  const projectId = SIMPLYSENT_TODOIST_PROJECT_ID;
  const [project, sections, tasks] = await Promise.all([
    todoistGet<TodoistProject>(fetcher, token, `/projects/${projectId}`),
    todoistList<TodoistSection>(fetcher, token, `/sections?project_id=${projectId}`),
    todoistList<TodoistTask>(fetcher, token, `/tasks?project_id=${projectId}`),
  ]);
  return buildBoard(project, sections, tasks);
}

function text(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function number(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function httpsUrl(value: unknown) {
  const candidate = text(value);
  return /^https:\/\//i.test(candidate) ? candidate : "";
}

/** Shapes a google_shopping catalog document into the fields the products table shows. */
export function toCatalogProduct(id: string, data: Record<string, unknown>): CatalogProduct {
  const price = number(data.price);
  return {
    id,
    title: text(data.title) || "Untitled product",
    merchant: text(data.merchant),
    price,
    priceDisplay: text(data.price_display) || (price === null ? "" : `£${price.toFixed(2)}`),
    rating: number(data.rating),
    reviews: number(data.reviews) ?? 0,
    image: httpsUrl(data.image),
    productUrl: httpsUrl(data.product_url),
    interest: text(data.interest),
  };
}

type CatalogQuery = { limit(count: number): { get(): Promise<{ docs: { id: string; data(): Record<string, unknown> }[] }> } };
type CatalogDb = { collection(path: string): { where(field: string, op: "==", value: unknown): CatalogQuery } };

export async function getSimplysentProducts(db: CatalogDb): Promise<SimplysentProducts> {
  const snapshot = await db.collection(SIMPLYSENT_CATALOG_COLLECTION).where("curated", "==", true).limit(SIMPLYSENT_PRODUCT_LIMIT).get();
  const products = snapshot.docs.map((doc) => toCatalogProduct(doc.id, doc.data())).sort((a, b) => a.title.localeCompare(b.title));
  return { products, limit: SIMPLYSENT_PRODUCT_LIMIT };
}

export type HustleApiResponse = { status: number; body: unknown };
export type HustleApiDependencies = { isApproved: () => Promise<boolean>; loadBoard: () => Promise<SimplysentBoard>; loadProducts: () => Promise<SimplysentProducts> };

/** The hustleApi Function's request handling: approved-session gate first, then GET-only routing. */
export async function handleHustleApiRequest(method: string, path: string, deps: HustleApiDependencies): Promise<HustleApiResponse> {
  try {
    if (!(await deps.isApproved())) return { status: 401, body: { error: "Authentication required" } };
    if (method !== "GET") return { status: 405, body: { error: "Method not allowed" } };
    const route = path.replace(/\/+$/, "");
    if (route === "/api/simplysent/board") return { status: 200, body: await deps.loadBoard() };
    if (route === "/api/simplysent/products") return { status: 200, body: await deps.loadProducts() };
    return { status: 404, body: { error: "Not found" } };
  } catch (error) {
    return { status: 502, body: { error: error instanceof Error ? error.message : "Simplysent data is unavailable" } };
  }
}
