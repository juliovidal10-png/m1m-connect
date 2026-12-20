import type {
  AdminEnvironment,
} from "@/services/admin/admin-environment.service";

export type ProvisioningTarget =
  | "CENTRALIZAP"
  | "M1M_SAUDE";

export function selectProvisioningTarget(
  environment: AdminEnvironment | null,
  productCode: unknown,
): ProvisioningTarget {
  if (environment === "CENTRALIZAP") {
    if (
      productCode !== undefined &&
      productCode !== null &&
      productCode !== ""
    ) {
      throw new Error(
        "Produto incompatível com o Centralizap.",
      );
    }

    return "CENTRALIZAP";
  }

  if (environment === "M1M_CONNECT") {
    if (
      typeof productCode !== "string" ||
      productCode.trim().toUpperCase() !== "SAUDE"
    ) {
      throw new Error(
        "Produto comercial inválido.",
      );
    }

    return "M1M_SAUDE";
  }

  throw new Error(
    "Ambiente administrativo não autorizado.",
  );
}