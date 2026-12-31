"use client";

import Pagamentos from "./pagamentos";
import FormularioConfiguracao from "./formulario-configuracao";
import ModulosOperacionais from "./modulos-operacionais";
import type { SaudeGestaoGrupo } from "@/services/admin/saude-gestao-assinatura.service";
const grupos: SaudeGestaoGrupo[] = ["clinica","microsite","profissionais","horarios","usuarios","assistente","whatsapp","pagamentos"];

import { useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";

type Empresa = {
  companyId: string;
  companyName: string;
  productCode: "SAUDE";
  provisioningStatus: string;
  operacionalDisponivel: boolean;
  pagamentosDisponivel?: boolean;
  convitesDisponivel?: boolean;
  linkEntrada?: string;
  linkMicrosite?: string;
};

const secoes = [
  {
    titulo: "Clínica e identidade",
    descricao: "Dados institucionais, marca e identidade visual.",
    campos: ["Nome da clínica", "Slogan", "Logo", "Foto", "Cores", "Contatos", "Endereço"],
  },
  {
    titulo: "Microsite",
    descricao: "Apresentação, especialidades e serviços.",
    campos: ["Apresentação", "Especialidades", "Serviços", "Localização"],
  },
  {
    titulo: "Profissionais",
    descricao: "Equipe e especialidades da clínica.",
    campos: ["Nome", "Especialidade", "Situação"],
  },
  {
    titulo: "Horários e disponibilidades",
    descricao: "Funcionamento e disponibilidade profissional.",
    campos: ["Horário geral", "Disponibilidade individual"],
  },
  {
    titulo: "Usuários e permissões",
    descricao: "Administrador e equipe de recepção.",
    campos: ["Administrador", "Recepcionistas", "Permissões"],
  },
  {
    titulo: "Assistente de IA",
    descricao: "Identidade, saudação e orientações.",
    campos: ["Nome", "Saudação", "Informações", "Orientações"],
  },
  {
    titulo: "WhatsApp",
    descricao: "Configuração da instância individual.",
    campos: ["Instância", "Conexão", "Modo de atendimento"],
  },
  {titulo:"Pagamentos",descricao:"Formas aceitas, dados bancários e orientações financeiras.",campos:["Formas aceitas","Dados PIX","Dados bancários"]},
];

export default function GerenciarSaudePage() {
  const params = useParams<{ companyId: string }>();
  const companyId = params.companyId;

  const [empresa, setEmpresa] =
    useState<Empresa | null>(null);

  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");
  const [secao, setSecao] = useState<number | null>(null);
  const detalheRef = useRef<HTMLElement>(null);
  const telaRef = useRef<HTMLElement>(null);

  useEffect(() => {
    telaRef.current?.scrollTo({ top: 0, behavior: "instant" });
    if (secao === null) return;
    const detalhe = detalheRef.current;
    if (!detalhe) return;
    detalhe.focus({ preventScroll: true });

  }, [secao]);

  const [configuracao, setConfiguracao] =
    useState<{
      companyId: string;
      grupo: SaudeGestaoGrupo;
      dados: Record<string, unknown>;
    } | null>(null);

  const [configCarregando, setConfigCarregando] =
    useState(false);

  const [configErro, setConfigErro] =
    useState("");

  useEffect(() => {
    const controller = new AbortController();

    setEmpresa(null);
    setErro("");
    setSecao(null);
    setCarregando(true);

    async function carregar() {
      try {
        const resposta = await fetch(
          "/api/admin/saude/gestao?companyId=" +
          encodeURIComponent(companyId) + "&visao=estado",
          {
            cache: "no-store",
            credentials: "same-origin",
            signal: controller.signal,
          },
        );

        if (resposta.status === 401) {
          throw new Error("Sessão administrativa necessária.");
        }

        if (resposta.status === 409) {
          throw new Error("Implantação operacional ainda indisponível.");
        }

        if (!resposta.ok) {
          throw new Error("Empresa ou gerenciamento indisponível.");
        }

        const dados = await resposta.json();

        if (
          dados.companyId !== companyId ||
          dados.productCode !== "SAUDE" ||
          typeof dados.provisioningStatus !== "string" ||
          typeof dados.operacionalDisponivel !== "boolean" ||
          (dados.operacionalDisponivel && dados.provisioningStatus !== "READY") ||
          typeof dados.companyName !== "string"
        ) {
          throw new Error("Vinculação operacional inválida.");
        }

        if (!controller.signal.aborted) {
          setEmpresa(dados);
        }
      } catch (e) {
        if (!controller.signal.aborted) {
          setErro(
            e instanceof Error
              ? e.message
              : "Falha ao consultar a implantação.",
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setCarregando(false);
        }
      }
    }

    void carregar();
    return () => controller.abort();
  }, [companyId]);

  useEffect(() => {
    const controller = new AbortController();

    setConfiguracao(null);
    setConfigErro("");
    setConfigCarregando(false);

    if (
      !empresa ||
      !empresa.operacionalDisponivel ||
      empresa.companyId !== companyId ||
      secao === null
    ) {
      return () => controller.abort();
    }

    const grupo =
      grupos[secao];

    setConfigCarregando(true);

    async function carregarConfiguracao() {
      try {
        const resposta = await fetch(
          "/api/admin/saude/gestao?" +
          new URLSearchParams({
            companyId,
            grupo,
          }).toString(),
          {
            cache: "no-store",
            credentials: "same-origin",
            signal: controller.signal,
          },
        );

        if (!resposta.ok) {
          throw new Error(
            "A configuração operacional ainda não está disponível.",
          );
        }

        const retorno = await resposta.json();

        if (
          retorno.companyId !== companyId ||
          retorno.grupo !== grupo ||
          !retorno.dados ||
          typeof retorno.dados !== "object" ||
          Array.isArray(retorno.dados)
        ) {
          throw new Error(
            "Resposta de configuração inválida.",
          );
        }

        if (!controller.signal.aborted) {
          setConfiguracao({
            companyId,
            grupo,
            dados: retorno.dados,
          });
        }
      } catch (e) {
        if (!controller.signal.aborted) {
          setConfigErro(
            e instanceof Error
              ? e.message
              : "Falha ao consultar configuração.",
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setConfigCarregando(false);
        }
      }
    }

    void carregarConfiguracao();

    return () => controller.abort();
  }, [companyId, empresa, secao]);

  return (
    <main ref={telaRef} className="h-dvh min-h-0 overflow-y-auto bg-[#F4F8F6] text-[#073F37]">
      <header className="bg-[#073F37] px-6 py-5 text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-white/70">
              M1M Connect Admin
            </p>
            <h1 className="mt-1 text-xl font-bold">
              Gerenciamento M1M Saúde
            </h1>
          </div>
          <a href="/m1m-admin"
            className="rounded-xl border border-white/30 px-4 py-2 text-sm font-semibold">
            Voltar ao painel
          </a>
        </div>
      </header>

      <section className="mx-auto max-w-6xl px-6 py-8">
        {carregando && (
          <p role="status">Consultando implantação...</p>
        )}

        {erro && (
          <div role="alert"
            className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="font-bold">Gerenciamento indisponível</h2>
            <p className="mt-2 text-sm">{erro}</p>
          </div>
        )}

        {!carregando && !erro &&
          empresa && empresa.companyId === companyId && (
          <>
            <div className="rounded-2xl border border-[#D6E7DF] bg-white p-6">
              <p className="text-xs font-bold uppercase tracking-wider text-[#006B4E]">
                Empresa selecionada
              </p>
              <h2 className="mt-2 text-2xl font-bold">
                {empresa.companyName}
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-600">
                Configure individualmente esta clínica sem utilizar a conta do cliente.
              </p>
            </div>

            {empresa.operacionalDisponivel ? (
              <>
            {secao===null&&(empresa.linkMicrosite==="https://app.m1mconnect.com.br/saude/clinicor/microsite/"||empresa.linkEntrada==="https://app.m1mconnect.com.br/saude/clinicor")&&<section aria-label="Acessos da clínica" className="mt-6 rounded-2xl border border-[#D6E7DF] bg-white p-5">
              <h3 className="font-bold">Acessos da clínica</h3>
              <p className="mt-1 text-sm text-slate-600">Páginas existentes da clínica, pelo endereço M1M Connect.</p>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {empresa.linkMicrosite==="https://app.m1mconnect.com.br/saude/clinicor/microsite/"&&<a className="rounded-xl border border-[#D6E7DF] px-4 py-3 text-sm font-semibold text-[#006B4E] hover:bg-[#EFF6F3]" href={empresa.linkMicrosite} target="_blank" rel="noopener noreferrer">Abrir microsite <span className="block mt-1 text-xs font-normal text-slate-600">Acesso público dos pacientes</span></a>}
                {empresa.linkEntrada==="https://app.m1mconnect.com.br/saude/clinicor"&&<a className="rounded-xl border border-[#D6E7DF] px-4 py-3 text-sm font-semibold text-[#006B4E] hover:bg-[#EFF6F3]" href={empresa.linkEntrada} target="_blank" rel="noopener noreferrer">Abrir login da equipe <span className="block mt-1 text-xs font-normal text-slate-600">Administrador e recepção: permissões individuais</span></a>}
              </div>
              {empresa.convitesDisponivel===true&&<button type="button" className="mt-4 text-sm font-semibold text-[#006B4E] hover:underline" onClick={()=>setSecao(4)}>Gerenciar convites de administrador e recepção</button>}
            </section>}
            {secao === null ? (
            <div className="mt-6 grid gap-4 md:grid-cols-2">
              {secoes.map((item, indice) => indice===7 && empresa.pagamentosDisponivel!==true ? null : (
                <button
                  type="button"
                  key={item.titulo}
                  aria-expanded={secao === indice}
                  onClick={() =>
                    setSecao(indice)
                  }
                  className="cursor-pointer rounded-2xl border border-[#D6E7DF] bg-white p-5 text-left transition hover:border-[#006B4E] focus-visible:ring-2 focus-visible:ring-[#006B4E]"
                >
                  <h3 className="font-bold">{item.titulo}</h3>
                  <p className="mt-2 text-sm text-slate-600">
                    {item.descricao}
                  </p>
                  <p className="mt-4 text-xs font-semibold text-[#006B4E]">
                    Ver configuração
                  </p>
                </button>
              ))}
            </div>

            ) : (
              <section ref={detalheRef} tabIndex={-1} aria-labelledby="saude-secao-titulo" className="mt-6 scroll-mt-4 rounded-2xl border border-[#D6E7DF] bg-white p-6 outline-none">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <h2 id="saude-secao-titulo" className="text-lg font-bold">
                    {grupos[secao]==="whatsapp"?"Conectar WhatsApp":secoes[secao].titulo}
                  </h2>
                  <button type="button"
                    onClick={() => setSecao(null)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#D6E7DF] bg-white px-3 py-1.5 text-[13px] font-semibold leading-5 text-[#073F37] transition-colors hover:border-[#006B4E]/50 hover:bg-[#F4F8F6] hover:text-[#006B4E] active:bg-[#D6E7DF] active:text-[#073F37] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#006B4E]">
                    <span aria-hidden="true">{String.fromCharCode(8592)}</span> Voltar para configurações
                  </button>
                </div>

                {(
                  <div className="mt-5">
                    {configCarregando && (
                      <p role="status">
                        Consultando configuração...
                      </p>
                    )}

                    {configErro && (
                      <p role="alert"
                        className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">
                        {configErro}
                      </p>
                    )}

                    {!configCarregando && !configErro && configuracao && configuracao.companyId === companyId && configuracao.grupo === grupos[secao] && (
                      secao === 0 || secao === 5 ? <FormularioConfiguracao key={companyId+":"+secao} companyId={companyId} grupo={secao===0?"clinica":"assistente"} dados={configuracao.dados}/> :
                      secao === 7 ? <Pagamentos key={companyId+":"+secao} companyId={companyId} dados={configuracao.dados}/> :
                      <ModulosOperacionais key={companyId+":"+secao} companyId={companyId} grupo={grupos[secao]} dados={configuracao.dados} onClinica={()=>setSecao(0)} convitesDisponivel={empresa.convitesDisponivel===true} linkEntrada={empresa.linkEntrada}/>
                    )}
                  </div>
                )}
              </section>
            )}
              </>
            ) : (
              <p role="status" className="mt-6 rounded-xl bg-amber-50 p-4 text-sm text-amber-900">
                {empresa.provisioningStatus === "PENDING"
                  ? "Implanta\u00e7\u00e3o pendente. Configura\u00e7\u00f5es operacionais indispon\u00edveis."
                  : "Implanta\u00e7\u00e3o operacional indispon\u00edvel."}
              </p>
            )}
          </>
        )}
      </section>
    </main>
  );
}