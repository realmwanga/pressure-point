import { NextResponse, type NextRequest } from "next/server";

/**
 * Two front doors, one app:
 *   pressurepoint.ca       public site, customer pages (/t, /q), shop pages (/partners, /shop, /s)
 *   crm.pressurepoint.ca   the back office for Jake and Mwanga (/ops)
 * Set CRM_HOST=crm.pressurepoint.ca in production. Without it (local, previews) /ops works on any host.
 */
export function proxy(request: NextRequest) {
  const crmHost = process.env.CRM_HOST;
  const host = (request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? "").split(":")[0];
  const { pathname, search } = request.nextUrl;
  const isCrm = host.startsWith("crm.") || (crmHost && host === crmHost);

  if (isCrm) {
    if (pathname === "/") return NextResponse.redirect(new URL("/ops", request.url));
    if (pathname.startsWith("/ops") || pathname.startsWith("/api/") || pathname.startsWith("/crm-icons/")) return NextResponse.next();
    const site = process.env.NEXT_PUBLIC_SITE_URL;
    if (site) return NextResponse.redirect(new URL(pathname + search, site));
    return NextResponse.next();
  }
  if (crmHost && pathname.startsWith("/ops")) {
    return NextResponse.redirect(new URL(`https://${crmHost}${pathname}${search}`));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|og.png|robots.txt|sitemap.xml).*)"],
};
