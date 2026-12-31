import "server-only";
import { portalSaudeDisponivel } from "./saude-convites-portal.service";
import { validarPagamentos } from "@/lib/saude-pagamentos";

import {
  prepararSaudeGestaoLeitura,
  type SaudeGestaoGrupo,
} from "./saude-gestao-assinatura.service";

import {
  prepararSaudeGestaoGravacao,
  validarEdicaoSaude,
  isSaudeGrupoEditavel,
} from "./saude-gestao-edicao.service";

type Transporte = typeof fetch;

export type SaudeGestaoDestino = {
  endpoint: string;
  instancia: string;
  segredo: Buffer;
};

export function validarSaudeGestaoEndpoint(
  endpoint: string,
): URL {
  const url = new URL(endpoint);

  const hostValido =
    url.hostname === "saude.m1mconnect.com.br" ||
    url.hostname.endsWith(".saude.m1mconnect.com.br");

  if (
    url.protocol !== "https:" ||
    !hostValido ||
    url.username ||
    url.password ||
    url.port ||
    url.search ||
    url.hash ||
    url.pathname !== "/api/gestao-tecnica.php"
  ) {
    throw new Error("ENDPOINT_NAO_AUTORIZADO");
  }

  return url;
}

function exigirGravacaoInstanciaAutorizada(
  url: URL,
  instancia: string,
  grupo: SaudeGestaoGrupo,
): void {
  const bruto = process.env.M1M_SAUDE_GESTAO_WRITE_BY_INSTANCE;
  if (!bruto || bruto.length > 262144) throw new Error("GRAVACAO_INSTANCIA_DESABILITADA");
  let mapa: unknown;
  try { mapa = JSON.parse(bruto); } catch { throw new Error("GRAVACAO_INSTANCIA_DESABILITADA"); }
  if (!mapa || typeof mapa !== "object" || Array.isArray(mapa) || !Object.hasOwn(mapa, instancia)) {
    throw new Error("GRAVACAO_INSTANCIA_DESABILITADA");
  }
  const registro = (mapa as Record<string, unknown>)[instancia];
  if (!registro || typeof registro !== "object" || Array.isArray(registro)) throw new Error("GRAVACAO_INSTANCIA_DESABILITADA");
  const { hostname, grupos } = registro as Record<string, unknown>;
  if (Object.keys(registro).length !== 2 || hostname !== url.hostname || !Array.isArray(grupos) ||
      grupos.some(g => !isSaudeGrupoEditavel(g)) || !grupos.includes(grupo)) {
    throw new Error("GRAVACAO_INSTANCIA_DESABILITADA");
  }
}
export function pagamentosSaudeDisponiveis(endpoint: string, instancia: string): boolean {
  if(process.env.M1M_SAUDE_GESTAO_ENABLED!=="true"||process.env.M1M_SAUDE_GESTAO_WRITE_ENABLED!=="true")return false;
  try { exigirGravacaoInstanciaAutorizada(validarSaudeGestaoEndpoint(endpoint),instancia,"pagamentos");return true; } catch { return false; }
}
export function convitesSaudeDisponiveis(endpoint:string,instancia:string,companyId?:string):boolean {
  if(!portalSaudeDisponivel(endpoint,instancia,companyId)||process.env.M1M_SAUDE_GESTAO_ENABLED!=="true"||process.env.M1M_SAUDE_GESTAO_WRITE_ENABLED!=="true")return false;
  try{exigirGravacaoInstanciaAutorizada(validarSaudeGestaoEndpoint(endpoint),instancia,"convites");return true;}catch{return false;}
}
function obterBasicInstanciaProtegida(
  url: URL,
  instancia: string,
): Record<string, string> {
  const bruto = process.env.M1M_SAUDE_GESTAO_BASIC_BY_INSTANCE;
  if (!bruto) return {};
  if (bruto.length > 262144) throw new Error("BASIC_INSTANCIAS_INVALIDO");

  let mapa: unknown;
  try {
    mapa = JSON.parse(bruto);
  } catch {
    throw new Error("BASIC_INSTANCIAS_INVALIDO");
  }
  if (!mapa || typeof mapa !== "object" || Array.isArray(mapa)) {
    throw new Error("BASIC_INSTANCIAS_INVALIDO");
  }
  const registro = mapa as Record<string, unknown>;
  if (!Object.hasOwn(registro, instancia)) return {};

  const entrada = registro[instancia];
  if (!entrada || typeof entrada !== "object" || Array.isArray(entrada)) {
    throw new Error("BASIC_INSTANCIA_INVALIDA");
  }
  const dados = entrada as Record<string, unknown>;
  const { hostname, username, password } = dados;
  if (
    Object.keys(dados).length !== 3 ||
    typeof hostname !== "string" ||
    hostname !== url.hostname ||
    typeof username !== "string" ||
    !username ||
    /[:\r\n\x00]/.test(username) ||
    typeof password !== "string" ||
    !password ||
    /[\r\n\x00]/.test(password)
  ) {
    throw new Error("BASIC_INSTANCIA_INVALIDA");
  }


  return {
    Authorization: "Basic " + Buffer.from(
      `${username}:${password}`,
      "utf8",
    ).toString("base64"),
  };
}
async function executarSaudeGestao(
  destino: SaudeGestaoDestino,
  grupo: SaudeGestaoGrupo,
  transporte: Transporte = fetch,
  alteracoes?: Record<string, string>,
): Promise<Record<string, unknown>> {
  if (
    process.env.M1M_SAUDE_GESTAO_ENABLED !== "true"
  ) {
    throw new Error("GESTAO_REMOTA_DESABILITADA");
  }

  const url = validarSaudeGestaoEndpoint(
    destino.endpoint,
  );

  if (grupo === "pagamentos" && !pagamentosSaudeDisponiveis(destino.endpoint,destino.instancia)) throw new Error("GRAVACAO_INSTANCIA_DESABILITADA");
  if(grupo==="convites"&&(!alteracoes||!convitesSaudeDisponiveis(destino.endpoint,destino.instancia)))throw new Error("CONVITE_DESABILITADO");
  if (alteracoes !== undefined) {
    if (!isSaudeGrupoEditavel(grupo)) throw new Error("GRUPO_NAO_AUTORIZADO");
    exigirGravacaoInstanciaAutorizada(url, destino.instancia, grupo);
  }

  const req = alteracoes === undefined
    ? prepararSaudeGestaoLeitura(
        destino.segredo,
        destino.instancia,
        grupo,
      )
    : prepararSaudeGestaoGravacao(
        destino.segredo,
        destino.instancia,
        grupo as import("./saude-gestao-edicao.service").SaudeGrupoEditavel,
        alteracoes,
      );

  const headersBasic: Record<string, string> = {};

  if (
    url.hostname ===
    "homologacao-comercial-27421213.saude.m1mconnect.com.br"
  ) {
    if (
      destino.instancia !==
      "homologacao-comercial-27421213"
    ) {
      throw new Error("INSTANCIA_HML_INVALIDA");
    }

    if (alteracoes !== undefined) {
      throw new Error("GRAVACAO_HML_DESABILITADA");
    }

    const usuario =
      process.env.M1M_SAUDE_GESTAO_HML_BASIC_USER;

    const senha =
      process.env.M1M_SAUDE_GESTAO_HML_BASIC_PASSWORD;

    if (
      !usuario ||
      !senha ||
      /[:\r\n]/.test(usuario) ||
      /[\r\n]/.test(senha)
    ) {
      throw new Error("AUTENTICACAO_HML_INDISPONIVEL");
    }

    headersBasic.Authorization =
      "Basic " +
      Buffer.from(
        `${usuario}:${senha}`,
        "utf8",
      ).toString("base64");
  } else {
    Object.assign(
      headersBasic,
      obterBasicInstanciaProtegida(
        url,
        destino.instancia,

      ),
    );
  }

  const resposta = await transporte(url, {
    method: "POST",
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
    headers: {
      "Content-Type": "application/json",
      "Accept": "application/json",
      "X-M1M-Instance": req.instancia,
      "X-M1M-Request-Id": req.requestId,
      "X-M1M-Timestamp": String(req.timestamp),
      "X-M1M-Signature": req.assinatura,
      ...headersBasic,
    },
    body: req.corpo,
  });

  if (!resposta.ok) {
    throw new Error("GESTAO_REMOTA_INDISPONIVEL");
  }

  const tipo = resposta.headers.get("content-type") ?? "";

  if (!/^application\/json(?:\s*;|$)/i.test(tipo)) {
    throw new Error("RESPOSTA_INVALIDA");
  }

  const leitor = resposta.body?.getReader();

  if (!leitor) {
    throw new Error("RESPOSTA_INVALIDA");
  }

  const partes: Uint8Array[] = [];
  let tamanho = 0;

  try {
    while (true) {
      const { done, value } = await leitor.read();

      if (done) break;

      tamanho += value.byteLength;

      if (tamanho > 65536) {
        await leitor.cancel();
        throw new Error("RESPOSTA_EXCEDIDA");
      }

      partes.push(value);
    }
  } finally {
    leitor.releaseLock();
  }

  const resultado = JSON.parse(
    Buffer.concat(partes).toString("utf8"),
  );

  if (
    !resultado ||
    resultado.versao !== 1 ||
    resultado.status !== "APROVADO" ||
    resultado.instancia !== req.instancia ||
    resultado.requestId !== req.requestId ||
    resultado.grupo !== grupo ||
    !resultado.dados ||
    typeof resultado.dados !== "object" ||
    Array.isArray(resultado.dados)
  ) {
    throw new Error("RESPOSTA_DIVERGENTE");
  }

  const permitidos = grupo === "clinica"
    ? [
        "nome", "slogan", "telefone", "whatsapp",
        "email", "endereco", "localizacao_url",
        "horarios", "horarios_semanais",
      ]
    : grupo === "assistente" ? ["nome","saudacao","informacoes","orientacoes"]
    : grupo === "microsite" ? ["nome","slogan","telefone","whatsapp","email","endereco","localizacao_url","logo","foto","cor_principal","cor_secundaria","cor_suave"]
    : grupo === "profissionais" ? ["registros","registro"]
    : grupo === "horarios" ? ["semana","resumo","disponibilidades","profissionais","disponibilidade"]
    : grupo === "pagamentos" ? ["configuracao"]
    : grupo === "convites" ? ["usuario_id","token","expira_em"]
    : grupo === "usuarios" ? (alteracoes ? ["registros",Object.keys(alteracoes)[0]] : ["registros"])
    : (alteracoes ? ["instancia","estado","configurado","acao","qr"] : ["instancia","estado","configurado"]);


  const campos = Object.keys(resultado.dados);
  // Hosts de Saúde já implantados podem ainda usar o contrato anterior.
  // Aceitar apenas o par novo completo, sem relaxar a validação dos demais campos.
  if (grupo === "clinica" && (campos.includes("site") || campos.includes("instagram"))) {
    permitidos.push("site", "instagram");
  }

  if (
    campos.length !== permitidos.length ||
    campos.some((campo) => !permitidos.includes(campo))
  ) {
    throw new Error("CAMPOS_DIVERGENTES");
  }

  for (const campo of permitidos) {
    const valor = resultado.dados[campo];

    if (campo === "horarios_semanais") {
      if (
        !valor ||
        typeof valor !== "object" ||
        Array.isArray(valor) ||
        Object.keys(valor).length !== 7
      ) {
        throw new Error("HORARIOS_INVALIDOS");
      }

      for (let dia = 1; dia <= 7; dia++) {
        const registro = valor[String(dia)];

        if (
          !registro ||
          typeof registro !== "object" ||
          Object.keys(registro).length !== 5 ||
          !["0", "1"].includes(registro.aberto) ||
          ["inicio", "fim", "inicio2", "fim2"]
            .some((chave) =>
              typeof registro[chave] !== "string" ||
              !/^(?:[01]\d|2[0-3]):[0-5]\d$|^$/
                .test(registro[chave])
            )
        ) {
          throw new Error("HORARIOS_INVALIDOS");
        }
      }
    } else if (typeof valor !== "string") {
      throw new Error("CAMPO_INVALIDO");
    }
  }

  if(grupo==="pagamentos")validarPagamentos(resultado.dados.configuracao);
  if(grupo==="convites"){
    const {usuario_id,token,expira_em}=resultado.dados;
    const now=Math.floor(Date.now()/1000);
    if(usuario_id!==alteracoes?.usuario_id||!/^[a-f0-9]{64}$/.test(token)||!/^[1-9][0-9]{0,11}$/.test(expira_em)||Number(expira_em)<=now||Number(expira_em)>now+72*3600+120)throw new Error("CONVITE_INVALIDO");
  }
  if(grupo==="whatsapp"&&alteracoes){
    const qr=resultado.dados.qr;
    if(typeof qr!=="string"||(qr!==""&&(!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(qr)||qr.length>60000)))throw new Error("QR_INVALIDO");
  }
  return resultado.dados;
}

export async function consultarSaudeGestao(
  destino: SaudeGestaoDestino,
  grupo: SaudeGestaoGrupo,
  transporte: Transporte = fetch,
): Promise<Record<string, unknown>> {
  return executarSaudeGestao(
    destino,
    grupo,
    transporte,
  );
}

export async function gravarSaudeGestao(
  destino: SaudeGestaoDestino,
  grupo: SaudeGestaoGrupo,
  alteracoes: unknown,
  transporte: Transporte = fetch,
): Promise<Record<string, unknown>> {
  if (
    process.env.M1M_SAUDE_GESTAO_ENABLED !== "true" ||
    process.env.M1M_SAUDE_GESTAO_WRITE_ENABLED !== "true"
  ) {
    throw new Error("GRAVACAO_REMOTA_DESABILITADA");
  }

  if (!isSaudeGrupoEditavel(grupo)) throw new Error("GRUPO_NAO_AUTORIZADO");
  const dados = validarEdicaoSaude(
    grupo,
    alteracoes,
  );

  return executarSaudeGestao(
    destino,
    grupo,
    transporte,
    dados,
  );
}