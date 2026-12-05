import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { Suspense } from "react";

import { createClient } from "@/lib/supabase/server";

async function atualizarReserva(formData: FormData) {
  "use server";

  const supabase = await createClient();

  const id = Number(formData.get("id"));
  const cliente_id = Number(formData.get("cliente_id"));
  const dia_semana = String(formData.get("dia_semana"));
  const hora_inicio = String(formData.get("hora_inicio"));
  const hora_fim = String(formData.get("hora_fim"));
  const tipo = String(formData.get("tipo"));
  const recorrente = formData.get("recorrente") === "on";

  const { error } = await supabase
    .from("reservas")
    .update({
      cliente_id,
      dia_semana,
      hora_inicio,
      hora_fim,
      tipo,
      recorrente,
    })
    .eq("id", id);

  if (error) {
    throw new Error(error.message);
  }

  revalidatePath("/agenda");
  redirect("/agenda");
}

async function cancelarReserva(formData: FormData) {
  "use server";

  const supabase = await createClient();

  const id = Number(formData.get("id"));

  const { error } = await supabase
    .from("reservas")
    .update({
      status: "cancelado",
    })
    .eq("id", id);

  if (error) {
    throw new Error(error.message);
  }

  revalidatePath("/agenda");
  redirect("/agenda");
}

async function FormularioEditarReserva({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const supabase = await createClient();

  const { data: authData, error: authError } =
    await supabase.auth.getClaims();

  if (authError || !authData?.claims) {
    redirect("/auth/login");
  }

  const { data: reserva, error: reservaError } = await supabase
    .from("reservas")
    .select(
      "id, cliente_id, dia_semana, hora_inicio, hora_fim, tipo, recorrente, status"
    )
    .eq("id", Number(id))
    .single();

  if (reservaError || !reserva) {
    return (
      <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-6">
        <p className="font-semibold text-red-300">
          Reserva não encontrada.
        </p>

        <Link
          href="/agenda"
          className="mt-4 inline-block text-sm font-semibold text-[#f47b20]"
        >
          ← Voltar para a agenda
        </Link>
      </div>
    );
  }

  const { data: clientes, error: clientesError } = await supabase
    .from("clientes")
    .select("id, nome")
    .order("nome", { ascending: true });

  if (clientesError) {
    return (
      <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-6">
        <p className="font-semibold text-red-300">
          Não foi possível carregar os clientes.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <form
        action={atualizarReserva}
        className="space-y-6 rounded-2xl border border-white/10 bg-white/[0.04] p-6 sm:p-8"
      >
        <input type="hidden" name="id" value={reserva.id} />

        <div>
          <label className="mb-2 block text-sm font-semibold">
            Cliente
          </label>

          <select
            name="cliente_id"
            required
            defaultValue={String(reserva.cliente_id)}
            className="w-full rounded-xl border border-white/10 bg-[#151515] px-4 py-3 text-white outline-none focus:border-[#f47b20]"
          >
            {clientes?.map((cliente) => (
              <option key={cliente.id} value={cliente.id}>
                {cliente.nome}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-2 block text-sm font-semibold">
            Dia da semana
          </label>

          <select
            name="dia_semana"
            required
            defaultValue={reserva.dia_semana}
            className="w-full rounded-xl border border-white/10 bg-[#151515] px-4 py-3 text-white outline-none focus:border-[#f47b20]"
          >
            <option value="segunda">Segunda-feira</option>
            <option value="terca">Terça-feira</option>
            <option value="quarta">Quarta-feira</option>
            <option value="quinta">Quinta-feira</option>
            <option value="sexta">Sexta-feira</option>
            <option value="sabado">Sábado</option>
          </select>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label className="mb-2 block text-sm font-semibold">
              Horário inicial
            </label>

            <input
              type="time"
              name="hora_inicio"
              required
              defaultValue={reserva.hora_inicio?.slice(0, 5)}
              className="w-full rounded-xl border border-white/10 bg-[#151515] px-4 py-3 text-white outline-none focus:border-[#f47b20]"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-semibold">
              Horário final
            </label>

            <input
              type="time"
              name="hora_fim"
              required
              defaultValue={reserva.hora_fim?.slice(0, 5)}
              className="w-full rounded-xl border border-white/10 bg-[#151515] px-4 py-3 text-white outline-none focus:border-[#f47b20]"
            />
          </div>
        </div>

        <div>
          <label className="mb-2 block text-sm font-semibold">
            Tipo
          </label>

          <select
            name="tipo"
            required
            defaultValue={reserva.tipo ?? "a_definir"}
            className="w-full rounded-xl border border-white/10 bg-[#151515] px-4 py-3 text-white outline-none focus:border-[#f47b20]"
          >
            <option value="a_definir">A definir</option>
            <option value="diaria">Diária</option>
            <option value="escolinha">Escolinha</option>
            <option value="evento">Evento</option>
          </select>
        </div>

        <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-white/10 bg-black/20 p-4">
          <input
            type="checkbox"
            name="recorrente"
            defaultChecked={Boolean(reserva.recorrente)}
            className="h-5 w-5 accent-[#f47b20]"
          />

          <div>
            <p className="font-semibold">Horário fixo</p>
            <p className="text-sm text-white/40">
              Marque se essa reserva se repete semanalmente.
            </p>
          </div>
        </label>

        <div className="flex flex-col gap-3 pt-3 sm:flex-row">
          <button
            type="submit"
            className="rounded-xl bg-[#f47b20] px-6 py-3 font-bold text-black transition hover:opacity-90"
          >
            Salvar alterações
          </button>

          <Link
            href="/agenda"
            className="rounded-xl border border-white/10 px-6 py-3 text-center font-semibold text-white/70 transition hover:border-white/30"
          >
            Voltar
          </Link>
        </div>
      </form>

      <div className="rounded-2xl border border-red-500/20 bg-red-500/[0.04] p-6">
        <h3 className="font-bold text-white">
          Cancelar esta reserva
        </h3>

        <p className="mt-1 text-sm text-white/40">
          A reserva deixará de aparecer na agenda, mas permanecerá registrada no sistema.
        </p>

        <form action={cancelarReserva} className="mt-5">
          <input type="hidden" name="id" value={reserva.id} />

          <button
            type="submit"
            className="rounded-xl border border-red-500/40 px-5 py-3 text-sm font-bold text-red-300 transition hover:bg-red-500/10"
          >
            Cancelar reserva
          </button>
        </form>
      </div>
    </div>
  );
}

export default function EditarReservaPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <main className="min-h-screen bg-[#0b0b0b] text-white">
      <header className="border-b border-white/10">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-6 py-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-[#f47b20]">
              Arena Sport & Bar
            </p>

            <h1 className="mt-1 text-xl font-black">
              Editar reserva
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

      <section className="mx-auto max-w-4xl px-6 py-12">
        <div className="mb-8">
          <h2 className="text-3xl font-black sm:text-4xl">
            Alterar reserva
          </h2>

          <p className="mt-2 text-white/50">
            Atualize os dados do horário selecionado.
          </p>
        </div>

        <Suspense
          fallback={
            <div className="py-20 text-center text-white/40">
              Carregando reserva...
            </div>
          }
        >
          <FormularioEditarReserva params={params} />
        </Suspense>
      </section>
    </main>
  );
}
