import type { AdminEnvironment } from "@/services/admin/admin-environment.service";

export function buildAdminCompanyScope(
  environment: AdminEnvironment | null,
) {
  if (environment === "CENTRALIZAP") {
    return {
      AND: [
        {
          products: {
            some: {
              product: { code: "CENTRALIZAP" },
            },
          },
        },
        {
          products: {
            none: {
              product: { code: { not: "CENTRALIZAP" } },
            },
          },
        },
      ],
    };
  }

  if (environment === "M1M_CONNECT") {
    return {
      AND: [
        {
          products: {
            some: {
              product: { code: "SAUDE" },
            },
          },
        },
        {
          products: {
            none: {
              product: { code: { not: "SAUDE" } },
            },
          },
        },
      ],
    };
  }

  throw new Error("Ambiente administrativo nao autorizado.");
}
