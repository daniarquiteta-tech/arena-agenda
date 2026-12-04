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
  if (Array.isArray(reserva.clientes)) {
    return reserva.clientes[0]?.nome ?? "Cliente";
  }

  return reserva.clientes?.nome ?? "Cliente";
}

async function AgendaData() {
  const supabase = await createClient();

  const { data: authData, error: authError } = await supabase.auth.getClaims();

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
          Não foi possível carregar as reservas.
        </p>
        <p className="mt-2 text-sm text-red-200/60">{error.message}</p>
      </div>
    );
  }

  const reservas = (data ?? []) as Reserva[];

  return (
    <div className="grid gap-4 xl:grid-cols-6 lg:grid-cols-3 md:grid-cols-2">
      {dias.map((dia) => {
        const reservasDoDia = reservas.filter(
          (reserva) => reserva.dia_semana === dia.chave
        );

        return (
          <section
            key={dia.chave}
            className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.04]"
          >
            <div className="border-b border-white/10 bg-[#f47b20] px-4 py-4">
              <h2 className="font-black uppercase tracking-wide text-black">
                {dia.nome}
              </h2>
            </div>

            <div className="space-y-3 p-3">
              {reservasDoDia.length === 0 ? (
                <div className="rounded-xl border border-dashed border-white/10 px-3 py-6 text-center">
                  <p className="text-sm text-white/30">Sem reservas</p>
                </div>
              ) : (
                reservasDoDia.map((reserva) => (
                  <div
                    key={reserva.id}
                    className="rounded-xl border border-white/10 bg-black/30 p-4"
                  >
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="font-bold text-[#f47b20]">
                        {reserva.hora_inicio.slice(0, 5)} –{" "}
                        {reserva.hora_fim.slice(0, 5)}
                      </span>

                      {reserva.recorrente && (
                        <span className="rounded-full bg-white/10 px-2 py-1 text-[10px] uppercase tracking-wide text-white/50">
                          Fixo
                        </span>
                      )}
                    </div>

                    <p className="font-semibold text-white">
                      {nomeCliente(reserva)}
                    </p>

                    {reserva.tipo && (
                      <p className="mt-1 text-xs capitalize text-white/40">
                        {reserva.tipo.replaceAll("_", " ")}
                      </p>
                    )}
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
        <div className="mx-auto flex max-w-[1600px] items-center justify-between px-6 py-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-[#f47b20]">
              Arena Sport & Bar
            </p>
            <h1 className="mt-1 text-xl font-black">Agenda semanal</h1>
          </div>

          <Link
            href="/"
            className="rounded-lg border border-white/10 px-4 py-2 text-sm transition hover:border-[#f47b20]/60"
          >
            ← Início
          </Link>
        </div>
      </header>

      <div className="mx-auto max-w-[1600px] px-6 py-10">
        <div className="mb-8">
          <h2 className="text-3xl font-black sm:text-4xl">
            Horários da semana
          </h2>
          <p className="mt-2 text-white/50">
            Reservas fixas e agendamentos cadastrados no Arena.
          </p>
        </div>

        <Suspense
          fallback={
            <div className="py-20 text-center text-white/40">
              Carregando agenda...
            </div>
          }
        >
          <AgendaData />
        </Suspense>
      </div>
    </main>
  );
}
