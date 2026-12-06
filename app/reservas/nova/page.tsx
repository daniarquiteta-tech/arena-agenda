import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { Suspense } from "react";

import { createClient } from "@/lib/supabase/server";

type Parametros = {
  erro?: string;
};

async function salvarReserva(formData: FormData) {
  "use server";

  const supabase = await createClient();

  const { data: authData, error: authError } =
    await supabase.auth.getClaims();

  if (authError || !authData?.claims) {
    redirect("/auth/login");
  }

  const cliente_id = Number(formData.get("cliente_id"));
  const dia_semana = String(formData.get("dia_semana"));
  const hora_inicio = String(formData.get("hora_inicio"));
  const hora_fim = String(formData.get("hora_fim"));
  const tipo = String(formData.get("tipo"));
  const recorrente = formData.get("recorrente") === "on";

  if (!Number.isSafeInteger(cliente_id) || cliente_id <= 0) {
    redirect("/reservas/nova?erro=cliente_invalido");
  }

  const { data: cliente, error: erroCliente } = await supabase
    .from("clientes")
    .select("id, ativo")
    .eq("id", cliente_id)
    .maybeSingle();

  if (erroCliente) {
    redirect("/reservas/nova?erro=verificacao");
  }

  if (!cliente || !cliente.ativo) {
    redirect("/reservas/nova?erro=cliente_inativo");
  }

  const { error } = await supabase.from("reservas").insert({
    cliente_id,
    dia_semana,
    hora_inicio,
    hora_fim,
    tipo,
    recorrente,
    status: "reservado",
  });

  if (error) {
    redirect("/reservas/nova?erro=reserva");
  }

  revalidatePath("/agenda");
  redirect("/agenda");
}

async function FormularioNovaReserva({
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

  const { data: clientes, error } = await supabase
    .from("clientes")
    .select("id, nome")
    .eq("ativo", true)
    .order("nome", { ascending: true });

  if (error) {
    return (
      <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-6">
        <p className="font-semibold text-red-300">
          Não foi possível carregar os clientes.
        </p>
        <p className="mt-2 text-sm text-red-200/60">
          {error.message}
        </p>
      </div>
    );
  }

  const mensagensErro: Record<string, string> = {
    cliente_invalido:
      "Selecione um cliente válido.",
    cliente_inativo:
      "Este cliente está inativo ou não está mais cadastrado. Selecione outro cliente ou reative o cadastro.",
    verificacao:
      "Não foi possível verificar o cadastro do cliente.",
    reserva:
      "Não foi possível salvar a reserva. Confira os dados e tente novamente.",
  };

  const mensagemErro =
    typeof params.erro === "string"
      ? mensagensErro[params.erro]
      : undefined;

  const semClientes = !clientes || clientes.length === 0;

  return (
    <div>
      {mensagemErro && (
        <div className="mb-6 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm font-semibold text-red-300">
          {mensagemErro}
        </div>
      )}

      {semClientes && (
        <div className="mb-6 rounded-xl border border-[#f47b20]/30 bg-[#f47b20]/10 p-4">
          <p className="text-sm font-semibold text-[#f47b20]">
            Nenhum cliente ativo disponível.
          </p>

          <Link
            href="/clientes"
            className="mt-2 inline-block text-sm text-white/70 underline"
          >
            Gerenciar clientes
          </Link>
        </div>
      )}

      <form
        action={salvarReserva}
        className="space-y-6 rounded-2xl border border-white/10 bg-white/[0.04] p-6 sm:p-8"
      >
        <div>
          <label className="mb-2 block text-sm font-semibold">
            Cliente
          </label>

          <select
            name="cliente_id"
            required
            disabled={semClientes}
            className="w-full rounded-xl border border-white/10 bg-[#151515] px-4 py-3 text-white outline-none focus:border-[#f47b20] disabled:opacity-50"
          >
            <option value="">Selecione o cliente</option>

            {clientes?.map((cliente) => (
              <option key={cliente.id} value={cliente.id}>
                {cliente.nome}
              </option>
            ))}
          </select>

          <p className="mt-2 text-xs text-white/40">
            Somente clientes ativos estão disponíveis para novas reservas.
          </p>
        </div>

        <div>
          <label className="mb-2 block text-sm font-semibold">
            Dia da semana
          </label>

          <select
            name="dia_semana"
            required
            className="w-full rounded-xl border border-white/10 bg-[#151515] px-4 py-3 text-white outline-none focus:border-[#f47b20]"
          >
            <option value="">Selecione o dia</option>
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
            disabled={semClientes}
            className="rounded-xl bg-[#f47b20] px-6 py-3 font-bold text-black transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Salvar reserva
          </button>

          <Link
            href="/agenda"
            className="rounded-xl border border-white/10 px-6 py-3 text-center font-semibold text-white/70 transition hover:border-white/30"
          >
            Cancelar
          </Link>
        </div>
      </form>
    </div>
  );
}

export default function NovaReservaPage({
  searchParams,
}: {
  searchParams: Promise<Parametros>;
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
              Nova reserva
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

      <section className="mx-auto max-w-4xl px-6 py-12">
        <div className="mb-8">
          <h2 className="text-3xl font-black sm:text-4xl">
            Cadastrar reserva
          </h2>
          <p className="mt-2 text-white/50">
            Preencha os dados abaixo para incluir um novo horário na agenda.
          </p>
        </div>

        <Suspense
          fallback={
            <div className="py-20 text-center text-white/40">
              Carregando formulário...
            </div>
          }
        >
          <FormularioNovaReserva searchParams={searchParams} />
        </Suspense>
      </section>
    </main>
  );
}
