import { normalizarTelefoneBR } from "../../lib/m1m-formatacao-br";
import "server-only";

import { randomBytes } from "node:crypto";

import {
  assinarSaudeGestao,
} from "@/services/admin/saude-gestao-assinatura.service";

export type SaudeGrupoEditavel =
  "clinica" | "assistente";

const limites = {
  clinica: {
    telefone: 15,
    whatsapp: 15,
    email: 254,
    endereco: 250,
    localizacao_url: 2048,
  },
  assistente: {
    nome: 100,
    saudacao: 500,
    informacoes: 1000,
    orientacoes: 1000,
  },
} as const;

export function validarEdicaoSaude(
  grupo: SaudeGrupoEditavel,
  alteracoes: unknown,
): Record<string, string> {

  return validarCamposSaudeBR(grupo, alteracoes);

}

export function prepararSaudeGestaoGravacao(
  segredo: Buffer,
  instancia: string,
  grupo: SaudeGrupoEditavel,
  alteracoes: unknown,
) {
  if (
    instancia.length < 1 ||
    instancia.length > 80 ||
    /[^a-z0-9-]/.test(instancia) ||
    !/^[a-z0-9]/.test(instancia)
  ) {
    throw new Error("INSTANCIA_INVALIDA");
  }

  const dados = validarEdicaoSaude(
    grupo,
    alteracoes,
  );

  const requestId =
    randomBytes(16).toString("hex");

  const timestamp =
    Math.floor(Date.now() / 1000);

  const corpo = JSON.stringify({
    acao: "salvar",
    grupo,
    alteracoes: dados,
  });

  const assinatura = assinarSaudeGestao(
    segredo,
    instancia,
    requestId,
    timestamp,
    corpo,
  );

  return {
    instancia,
    requestId,
    timestamp,
    corpo,
    assinatura,
  };
}

function validarCamposSaudeBR(
  grupo: string,
  alteracoes: unknown
): Record<string, string> {
  const limites: Record<string, number> =
    grupo === "clinica"
      ? {
          telefone: 15,
          whatsapp: 15,
          email: 254,
          endereco: 250,
          localizacao_url: 2048
        }
      : grupo === "assistente"
      ? {
          nome: 100,
          saudacao: 500,
          informacoes: 1000,
          orientacoes: 1000
        }
      : {};

  if (
    !alteracoes ||
    typeof alteracoes !== "object" ||
    Array.isArray(alteracoes)
  ) {
    throw new Error("ALTERACOES_INVALIDAS");
  }

  const entradas = Object.entries(alteracoes);

  if (!entradas.length) {
    throw new Error("ALTERACOES_INVALIDAS");
  }

  const resultado: Record<string, string> = {};

  for (const [campo, entrada] of entradas) {
    if (
      !Object.prototype.hasOwnProperty.call(limites, campo) ||
      typeof entrada !== "string"
    ) {
      throw new Error("CAMPO_NAO_AUTORIZADO");
    }

    let valor = entrada.trim();

    if (campo === "telefone" || campo === "whatsapp") {
      valor = normalizarTelefoneBR(valor, campo);
    }

    if (
      [...valor].length > limites[campo] ||
      /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/.test(valor)
    ) {
      throw new Error("VALOR_INVALIDO");
    }

    if (
      (campo === "nome" || campo === "saudacao") &&
      !valor
    ) {
      throw new Error("VALOR_OBRIGATORIO");
    }

    if (
      campo === "email" &&
      valor &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valor)
    ) {
      throw new Error("EMAIL_INVALIDO");
    }

    if (
      campo === "localizacao_url" &&
      valor &&
      !localizacaoSaudeValida(valor)
    ) {
      throw new Error("LOCALIZACAO_INVALIDA");
    }

    resultado[campo] = valor;
  }

  return resultado;
}

function localizacaoSaudeValida(valor: string): boolean {
  if (
    valor.length > 2048 ||
    /[\x00-\x20\x7F]/.test(valor) ||
    valor.includes(String.fromCharCode(92))
  ) {
    return false;
  }

  try {
    const u = new URL(valor);

    if (
      u.protocol !== "https:" ||
      u.username || u.password || u.port ||
      /^https:\/\/[^/?#]+:\d+/i.test(valor)
    ) {
      return false;
    }

    const host = u.hostname.toLowerCase();

    if (host === "maps.app.goo.gl") {
      return /^\/[A-Za-z0-9_-]+\/?$/.test(u.pathname);
    }

    if (host === "goo.gl") {
      return /^\/maps\/[A-Za-z0-9_-]+\/?$/.test(u.pathname);
    }

    const permitidos = [
      "google.com",
      "www.google.com",
      "google.com.br",
      "www.google.com.br",
      "maps.google.com",
      "maps.google.com.br"
    ];

    if (!permitidos.includes(host)) return false;

    if (/^\/maps(?:\/|$)/.test(u.pathname)) {
      return true;
    }

    return (
      ["maps.google.com", "maps.google.com.br"].includes(host) &&
      u.pathname === "/" &&
      u.search.length > 1
    );
  } catch {
    return false;
  }
}
