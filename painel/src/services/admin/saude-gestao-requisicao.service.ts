import "server-only";

import {
  validarEdicaoSaude,
  isSaudeGrupoEditavel,
} from "./saude-gestao-edicao.service";

const ORIGEM_ADMIN =
  "https://painel.m1mconnect.com.br";

const LIMITE_CORPO = 16384;

export async function validarRequisicaoEdicaoSaude(
  request: Request,
  environment: string | null,
  autorizado: boolean,
) {
  if (environment !== "M1M_CONNECT") {
    throw new Error("AMBIENTE_NAO_AUTORIZADO");
  }

  if (autorizado !== true) {
    throw new Error("SESSAO_NAO_AUTORIZADA");
  }

  if (request.method !== "POST") {
    throw new Error("METODO_INVALIDO");
  }

  if (
    request.headers.get("origin") !== ORIGEM_ADMIN ||
    request.headers.get("sec-fetch-site") !== "same-origin"
  ) {
    throw new Error("ORIGEM_NAO_AUTORIZADA");
  }

  if (
    request.headers.get("x-m1m-admin-action") !==
      "saude-gestao-edicao-v1"
  ) {
    throw new Error("ACAO_NAO_AUTORIZADA");
  }

  const tipo =
    request.headers.get("content-type") ?? "";

  if (
    !/^application\/json(?:\s*;\s*charset=utf-8)?$/i
      .test(tipo)
  ) {
    throw new Error("CONTEUDO_INVALIDO");
  }

  const comprimento =
    request.headers.get("content-length");

  if (
    comprimento !== null &&
    (
      !/^[0-9]+$/.test(comprimento) ||
      Number(comprimento) > LIMITE_CORPO
    )
  ) {
    throw new Error("CORPO_EXCEDIDO");
  }

  const leitor = request.body?.getReader();

  if (!leitor) {
    throw new Error("CORPO_INVALIDO");
  }

  const partes: Uint8Array[] = [];
  let tamanho = 0;

  try {
    while (true) {
      const { done, value } = await leitor.read();

      if (done) break;

      tamanho += value.byteLength;

      if (tamanho > LIMITE_CORPO) {
        await leitor.cancel();
        throw new Error("CORPO_EXCEDIDO");
      }

      partes.push(value);
    }
  } finally {
    leitor.releaseLock();
  }

  let corpo: unknown;

  try {
    const texto = new TextDecoder(
      "utf-8",
      { fatal: true },
    ).decode(Buffer.concat(partes));

    corpo = JSON.parse(texto);
  } catch {
    throw new Error("JSON_INVALIDO");
  }

  if (
    !corpo ||
    typeof corpo !== "object" ||
    Array.isArray(corpo)
  ) {
    throw new Error("CORPO_INVALIDO");
  }

  const dados = corpo as Record<string, unknown>;

  const permitidos = [
    "companyId",
    "grupo",
    "alteracoes",
  ];

  const campos = Object.keys(dados);

  if (
    campos.length !== permitidos.length ||
    campos.some(campo => !permitidos.includes(campo))
  ) {
    throw new Error("CAMPOS_INVALIDOS");
  }

  const companyId = dados.companyId;
  const grupo = dados.grupo;

  if (
    typeof companyId !== "string" ||
    companyId.length < 1 ||
    companyId.length > 128 ||
    /[^a-zA-Z0-9_-]/.test(companyId)
  ) {
    throw new Error("EMPRESA_INVALIDA");
  }

  if (!isSaudeGrupoEditavel(grupo)) {
    throw new Error("GRUPO_INVALIDO");
  }

  const alteracoes = validarEdicaoSaude(
    grupo,
    dados.alteracoes,
  );

  return {
    companyId,
    grupo,
    alteracoes,
  };
}