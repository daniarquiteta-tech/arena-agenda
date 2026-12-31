"use client";

import { useState } from "react";
import { CampoMonetario } from "@/components/campo-monetario";

type Props = {
  horaInicio?: string;
  horaFim?: string;
  valorHora?: string;
  desconto?: string;
};

const campo =
  "w-full rounded-xl border border-white/10 bg-[#151515] px-4 py-3 text-white outline-none focus:border-[#f47b20]";

const rotulo = "mb-2 block text-sm font-semibold";

function moeda(valor: number) {
  return valor.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

function minutos(hora: string) {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)) {
    return null;
  }

  const [h, m] = hora.split(":").map(Number);

  return h * 60 + m;
}

function valorInicial(
  valor: string,
  padrao: number
) {
  const numero = Number(valor);

  if (!Number.isFinite(numero) || numero < 0) {
    return padrao;
  }

  return Math.min(
    999999,
    Math.round(numero * 100) / 100
  );
}

export default function ValoresEventoEsportivo({
  horaInicio = "",
  horaFim = "",
  valorHora = "120",
  desconto = "0",
}: Props) {
  const [inicio, setInicio] =
    useState(horaInicio);

  const [fim, setFim] =
    useState(horaFim);

  const [hora, setHora] =
    useState(valorInicial(valorHora, 120));

  const [abatimento, setAbatimento] =
    useState(valorInicial(desconto, 0));

  const minutosInicio = minutos(inicio);

  const minutosFim =
    fim === "00:00" ? 1440 : minutos(fim);

  const horarioValido =
    minutosInicio !== null &&
    minutosFim !== null &&
    minutosFim > minutosInicio &&
    inicio !== fim;

  const duracaoMinutos =
    horarioValido
      ? minutosFim! - minutosInicio!
      : 0;

  const horasInteiras =
    Math.floor(duracaoMinutos / 60);

  const minutosRestantes =
    duracaoMinutos % 60;

  const subtotalCentavos = Math.round(
    duracaoMinutos *
    Math.round(hora * 100) / 60
  );

  const descontoCentavos =
    Math.round(abatimento * 100);

  const descontoInvalido =
    descontoCentavos > subtotalCentavos;

  const total = Math.max(
    0,
    subtotalCentavos - descontoCentavos
  ) / 100;

  return (
    <div className="space-y-6">

      <input
        type="hidden"
        name="espaco"
        value="campo"
      />

      <input
        type="hidden"
        name="valor_area_coberta"
        value="0"
      />

      <input
        type="hidden"
        name="taxa_limpeza"
        value="0"
      />

      <input
        type="hidden"
        name="taxa_telao"
        value="0"
      />

      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label
            htmlFor="hora-inicio"
            className={rotulo}
          >
            Horário inicial
          </label>

          <input
            id="hora-inicio"
            name="hora_inicio"
            type="time"
            required
            value={inicio}
            onChange={(e) =>
              setInicio(e.target.value)
            }
            className={campo}
          />
        </div>

        <div>
          <label
            htmlFor="hora-fim"
            className={rotulo}
          >
            Horário final
          </label>

          <input
            id="hora-fim"
            name="hora_fim"
            type="time"
            required
            value={fim}
            onChange={(e) =>
              setFim(e.target.value)
            }
            className={campo}
          />

          <p className="mt-2 text-xs text-white/40">
            Para meia-noite, informe 00:00.
          </p>
        </div>
      </div>

      {horarioValido && (
        <p className="text-sm font-semibold text-purple-400">
          Duração do evento: {horasInteiras}h
          {minutosRestantes > 0
            ? ` ${minutosRestantes}min`
            : ""}
        </p>
      )}

      {inicio && fim && !horarioValido && (
        <p className="text-sm text-red-300">
          Confira os horários informados.
        </p>
      )}

      <div className="rounded-xl border border-purple-500/25 bg-purple-500/[0.05] p-5">
        <p className="text-sm font-bold text-purple-400">
          Espaço contratado
        </p>

        <p className="mt-2 font-semibold">
          Campo society
        </p>

        <p className="mt-2 text-xs leading-relaxed text-white/50">
          A área social para eventos permanece disponível para
          outras locações, desde que não esteja reservada.
          O bar mantém seu funcionamento normal.
        </p>
      </div>

      <div className="border-t border-white/10 pt-6">
        <h3 className="text-xl font-bold">
          Condições comerciais
        </h3>

        <p className="mt-2 text-sm text-white/50">
          Confira os valores e ajuste conforme
          a negociação.
        </p>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label
            htmlFor="valor-hora"
            className={rotulo}
          >
            Valor por hora
          </label>

          <CampoMonetario
            id="valor-hora"
            name="valor_hora"
            defaultValue={hora}
            onValueChange={setHora}
            className={campo}
          />
        </div>

        <div>
          <label
            htmlFor="desconto"
            className={rotulo}
          >
            Desconto negociado
          </label>

          <CampoMonetario
            id="desconto"
            name="desconto"
            defaultValue={abatimento}
            onValueChange={setAbatimento}
            className={campo}
          />
        </div>
      </div>

      <div className="rounded-2xl border border-purple-500/30 bg-purple-500/[0.05] p-6">
        <h3 className="text-lg font-bold text-purple-400">
          Resumo do evento
        </h3>

        <div className="mt-5 space-y-3 text-sm">
          <div className="flex justify-between gap-3">
            <span className="text-white/60">
              Campo society
            </span>

            <span>
              {horarioValido
                ? moeda(subtotalCentavos / 100)
                : "Informe os horários"}
            </span>
          </div>

          {descontoCentavos > 0 && (
            <div className="flex justify-between gap-3 text-green-400">
              <span>Desconto</span>

              <span>
                − {moeda(abatimento)}
              </span>
            </div>
          )}
        </div>

        <div
          aria-live="polite"
          className="mt-6 border-t border-white/10 pt-5"
        >
          <p className="text-sm text-white/50">
            Valor total do evento
          </p>

          <p className="mt-2 text-4xl font-black text-[#f47b20]">
            {horarioValido && !descontoInvalido
              ? moeda(total)
              : "—"}
          </p>

          {!horarioValido && (
            <p className="mt-3 text-xs text-white/50">
              Informe horários válidos para concluir
              o cálculo.
            </p>
          )}

          {horarioValido && descontoInvalido && (
            <p className="mt-3 text-sm text-red-300">
              O desconto não pode ultrapassar o subtotal.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
