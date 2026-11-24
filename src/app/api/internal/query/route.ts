import { NextRequest, NextResponse } from "next/server";
import { authorizeBackendRequest } from "@/backend/access";
import { executeWebQuery, QueryAccessError } from "@/backend/queries";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export async function POST(request: NextRequest) {
  const denied = authorizeBackendRequest(request);
  if (denied) return denied;
  try {
    const body = await request.text();
    if (body.length > 16384)
      return NextResponse.json({ ok: false }, { status: 413 });
    const { name, args = [] } = JSON.parse(body);
    if (typeof name !== "string" || !Array.isArray(args))
      return NextResponse.json({ ok: false }, { status: 400 });
    const data = await executeWebQuery(name, args);
    return NextResponse.json(
      { ok: true, data },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: "Data backend belum tersedia." },
      {
        status:
          error instanceof QueryAccessError
            ? error.status
            : error instanceof SyntaxError
              ? 400
              : 503,
        headers: { "Cache-Control": "no-store" },
      },
    );
  }
}
