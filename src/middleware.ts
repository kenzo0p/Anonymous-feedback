import { NextRequest, NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";
import { safeCallback } from "@/lib/safeCallback";

export async function middleware(request: NextRequest) {
  const token = await getToken({ req: request });
  const url = request.nextUrl;

  const isAuthPage =
    url.pathname.startsWith("/sign-in") ||
    url.pathname.startsWith("/sign-up") ||
    url.pathname.startsWith("/verify") ||
    url.pathname.startsWith("/forgot-password") ||
    url.pathname.startsWith("/reset-password") ||
    url.pathname === "/";

  const isProtectedPage =
    url.pathname.startsWith("/dashboard") ||
    url.pathname.startsWith("/settings") ||
    url.pathname.startsWith("/surveys") ||
    url.pathname.startsWith("/s/");

  // Signed-in users have no reason to see the auth pages or landing page.
  if (token && isAuthPage) {
    const next = safeCallback(url.searchParams.get("callbackUrl"));
    return NextResponse.redirect(new URL(next, request.url));
  }

  // These pages need a signed-in user. Remember where they were going.
  if (!token && isProtectedPage) {
    const signIn = new URL("/sign-in", request.url);
    signIn.searchParams.set("callbackUrl", url.pathname);
    return NextResponse.redirect(signIn);
  }

  return NextResponse.next();
}

// See "Matching Paths" below to learn more
export const config = {
  matcher: [
    "/",
    "/sign-in",
    "/sign-up",
    "/verify/:path*",
    "/forgot-password",
    "/reset-password",
    "/dashboard/:path*",
    "/settings/:path*",
    "/surveys/:path*",
    "/s/:path*",
  ],
};
