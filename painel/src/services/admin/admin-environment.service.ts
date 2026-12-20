export type AdminEnvironment =
  | "CENTRALIZAP"
  | "M1M_CONNECT";

export function resolveAdminEnvironment(
  host: string | null | undefined,
): AdminEnvironment | null {
  if (!host) {
    return null;
  }

  const normalized = host.trim().toLowerCase();

  if (
    normalized === "connect.marketing1minuto.com" ||
    normalized === "www.connect.marketing1minuto.com"
  ) {
    return "CENTRALIZAP";
  }

  if (
    normalized === "painel.m1mconnect.com.br"
  ) {
    return "M1M_CONNECT";
  }

  return null;
}