import {
  NextRequest,
  NextResponse,
} from "next/server";

import {
  sessionService,
} from "@/services/auth/session.service";

import {
  adminAuthService,
  M1M_ADMIN_SESSION_COOKIE,
} from "@/services/admin/admin-auth.service";

const SESSION_COOKIE_NAME =
  "m1m_session";

const PUBLIC_PATHS = new Set([
  "/login",
  "/primeiro-acesso",
  "/esqueci-senha",
  "/redefinir-senha",
  "/aceite",
  "/termos",
  "/privacidade",
  "/lgpd",
  "/whatsapp",
]);

function isM1MAdminPath(
  pathname: string,
) {
  return (
    pathname ===
      "/m1m-admin" ||
    pathname.startsWith(
      "/m1m-admin/",
    )
  );
}

export async function proxy(
  request: NextRequest,
) {
  const {
    pathname,
  } = request.nextUrl;

  const host =
    request.headers.get("host")?.trim().replace(/:443$/, "").toLowerCase() ?? "";

  const isCentralizapHost =
    host === "connect.marketing1minuto.com" ||
    host === "www.connect.marketing1minuto.com";

  const isConnectAdminHost =
    host === "painel.m1mconnect.com.br";

  const isCentralizapAdminPath =
    pathname === "/centralizap-admin" ||
    pathname.startsWith("/centralizap-admin/");

  if (isConnectAdminHost && pathname === "/") {
    const adminUrl = request.nextUrl.clone();
    adminUrl.pathname = "/m1m-admin";
    adminUrl.search = "";
    return NextResponse.redirect(adminUrl);
  }

  if (isCentralizapHost && pathname === "/m1m-admin") {
    const centralizapAdminUrl = request.nextUrl.clone();
    centralizapAdminUrl.pathname = "/centralizap-admin";
    return NextResponse.rewrite(centralizapAdminUrl);
  }

  if (isCentralizapAdminPath) {
    if (
      !isCentralizapHost ||
      pathname !== "/centralizap-admin"
    ) {
      return new NextResponse(null, { status: 404 });
    }

    return NextResponse.next();
  }

  // The dedicated Saúde management page is served only on the Connect
  // Admin host and requires the existing scoped administrative session.
  if (/^\/m1m-admin\/companies\/[A-Za-z0-9_-]{1,128}\/manage-saude$/.test(pathname)) {
    if (!isConnectAdminHost) {
      return new NextResponse(null, { status: 404 });
    }
    const adminToken = request.cookies.get(M1M_ADMIN_SESSION_COOKIE)?.value;
    if (!adminAuthService.validateSessionToken(adminToken, request)) {
      const adminUrl = request.nextUrl.clone();
      adminUrl.pathname = "/m1m-admin";
      adminUrl.search = "";
      return NextResponse.redirect(adminUrl);
    }
    return NextResponse.next();
  }
  if (isM1MAdminPath(pathname)) {
    if (isCentralizapHost) {
      return NextResponse.next();
    }

    if (
      !isConnectAdminHost ||
      pathname !== "/m1m-admin"
    ) {
      return new NextResponse(null, { status: 404 });
    }

    return NextResponse.next();
  }

  if (
    PUBLIC_PATHS.has(
      pathname,
    ) ||
    isM1MAdminPath(
      pathname,
    )
  ) {
    return NextResponse.next();
  }

  const token =
    request.cookies.get(
      SESSION_COOKIE_NAME,
    )?.value;

  if (!token) {
    const loginUrl =
      request.nextUrl.clone();

    loginUrl.pathname =
      "/login";

    loginUrl.search =
      "";

    return NextResponse.redirect(
      loginUrl,
    );
  }

  try {
    await sessionService.verifyToken(
      token,
    );

    return NextResponse.next();
  } catch {
    const loginUrl =
      request.nextUrl.clone();

    loginUrl.pathname =
      "/login";

    loginUrl.search =
      "";

    const response =
      NextResponse.redirect(
        loginUrl,
      );

    response.cookies.delete(
      SESSION_COOKIE_NAME,
    );

    return response;
  }
}

export const config = {
  matcher: [
    "/((?!api|_next/static|_next/image|favicon.ico|sw.js|.*\\..*).*)",
  ],
};