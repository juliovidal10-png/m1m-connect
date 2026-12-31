import { normalizarTelefoneBR } from "../../lib/m1m-formatacao-br";
import "server-only";
import { validarPagamentos } from "@/lib/saude-pagamentos";

import { randomBytes } from "node:crypto";

import {
  assinarSaudeGestao,
} from "@/services/admin/saude-gestao-assinatura.service";

export type SaudeGrupoEditavel =
  "clinica" | "assistente" | "horarios" | "profissionais" | "microsite" | "usuarios" | "whatsapp" | "pagamentos" | "convites";

export function isSaudeGrupoEditavel(g: unknown): g is SaudeGrupoEditavel {
  return typeof g === "string" && ["clinica","assistente","horarios","profissionais","microsite","usuarios","whatsapp","pagamentos","convites"].includes(g);
}

const limites = {
  clinica: {
    telefone: 15,
    whatsapp: 15,
    email: 254,
    endereco: 250,
    localizacao_url: 2048,
    site: 2048,
    instagram: 2048,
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


  if (grupo === "pagamentos") {
    if (!alteracoes || typeof alteracoes !== "object" || Array.isArray(alteracoes) || Object.keys(alteracoes).length!==1 || !Object.hasOwn(alteracoes,"configuracao")) throw Error("PAGAMENTOS_INVALIDOS");
    return {configuracao:JSON.stringify(validarPagamentos((alteracoes as Record<string,unknown>).configuracao))};
  }

  if (grupo === "convites") {
    if(!alteracoes || typeof alteracoes!=="object" || Array.isArray(alteracoes) || Object.keys(alteracoes).join(",")!=="usuario_id")throw new Error("CONVITE_INVALIDO");
    const id=(alteracoes as Record<string,unknown>).usuario_id;
    if(typeof id!=="string"||!/^[1-9][0-9]{0,8}$/.test(id))throw new Error("CONVITE_INVALIDO");
    return {usuario_id:id};
  }
  if (grupo === "usuarios") {
    if (!alteracoes || typeof alteracoes !== "object" || Array.isArray(alteracoes)) throw new Error("ALTERACOES_INVALIDAS");
    const entries=Object.entries(alteracoes), campo=entries[0]?.[0];
    if(entries.length!==1||!["novo_usuario","editar_usuario","status_usuario"].includes(campo)||typeof entries[0][1]!=="string"||entries[0][1].length>2048)throw new Error("CAMPO_NAO_AUTORIZADO");
    let r: any; try{r=JSON.parse(entries[0][1])}catch{throw new Error("USUARIO_INVALIDO")}
    const ks=campo==="novo_usuario"?["nome","email","perfil"]:campo==="editar_usuario"?["id","nome","email"]:["id","ativo"];
    const extras=campo==="status_usuario"?[]:campo==="novo_usuario"?["nome_exibicao","cargo","telefone","ativo"]:["nome_exibicao","cargo","telefone"];
    if(!r||typeof r!=="object"||Array.isArray(r)||!ks.every(k=>Object.hasOwn(r,k))||Object.keys(r).some(k=>![...ks,...extras].includes(k)))throw new Error("USUARIO_INVALIDO");
    if(campo!=="novo_usuario"&&(!Number.isSafeInteger(r.id)||r.id<1))throw new Error("USUARIO_INVALIDO");
    if(campo==="status_usuario"){if(![0,1].includes(r.ativo))throw new Error("STATUS_INVALIDO");}
    else {
      if(typeof r.nome!=="string"||!r.nome||r.nome!==r.nome.trim()||[...r.nome].length>150||/[\x00-\x1f\x7f]/.test(r.nome)||typeof r.email!=="string"||r.email.length>254||r.email!==r.email.trim()||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(r.email)||(campo==="novo_usuario"&&!["admin","recepcao"].includes(r.perfil)))throw new Error("USUARIO_INVALIDO");
      for(const [k,max] of [["nome_exibicao",120],["cargo",100]] as const)if(Object.hasOwn(r,k)&&(typeof r[k]!=="string"||[...r[k].trim()].length>max||/[\x00-\x1f\x7f]/.test(r[k])))throw new Error("DADOS_INVALIDOS");
      if(Object.hasOwn(r,"telefone")){if(typeof r.telefone!=="string")throw new Error("TELEFONE_INVALIDO");normalizarTelefoneBR(r.telefone);}
      if(Object.hasOwn(r,"ativo")&&![0,1].includes(r.ativo))throw new Error("STATUS_INVALIDO");
    }
    return {[campo]:entries[0][1]};
  }

  if (grupo === "whatsapp") {
    if(!alteracoes||typeof alteracoes!=="object"||Array.isArray(alteracoes)||Object.keys(alteracoes).length!==1||(alteracoes as Record<string,unknown>).acao!=="gerar_qr")throw new Error("ACAO_NAO_AUTORIZADA");
    return {acao:"gerar_qr"};
  }

  if (grupo === "microsite") {
    if (!alteracoes || typeof alteracoes !== "object" || Array.isArray(alteracoes)) throw new Error("ALTERACOES_INVALIDAS");
    const entradas = Object.entries(alteracoes);
    if (!entradas.length || entradas.some(([k,v]) => !["cor_principal","cor_secundaria","cor_suave"].includes(k) || typeof v !== "string" || !/^#[0-9A-Fa-f]{6}$/.test(v))) throw new Error("COR_INVALIDA");
    return Object.fromEntries(entradas.map(([k,v]) => [k,String(v).toUpperCase()]));
  }
  if (grupo === "horarios" || grupo === "profissionais") {
    if (!alteracoes || typeof alteracoes !== "object" || Array.isArray(alteracoes)) throw new Error("ALTERACOES_INVALIDAS");
    const entradas=Object.entries(alteracoes);
    const chave=grupo==="horarios"?(entradas[0]?.[0]==="disponibilidade"?"disponibilidade":"semana"):"registro";
    if (entradas.length!==1 || entradas[0][0]!==chave || typeof entradas[0][1]!=="string" || entradas[0][1].length>4096) throw new Error("CAMPO_NAO_AUTORIZADO");
    const raw=entradas[0][1];
    let d: any;
    try{d=JSON.parse(raw)}catch{throw new Error("JSON_INVALIDO")}
    if(!d||typeof d!=="object"||Array.isArray(d))throw new Error("DADOS_INVALIDOS");
    if(grupo==="horarios"&&chave==="disponibilidade"){
      const ks=["id","profissional_id","dia_semana","inicio","fim","ativo"];
      if(Object.keys(d).length!==ks.length||ks.some(k=>!Object.hasOwn(d,k))||!Number.isSafeInteger(d.id)||d.id<0||!Number.isSafeInteger(d.profissional_id)||d.profissional_id<1||!Number.isInteger(d.dia_semana)||d.dia_semana<1||d.dia_semana>7||![0,1].includes(d.ativo)||typeof d.inicio!=="string"||typeof d.fim!=="string"||!/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(d.inicio)||!/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(d.fim)||d.inicio>=d.fim)throw new Error("DISPONIBILIDADE_INVALIDA");
    } else if(grupo==="horarios"){
      if(Object.keys(d).length!==7)throw new Error("HORARIOS_INVALIDOS");
      for(let i=1;i<=7;i++){
        const x=d[i];
        if(!x||Object.keys(x).length!==5||!["0","1"].includes(x.aberto)||["inicio","fim","inicio2","fim2"].some(k=>typeof x[k]!=="string"||!/^$|^(?:[01]\d|2[0-3]):[0-5]\d$/.test(x[k])))throw new Error("HORARIOS_INVALIDOS");
        if(x.aberto==="0" && [x.inicio,x.fim,x.inicio2,x.fim2].some(Boolean))throw new Error("HORARIOS_INVALIDOS");
        if(x.aberto==="1" && (!x.inicio||!x.fim||x.inicio>=x.fim||Boolean(x.inicio2)!==Boolean(x.fim2)||(x.inicio2&&(x.inicio2>=x.fim2||x.inicio2<x.fim))))throw new Error("HORARIOS_INVALIDOS");
      }
    } else {
      const ks=["id","nome","especialidade","modelo_consulta","modelo_retorno","modelo_exame"];
      if(Object.keys(d).length!==ks.length||ks.some(k=>!Object.hasOwn(d,k))||!Number.isSafeInteger(d.id)||d.id<0)throw new Error("PROFISSIONAL_INVALIDO");
      for(const [k,max] of [["nome",150],["especialidade",120]] as const)if(typeof d[k]!=="string"||!d[k]||d[k]!==d[k].trim()||[...d[k]].length>max||/[\x00-\x1f\x7f]/.test(d[k]))throw new Error("PROFISSIONAL_INVALIDO");
      if(["modelo_consulta","modelo_retorno","modelo_exame"].some(k=>!["agendado","ordem_chegada"].includes(d[k])))throw new Error("MODALIDADE_INVALIDA");
    }
    return {[chave]:raw};
  }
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
          localizacao_url: 2048,
          site: 2048,
          instagram: 2048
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

    if (["site","instagram"].includes(campo) && valor && !canalOficialSaudeValido(campo,valor)) throw new Error("CANAL_OFICIAL_INVALIDO");
    resultado[campo] = valor;
  }

  return resultado;
}

export function canalOficialSaudeValido(campo: string, valor: string): boolean {
  if(valor==="")return true;
  if(valor.length>2048||!/^[\x21-\x7E]+$/.test(valor)||valor.includes("\\")||!/^https:\/\/[A-Za-z0-9.-]+(?:\/[^?#]*)?$/i.test(valor))return false;
  try {
    const u=new URL(valor), h=u.hostname.toLowerCase();
    if(u.protocol!=="https:"||u.username||u.password||u.port||u.search||u.hash||! /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(h))return false;
    if(campo==="instagram")return ["instagram.com","www.instagram.com"].includes(h)&&/^\/[A-Za-z0-9._]{1,30}\/?$/.test(u.pathname)&&!["accounts","explore","direct","reel","reels","p","stories"].includes(u.pathname.split("/")[1].toLowerCase());
    return campo==="site";
  }catch{return false}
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
