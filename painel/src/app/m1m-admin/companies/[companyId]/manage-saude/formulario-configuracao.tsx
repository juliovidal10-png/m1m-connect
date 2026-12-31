"use client";

import { useEffect, useRef, useState } from "react";
import {
  mascaraTelefoneBR,
  normalizarTelefoneBR,
} from "@/lib/m1m-formatacao-br";

type Grupo = "clinica" | "assistente";

type Campo = {
  chave: string;
  rotulo: string;
  limite?: number;
  linhas?: number;
};

const campos: Record<Grupo, Campo[]> = {
  clinica: [
    { chave: "nome", rotulo: "Nome da clínica" },
    { chave: "slogan", rotulo: "Slogan" },
    { chave: "telefone", rotulo: "Telefone", limite: 15 },
    { chave: "whatsapp", rotulo: "WhatsApp", limite: 15 },
    { chave: "email", rotulo: "E-mail", limite: 254 },
    { chave: "endereco", rotulo: "Endereço", limite: 250 },
    { chave: "site", rotulo: "Site", limite: 2048 },
    { chave: "instagram", rotulo: "Instagram", limite: 2048 },
    { chave: "localizacao_url", rotulo: "Localização", limite: 2048 },
    { chave: "horarios", rotulo: "Horário de funcionamento" },
  ],
  assistente: [
    { chave: "nome", rotulo: "Nome do assistente", limite: 100 },
    { chave: "saudacao", rotulo: "Saudação", limite: 500, linhas: 3 },
    { chave: "informacoes", rotulo: "Informações", limite: 1000, linhas: 5 },
    { chave: "orientacoes", rotulo: "Orientações", limite: 1000, linhas: 5 },
  ],
};

function camposAtivos(grupo: Grupo, dados: Record<string,unknown>): Campo[] {
  return campos[grupo].filter(c => !["site","instagram"].includes(c.chave) || typeof dados[c.chave] === "string");
}

function extrair(
  grupo: Grupo,
  dados: Record<string, unknown>,
): Record<string, string> {
  return Object.fromEntries(
    camposAtivos(grupo,dados).map(({ chave }) => [
      chave,
      typeof dados[chave] === "string"
        ? dados[chave] : "",
    ]),
  );
}

