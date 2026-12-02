import { NextResponse } from "next/server";
import { getSimplysentBoard } from "@/lib/simplysent-api";

// Local development only: production is served by the hustleApi Firebase Function.
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json(await getSimplysentBoard(process.env.TODOIST_API_KEY));
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to load the Todoist board" }, { status: 502 });
  }
}
