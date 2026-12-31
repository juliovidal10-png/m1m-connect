import "server-only";
import { linkConviteSaude } from "./saude-convites-portal.service";
import { convitesSaudeDisponiveis } from "./saude-gestao-client.service";

import {
  resolverSaudeVinculo,
} from "@/services/admin/saude-gestao-vinculo.service";

import {
  consultarSaudeGestao,
  gravarSaudeGestao,
} from "@/services/admin/saude-gestao-client.service";

import {
  validarEdicaoSaude,
} from "@/services/admin/saude-gestao-edicao.service";

import { isSaudeGestaoGrupo, type SaudeGestaoGrupo } from "./saude-gestao-assinatura.service";
import { isSaudeGrupoEditavel } from "./saude-gestao-edicao.service";
type Grupo = SaudeGestaoGrupo;

export function obterSegredoSaude(
  instancia: string,
): Buffer {
  if (
    instancia.length < 1 ||
    instancia.length > 80 ||
    /[^a-z0-9-]/.test(instancia) ||
    !/^[a-z0-9]/.test(instancia)
  ) {
    throw new Error("INSTANCIA_INVALIDA");
  }

  const registro =
    process.env.M1M_SAUDE_GESTAO_INSTANCE_KEYS;

  if (!registro || registro.length > 262144) {
    throw new Error("GESTAO_NAO_CONFIGURADA");
  }

  let mapa: unknown;

  try {
    mapa = JSON.parse(registro);
  } catch {
    throw new Error("GESTAO_NAO_CONFIGURADA");
  }

  if (
    !mapa ||
    typeof mapa !== "object" ||
    Array.isArray(mapa)
  ) {
    throw new Error("GESTAO_NAO_CONFIGURADA");
  }

  const chaves = mapa as Record<string, unknown>;

  if (!Object.hasOwn(chaves, instancia)) {
    throw new Error("INSTANCIA_NAO_CONFIGURADA");
  }

  const chave = chaves[instancia];

  if (
    typeof chave !== "string" ||
    chave.length !== 64 ||
    /[^a-f0-9]/.test(chave)
  ) {
    throw new Error("CHAVE_INVALIDA");
  }

  if (
    Object.entries(chaves).some(
      ([id, valor]) =>
        id !== instancia && valor === chave,
    )
  ) {
    throw new Error("CHAVE_COMPARTILHADA");
  }

  return Buffer.from(chave, "hex");
}

export async function lerConfiguracaoSaude(
  environment: string | null,
  companyId: string,
  grupo: Grupo,
) {
  if (environment !== "M1M_CONNECT") {
    throw new Error("AMBIENTE_NAO_AUTORIZADO");
  }

  if (
    companyId.length < 1 ||
    companyId.length > 128 ||
    /[^a-zA-Z0-9_-]/.test(companyId)
  ) {
    throw new Error("EMPRESA_INVALIDA");
  }

  if (!isSaudeGestaoGrupo(grupo)||grupo==="convites") {
    throw new Error("GRUPO_INVALIDO");
  }

  if (
    process.env.M1M_SAUDE_GESTAO_ENABLED !== "true"
  ) {
    throw new Error("GESTAO_DESABILITADA");
  }

  const vinculo = await resolverSaudeVinculo(
    environment,
    companyId,
  );

  const segredo = obterSegredoSaude(
    vinculo.instancia,
  );

  try {
    const dados = await consultarSaudeGestao({
      endpoint: vinculo.endpoint,
      instancia: vinculo.instancia,
      segredo,
    }, grupo);

    return {
      companyId: vinculo.companyId,
      companyName: vinculo.companyName,
      grupo,
      dados,
    };
  } finally {
    segredo.fill(0);
  }
}

export async function gravarConfiguracaoSaude(
  environment: string | null,
  companyId: string,
  grupo: Grupo,
  alteracoes: unknown,
) {
  if (environment !== "M1M_CONNECT") {
    throw new Error("AMBIENTE_NAO_AUTORIZADO");
  }

  if (
    companyId.length < 1 ||
    companyId.length > 128 ||
    /[^a-zA-Z0-9_-]/.test(companyId)
  ) {
    throw new Error("EMPRESA_INVALIDA");
  }

  if (!isSaudeGrupoEditavel(grupo)) {
    throw new Error("GRUPO_INVALIDO");
  }

  if (
    process.env.M1M_SAUDE_GESTAO_ENABLED !== "true" ||
    process.env.M1M_SAUDE_GESTAO_WRITE_ENABLED !== "true"
  ) {
    throw new Error("GRAVACAO_REMOTA_DESABILITADA");
  }

  const campos = validarEdicaoSaude(
    grupo,
    alteracoes,
  );

  const vinculo = await resolverSaudeVinculo(
    environment,
    companyId,
  );

  if(grupo==="convites"&&!convitesSaudeDisponiveis(vinculo.endpoint,vinculo.instancia,companyId))throw new Error("CONVITE_DESABILITADO");
  if (vinculo.companyId !== companyId) {
    throw new Error("VINCULO_DIVERGENTE");
  }

  const segredo = obterSegredoSaude(
    vinculo.instancia,
  );

  try {
    const dados = await gravarSaudeGestao(
      {
        endpoint: vinculo.endpoint,
        instancia: vinculo.instancia,
        segredo,
      },
      grupo,
      campos,
    );

    for (const [campo, valor] of Object.entries(campos)) {
      if (dados[campo] !== valor) {
        throw new Error("GRAVACAO_NAO_CONFIRMADA");
      }
    }

    return {
      companyId: vinculo.companyId,
      companyName: vinculo.companyName,
      grupo,
      dados:grupo==="convites"?{usuario_id:dados.usuario_id,link:linkConviteSaude(dados.token),expira_em:dados.expira_em}:dados,
    };
  } finally {
    segredo.fill(0);
  }
}