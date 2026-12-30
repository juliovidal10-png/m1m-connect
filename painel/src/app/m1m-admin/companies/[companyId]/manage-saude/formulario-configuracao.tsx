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

function extrair(
  grupo: Grupo,
  dados: Record<string, unknown>,
): Record<string, string> {
  return Object.fromEntries(
    campos[grupo].map(({ chave }) => [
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
    campos[grupo]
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

      for (const campo of campos[grupo]) {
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

          {grupo === "clinica" &&
          (campo.chave === "telefone" ||
            campo.chave === "whatsapp") ? (
          <input
            type="tel"
            inputMode="tel"
            autoComplete="off"
            disabled={salvando || incerto}
            maxLength={15}
            placeholder={
              campo.chave === "whatsapp"
                ? "(00) 90000-0000"
                : "(00) 0000-0000"
            }
            value={valores[campo.chave]}
            onChange={event => {
              const tipo =
                campo.chave === "whatsapp"
                  ? "whatsapp" : "telefone";

              const valor = mascaraTelefoneBR(
                event.target.value,
                tipo,
              );

              setValores(anterior => ({
                ...anterior,
                [campo.chave]: valor,
              }));

              setSucesso("");
              setErro("");
            }}
            className="mt-2 w-full rounded-xl border border-slate-300 bg-white p-3 text-sm"
          />
          ) : (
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
          )}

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