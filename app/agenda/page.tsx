import { Suspense } from "react";
import { redirect } from "next/navigation";
import Link from "next/link";

import { createClient } from "@/lib/supabase/server";

const dias = [
  { chave: "segunda", nome: "Segunda" },
  { chave: "terca", nome: "Terça" },
  { chave: "quarta", nome: "Quarta" },
  { chave: "quinta", nome: "Quinta" },
  { chave: "sexta", nome: "Sexta" },
  { chave: "sabado", nome: "Sábado" },
];

type Parametros = {
  semana?: string;
};

type Reserva = {
  id: number;
  data: string | null;
  dia_semana: string;
  hora_inicio: string;
  hora_fim: string;
  tipo: string | null;
  status: string | null;
  recorrente: boolean | null;
  clientes:
    | { nome: string }
    | { nome: string }[]
    | null;
};

function dataAtualArena() {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Rio_Branco",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());

  const ano = partes.find((p) => p.type === "year")?.value;
  const mes = partes.find((p) => p.type === "month")?.value;
  const dia = partes.find((p) => p.type === "day")?.value;

  return new Date(`${ano}-${mes}-${dia}T00:00:00Z`);
}

function adicionarDias(data: Date, quantidade: number) {
  const novaData = new Date(data);
  novaData.setUTCDate(novaData.getUTCDate() + quantidade);
  return novaData;
}

function inicioSemana(data: Date) {
  const dia = data.getUTCDay();
  const deslocamento = dia === 0 ? -6 : 1 - dia;

  return adicionarDias(data, deslocamento);
}

function dataISO(data: Date) {
  return data.toISOString().slice(0, 10);
}

function interpretarData(valor?: string) {
  if (
    typeof valor !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(valor)
  ) {
    return null;
  }

  const data = new Date(`${valor}T00:00:00Z`);

  if (
    Number.isNaN(data.getTime()) ||
    dataISO(data) !== valor ||
    data.getUTCFullYear() < 1900 ||
    data.getUTCFullYear() > 2100
  ) {
    return null;
  }

  return data;
}

