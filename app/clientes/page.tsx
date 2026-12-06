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

function normalizarTexto(texto: string) {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function numeroWhatsApp(telefone: string | null) {
  if (!telefone) return null;

  const numero = telefone.replace(/\D/g, "");

  if (numero.length === 10 || numero.length === 11) {
    return `55${numero}`;
  }

  if (
    numero.startsWith("55") &&
    (numero.length === 12 || numero.length === 13)
  ) {
    return numero;
  }

  return null;
}

async function ListaClientes({
  searchParams,
}: {
  searchParams: Promise<{ busca?: string }>;
}) {
  const params = await searchParams;

  const busca =
    typeof params.busca === "string"
      ? params.busca.trim()
      : "";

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

  const termo = normalizarTexto(busca);
  const numerosBusca = busca.replace(/\D/g, "");

  const filtrados = lista.filter((cliente) => {
    if (!termo) return true;

    const nome = normalizarTexto(cliente.nome);
    const telefone = (cliente.telefone ?? "").replace(/\D/g, "");

    return (
      nome.includes(termo) ||
      (
        numerosBusca.length > 0 &&
        /^[\d\s()+.-]+$/.test(busca) &&
        telefone.includes(numerosBusca)
      )
    );
  });

  return (
    <div>
      <div className="mb-6 flex flex-col gap-4">
        <form
          action="/clientes"
          method="get"
          className="flex flex-wrap gap-3"
        >
          <input
            type="search"
            name="busca"
            defaultValue={busca}
            placeholder="Buscar por nome ou telefone..."
            aria-label="Buscar clientes"
            className="min-w-0 flex-1 rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3 text-sm text-white outline-none placeholder:text-white/30 focus:border-[#f47b20]"
          />

          <button
            type="submit"
            className="rounded-xl bg-[#f47b20] px-5 py-3 text-sm font-bold text-black transition hover:opacity-90"
          >
            Buscar
          </button>

          {busca && (
            <Link
              href="/clientes"
              className="rounded-xl border border-white/10 px-4 py-3 text-sm text-white/60 transition hover:text-white"
            >
              Limpar
            </Link>
          )}
        </form>

        <p className="text-sm text-white/45">
          {busca
            ? `${filtrados.length} de ${lista.length} clientes`
            : lista.length === 1
              ? "1 cliente cadastrado"
              : `${lista.length} clientes cadastrados`}
        </p>
      </div>

      {filtrados.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/10 p-12 text-center">
          <p className="font-semibold text-white/60">
            {busca
              ? "Nenhum cliente encontrado."
              : "Nenhum cliente cadastrado."}
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filtrados.map((cliente) => {
            const whatsapp = numeroWhatsApp(cliente.telefone);

            return (
              <div
                key={cliente.id}
                className="flex flex-col gap-4 rounded-2xl border border-white/10 bg-white/[0.04] p-6 sm:flex-row sm:items-start sm:justify-between"
              >
                <div className="flex min-w-0 items-start gap-4">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#f47b20] text-lg font-black text-black">
                    {cliente.nome?.charAt(0).toUpperCase() || "?"}
                  </div>

                  <div className="min-w-0">
                    <h3 className="break-words text-lg font-bold text-white">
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
                  </div>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  {whatsapp && (
                    <a
                      href={`https://wa.me/${whatsapp}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-lg border border-green-500/30 px-3 py-2 text-xs font-semibold text-green-400 transition hover:bg-green-500/10"
                    >
                      WhatsApp
                    </a>
                  )}

                  <Link
                    href={`/clientes/${cliente.id}/editar`}
                    className="rounded-lg border border-white/10 px-3 py-2 text-xs font-semibold text-white/60 transition hover:border-[#f47b20]/60 hover:text-[#f47b20]"
                  >
                    Editar
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function ClientesPage({
  searchParams,
}: {
  searchParams: Promise<{ busca?: string }>;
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
          <ListaClientes searchParams={searchParams} />
        </Suspense>
      </section>
    </main>
  );
}
