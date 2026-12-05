import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { createClient } from "@/lib/supabase/server";

type Cliente = {
  id: number;
  nome: string;
  telefone: string | null;
  observacoes: string | null;
};

async function ListaClientes() {
  const supabase = await createClient();

  const { data: authData, error: authError } =
    await supabase.auth.getClaims();

  if (authError || !authData?.claims) {
    redirect("/auth/login");
  }

  const { data: clientes, error } = await supabase
    .from("clientes")
    .select("id, nome, telefone, observacoes")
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

  const lista = (clientes ?? []) as Cliente[];

  if (lista.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-white/10 p-12 text-center">
        <p className="font-semibold text-white/60">
          Nenhum cliente cadastrado.
        </p>
      </div>
    );
  }

  return (
    <div className="grid gap-4 md:grid-cols-2">
      {lista.map((cliente) => (
        <div
          key={cliente.id}
          className="flex items-start justify-between gap-4 rounded-2xl border border-white/10 bg-white/[0.04] p-6"
        >
          <div className="flex min-w-0 items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#f47b20] text-lg font-black text-black">
              {cliente.nome?.charAt(0).toUpperCase() || "?"}
            </div>

            <div className="min-w-0">
              <h3 className="truncate text-lg font-bold text-white">
                {cliente.nome}
              </h3>

              {cliente.telefone ? (
                <p className="mt-1 text-sm text-white/55">
                  {cliente.telefone}
                </p>
              ) : (
                <p className="mt-1 text-sm text-white/25">
                  Sem telefone cadastrado
                </p>
              )}

              {cliente.observacoes?.trim() && (
                <p className="mt-2 text-xs font-medium text-[#f47b20]/80">
                  Observação cadastrada
                </p>
              )}

              <p className="mt-2 text-xs text-white/25">
                Cliente #{cliente.id}
              </p>
            </div>
          </div>

          <Link
            href={`/clientes/${cliente.id}/editar`}
            className="shrink-0 rounded-lg border border-white/10 px-3 py-2 text-xs font-semibold text-white/60 transition hover:border-[#f47b20]/60 hover:text-[#f47b20]"
          >
            Editar
          </Link>
        </div>
      ))}
    </div>
  );
}

export default function ClientesPage() {
  return (
    <main className="min-h-screen bg-[#0b0b0b] text-white">
      <header className="border-b border-white/10">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-[#f47b20]">
              Arena Sport & Bar
            </p>

            <h1 className="mt-1 text-xl font-black">
              Clientes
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
              Clientes cadastrados
            </h2>

            <p className="mt-3 text-lg text-white/50">
              Consulte os clientes já cadastrados no Arena.
            </p>
          </div>

          <Link
            href="/clientes/novo"
            className="rounded-xl bg-[#f47b20] px-5 py-3 text-center text-sm font-bold text-black transition hover:opacity-90"
          >
            + Novo cliente
          </Link>
        </div>

        <Suspense
          fallback={
            <div className="py-20 text-center text-white/40">
              Carregando clientes...
            </div>
          }
        >
          <ListaClientes />
        </Suspense>
      </section>
    </main>
  );
}
