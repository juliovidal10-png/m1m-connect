import "server-only";
import { linkEntradaSaude, linkMicrositeSaude, micrositePortalDisponivel } from "./saude-convites-portal.service";

import { prisma } from "@/lib/prisma";

import {
  buildAdminCompanyScope,
} from "./admin-company-scope.service";

import {
  validarSaudeGestaoEndpoint,
  pagamentosSaudeDisponiveis,
  convitesSaudeDisponiveis,
} from "./saude-gestao-client.service";

export type SaudeVinculoRegistro = {
  id: string;
  companyId: string;
  active: boolean;
  provisioningStatus: string;
  provisionedAt: Date | null;
  operationalInstanceId: string | null;
  operationalUrl: string | null;
  provisioningRequestId: string | null;
  product: {
    code: string;
    active: boolean;
  };
  company: {
    id: string;
    name: string;
    active: boolean;
  };
};

export type SaudeVinculoOperacional = {
  companyId: string;
  companyName: string;
  companyProductId: string;
  instancia: string;
  operationalUrl: string;
  endpoint: string;
};

export function validarSaudeVinculo(
  companyId: string,
  registro: SaudeVinculoRegistro | null,
): SaudeVinculoOperacional {
  if (
    !registro ||
    registro.companyId !== companyId ||
    registro.company.id !== companyId ||
    registro.product.code !== "SAUDE"
  ) {
    throw new Error("VINCULO_NAO_AUTORIZADO");
  }

  if (
    !registro.active ||
    !registro.company.active ||
    !registro.product.active
  ) {
    throw new Error("VINCULO_INATIVO");
  }

  if (
    registro.provisioningStatus !== "READY" ||
    !registro.provisionedAt
  ) {
    throw new Error("PROVISIONAMENTO_PENDENTE");
  }

  const instancia = registro.operationalInstanceId;

  if (
    !instancia ||
    !/^[a-z0-9][a-z0-9-]{0,79}$/.test(instancia) ||
    !registro.operationalUrl ||
    !registro.provisioningRequestId
  ) {
    throw new Error("VINCULO_INCOMPLETO");
  }

  const url = new URL(registro.operationalUrl);

  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.port ||
    url.search ||
    url.hash ||
    url.pathname !== "/"
  ) {
    throw new Error("URL_OPERACIONAL_INVALIDA");
  }

  const endpoint = validarSaudeGestaoEndpoint(
    new URL("/api/gestao-tecnica.php", url).href,
  );

  return {
    companyId,
    companyName: registro.company.name,
    companyProductId: registro.id,
    instancia,
    operationalUrl: url.origin,
    endpoint: endpoint.href,
  };
}

export async function resolverSaudeVinculo(
  environment: string | null,
  companyId: string,
): Promise<SaudeVinculoOperacional> {
  if (environment !== "M1M_CONNECT") {
    throw new Error("AMBIENTE_NAO_AUTORIZADO");
  }

  if (
    typeof companyId !== "string" ||
    !/^[a-zA-Z0-9_-]{1,128}$/.test(companyId)
  ) {
    throw new Error("EMPRESA_INVALIDA");
  }

  const scope = buildAdminCompanyScope("M1M_CONNECT");

  const registro = await prisma.m1MCompanyProduct.findFirst({
    where: {
      companyId,
      product: {
        code: "SAUDE",
      },
      company: {
        AND: [
          { id: companyId },
          scope,
        ],
      },
    },
    select: {
      id: true,
      companyId: true,
      active: true,
      provisioningStatus: true,
      provisionedAt: true,
      operationalInstanceId: true,
      operationalUrl: true,
      provisioningRequestId: true,
      product: {
        select: {
          code: true,
          active: true,
        },
      },
      company: {
        select: {
          id: true,
          name: true,
          active: true,
        },
      },
    },
  });

  return validarSaudeVinculo(
    companyId,
    registro,
  );
}
export async function consultarEstadoComercialSaude(
  environment: string | null,
  companyId: string,
) {
  if (environment !== "M1M_CONNECT") {
    throw new Error("AMBIENTE_NAO_AUTORIZADO");
  }

  if (typeof companyId !== "string" || !/^[a-zA-Z0-9_-]{1,128}$/.test(companyId)) {
    throw new Error("EMPRESA_INVALIDA");
  }

  const scope = buildAdminCompanyScope("M1M_CONNECT");

  const registro = await prisma.m1MCompanyProduct.findFirst({
    where: {
      companyId,
      product: { code: "SAUDE" },
      company: { AND: [{ id: companyId }, scope] },
    },
    select: {
      id: true,
      companyId: true,
      active: true,
      provisioningStatus: true,
      provisionedAt: true,
      operationalInstanceId: true,
      operationalUrl: true,
      provisioningRequestId: true,
      product: { select: { code: true, active: true } },
      company: { select: { id: true, name: true, active: true } },
    },
  });

  if (!registro || registro.companyId !== companyId ||
      registro.company.id !== companyId || registro.product.code !== "SAUDE") {
    throw new Error("VINCULO_NAO_AUTORIZADO");
  }

  if (!registro.active || !registro.company.active || !registro.product.active) {
    throw new Error("VINCULO_INATIVO");
  }

  let operacionalDisponivel = false;
  let pagamentosDisponivel = false;
  let convitesDisponivel = false;
  let micrositePortal = false;

  if (registro.provisioningStatus === "READY") {
    try {
      const vinculo = validarSaudeVinculo(companyId, registro);
      operacionalDisponivel = true;
      pagamentosDisponivel = pagamentosSaudeDisponiveis(vinculo.endpoint,vinculo.instancia);
      convitesDisponivel = convitesSaudeDisponiveis(vinculo.endpoint,vinculo.instancia,companyId);
      micrositePortal=micrositePortalDisponivel(vinculo.endpoint,vinculo.instancia,companyId);
    } catch {
      // Incomplete READY must never enable operational forms.
    }
  }

  return {
    companyId,
    companyName: registro.company.name,
    productCode: "SAUDE" as const,
    provisioningStatus: registro.provisioningStatus,
    operacionalDisponivel,
    pagamentosDisponivel,
    convitesDisponivel,
    ...(convitesDisponivel?{linkEntrada:linkEntradaSaude()}:{}),
    ...(micrositePortal?{linkMicrosite:linkMicrositeSaude()}:{}),
  };
}