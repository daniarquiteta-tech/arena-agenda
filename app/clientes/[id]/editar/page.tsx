import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { Suspense } from "react";

import { createClient } from "@/lib/supabase/server";

const categoriasClientes = [
  {
    valor: "diarista",
    nome: "Diarista",
    descricao: "Paga por jogo realizado.",
    estilo: "text-yellow-400",
  },
  {
    valor: "mensalista",
    nome: "Mensalista",
    descricao: "Possui contratação mensal.",
    estilo: "text-[#f47b20]",
  },
  {
    valor: "escolinha",
    nome: "Escolinha",
    descricao: "Contratação para aulas e treinamentos.",
    estilo: "text-green-400",
  },
  {
    valor: "organizador_esportivo",
    nome: "Organizador esportivo",
    descricao: "Organiza X1, campeonatos e outros eventos esportivos.",
    estilo: "text-purple-400",
  },
  {
    valor: "contratante_particular",
    nome: "Contratante particular",
    descricao: "Contrata o espaço para eventos particulares.",
    estilo: "text-blue-400",
  },
];

async function atualizarCliente(formData: FormData) {
  "use server";

  const supabase = await createClient();

  const { data: authData, error: authError } =
    await supabase.auth.getClaims();

  if (authError || !authData?.claims) {
    redirect("/auth/login");
  }

  const id = Number(formData.get("id"));
  const nome = String(formData.get("nome") ?? "").trim();
  const telefone = String(formData.get("telefone") ?? "").trim();
  const observacoes = String(formData.get("observacoes") ?? "").trim();

  const categoriasSelecionadas = formData
    .getAll("categorias")
    .map(String);

  const categoriasValidas = categoriasClientes
    .filter((categoria) =>
      categoriasSelecionadas.includes(categoria.valor)
    )
    .map((categoria) => categoria.valor);

  const categorias =
    categoriasValidas.length > 0
      ? categoriasValidas
      : ["a_definir"];

  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new Error("Cliente inválido.");
  }

  if (!nome) {
    throw new Error("Informe o nome do cliente.");
  }

  const { error } = await supabase
    .from("clientes")
    .update({
      nome,
      telefone: telefone || null,
      observacoes: observacoes || null,
      categorias,
    })
    .eq("id", id);

  if (error) {
    throw new Error(error.message);
  }

  revalidatePath("/clientes");
  revalidatePath("/agenda");
  revalidatePath("/reservas/nova");
  revalidatePath("/eventos");

  redirect("/clientes");
}

