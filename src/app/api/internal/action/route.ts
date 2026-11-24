import { NextRequest, NextResponse } from "next/server";
import { authorizeBackendRequest } from "@/backend/access";
import { webActions } from "@/backend/action-registry";
import { getCurrentSessionUser } from "@/features/auth/server/auth-session";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export async function POST(request: NextRequest) {
  const denied = authorizeBackendRequest(request);
  if (denied) return denied;
  try {
    const user = await getCurrentSessionUser();
    if (!user) return NextResponse.json({ ok: false }, { status: 401 });
    const body = await request.text();
    if (body.length > 65536)
      return NextResponse.json({ ok: false }, { status: 413 });
    const { name, fields } = JSON.parse(body);
    if (
      typeof name !== "string" ||
      !Object.hasOwn(webActions, name) ||
      !Array.isArray(fields)
    ) {
      return NextResponse.json({ ok: false }, { status: 400 });
    }
    const isAdminAction =
      !name.startsWith("profile.") && !name.startsWith("device-request.");
    if (isAdminAction && user.role !== "admin")
      return NextResponse.json({ ok: false }, { status: 403 });
    const formData = new FormData();
    for (const field of fields) {
      if (
        !Array.isArray(field) ||
        field.length !== 2 ||
        typeof field[0] !== "string" ||
        typeof field[1] !== "string"
      ) {
        return NextResponse.json({ ok: false }, { status: 400 });
      }
      formData.append(field[0], field[1]);
    }
    const action = webActions[name as keyof typeof webActions];
    const data = await action({ status: "idle", message: "" }, formData);
    return NextResponse.json(
      { ok: true, data },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: "Aksi backend belum tersedia." },
      {
        status: error instanceof SyntaxError ? 400 : 503,
        headers: { "Cache-Control": "no-store" },
      },
    );
  }
}
