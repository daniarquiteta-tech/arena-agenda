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

type Reserva = {
  id: number;
  dia_semana: string;
  hora_inicio: string;
  hora_fim: string;
  tipo: string | null;
  status: string | null;
  recorrente: boolean | null;
  clientes:
    | {
        nome: string;
      }
    | {
        nome: string;
      }[]
    | null;
};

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

async function Agenda() {
  const supabase = await createClient();

  const { data: authData, error: authError } =
    await supabase.auth.getClaims();

  if (authError || !authData?.claims) {
    redirect("/auth/login");
  }

  const { data, error } = await supabase
    .from("reservas")
    .select(`
      id,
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

  const reservas = (data ?? []) as Reserva[];

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {dias.map((dia) => {
        const reservasDoDia = reservas.filter(
          (reserva) => reserva.dia_semana === dia.chave
        );

        return (
          <section
            key={dia.chave}
            className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.04]"
          >
            <div className="bg-[#f47b20] px-6 py-5">
              <h2 className="text-lg font-black uppercase text-black">
                {dia.nome}
              </h2>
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

                      <div className="flex flex-col items-end gap-3">
                        {reserva.recorrente && (
                          <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-white/50">
                            FIXO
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
  );
}

export default function AgendaPage() {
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

          <Link
            href="/reservas/canceladas"
            className="rounded-xl border border-white/10 px-5 py-3 text-center text-sm font-semibold text-white/70 transition hover:border-[#f47b20]/60 hover:text-[#f47b20]"
          >
            Reservas canceladas
          </Link>
        </div>

        <Suspense
          fallback={
            <div className="py-20 text-center text-white/40">
              Carregando agenda...
            </div>
          }
        >
          <Agenda />
        </Suspense>
      </section>
    </main>
  );
}
