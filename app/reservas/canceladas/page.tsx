import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { Suspense } from "react";

import { createClient } from "@/lib/supabase/server";

type Reserva = {
  id: number;
  dia_semana: string;
  hora_inicio: string;
  hora_fim: string;
  tipo: string | null;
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

function formatarDia(dia: string) {
  const dias: Record<string, string> = {
    segunda: "Segunda-feira",
    terca: "Terça-feira",
    quarta: "Quarta-feira",
    quinta: "Quinta-feira",
    sexta: "Sexta-feira",
    sabado: "Sábado",
  };

  return dias[dia] ?? dia;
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

async function restaurarReserva(formData: FormData) {
  "use server";

  const supabase = await createClient();

  const id = Number(formData.get("id"));

  const { error } = await supabase
    .from("reservas")
    .update({
      status: "reservado",
    })
    .eq("id", id);

  if (error) {
    throw new Error(error.message);
  }

  revalidatePath("/agenda");
  revalidatePath("/reservas/canceladas");

  redirect("/reservas/canceladas");
}

async function ListaCanceladas() {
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
      clientes (
        nome
      )
    `)
    .eq("status", "cancelado")
    .order("id", { ascending: false });

  if (error) {
    return (
      <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-6">
        <p className="font-semibold text-red-300">
          Não foi possível carregar as reservas canceladas.
        </p>

        <p className="mt-2 text-sm text-red-200/60">
          {error.message}
        </p>
      </div>
    );
  }

  const reservas = (data ?? []) as Reserva[];

  if (reservas.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-white/10 p-12 text-center">
        <p className="font-semibold text-white/60">
          Nenhuma reserva cancelada.
        </p>

        <p className="mt-2 text-sm text-white/30">
          Quando uma reserva for cancelada, ela aparecerá aqui.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {reservas.map((reserva) => (
        <div
          key={reserva.id}
          className="flex flex-col gap-5 rounded-2xl border border-white/10 bg-white/[0.04] p-6 sm:flex-row sm:items-center sm:justify-between"
        >
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h3 className="text-lg font-bold">
                {nomeCliente(reserva)}
              </h3>

              <span className="rounded-full bg-red-500/10 px-3 py-1 text-xs font-semibold text-red-300">
                CANCELADA
              </span>
            </div>

            <p className="mt-3 font-semibold text-[#f47b20]">
              {formatarDia(reserva.dia_semana)} ·{" "}
              {formatarHora(reserva.hora_inicio)} –{" "}
              {formatarHora(reserva.hora_fim)}
            </p>

            <p className="mt-1 text-sm text-white/40">
              {formatarTipo(reserva.tipo)}
            </p>
          </div>

          <form action={restaurarReserva}>
            <input type="hidden" name="id" value={reserva.id} />

            <button
              type="submit"
              className="rounded-xl border border-[#f47b20]/40 px-5 py-3 text-sm font-bold text-[#f47b20] transition hover:bg-[#f47b20]/10"
            >
              Restaurar reserva
            </button>
          </form>
        </div>
      ))}
    </div>
  );
}

export default function CanceladasPage() {
  return (
    <main className="min-h-screen bg-[#0b0b0b] text-white">
      <header className="border-b border-white/10">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-[#f47b20]">
              Arena Sport & Bar
            </p>

            <h1 className="mt-1 text-xl font-black">
              Histórico
            </h1>
          </div>

          <Link
            href="/agenda"
            className="rounded-lg border border-white/10 px-4 py-2 text-sm transition hover:border-[#f47b20]/60"
          >
            ← Agenda
          </Link>
        </div>
      </header>

      <section className="mx-auto max-w-5xl px-6 py-12">
        <div className="mb-10">
          <h2 className="text-3xl font-black sm:text-4xl">
            Reservas canceladas
          </h2>

          <p className="mt-2 text-white/50">
            Consulte reservas retiradas da agenda e restaure quando necessário.
          </p>
        </div>

        <Suspense
          fallback={
            <div className="py-20 text-center text-white/40">
              Carregando histórico...
            </div>
          }
        >
          <ListaCanceladas />
        </Suspense>
      </section>
    </main>
  );
}
