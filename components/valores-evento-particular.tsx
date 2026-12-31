"use client";

import { useState } from "react";
import { CampoMonetario } from "@/components/campo-monetario";

type Props = {
  horaInicio?: string;
  horaFim?: string;
  espaco?: string;
  valorHora?: string;
  valorArea?: string;
  taxaLimpeza?: string;
  taxaTelao?: string;
  desconto?: string;
  telao?: boolean;
};

const campo =
  "w-full rounded-xl border border-white/10 bg-[#151515] px-4 py-3 text-white outline-none focus:border-[#f47b20]";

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
  valor: string | undefined,
  padrao: number
) {
  const numero = Number(valor ?? padrao);

  if (!Number.isFinite(numero) || numero < 0) {
    return padrao;
  }

  return Math.min(
    999999,
    Math.round(numero * 100) / 100
  );
}

export default function ValoresEventoParticular({
  horaInicio = "",
  horaFim = "",
  espaco = "area",
  valorHora = "160",
  valorArea = "500",
  taxaLimpeza = "150",
  taxaTelao = "300",
  desconto = "0",
  telao = false,
}: Props) {
  const [inicio, setInicio] = useState(horaInicio);
  const [fim, setFim] = useState(horaFim);

  const [espacoSelecionado, setEspaco] = useState(
    ["campo", "area", "ambos"].includes(espaco)
      ? espaco
      : "area"
  );

  const [hora, setHora] = useState(
    valorInicial(valorHora, 160)
  );

  const [area, setArea] = useState(
    valorInicial(valorArea, 500)
  );

  const [limpeza, setLimpeza] = useState(
    valorInicial(taxaLimpeza, 150)
  );

  const [valorTelao, setValorTelao] = useState(
    valorInicial(taxaTelao, 300)
  );

  const [abatimento, setAbatimento] = useState(
    valorInicial(desconto, 0)
  );

  const [contratouTelao, setContratouTelao] =
    useState(telao);

  const ocupaCampo =
    espacoSelecionado === "campo" ||
    espacoSelecionado === "ambos";

  const ocupaArea =
    espacoSelecionado === "area" ||
    espacoSelecionado === "ambos";

  const minutosInicio = minutos(inicio);

  const minutosFim =
    fim === "00:00" ? 1440 : minutos(fim);

  const horarioValido =
    minutosInicio !== null &&
    minutosFim !== null &&
    minutosFim > minutosInicio &&
    inicio !== fim;

  const duracao = horarioValido
    ? (minutosFim! - minutosInicio!) / 60
    : 0;

  const valorCampoCentavos = ocupaCampo
    ? Math.round(duracao * Math.round(hora * 100))
    : 0;

  const valorAreaCentavos =
    ocupaArea ? Math.round(area * 100) : 0;

  const valorTelaoCentavos =
    contratouTelao
      ? Math.round(valorTelao * 100)
      : 0;

  const limpezaCentavos =
    Math.round(limpeza * 100);

  const descontoCentavos =
    Math.round(abatimento * 100);

  const subtotalCentavos =
    valorCampoCentavos +
    valorAreaCentavos +
    limpezaCentavos +
    valorTelaoCentavos;

  const descontoInvalido =
    descontoCentavos > subtotalCentavos;

  const total =
    Math.max(
      0,
      subtotalCentavos - descontoCentavos
    ) / 100;

  const totalMinutos =
    Math.round(duracao * 60);

  const horasInteiras =
    Math.floor(totalMinutos / 60);

  const minutosRestantes =
    totalMinutos % 60;

  return (
    <div className="space-y-6">
      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label
            htmlFor="hora-inicio"
            className="mb-2 block text-sm font-semibold"
          >
            Horário inicial
          </label>

          <input
            id="hora-inicio"
            type="time"
            name="hora_inicio"
            required
            value={inicio}
            onChange={(e) => setInicio(e.target.value)}
            className={campo}
          />
        </div>

        <div>
          <label
            htmlFor="hora-fim"
            className="mb-2 block text-sm font-semibold"
          >
            Horário final
          </label>

          <input
            id="hora-fim"
            type="time"
            name="hora_fim"
            required
            value={fim}
            onChange={(e) => setFim(e.target.value)}
            className={campo}
          />

          <p className="mt-2 text-xs text-white/40">
            Para meia-noite, informe 00:00.
          </p>
        </div>
      </div>

      {horarioValido && (
        <p className="text-sm font-semibold text-[#f47b20]">
          Duração da locação: {horasInteiras}h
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

      <fieldset className="space-y-4 rounded-xl border border-white/10 bg-black/20 p-5">
        <legend className="px-2 text-sm font-semibold">
          Espaços contratados
        </legend>

        {[
          {
            valor: "campo",
            titulo: "Somente campo society",
            descricao: "Locação por hora.",
          },
          {
            valor: "area",
            titulo: "Área social para eventos",
            descricao: "Locação independente do campo.",
          },
          {
            valor: "ambos",
            titulo: "Campo + área social para eventos",
            descricao: "Reserva simultânea dos dois espaços.",
          },
        ].map((opcao) => (
          <label
            key={opcao.valor}
            className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 ${
              espacoSelecionado === opcao.valor
                ? "border-[#f47b20]/50 bg-[#f47b20]/[0.05]"
                : "border-white/10"
            }`}
          >
            <input
              type="radio"
              name="espaco"
              value={opcao.valor}
              checked={espacoSelecionado === opcao.valor}
              onChange={() => setEspaco(opcao.valor)}
              className="mt-1 h-5 w-5 accent-[#f47b20]"
            />

            <span>
              <span className="block font-semibold">
                {opcao.titulo}
              </span>

              <span className="mt-1 block text-xs text-white/40">
                {opcao.descricao}
              </span>
            </span>
          </label>
        ))}

        {ocupaArea && (
          <div className="rounded-xl border border-blue-500/20 bg-blue-500/[0.05] p-5">
            <p className="font-bold text-blue-400">
              Estrutura de apoio
            </p>

            <ul className="mt-3 space-y-2 text-sm text-white/60">
              <li>• 20 jogos de mesas e cadeiras.</li>
              <li>• Caixa de som ambiente.</li>
              <li>
                • Copa equipada com balcão e eletrodomésticos.
              </li>
              <li>• Acesso aos vestiários.</li>
            </ul>
          </div>
        )}

        <p className="text-xs leading-relaxed text-white/40">
          O bar permanece sob administração exclusiva
          do Arena e mantém seu funcionamento normal.
        </p>
      </fieldset>

      <div className="border-t border-white/10 pt-6">
        <h3 className="text-xl font-bold">
          Valores e serviços
        </h3>

        <p className="mt-2 text-sm text-white/50">
          Confira os valores e ajuste conforme a negociação.
        </p>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        {ocupaCampo ? (
          <div>
            <label
              htmlFor="valor-hora"
              className="mb-2 block text-sm font-semibold"
            >
              Campo — valor por hora
            </label>

            <CampoMonetario
              id="valor-hora"
              name="valor_hora"
              defaultValue={hora}
              onValueChange={setHora}
              className={campo}
            />
          </div>
        ) : (
          <input
            type="hidden"
            name="valor_hora"
            value={hora.toFixed(2)}
          />
        )}

        {ocupaArea ? (
          <div>
            <label
              htmlFor="valor-area"
              className="mb-2 block text-sm font-semibold"
            >
              Área social para eventos
            </label>

            <CampoMonetario
              id="valor-area"
              name="valor_area_coberta"
              defaultValue={area}
              onValueChange={setArea}
              className={campo}
            />
          </div>
        ) : (
          <input
            type="hidden"
            name="valor_area_coberta"
            value={area.toFixed(2)}
          />
        )}

        <div>
          <label
            htmlFor="taxa-limpeza"
            className="mb-2 block text-sm font-semibold"
          >
            Taxa de limpeza
          </label>

          <CampoMonetario
            id="taxa-limpeza"
            name="taxa_limpeza"
            defaultValue={limpeza}
            onValueChange={setLimpeza}
            className={campo}
          />
        </div>

        <div>
          <label
            htmlFor="desconto"
            className="mb-2 block text-sm font-semibold"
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

      <div className="rounded-xl border border-white/10 bg-black/20 p-5">
        <label className="flex cursor-pointer items-start gap-3">
          <input
            type="checkbox"
            name="telao"
            checked={contratouTelao}
            onChange={(e) =>
              setContratouTelao(e.target.checked)
            }
            className="mt-1 h-5 w-5 accent-[#f47b20]"
          />

          <span>
            <span className="block font-bold">
              Contratar telão de LED
            </span>

            <span className="mt-1 block text-xs text-white/40">
              Serviço adicional e opcional.
            </span>
          </span>
        </label>

        {contratouTelao ? (
          <div className="mt-5">
            <label
              htmlFor="taxa-telao"
              className="mb-2 block text-sm font-semibold"
            >
              Valor do telão
            </label>

            <CampoMonetario
              id="taxa-telao"
              name="taxa_telao"
              defaultValue={valorTelao}
              onValueChange={setValorTelao}
              className={campo}
            />
          </div>
        ) : (
          <input
            type="hidden"
            name="taxa_telao"
            value={valorTelao.toFixed(2)}
          />
        )}
      </div>

      <div className="rounded-2xl border border-[#f47b20]/30 bg-[#f47b20]/[0.05] p-6">
        <h3 className="text-lg font-bold text-[#f47b20]">
          Resumo da locação
        </h3>

        <div className="mt-5 space-y-3 text-sm">
          {ocupaCampo && (
            <div className="flex justify-between gap-3">
              <span className="text-white/60">
                Campo society
              </span>

              <span>
                {horarioValido
                  ? moeda(valorCampoCentavos / 100)
                  : "Informe os horários"}
              </span>
            </div>
          )}

          {ocupaArea && (
            <div className="flex justify-between gap-3">
              <span className="text-white/60">
                Área social para eventos
              </span>

              <span>
                {moeda(valorAreaCentavos / 100)}
              </span>
            </div>
          )}

          <div className="flex justify-between gap-3">
            <span className="text-white/60">
              Taxa de limpeza
            </span>

            <span>
              {moeda(limpezaCentavos / 100)}
            </span>
          </div>

          {contratouTelao && (
            <div className="flex justify-between gap-3">
              <span className="text-white/60">
                Telão de LED
              </span>

              <span>
                {moeda(valorTelaoCentavos / 100)}
              </span>
            </div>
          )}

          {abatimento > 0 && (
            <div className="flex justify-between gap-3 text-green-400">
              <span>Desconto</span>

              <span>
                − {moeda(descontoCentavos / 100)}
              </span>
            </div>
          )}
        </div>

        <div
          aria-live="polite"
          className="mt-6 border-t border-white/10 pt-5"
        >
          <p className="text-sm text-white/50">
            Valor total da locação
          </p>

          <p className="mt-2 text-4xl font-black text-[#f47b20]">
            {horarioValido && !descontoInvalido
              ? moeda(total)
              : "—"}
          </p>

          {!horarioValido && (
            <p className="mt-3 text-xs text-white/50">
              Informe horários válidos para concluir o cálculo.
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
