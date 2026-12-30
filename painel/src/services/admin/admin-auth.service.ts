import {
  createHmac,
  timingSafeEqual,
  randomBytes,
} from "node:crypto";

import type { NextRequest } from "next/server";

import {
  resolveAdminEnvironment,
  type AdminEnvironment,
} from "@/services/admin/admin-environment.service";

export const M1M_ADMIN_SESSION_COOKIE =
  "m1m_admin_session";

export const ADMIN_SESSION_MAX_AGE_SECONDS =
  8 * 60 * 60;

function getConfiguredAdminKey(request: NextRequest) {
  const environment = getEnvironment(request);

  const centralizapKey =
    process.env.M1M_ADMIN_KEY?.trim() || "";

  const connectKey =
    process.env.M1M_CONNECT_ADMIN_KEY?.trim() || "";

  if (
    centralizapKey &&
    connectKey &&
    safeEqual(centralizapKey, connectKey)
  ) {
    return environment === "CENTRALIZAP"
      ? centralizapKey
      : "";
  }

  if (environment === "CENTRALIZAP") {
    return centralizapKey;
  }

  if (environment === "M1M_CONNECT") {
    return connectKey;
  }

  return "";
}

function safeEqual(left: string, right: string) {
  const a = Buffer.from(left, "utf8");
  const b = Buffer.from(right, "utf8");

  return a.length === b.length &&
    timingSafeEqual(a, b);
}

function getEnvironment(
  request: NextRequest,
): AdminEnvironment | null {
  const host = request.headers.get("host");

  if (!host) return null;

  return resolveAdminEnvironment(
    host.trim().replace(/:443$/, ""),
  );
}

function sign(payload: string, key: string) {
  return createHmac("sha256", key)
    .update("m1m-admin-session-v2:" + payload)
    .digest("hex");
}

export const adminAuthService = {
  isConfigured(request: NextRequest) {
    return Boolean(
      getEnvironment(request) &&
      getConfiguredAdminKey(request)
    );
  },

  validateAdminKey(
    providedKey: string | null | undefined,
    request: NextRequest,
  ) {
    const configured = getConfiguredAdminKey(request);

    if (
      !getEnvironment(request) ||
      !configured ||
      typeof providedKey !== "string"
    ) {
      return false;
    }

    return safeEqual(
      providedKey.trim(),
      configured,
    );
  },

  getSessionToken(request: NextRequest) {
    const environment = getEnvironment(request);
    const key = getConfiguredAdminKey(request);

    if (!environment || !key) {
      throw new Error(
        "Ambiente administrativo indisponivel.",
      );
    }

    const expires =
      Math.floor(Date.now() / 1000) +
      ADMIN_SESSION_MAX_AGE_SECONDS;

    const nonce = randomBytes(24).toString("hex");

    const payload =
      `${environment}.${expires}.${nonce}`;

    return `${payload}.${sign(payload, key)}`;
  },

  validateSessionToken(
    token: string | null | undefined,
    request: NextRequest,
  ) {
    const environment = getEnvironment(request);
    const key = getConfiguredAdminKey(request);

    if (
      !environment ||
      !key ||
      typeof token !== "string" ||
      token.length > 256
    ) {
      return false;
    }

    const parts = token.split(".");

    if (parts.length !== 4) return false;

    const [scope, expires, nonce, signature] = parts;

    if (
      scope !== environment ||
      !/^\d{1,12}$/.test(expires) ||
      !/^[a-f0-9]{48}$/.test(nonce) ||
      !/^[a-f0-9]{64}$/.test(signature)
    ) {
      return false;
    }

    const now = Math.floor(Date.now() / 1000);
    const expiration = Number(expires);

    if (
      expiration <= now ||
      expiration > now + ADMIN_SESSION_MAX_AGE_SECONDS
    ) {
      return false;
    }

    const payload = `${scope}.${expires}.${nonce}`;

    return safeEqual(
      signature,
      sign(payload, key),
    );
  },

  isAuthorizedRequest(request: NextRequest) {
    const boundaryEnvironment = getEnvironment(request);

    if (!boundaryEnvironment) {
      return false;
    }

    if (boundaryEnvironment === "M1M_CONNECT") {
      const boundaryPath = request.nextUrl.pathname;

      if (
        boundaryPath !== "/api/admin/session" &&
        boundaryPath !== "/api/admin/companies" &&
        boundaryPath !== "/api/admin/saude/gestao"
      ) {
        return false;
      }
    }

    if (!getEnvironment(request)) return false;

    const token = request.cookies.get(
      M1M_ADMIN_SESSION_COOKIE,
    )?.value;

    if (this.validateSessionToken(token, request)) {
      return true;
    }

    return this.validateAdminKey(
      request.headers.get("x-m1m-admin-key"),
      request,
    );
  },
};