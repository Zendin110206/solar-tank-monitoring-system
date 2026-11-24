import { NextResponse, type NextRequest } from "next/server";
import { authorizeBackendRequest } from "@/backend/access";
export function proxy(request: NextRequest) {
  return authorizeBackendRequest(request) ?? NextResponse.next();
}
export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
