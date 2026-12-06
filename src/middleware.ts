import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/session";

export async function middleware(request: NextRequest) {
  const sessionCookie = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const path = request.nextUrl.pathname;

  const publicRoutes = ["/", "/login", "/signup", "/public-dashboard"];
  const isPublicRoute =
    publicRoutes.includes(path) || path.startsWith("/api/");

  if (!sessionCookie) {
    if (!isPublicRoute) {
      return NextResponse.redirect(new URL("/login", request.url));
    }
    return NextResponse.next();
  }

  const session = await verifySessionToken(sessionCookie);
  if (!session) {
    // Reject unsigned, tampered, or expired cookies
    if (isPublicRoute) {
      const response = NextResponse.next();
      response.cookies.delete(SESSION_COOKIE_NAME);
      return response;
    }
    const response = NextResponse.redirect(new URL("/login", request.url));
    response.cookies.delete(SESSION_COOKIE_NAME);
    return response;
  }

  const accountType = session.accountType;
  const staffRole = session.staffRole;

  if (path === "/login" || path === "/signup") {
    if (accountType === "user") {
      return NextResponse.redirect(new URL("/dashboard", request.url));
    }
    if (accountType === "staff") {
      return NextResponse.redirect(new URL("/staff/dashboard", request.url));
    }
  }

  const isUser = accountType === "user";
  const isStaff = accountType === "staff";
  const isSuperAdmin = staffRole === "super_admin";
  const isAdmin = staffRole === "admin" || isSuperAdmin;

  if (path.startsWith("/staff") && !isStaff) {
    return NextResponse.redirect(
      new URL(isUser ? "/dashboard" : "/login", request.url)
    );
  }

  if (path.startsWith("/dashboard") && !isUser) {
    return NextResponse.redirect(
      new URL(isStaff ? "/staff/dashboard" : "/login", request.url)
    );
  }

  const adminOnlyRoutes = [
    "/staff/manage-users",
    "/staff/analytics",
    "/staff/campus-analytics",
    "/staff/ai-accuracy",
    "/staff/costs",
    "/staff/exports",
    "/staff/reports",
    "/staff/departments",
    "/staff/qr-codes",
    "/staff/chatbot",
  ];
  if (adminOnlyRoutes.some((r) => path.startsWith(r)) && !isAdmin) {
    return NextResponse.redirect(new URL("/staff/dashboard", request.url));
  }

  if (path.startsWith("/staff/manage-users") && !isSuperAdmin) {
    return NextResponse.redirect(new URL("/staff/dashboard", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
