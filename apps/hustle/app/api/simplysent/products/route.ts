import { NextResponse } from "next/server";
import { getExternalAdminFirestore } from "@nomos/db/admin";
import { SIMPLYSENT_CATALOG_DATABASE_ID, SIMPLYSENT_FIREBASE_PROJECT_ID, getSimplysentProducts } from "@/lib/simplysent-api";

// Local development only: production is served by the hustleApi Firebase Function.
// Uses your application-default credentials, which need read access to the Simplysent project.
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json(await getSimplysentProducts(getExternalAdminFirestore({ projectId: SIMPLYSENT_FIREBASE_PROJECT_ID, databaseId: SIMPLYSENT_CATALOG_DATABASE_ID })));
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to load the product catalog" }, { status: 502 });
  }
}
