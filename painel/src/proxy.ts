import {
  NextRequest,
  NextResponse,
} from "next/server";

import {
  sessionService,
} from "@/services/auth/session.service";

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
    (
      request.headers.get("x-forwarded-host") ??
      request.headers.get("host")
    )
      ?.split(",")[0]
      ?.trim()
      ?.split(":")[0]
      ?.toLowerCase();

  if (
    host ===
      "connect.marketing1minuto.com" &&
    pathname ===
      "/m1m-admin"
  ) {
    const centralizapAdminUrl =
      request.nextUrl.clone();

    centralizapAdminUrl.pathname =
      "/centralizap-admin";

    return NextResponse.rewrite(
      centralizapAdminUrl,
    );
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
    "/((?!api|_next/static|_next/image|favicon.ico|sw.js|.*\..*).*)",
  ],
};