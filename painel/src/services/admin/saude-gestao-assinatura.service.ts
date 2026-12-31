import "server-only";

import {
  createHash,
  createHmac,
  randomBytes,
} from "node:crypto";

export type SaudeGestaoGrupo =
  | "clinica"
  | "assistente"
  | "microsite"
  | "profissionais"
  | "horarios"
  | "usuarios"
  | "whatsapp"
  | "pagamentos"
  | "convites";

export function isSaudeGestaoGrupo(g: unknown): g is SaudeGestaoGrupo {
  return typeof g === "string" && ["clinica","microsite","profissionais","horarios","usuarios","assistente","whatsapp","pagamentos","convites"].includes(g);
}

export type SaudeGestaoLeitura = {
  acao: "ler";
  grupo: SaudeGestaoGrupo;
};

export type SaudeGestaoSolicitacao = {
  instancia: string;
  requestId: string;
  timestamp: number;
  corpo: string;
  assinatura: string;
};

export function assinarSaudeGestao(
  segredo: Buffer,
  instancia: string,
  requestId: string,
  timestamp: number,
  corpo: string,
): string {
  if (segredo.length < 32) {
    throw new Error("SEGREDO_INSUFICIENTE");
  }

  if (!/^[a-z0-9][a-z0-9-]{0,79}$/.test(instancia)) {
    throw new Error("INSTANCIA_INVALIDA");
  }

  if (!/^[a-f0-9]{32}$/.test(requestId)) {
    throw new Error("REQUEST_ID_INVALIDO");
  }

  if (!Number.isSafeInteger(timestamp) || timestamp <= 0) {
    throw new Error("TIMESTAMP_INVALIDO");
  }

  const bytes = Buffer.byteLength(corpo, "utf8");

  if (bytes === 0 || bytes > 65536) {
    throw new Error("CORPO_INVALIDO");
  }

  const hashCorpo = createHash("sha256")
    .update(corpo, "utf8")
    .digest("hex");

  const mensagem = [
    "M1M-GESTAO-TECNICA-V1",
    "POST",
    instancia,
    requestId,
    String(timestamp),
    hashCorpo,
  ].join("\n");

  return createHmac("sha256", segredo)
    .update(mensagem, "utf8")
    .digest("hex");
}

export function prepararSaudeGestaoLeitura(
  segredo: Buffer,
  instancia: string,
  grupo: SaudeGestaoGrupo,
): SaudeGestaoSolicitacao {
  if (!isSaudeGestaoGrupo(grupo) || grupo === "convites") {
    throw new Error("GRUPO_NAO_AUTORIZADO");
  }

  const requestId = randomBytes(16).toString("hex");
  const timestamp = Math.floor(Date.now() / 1000);

  const dados: SaudeGestaoLeitura = {
    acao: "ler",
    grupo,
  };

  const corpo = JSON.stringify(dados);

  return {
    instancia,
    requestId,
    timestamp,
    corpo,
    assinatura: assinarSaudeGestao(
      segredo,
      instancia,
      requestId,
      timestamp,
      corpo,
    ),
  };
}