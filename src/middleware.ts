import { NextResponse, type NextRequest } from "next/server"

export async function middleware(request: NextRequest) {
  const sessionCookie = request.cookies.get('synapseos-session')?.value;
  const path = request.nextUrl.pathname;
  
  const publicRoutes = ['/', '/login', '/signup', '/public-dashboard'];
  const isPublicRoute = publicRoutes.includes(path) || path.startsWith('/api/');

  if (!sessionCookie) {
    if (!isPublicRoute) {
      return NextResponse.redirect(new URL('/login', request.url));
    }
    return NextResponse.next();
  }

  try {
    const session = JSON.parse(sessionCookie);
    const accountType = session.accountType;
    const staffRole = session.staffRole;

    // Logged in users visiting login or signup should be redirected to their respective dashboard
    // Note: Visiting the root '/' (Home) is explicitly permitted so users can view the home page
    if (path === '/login' || path === '/signup') {
      if (accountType === 'user') return NextResponse.redirect(new URL('/dashboard', request.url));
      if (accountType === 'staff') return NextResponse.redirect(new URL('/staff/dashboard', request.url));
      
      // If legacy roles exist, migrate them during route gracefully
      const legacyRole = (session.role || "").toLowerCase();
      if (legacyRole === 'student' || legacyRole === 'faculty') return NextResponse.redirect(new URL('/dashboard', request.url));
      if (['admin', 'super_admin', 'super admin', 'maintenance'].includes(legacyRole)) return NextResponse.redirect(new URL('/staff/dashboard', request.url));
    }

    // Role Definitions & Enforcement
    const isUser = accountType === 'user' || session.role?.toLowerCase() === 'student' || session.role?.toLowerCase() === 'faculty';
    const isStaff = accountType === 'staff' || ['admin', 'super_admin', 'super admin', 'maintenance'].includes(session.role?.toLowerCase() || "");
    const isSuperAdmin = staffRole === 'super_admin' || session.role?.toLowerCase() === 'super_admin' || session.role?.toLowerCase() === 'super admin';
    const isAdmin = staffRole === 'admin' || isSuperAdmin || ['admin', 'super_admin', 'super admin'].includes(session.role?.toLowerCase() || "");

    // Student attempting staff route
    if (path.startsWith('/staff') && !isStaff) {
      return NextResponse.redirect(new URL(isUser ? '/dashboard' : '/login', request.url));
    }

    // Staff attempting student dashboard
    if (path.startsWith('/dashboard') && !isUser) {
      return NextResponse.redirect(new URL(isStaff ? '/staff/dashboard' : '/login', request.url));
    }

    // Maintenance staff attempting admin-only routes (Test 10)
    const adminOnlyRoutes = [
      '/staff/manage-users',
      '/staff/analytics',
      '/staff/campus-analytics',
      '/staff/ai-accuracy',
      '/staff/costs',
      '/staff/exports',
      '/staff/reports',
      '/staff/departments',
      '/staff/qr-codes',
      '/staff/chatbot'
    ];
    if (adminOnlyRoutes.some(r => path.startsWith(r)) && !isAdmin) {
      return NextResponse.redirect(new URL('/staff/dashboard', request.url));
    }

    // Only super_admin can access manage-users
    if (path.startsWith('/staff/manage-users') && !isSuperAdmin) {
      return NextResponse.redirect(new URL('/staff/dashboard', request.url));
    }

  } catch (e) {
    // Invalid cookie
    request.cookies.delete('synapseos-session');
    return NextResponse.redirect(new URL('/login', request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
}
