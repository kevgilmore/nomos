"use client";

import { PackageSearch, Star } from "lucide-react";
import { Card, EmptyState, Skeleton, Table } from "@nomos/ui";
import { isSimplysentProducts, useSimplysentResource } from "@/lib/use-simplysent-resource";
import { ResourceError, ResourceToolbar } from "@/components/simplysent-resource-toolbar";

function TableSkeleton() {
  return <Card className="space-y-3 p-4" role="status" aria-label="Loading products">{[0, 1, 2, 3].map((index) => <Skeleton key={index} className="h-10 w-full" />)}</Card>;
}

export function SimplysentProducts() {
  const { data, status, error, refresh } = useSimplysentResource("products", isSimplysentProducts);
  const count = data?.products.length ?? 0;
  return <div className="space-y-4" data-testid="simplysent-products">
    <ResourceToolbar title="Curated products" count={data ? count : undefined} status={status} onRefresh={refresh} />
    {error && <ResourceError message={error} stale={!!data} />}
    {!data && status === "loading" && <TableSkeleton />}
    {data && (count === 0
      ? <EmptyState icon={<PackageSearch />} title="No curated products" />
      : <Card className="overflow-hidden"><Table aria-label="Simplysent products" className="text-left text-xs"><thead className="bg-[var(--muted)]/30 uppercase tracking-wider text-[var(--muted-foreground)]"><tr><th scope="col" className="px-4 py-3 font-medium">Product</th><th scope="col" className="px-4 py-3 font-medium">Merchant</th><th scope="col" className="px-4 py-3 text-right font-medium">Price</th><th scope="col" className="px-4 py-3 font-medium">Rating</th><th scope="col" className="px-4 py-3 font-medium">Interest</th></tr></thead><tbody>{data.products.map((product) => <tr key={product.id} data-testid="product-row" className="border-t border-[var(--border)] align-middle"><td className="px-4 py-3"><div className="flex min-w-60 items-center gap-3">{product.image ? <img src={product.image} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-10 shrink-0 rounded-md border border-[var(--border)] bg-[var(--muted)] object-cover" /> : <div className="size-10 shrink-0 rounded-md bg-[var(--muted)]" aria-hidden="true" />}{product.productUrl ? <a href={product.productUrl} target="_blank" rel="noreferrer" className="line-clamp-2 font-medium hover:text-[var(--ring)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]">{product.title}</a> : <span className="line-clamp-2 font-medium">{product.title}</span>}</div></td><td className="whitespace-nowrap px-4 py-3">{product.merchant || "—"}</td><td className="whitespace-nowrap px-4 py-3 text-right font-semibold">{product.priceDisplay || "—"}</td><td className="whitespace-nowrap px-4 py-3">{product.rating === null ? "—" : <span className="inline-flex items-center gap-1"><Star className="size-3 text-[var(--ring)]" aria-hidden="true" />{product.rating.toFixed(1)}<span className="text-[var(--muted-foreground)]">({product.reviews.toLocaleString("en-GB")})</span></span>}</td><td className="whitespace-nowrap px-4 py-3 text-[var(--muted-foreground)]">{product.interest || "—"}</td></tr>)}</tbody></Table></Card>)}
  </div>;
}
