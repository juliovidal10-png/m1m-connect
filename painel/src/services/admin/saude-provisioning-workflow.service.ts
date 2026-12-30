import "server-only";

import { prisma } from "@/lib/prisma";
import { buildAdminCompanyScope } from "./admin-company-scope.service";
import { saudeProvisioningClient } from "./saude-provisioning-client.service";

export function validarInstalacaoSaude(
  instanceId: string,
  operationalUrl: string,
) {
  if (!/^[a-z0-9][a-z0-9-]{0,79}$/.test(instanceId)) {
    throw new Error("INSTANCIA_INVALIDA");
  }

  const url = new URL(operationalUrl);

  if (
    url.protocol !== "https:" ||
    !url.hostname.endsWith(".saude.m1mconnect.com.br") ||
    url.username ||
    url.password ||
    url.port ||
    url.search ||
    url.hash ||
    url.pathname !== "/"
  ) {
    throw new Error("URL_OPERACIONAL_INVALIDA");
  }

  return {
    instanceId,
    operationalUrl: url.origin,
  };
}

export async function continuarProvisionamentoSaude(
  companyId: string,
) {
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(companyId)) {
    throw new Error("EMPRESA_INVALIDA");
  }

  const scope = buildAdminCompanyScope("M1M_CONNECT");

  const registro = await prisma.m1MCompanyProduct.findFirst({
    where: {
      companyId,
      active: true,
      product: {
        code: "SAUDE",
        active: true,
      },
      company: {
        AND: [scope, { active: true }],
      },
    },
    include: {
      company: true,
    },
  });

  if (!registro || !registro.provisioningRequestId) {
    throw new Error("VINCULO_NAO_DISPONIVEL");
  }

  const requestId = registro.provisioningRequestId;

  if (registro.provisioningStatus === "READY") {
    if (
      !registro.provisionedAt ||
      !registro.operationalInstanceId ||
      !registro.operationalUrl
    ) {
      throw new Error("VINCULO_INCONSISTENTE");
    }

    return {
      status: "READY" as const,
      requestId,
      ...validarInstalacaoSaude(
        registro.operationalInstanceId,
        registro.operationalUrl,
      ),
    };
  }

  if (
    registro.provisioningStatus !== "PENDING" ||
    registro.operationalInstanceId ||
    registro.operationalUrl ||
    registro.provisionedAt
  ) {
    throw new Error("ESTADO_NAO_AUTORIZADO");
  }

  if (
    process.env.M1M_SAUDE_PROVISIONING_ENABLED !== "true"
  ) {
    return {
      status: "PENDING" as const,
      requestId,
    };
  }

  const administradores = await prisma.m1MUser.findMany({
    where: {
      companyId,
      role: "ADMIN",
      isPrimary: true,
      active: true,
      passwordHash: null,
    },
    take: 2,
    select: {
      name: true,
      email: true,
      phone: true,
    },
  });

  if (administradores.length !== 1) {
    throw new Error("ADMINISTRADOR_INCONSISTENTE");
  }

  const admin = administradores[0];
  const empresa = registro.company;

  const resposta = await saudeProvisioningClient.provision({
    version: "1",
    requestId,
    productCode: "SAUDE",
    company: {
      id: empresa.id,
      slug: empresa.slug,
      name: empresa.name,
      ...(empresa.email ? { email: empresa.email } : {}),
      ...(empresa.phone ? { phone: empresa.phone } : {}),
      ...(empresa.city ? { city: empresa.city } : {}),
      ...(empresa.state ? { state: empresa.state } : {}),
    },
    administrator: {
      name: admin.name,
      email: admin.email,
      ...(admin.phone ? { phone: admin.phone } : {}),
    },
  });

  if (resposta.requestId !== requestId) {
    throw new Error("RESPOSTA_DIVERGENTE");
  }

  if (resposta.status === 'ERROR') {
    return {
      status: 'ERROR' as const,
      requestId,
      errorCode: resposta.errorCode,
      retryable: resposta.retryable,
    };
  }

  if (resposta.status !== "READY") {
    return {
      status: "PENDING" as const,
      requestId,
    };
  }

  const instalacao = validarInstalacaoSaude(
    resposta.instanceId,
    resposta.operationalUrl,
  );

  const atualizado = await prisma.m1MCompanyProduct.updateMany({
    where: {
      id: registro.id,
      companyId,
      active: true,
      product: {
        code: "SAUDE",
        active: true,
      },
      company: {
        AND: [scope, { active: true }],
      },
      provisioningRequestId: requestId,
      provisioningStatus: "PENDING",
      operationalInstanceId: null,
      operationalUrl: null,
      provisionedAt: null,
    },
    data: {
      provisioningStatus: "READY",
      operationalInstanceId: instalacao.instanceId,
      operationalUrl: instalacao.operationalUrl,
      provisionedAt: new Date(),
    },
  });

  if (atualizado.count !== 1) {
    throw new Error("VINCULO_NAO_CONFIRMADO");
  }

  return {
    status: "READY" as const,
    requestId,
    ...instalacao,
  };
}