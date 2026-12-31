import { consultarEstadoComercialSaude } from "@/services/admin/saude-gestao-vinculo.service";
import "server-only";
import { isSaudeGestaoGrupo } from "@/services/admin/saude-gestao-assinatura.service";
import { isSaudeGrupoEditavel } from "@/services/admin/saude-gestao-edicao.service";

import {
  NextRequest,
  NextResponse,
} from "next/server";

import {
  adminAuthService,
} from "@/services/admin/admin-auth.service";

import {
  resolveAdminEnvironment,
} from "@/services/admin/admin-environment.service";

import {
  resolverSaudeVinculo,
} from "@/services/admin/saude-gestao-vinculo.service";

import {
  lerConfiguracaoSaude,
  gravarConfiguracaoSaude,
} from "@/services/admin/saude-gestao-integracao.service";

import {
  validarRequisicaoEdicaoSaude,
} from "@/services/admin/saude-gestao-requisicao.service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function responder(
  dados: Record<string, unknown>,
  status: number,
) {
  return NextResponse.json(dados, {
    status,
    headers: {
      "Cache-Control": "no-store, private",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export async function GET(request: NextRequest) {
  const host = request.headers.get("host");

  const environment = resolveAdminEnvironment(
    host?.trim().replace(/:443$/, ""),
  );

  if (environment !== "M1M_CONNECT") {
    return responder(
      { error: "AMBIENTE_NAO_AUTORIZADO" },
      403,
    );
  }

  if (!adminAuthService.isAuthorizedRequest(request)) {
    return responder(
      { error: "SESSAO_NAO_AUTORIZADA" },
      401,
    );
  }

  const parametros =
    request.nextUrl.searchParams;

  const estadoParams = request.nextUrl.searchParams;

  if (estadoParams.has("visao")) {
    const ids = estadoParams.getAll("companyId");
    const visoes = estadoParams.getAll("visao");

    if (
      ids.length !== 1 ||
      visoes.length !== 1 ||
      visoes[0] !== "estado" ||
      Array.from(estadoParams.keys()).some(
        chave => chave !== "companyId" && chave !== "visao",
      ) ||
      !/^[a-zA-Z0-9_-]{1,128}$/.test(ids[0])
    ) {
      return responder({ error: "PARAMETROS_INVALIDOS" }, 400);
    }

    try {
      const estado = await consultarEstadoComercialSaude(environment, ids[0]);
      return responder(estado, 200);
    } catch (erro) {
      const codigo = erro instanceof Error ? erro.message : "";

      if (codigo === "VINCULO_NAO_AUTORIZADO") {
        return responder({ error: "EMPRESA_NAO_DISPONIVEL" }, 404);
      }

      if (codigo === "VINCULO_INATIVO") {
        return responder({ error: "IMPLANTACAO_NAO_DISPONIVEL" }, 409);
      }

      return responder({ error: "GESTAO_TECNICA_INDISPONIVEL" }, 503);
    }
  }
  const empresas =
    parametros.getAll("companyId");

  if (
    empresas.length !== 1 ||
    Array.from(parametros.keys()).some(
      chave => chave !== "companyId" && chave !== "grupo",
    )
  ) {
    return responder(
      { error: "PARAMETROS_INVALIDOS" },
      400,
    );
  }

  const companyId = empresas[0];

  const grupos = parametros.getAll("grupo");

  if (
    grupos.length > 1 ||
    (
      grupos.length === 1 &&
      (!isSaudeGestaoGrupo(grupos[0])||grupos[0]==="convites")
    )
  ) {
    return responder(
      { error: "GRUPO_INVALIDO" },
      400,
    );
  }

  const grupo = grupos[0];

  if (
    companyId.length < 1 ||
    companyId.length > 128 ||
    /[^a-zA-Z0-9_-]/.test(companyId)
  ) {
    return responder(
      { error: "EMPRESA_INVALIDA" },
      400,
    );
  }

  try {
    if (isSaudeGestaoGrupo(grupo)) {
      const configuracao = await lerConfiguracaoSaude(
        environment,
        companyId,
        grupo,
      );

      return responder(configuracao, 200);
    }

    const vinculo = await resolverSaudeVinculo(
      environment,
      companyId,
    );

    return responder({
      companyId: vinculo.companyId,
      companyName: vinculo.companyName,
      productCode: "SAUDE",
      vinculacao: "READY",
    }, 200);
  } catch (erro) {
    const codigo =
      erro instanceof Error
        ? erro.message
        : "";

    if (codigo === "VINCULO_NAO_AUTORIZADO") {
      return responder(
        { error: "EMPRESA_NAO_DISPONIVEL" },
        404,
      );
    }

    if ([
      "VINCULO_INATIVO",
      "PROVISIONAMENTO_PENDENTE",
      "VINCULO_INCOMPLETO",
    ].includes(codigo)) {
      return responder(
        { error: "IMPLANTACAO_NAO_DISPONIVEL" },
        409,
      );
    }

    return responder(
      { error: "GESTAO_TECNICA_INDISPONIVEL" },
      503,
    );
  }
}

export async function POST(
  request: Parameters<typeof GET>[0],
) {
  const host = request.headers.get("host");
  const environment = resolveAdminEnvironment(
    host?.trim().replace(/:443$/, ""),
  );

  if (environment !== "M1M_CONNECT") {
    return responder(
      { error: "AMBIENTE_NAO_AUTORIZADO" },
      403,
    );
  }

  if (
    request.headers.has("authorization") ||
    request.headers.has("x-m1m-admin-key")
  ) {
    return responder(
      { error: "AUTENTICACAO_NAO_PERMITIDA" },
      403,
    );
  }

  const sessao =
    request.cookies.get("m1m_admin_session");

  if (!sessao?.value) {
    return responder(
      { error: "SESSAO_NAO_AUTORIZADA" },
      401,
    );
  }

  const autorizado =
    await adminAuthService.isAuthorizedRequest(request);

  if (autorizado !== true) {
    return responder(
      { error: "SESSAO_NAO_AUTORIZADA" },
      401,
    );
  }

  if (new URL(request.url).search !== "") {
    return responder(
      { error: "PARAMETROS_INVALIDOS" },
      400,
    );
  }

  let entrada: Awaited<
    ReturnType<typeof validarRequisicaoEdicaoSaude>
  >;

  try {
    entrada = await validarRequisicaoEdicaoSaude(
      request,
      environment,
      autorizado,
    );
  } catch (erro) {
    const codigo =
      erro instanceof Error ? erro.message : "";

    if (
      codigo === "ORIGEM_NAO_AUTORIZADA" ||
      codigo === "ACAO_NAO_AUTORIZADA"
    ) {
      return responder(
        { error: "REQUISICAO_NAO_AUTORIZADA" },
        403,
      );
    }

    if (codigo === "CORPO_EXCEDIDO") {
      return responder(
        { error: "CORPO_EXCEDIDO" },
        413,
      );
    }

    return responder(
      { error: "ALTERACOES_INVALIDAS" },
      400,
    );
  }

  const grupo = entrada.grupo;

  if (!isSaudeGrupoEditavel(grupo)) {
    return responder(
      { error: "GRUPO_INVALIDO" },
      400,
    );
  }

  if (
    process.env.M1M_SAUDE_GESTAO_ENABLED !== "true" ||
    process.env.M1M_SAUDE_GESTAO_WRITE_ENABLED !== "true" ||
    process.env.M1M_SAUDE_GESTAO_WRITE_API_ENABLED !== "true"
  ) {
    return responder(
      { error: "GRAVACAO_INDISPONIVEL" },
      503,
    );
  }

  try {
    const resultado = await gravarConfiguracaoSaude(
      environment,
      entrada.companyId,
      grupo,
      entrada.alteracoes,
    );

    if (
      resultado.companyId !== entrada.companyId ||
      resultado.grupo !== grupo
    ) {
      return responder(
        { error: "GRAVACAO_NAO_CONFIRMADA" },
        502,
      );
    }

    return responder(resultado, 200);
  } catch {
    return responder(
      { error: "GRAVACAO_NAO_CONFIRMADA" },
      503,
    );
  }
}