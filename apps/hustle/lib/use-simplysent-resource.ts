"use client";

import * as React from "react";
import { readCachedResource, writeCachedResource } from "@nomos/data/cache";
import type { SimplysentBoard, SimplysentProducts } from "@/lib/simplysent-api";

export type ResourceStatus = "loading" | "refreshing" | "ready" | "error";
export type ResourceState<T> = { data: T | null; savedAt: string | null; status: ResourceStatus; error: string | null; refresh: () => void };

const isRecord = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object";

export function isSimplysentBoard(value: unknown): value is SimplysentBoard {
  return isRecord(value) && typeof value.projectName === "string" && Array.isArray(value.columns) && value.columns.every((column) => isRecord(column) && typeof column.name === "string" && Array.isArray(column.tasks));
}

export function isSimplysentProducts(value: unknown): value is SimplysentProducts {
  return isRecord(value) && typeof value.limit === "number" && Array.isArray(value.products) && value.products.every((product) => isRecord(product) && typeof product.id === "string" && typeof product.title === "string");
}

/** Stale-while-revalidate read of a Hustle API resource: cached value first, then a background refresh. */
export function useSimplysentResource<T>(name: "board" | "products", isValid: (value: unknown) => value is T): ResourceState<T> {
  // Bump the version when a resource changes meaning (v2: products are curated only).
  const cacheKey = `hustle.simplysent.${name}.v2`;
  const [state, setState] = React.useState<Omit<ResourceState<T>, "refresh">>({ data: null, savedAt: null, status: "loading", error: null });
  const request = React.useRef(0);

  const load = React.useCallback(async () => {
    const id = ++request.current;
    setState((current) => ({ ...current, status: current.data ? "refreshing" : "loading", error: null }));
    try {
      const response = await fetch(`/api/simplysent/${name}/`, { credentials: "same-origin", cache: "no-store", headers: { accept: "application/json" } });
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok) throw new Error(isRecord(body) && typeof body.error === "string" ? body.error : `Request failed (${response.status})`);
      if (!isValid(body)) throw new Error("The server returned an unexpected response");
      const entry = writeCachedResource(cacheKey, body);
      if (id === request.current) setState({ data: entry.value, savedAt: entry.savedAt, status: "ready", error: null });
    } catch (error) {
      if (id === request.current) setState((current) => ({ ...current, status: "error", error: error instanceof Error ? error.message : "Unable to load data" }));
    }
  }, [cacheKey, isValid, name]);

  React.useEffect(() => {
    const cached = readCachedResource(cacheKey, isValid);
    if (cached) setState({ data: cached.value, savedAt: cached.savedAt, status: "refreshing", error: null });
    void load();
  }, [cacheKey, isValid, load]);

  return { ...state, refresh: () => void load() };
}
