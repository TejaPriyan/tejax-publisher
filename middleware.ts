import { NextRequest, NextResponse } from "next/server";

// These routes run commands on your machine: only accept same-origin requests from localhost.
export function middleware(req: NextRequest) {
  const host = req.headers.get("host") ?? "";
  const origin = req.headers.get("origin");
  const localHost = ["localhost", "127.0.0.1"].includes(host.split(":")[0]);
  if (!localHost) return new NextResponse("Forbidden", { status: 403 });
  if (origin) {
    try {
      if (new URL(origin).host !== host) return new NextResponse("Forbidden", { status: 403 });
    } catch {
      return new NextResponse("Forbidden", { status: 403 });
    }
  }
  return NextResponse.next();
}

export const config = { matcher: "/api/:path*" };
