"use client";

import { RefreshCw } from "lucide-react";
import { Alert, Badge, Button } from "@nomos/ui";
import type { ResourceStatus } from "@/lib/use-simplysent-resource";

/** Shared header row for live Simplysent data: title, count and a refresh action. */
export function ResourceToolbar({ title, count, status, onRefresh }: { title: string; count?: number; status: ResourceStatus; onRefresh: () => void }) {
  const busy = status === "loading" || status === "refreshing";
  return <div data-testid="resource-toolbar" className="flex items-center justify-between gap-3"><div className="flex min-w-0 items-center gap-2"><h2 className="truncate text-lg font-semibold">{title}</h2>{count !== undefined && <Badge variant="secondary" data-testid="resource-count">{count.toLocaleString("en-GB")}</Badge>}</div><Button variant="outline" size="sm" onClick={onRefresh} disabled={busy} aria-busy={busy} aria-label={`Refresh ${title}`}><RefreshCw className={busy ? "size-3.5 animate-spin" : "size-3.5"} aria-hidden="true" />Refresh</Button></div>;
}

export function ResourceError({ message, stale }: { message: string; stale: boolean }) {
  return <Alert role="alert">{stale ? "Showing the last saved copy. " : ""}{message}</Alert>;
}
