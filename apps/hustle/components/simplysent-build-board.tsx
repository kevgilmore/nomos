"use client";

import { CalendarDays, ExternalLink, ListTree, SquareKanban } from "lucide-react";
import { Badge, Card, CardContent, CardHeader, CardTitle, EmptyState, Skeleton } from "@nomos/ui";
import type { BoardTask } from "@/lib/simplysent-api";
import { isSimplysentBoard, useSimplysentResource } from "@/lib/use-simplysent-resource";
import { ResourceError, ResourceToolbar } from "@/components/simplysent-resource-toolbar";

// Todoist priority 4 is shown to people as P1.
const priorityLabel: Record<BoardTask["priority"], string | null> = { 4: "P1", 3: "P2", 2: "P3", 1: null };

function dueLabel(date: string) {
  const parsed = new Date(`${date.slice(0, 10)}T12:00:00`);
  return Number.isNaN(parsed.getTime()) ? date : parsed.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

function TaskCard({ task }: { task: BoardTask }) {
  const label = priorityLabel[task.priority];
  return <li data-testid="board-task" className="relative rounded-lg border border-[var(--border)] bg-[var(--background)] p-3"><a href={task.url} target="_blank" rel="noreferrer" className="group flex items-start justify-between gap-2 text-sm font-medium leading-5 hover:text-[var(--ring)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"><span className="min-w-0 break-words">{task.content}</span><ExternalLink className="mt-0.5 size-3.5 shrink-0 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" aria-hidden="true" /><span className="sr-only">(opens in Todoist)</span></a>{task.description && <p className="mt-1 line-clamp-2 text-xs text-[var(--muted-foreground)]">{task.description}</p>}{(label || task.due || task.subtaskCount > 0 || task.labels.length > 0) && <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-[var(--muted-foreground)]">{label && <Badge variant={task.priority === 4 ? "default" : "secondary"}>{label}</Badge>}{task.due && <span className="inline-flex items-center gap-1"><CalendarDays className="size-3" aria-hidden="true" />{dueLabel(task.due)}</span>}{task.subtaskCount > 0 && <span className="inline-flex items-center gap-1"><ListTree className="size-3" aria-hidden="true" />{task.subtaskCount} subtask{task.subtaskCount === 1 ? "" : "s"}</span>}{task.labels.map((item) => <Badge key={item} variant="secondary">@{item}</Badge>)}</div>}</li>;
}

function BoardSkeleton() {
  return <div className="flex gap-4 overflow-hidden" aria-label="Loading board" role="status">{[0, 1, 2].map((index) => <Card key={index} className="w-72 shrink-0"><CardContent className="space-y-3 p-4"><Skeleton className="h-4 w-24" /><Skeleton className="h-16 w-full" /><Skeleton className="h-16 w-full" /></CardContent></Card>)}</div>;
}

export function SimplysentBuildBoard() {
  const { data, status, error, refresh } = useSimplysentResource("board", isSimplysentBoard);
  const taskCount = data?.columns.reduce((total, column) => total + column.tasks.length, 0) ?? 0;
  return <div className="space-y-4" data-testid="simplysent-build-board">
    <ResourceToolbar title={data?.projectName ?? "Factory board"} count={data ? taskCount : undefined} status={status} onRefresh={refresh} />
    {error && <ResourceError message={error} stale={!!data} />}
    {!data && status === "loading" && <BoardSkeleton />}
    {data && (data.columns.length === 0
      ? <EmptyState icon={<SquareKanban />} title="No board sections" />
      : <div className="-mx-1 flex snap-x gap-4 overflow-x-auto px-1 pb-2" role="list" aria-label="Factory board columns">{data.columns.map((column) => <Card key={column.id} role="listitem" data-testid="board-column" className="flex w-72 shrink-0 snap-start flex-col"><CardHeader className="flex-row items-center justify-between gap-2 border-b border-[var(--border)] p-4"><CardTitle className="truncate text-sm">{column.name}</CardTitle><Badge variant="secondary" aria-label={`${column.tasks.length} tasks`}>{column.tasks.length}</Badge></CardHeader><CardContent className="p-3">{column.tasks.length ? <ul className="space-y-2" aria-label={`${column.name} tasks`}>{column.tasks.map((task) => <TaskCard key={task.id} task={task} />)}</ul> : <p className="px-1 py-4 text-center text-xs text-[var(--muted-foreground)]">No tasks</p>}</CardContent></Card>)}</div>)}
  </div>;
}