export default function FormularioConfiguracao({
  companyId,
  grupo,
  dados,
}: {
  companyId: string;
  grupo: Grupo;
  dados: Record<string, unknown>;
}) {
  const [original, setOriginal] =
    useState(() => extrair(grupo, dados));

  const [valores, setValores] =
    useState(() => extrair(grupo, dados));

  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");
  const [sucesso, setSucesso] = useState("");
  const [incerto, setIncerto] = useState(false);

  const requisicao =
    useRef<AbortController | null>(null);

  useEffect(() => {
    return () => requisicao.current?.abort();
  }, []);

  const alteracoes = Object.fromEntries(
    camposAtivos(grupo,dados)
      .filter(campo =>
        campo.limite !== undefined &&
        valores[campo.chave].trim() !==
          original[campo.chave]
      )
      .map(campo => [
        campo.chave,
        valores[campo.chave].trim(),
      ]),
  );

  const quantidade =
    Object.keys(alteracoes).length;

  async function salvar() {
    if (
      requisicao.current ||
      salvando ||
      incerto ||
      quantidade === 0
    ) return;

    const envio = { ...alteracoes };

    try {
      for (const campo of ["telefone", "whatsapp"] as const) {
        if (Object.prototype.hasOwnProperty.call(envio, campo)) {
          envio[campo] = normalizarTelefoneBR(
            envio[campo],
            campo,
          );
        }
      }
    } catch {
      setErro(
        "Confira o telefone ou WhatsApp. Informe o DDD e um n\u00famero v\u00e1lido.",
      );
      setSucesso("");
      return;
    }

    const controller = new AbortController();

    requisicao.current = controller;

    setSalvando(true);
    setErro("");
    setSucesso("");

    try {
      const resposta = await fetch(
        "/api/admin/saude/gestao",
        {
          method: "POST",
          credentials: "same-origin",
          cache: "no-store",
          signal: controller.signal,
          headers: {
            "Content-Type": "application/json",
            "X-M1M-Admin-Action":
              "saude-gestao-edicao-v1",
          },
          body: JSON.stringify({
            companyId,
            grupo,
            alteracoes: envio,
          }),
        },
      );

      const retorno = await resposta.json();

      if (!resposta.ok) {
        if (
          retorno.error === "GRAVACAO_INDISPONIVEL"
        ) {
          setErro(
            "A gravação ainda não está habilitada.",
          );
          return;
        }

        if (
          resposta.status === 400 ||
          resposta.status === 401 ||
          resposta.status === 403 ||
          resposta.status === 413
        ) {
          setErro(
            "Alterações recusadas. Confira os campos e a sessão.",
          );
          return;
        }

        throw new Error("GRAVACAO_NAO_CONFIRMADA");
      }

      if (
        retorno.companyId !== companyId ||
        retorno.grupo !== grupo ||
        !retorno.dados ||
        typeof retorno.dados !== "object" ||
        Array.isArray(retorno.dados)
      ) {
        throw new Error("RESPOSTA_DIVERGENTE");
      }

      for (const campo of camposAtivos(grupo,dados)) {
        if (
          typeof retorno.dados[campo.chave] !== "string"
        ) {
          throw new Error("RESPOSTA_INCOMPLETA");
        }
      }

      for (const [chave, valor] of Object.entries(envio)) {
        if (retorno.dados[chave] !== valor) {
          throw new Error("GRAVACAO_NAO_CONFIRMADA");
        }
      }

      if (!controller.signal.aborted) {
        const atualizados = extrair(
          grupo,
          retorno.dados,
        );

        setOriginal(atualizados);
        setValores(atualizados);

        setSucesso(
          "Configurações salvas com sucesso.",
        );
      }
    } catch {
      if (!controller.signal.aborted) {
        setIncerto(true);

        setErro(
          "Não foi possível confirmar a gravação. " +
          "Recarregue a configuração antes de tentar novamente.",
        );
      }
    } finally {
      if (!controller.signal.aborted) {
        requisicao.current = null;
        setSalvando(false);
      }
    }
  }

  if (grupo === "clinica") {
    const grupos = [
      { titulo: "Identificação", chaves: ["nome","slogan"] },
      { titulo: "Localização", chaves: ["endereco","localizacao_url"] },
      { titulo: "Contatos", chaves: ["telefone","whatsapp","email","site","instagram"].filter(k=>Object.hasOwn(valores,k)) },
      { titulo: "Horário de funcionamento", chaves: ["horarios"] },
    ];
    return (
      <form onSubmit={event=>{event.preventDefault();void salvar();}} className="overflow-hidden rounded-xl border border-[#D6E7DF] bg-white shadow-sm">
        <header className="border-b border-[#E5EBE8] px-5 py-5 sm:px-6">
          <p className="text-xs font-semibold text-[#006B4E]">Clínica</p>
          <h3 className="mt-1 text-xl font-bold">Informações da clínica</h3>
          <p className="mt-2 text-sm leading-6 text-slate-600">Dados institucionais utilizados nos canais oficiais de atendimento da clínica.</p>
        </header>
        <div className="space-y-7 p-5 sm:p-6">
          {grupos.map(({titulo,chaves})=>(
            <section key={titulo} aria-label={titulo} className="space-y-4 border-b border-[#E5EBE8] pb-6 last:border-0 last:pb-0">
              {chaves[0]!=="horarios"&&<h4 className="text-sm font-bold text-[#073F37]">{titulo}</h4>}
              <div className="grid gap-4 md:grid-cols-2">
                {chaves.map(chave=>{
                  const c=campos.clinica.find(x=>x.chave===chave)!;
                  const tel=chave==="telefone"||chave==="whatsapp", readonly=c.limite===undefined, wide=["endereco","localizacao_url","instagram","horarios"].includes(chave)||(chave==="email"&&!Object.hasOwn(valores,"site"));
                  return <label key={chave} className={"block min-w-0 "+(wide?"md:col-span-2":"")}>
                    <span className="text-sm font-semibold">{chave==="localizacao_url"?"Link da localização (Google Maps)":c.rotulo}</span>
                    <input type={tel?"tel":chave==="email"?"email":["localizacao_url","site","instagram"].includes(chave)?"url":"text"} inputMode={tel?"tel":undefined} autoComplete="off" readOnly={readonly} disabled={salvando||incerto} maxLength={c.limite}
                      value={valores[chave]} placeholder={tel?(chave==="whatsapp"?"(00) 90000-0000":"(00) 0000-0000"):chave==="site"?"https://www.clinica.com.br":chave==="instagram"?"https://www.instagram.com/clinica/":undefined}
                      onChange={e=>{const valor=tel?mascaraTelefoneBR(e.target.value,chave==="whatsapp"?"whatsapp":"telefone"):e.target.value;setValores(a=>({...a,[chave]:valor}));setSucesso("");setErro("");}}
                      className={"mt-2 w-full rounded-lg border p-3 text-sm "+(readonly?"border-slate-200 bg-slate-50":"border-[#D6E7DF] bg-white")} />
                    {["site","instagram"].includes(chave)&&<span className="mt-1 block text-xs text-slate-500">Opcional. Informe o link oficial HTTPS.</span>}
                    {readonly&&<span className="mt-1 block text-xs text-slate-500">{chave==="horarios"?"Edite em Horários e disponibilidades.":"Gerenciado pela administração da plataforma."}</span>}
                  </label>
                })}
              </div>
            </section>
          ))}
          <p className="text-xs text-slate-500">A identidade visual e as cores permanecem no módulo Microsite.</p>
          {erro&&<p role="alert" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{erro}</p>}
          {sucesso&&<p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">{sucesso}</p>}
          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-[#E5EBE8] pt-4">
            <span className="text-xs text-slate-500">{quantidade} campo(s) alterado(s)</span>
            <button type="button" disabled={salvando||incerto||quantidade===0} onClick={()=>{setValores({...original});setErro("");setSucesso("");}} className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm disabled:opacity-50">Descartar alterações</button>
            {incerto&&<button type="button" onClick={()=>window.location.reload()} className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm">Recarregar configuração</button>}
            <button type="submit" disabled={salvando||incerto||quantidade===0} className="rounded-lg bg-[#006B4E] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#073F37] disabled:opacity-50">{salvando?"Salvando...":"Salvar alterações"}</button>
          </div>
        </div>
      </form>
    );
  }


  return (
    <form
      className="grid gap-4 md:grid-cols-2"
      onSubmit={event => {
        event.preventDefault();
        void salvar();
      }}
    >
      {campos[grupo].map(campo => (
        <label key={campo.chave} className="block">
          <span className="text-sm font-semibold">
            {campo.rotulo}
          </span>

          <textarea
            rows={campo.linhas ?? 2}
            readOnly={campo.limite === undefined}
            disabled={salvando || incerto}
            maxLength={campo.limite}
            value={valores[campo.chave]}
            onChange={event => {
              const valor = event.target.value;

              setValores(anterior => ({
                ...anterior,
                [campo.chave]: valor,
              }));

              setSucesso("");
              setErro("");
            }}
            className={
              "mt-2 w-full rounded-xl border p-3 text-sm " +
              (
                campo.limite === undefined
                  ? "border-slate-200 bg-slate-50"
                  : "border-slate-300 bg-white"
              )
            }
          />

          {campo.limite === undefined && (
            <span className="text-xs text-slate-500">
              Somente leitura
            </span>
          )}
        </label>
      ))}

      <div className="md:col-span-2">
        {erro && (
          <p role="alert"
            className="mb-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
            {erro}
          </p>
        )}

        {sucesso && (
          <p role="status"
            className="mb-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">
            {sucesso}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={
              salvando || incerto || quantidade === 0
            }
            className="rounded-xl bg-[#006B4E] px-5 py-3 text-sm font-semibold text-white disabled:opacity-50"
          >
            {salvando
              ? "Salvando..."
              : "Salvar alterações"}
          </button>

          <button
            type="button"
            disabled={
              salvando || incerto || quantidade === 0
            }
            onClick={() => {
              setValores({ ...original });
              setErro("");
              setSucesso("");
            }}
            className="rounded-xl border border-slate-300 px-5 py-3 text-sm disabled:opacity-50"
          >
            Descartar alterações
          </button>

          {incerto && (
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-xl border border-slate-300 px-5 py-3 text-sm"
            >
              Recarregar configuração
            </button>
          )}

          <span className="text-xs text-slate-500">
            {quantidade} campo(s) alterado(s)
          </span>
        </div>
      </div>
    </form>
  );
}