async function FormularioEditarCliente({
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

  const { data: cliente, error } = await supabase
    .from("clientes")
    .select("id, nome, telefone, observacoes, categorias")
    .eq("id", Number(id))
    .single();

  if (error || !cliente) {
    return (
      <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-6">
        <p className="font-semibold text-red-300">
          Cliente não encontrado.
        </p>

        <Link
          href="/clientes"
          className="mt-4 inline-block text-sm font-semibold text-[#f47b20]"
        >
          ← Voltar para clientes
        </Link>
      </div>
    );
  }

  const categoriasAtuais: string[] = Array.isArray(
    cliente.categorias
  )
    ? cliente.categorias
    : [];

  return (
    <form
      action={atualizarCliente}
      className="space-y-6 rounded-2xl border border-white/10 bg-white/[0.04] p-6 sm:p-8"
    >
      <input type="hidden" name="id" value={cliente.id} />

      <div>
        <label
          htmlFor="nome"
          className="mb-2 block text-sm font-semibold"
        >
          Nome do cliente
        </label>

        <input
          id="nome"
          name="nome"
          type="text"
          required
          defaultValue={cliente.nome}
          className="w-full rounded-xl border border-white/10 bg-[#151515] px-4 py-3 text-white outline-none transition focus:border-[#f47b20]"
        />

        <p className="mt-2 text-sm text-white/40">
          Pode ser o nome da equipe, empresa ou responsável pela reserva.
        </p>
      </div>

      <div>
        <label
          htmlFor="telefone"
          className="mb-2 block text-sm font-semibold"
        >
          Telefone / WhatsApp
        </label>

        <input
          id="telefone"
          name="telefone"
          type="text"
          inputMode="tel"
          defaultValue={cliente.telefone ?? ""}
          placeholder="Ex.: (68) 99999-9999"
          className="w-full rounded-xl border border-white/10 bg-[#151515] px-4 py-3 text-white outline-none transition placeholder:text-white/20 focus:border-[#f47b20]"
        />

        <p className="mt-2 text-sm text-white/40">
          Campo opcional.
        </p>
      </div>

      <fieldset className="border-t border-white/10 pt-6">
        <legend className="text-lg font-bold text-white">
          Categorias do cliente
        </legend>

        <p className="mb-5 mt-2 text-sm text-white/50">
          Selecione uma ou mais categorias.
        </p>

        <div className="grid gap-3 sm:grid-cols-2">
          {categoriasClientes.map((categoria) => (
            <label
              key={categoria.valor}
              className="flex cursor-pointer items-start gap-3 rounded-xl border border-white/10 bg-black/20 p-4 transition hover:border-[#f47b20]/50"
            >
              <input
                type="checkbox"
                name="categorias"
                value={categoria.valor}
                defaultChecked={categoriasAtuais.includes(
                  categoria.valor
                )}
                className="mt-1 h-5 w-5 shrink-0 accent-[#f47b20]"
              />

              <div>
                <p
                  className={`text-sm font-bold ${categoria.estilo}`}
                >
                  {categoria.nome}
                </p>

                <p className="mt-1 text-xs leading-relaxed text-white/45">
                  {categoria.descricao}
                </p>
              </div>
            </label>
          ))}
        </div>

        <p className="mt-4 text-xs text-white/40">
          Caso nenhuma categoria seja selecionada, o cadastro
          permanecerá como A definir.
        </p>
      </fieldset>

      <div className="border-t border-white/10 pt-6">
        <label
          htmlFor="observacoes"
          className="mb-2 block text-sm font-semibold"
        >
          Observações
        </label>

        <textarea
          id="observacoes"
          name="observacoes"
          rows={4}
          defaultValue={cliente.observacoes ?? ""}
          placeholder="Ex.: responsável pela equipe, preferência de horário, informações de pagamento..."
          className="w-full resize-none rounded-xl border border-white/10 bg-[#151515] px-4 py-3 text-white outline-none transition placeholder:text-white/20 focus:border-[#f47b20]"
        />

        <p className="mt-2 text-sm text-white/40">
          Use apenas quando houver alguma informação útil para a equipe.
        </p>
      </div>

      <div className="flex flex-col gap-3 pt-3 sm:flex-row">
        <button
          type="submit"
          className="rounded-xl bg-[#f47b20] px-6 py-3 font-bold text-black transition hover:opacity-90"
        >
          Salvar alterações
        </button>

        <Link
          href="/clientes"
          className="rounded-xl border border-white/10 px-6 py-3 text-center font-semibold text-white/70 transition hover:border-white/30"
        >
          Cancelar
        </Link>
      </div>
    </form>
  );
}

export default function EditarClientePage({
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
              Editar cliente
            </h1>
          </div>

          <Link
            href="/clientes"
            className="rounded-lg border border-white/10 px-4 py-2 text-sm transition hover:border-[#f47b20]/60"
          >
            ← Clientes
          </Link>
        </div>
      </header>

      <section className="mx-auto max-w-4xl px-6 py-12">
        <div className="mb-8">
          <h2 className="text-3xl font-black sm:text-4xl">
            Alterar cliente
          </h2>

          <p className="mt-2 text-white/50">
            Atualize os dados cadastrados no sistema.
          </p>
        </div>

        <Suspense
          fallback={
            <div className="py-20 text-center text-white/40">
              Carregando cliente...
            </div>
          }
        >
          <FormularioEditarCliente params={params} />
        </Suspense>
      </section>
    </main>
  );
}