function formatarData(data: Date) {
  return data.toLocaleDateString("pt-BR", {
    timeZone: "UTC",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

function formatarDataCurta(data: Date) {
  return data.toLocaleDateString("pt-BR", {
    timeZone: "UTC",
    day: "2-digit",
    month: "2-digit",
  });
}

function nomeCliente(reserva: Reserva) {
  if (!reserva.clientes) return "Cliente não informado";

  if (Array.isArray(reserva.clientes)) {
    return reserva.clientes[0]?.nome ?? "Cliente não informado";
  }

  return reserva.clientes.nome;
}

function formatarHora(hora: string) {
  return hora?.slice(0, 5);
}

function formatarTipo(tipo: string | null) {
  if (!tipo) return "A definir";

  const tipos: Record<string, string> = {
    a_definir: "A definir",
    diaria: "Diária",
    escolinha: "Escolinha",
    evento: "Evento",
  };

  return tipos[tipo] ?? tipo;
}

async function Agenda({
  searchParams,
}: {
  searchParams: Promise<Parametros>;
}) {
  const params = await searchParams;
  const supabase = await createClient();

  const { data: authData, error: authError } =
    await supabase.auth.getClaims();

  if (authError || !authData?.claims) {
    redirect("/auth/login");
  }

  const hoje = dataAtualArena();
  const semanaAtual = inicioSemana(hoje);

  const dataSelecionada =
    interpretarData(params.semana) ?? hoje;

  const segunda = inicioSemana(dataSelecionada);
  const sabado = adicionarDias(segunda, 5);

  const anterior = adicionarDias(segunda, -7);
  const proxima = adicionarDias(segunda, 7);

  const mesmaSemana =
    dataISO(segunda) === dataISO(semanaAtual);

  const { data, error } = await supabase
    .from("reservas")
    .select(`
      id,
      data,
      dia_semana,
      hora_inicio,
      hora_fim,
      tipo,
      status,
      recorrente,
      clientes (
        nome
      )
    `)
    .eq("status", "reservado")
    .or(
      `recorrente.eq.true,data.is.null,and(data.gte.${dataISO(segunda)},data.lte.${dataISO(sabado)})`
    )
    .order("hora_inicio", { ascending: true });

  if (error) {
    return (
      <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-6">
        <p className="font-semibold text-red-300">
          Não foi possível carregar a agenda.
        </p>

        <p className="mt-2 text-sm text-red-200/60">
          {error.message}
        </p>
      </div>
    );
  }

  const reservas = (data ?? []) as unknown as Reserva[];

  const semData = reservas.filter(
    (reserva) => !reserva.recorrente && !reserva.data
  );

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-5">
        <div className="flex items-center justify-between gap-3">
          <Link
            href={`/agenda?semana=${dataISO(anterior)}`}
            aria-label="Semana anterior"
            className="rounded-xl border border-white/10 px-4 py-3 text-lg font-bold transition hover:border-[#f47b20]/60 hover:text-[#f47b20]"
          >
            ←
          </Link>

          <div className="text-center">
            <p className="text-xs font-semibold uppercase tracking-widest text-[#f47b20]">
              {mesmaSemana
                ? "Semana atual"
                : "Semana selecionada"}
            </p>

            <p className="mt-2 text-sm font-bold sm:text-xl">
              {formatarData(segunda)} a {formatarData(sabado)}
            </p>
          </div>

          <Link
            href={`/agenda?semana=${dataISO(proxima)}`}
            aria-label="Próxima semana"
            className="rounded-xl border border-white/10 px-4 py-3 text-lg font-bold transition hover:border-[#f47b20]/60 hover:text-[#f47b20]"
          >
            →
          </Link>
        </div>

        {!mesmaSemana && (
          <div className="mt-4 text-center">
            <Link
              href="/agenda"
              className="inline-block rounded-lg border border-[#f47b20]/30 px-4 py-2 text-xs font-semibold text-[#f47b20] transition hover:bg-[#f47b20]/10"
            >
              Voltar à semana atual
            </Link>
          </div>
        )}
      </div>

      {semData.length > 0 && (
        <div className="rounded-xl border border-yellow-500/30 bg-yellow-500/10 p-4">
          <p className="text-sm font-semibold text-yellow-400">
            Existem reservas avulsas sem data específica.
          </p>

          <p className="mt-2 text-xs text-white/60">
            Esses registros continuam visíveis provisoriamente
            até que suas datas sejam definidas.
          </p>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        {dias.map((dia, indice) => {
          const dataDia = adicionarDias(segunda, indice);
          const isoDia = dataISO(dataDia);

          const ehHoje = isoDia === dataISO(hoje);

          const reservasDoDia = reservas.filter((reserva) => {
            if (reserva.recorrente) {
              return reserva.dia_semana === dia.chave;
            }

            if (reserva.data) {
              return reserva.data === isoDia;
            }

            return reserva.dia_semana === dia.chave;
          });

          return (
            <section
              key={dia.chave}
              className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.04]"
            >
              <div className="flex items-center justify-between gap-3 bg-[#f47b20] px-6 py-5">
                <h2 className="text-lg font-black uppercase text-black">
                  {dia.nome} · {formatarDataCurta(dataDia)}
                </h2>

                {ehHoje && (
                  <span className="rounded-full bg-black/15 px-3 py-1 text-xs font-bold text-black">
                    HOJE
                  </span>
                )}
              </div>

              <div className="space-y-4 p-4">
                {reservasDoDia.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-white/10 px-5 py-8 text-center text-sm text-white/30">
                    Sem reservas
                  </div>
                ) : (
                  reservasDoDia.map((reserva) => (
                    <div
                      key={reserva.id}
                      className="rounded-xl border border-white/10 bg-[#0f0f0f] p-5"
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div>
                          <p className="text-lg font-bold text-[#f47b20]">
                            {formatarHora(reserva.hora_inicio)} –{" "}
                            {formatarHora(reserva.hora_fim)}
                          </p>

                          <p className="mt-3 text-lg font-bold text-white">
                            {nomeCliente(reserva)}
                          </p>

                          <p className="mt-1 text-sm text-white/40">
                            {formatarTipo(reserva.tipo)}
                          </p>
                        </div>

                        <div className="flex shrink-0 flex-col items-end gap-3">
                          {reserva.recorrente ? (
                            <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-white/50">
                              FIXO
                            </span>
                          ) : reserva.data ? (
                            <span className="rounded-full bg-[#f47b20]/10 px-3 py-1 text-xs font-medium text-[#f47b20]">
                              AVULSO
                            </span>
                          ) : (
                            <span className="rounded-full bg-yellow-500/10 px-3 py-1 text-xs font-medium text-yellow-400">
                              SEM DATA
                            </span>
                          )}

                          <Link
                            href={`/reservas/${reserva.id}/editar`}
                            className="rounded-lg border border-white/10 px-3 py-2 text-xs font-semibold text-white/60 transition hover:border-[#f47b20]/60 hover:text-[#f47b20]"
                          >
                            Editar
                          </Link>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}

export default function AgendaPage({
  searchParams,
}: {
  searchParams: Promise<Parametros>;
}) {
  return (
    <main className="min-h-screen bg-[#0b0b0b] text-white">
      <header className="border-b border-white/10">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-[#f47b20]">
              Arena Sport & Bar
            </p>

            <h1 className="mt-1 text-xl font-black">
              Agenda semanal
            </h1>
          </div>

          <Link
            href="/"
            className="rounded-lg border border-white/10 px-4 py-2 text-sm transition hover:border-[#f47b20]/60"
          >
            ← Início
          </Link>
        </div>
      </header>

      <section className="mx-auto max-w-7xl px-6 py-12">
        <div className="mb-10 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-4xl font-black sm:text-5xl">
              Horários da semana
            </h2>

            <p className="mt-3 text-lg text-white/50">
              Reservas fixas e agendamentos cadastrados no Arena.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <Link
              href="/reservas/canceladas"
              className="rounded-xl border border-white/10 px-5 py-3 text-center text-sm font-semibold text-white/70 transition hover:border-[#f47b20]/60 hover:text-[#f47b20]"
            >
              Reservas canceladas
            </Link>

            <Link
              href="/reservas/nova"
              className="rounded-xl bg-[#f47b20] px-5 py-3 text-center text-sm font-bold text-black transition hover:opacity-90"
            >
              + Nova reserva
            </Link>
          </div>
        </div>

        <Suspense
          fallback={
            <div className="py-20 text-center text-white/40">
              Carregando agenda...
            </div>
          }
        >
          <Agenda searchParams={searchParams} />
        </Suspense>
      </section>
    </main>
  );
}
