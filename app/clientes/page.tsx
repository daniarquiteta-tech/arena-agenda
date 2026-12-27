https://github.com/daniarquiteta-tech/arena-agenda/edit/main/app/clientes/page.tsx?utm_source=chatgpt.comimport Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { createClient } from "@/lib/supabase/server";
import { alterarStatusCliente, excluirCliente } from "./actions";

type Cliente = {
  id: number;
  nome: string;
  telefone: string | null;
  observacoes: string | null;
  ativo: boolean;
  categorias: string[] | null;
  reservas: { count: number }[];
};

type Parametros = {
  busca?: string;
  categoria?: string;
  status?: string;
  confirmar?: string;
  id?: string;
  sucesso?: string;
  erro?: string;
};

const categoriasClientes = [
  { valor: "diarista", nome: "Diarista", estilo: "bg-yellow-500/10 text-yellow-400" },
  { valor: "mensalista", nome: "Mensalista", estilo: "bg-[#f47b20]/10 text-[#f47b20]" },
  { valor: "escolinha", nome: "Escolinha", estilo: "bg-green-500/10 text-green-400" },
  { valor: "organizador_esportivo", nome: "Organizador esportivo", estilo: "bg-purple-500/10 text-purple-400" },
  { valor: "contratante_particular", nome: "Contratante particular", estilo: "bg-blue-500/10 text-blue-400" },
  { valor: "a_definir", nome: "A definir", estilo: "bg-white/10 text-white/50" },
];

function categoriasDoCliente(cliente: Cliente) {
  const definidas = categoriasClientes.filter(
    (categoria) =>
      categoria.valor !== "a_definir" &&
      cliente.categorias?.includes(categoria.valor)
  );

  return definidas.length > 0
    ? definidas
    : categoriasClientes.filter((categoria) => categoria.valor === "a_definir");
}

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

function podeExcluir(cliente: Cliente) {
  return cliente.reservas?.[0]?.count === 0;
}

async function ListaClientes({
  searchParams,
}: {
  searchParams: Promise<Parametros>;
}) {
  const params = await searchParams;

  const busca =
    typeof params.busca === "string"
      ? params.busca.trim()
      : "";

  const status =
    params.status === "inativos"
      ? "inativos"
      : params.status === "todos"
        ? "todos"
        : "ativos";

  const categoria = categoriasClientes.some(
    (item) => item.valor === params.categoria
  ) ? params.categoria! : "todas";

  const supabase = await createClient();

  const { data: authData, error: authError } =
    await supabase.auth.getClaims();

  if (authError || !authData?.claims) {
    redirect("/auth/login");
  }

  const { data: clientes, error } = await supabase
    .from("clientes")
    .select("id, nome, telefone, observacoes, ativo, categorias, reservas(count)")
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

  const lista = (clientes ?? []) as unknown as Cliente[];

  const totalAtivos = lista.filter((c) => c.ativo).length;
  const totalInativos = lista.filter((c) => !c.ativo).length;

  const termo = normalizarTexto(busca);
  const numerosBusca = busca.replace(/\D/g, "");

  const filtrados = lista.filter((cliente) => {
    if (status === "ativos" && !cliente.ativo) {
      return false;
    }

    if (status === "inativos" && cliente.ativo) {
      return false;
    }

    if (
      categoria !== "todas" &&
      !categoriasDoCliente(cliente).some((item) => item.valor === categoria)
    ) {
      return false;
    }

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

  function criarLink(
    novoStatus: string,
    confirmar?: string,
    id?: number
  ) {
    const query = new URLSearchParams();

    query.set("status", novoStatus);

    if (busca) query.set("busca", busca);
    if (categoria !== "todas") query.set("categoria", categoria);
    if (confirmar) query.set("confirmar", confirmar);
    if (id !== undefined) query.set("id", String(id));

    return `/clientes?${query.toString()}`;
  }

  const clienteConfirmacao = lista.find(
    (cliente) => cliente.id === Number(params.id)
  );

  const confirmacao = params.confirmar;

  const confirmarExclusao =
    confirmacao === "excluir" &&
    clienteConfirmacao &&
    podeExcluir(clienteConfirmacao);

  const confirmarInativacao =
    confirmacao === "inativar" &&
    clienteConfirmacao?.ativo === true;

  const confirmarReativacao =
    confirmacao === "reativar" &&
    clienteConfirmacao?.ativo === false;

  const mensagensSucesso: Record<string, string> = {
    excluido: "Cliente excluído com sucesso.",
    inativado: "Cliente inativado com sucesso.",
    reativado: "Cliente reativado com sucesso.",
  };

  const mensagensErro: Record<string, string> = {
    dados_invalidos: "Os dados informados são inválidos.",
    status: "Não foi possível alterar o status do cliente.",
    verificacao: "Não foi possível verificar as reservas.",
    cliente_com_reservas:
      "Este cliente possui reservas vinculadas e não pode ser excluído.",
    exclusao: "Não foi possível excluir o cliente.",
  };

  const mensagemSucesso =
    typeof params.sucesso === "string"
      ? mensagensSucesso[params.sucesso]
      : undefined;

  const mensagemErro =
    typeof params.erro === "string"
      ? mensagensErro[params.erro]
      : undefined;

  return (
    <div>
      {mensagemSucesso && (
        <div className="mb-6 rounded-xl border border-green-500/30 bg-green-500/10 p-4 text-sm font-semibold text-green-400">
          {mensagemSucesso}
        </div>
      )}

      {mensagemErro && (
        <div className="mb-6 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm font-semibold text-red-300">
          {mensagemErro}
        </div>
      )}

      {clienteConfirmacao &&
        (confirmarExclusao ||
          confirmarInativacao ||
          confirmarReativacao) && (
          <div className="mb-6 rounded-2xl border border-[#f47b20]/40 bg-[#f47b20]/[0.06] p-6">
            <h3 className="text-xl font-bold">
              {confirmarExclusao
                ? "Confirmar exclusão"
                : confirmarInativacao
                  ? "Confirmar inativação"
                  : "Confirmar reativação"}
            </h3>

            <p className="mt-3 text-sm text-white/70">
              {confirmarExclusao
                ? "Deseja excluir definitivamente o cliente "
                : confirmarInativacao
                  ? "Deseja inativar o cliente "
                  : "Deseja reativar o cliente "}

              <strong className="text-white">
                {clienteConfirmacao.nome}
              </strong>
              ?
            </p>

            <p className="mt-2 text-sm text-white/50">
              {confirmarExclusao
                ? "Esta ação não poderá ser desfeita."
                : confirmarInativacao
                  ? "O cadastro e o histórico de reservas serão preservados. As reservas existentes não serão canceladas."
                  : "O cadastro voltará a ficar ativo."}
            </p>

            <div className="mt-5 flex flex-wrap gap-3">
              <form
                action={
                  confirmarExclusao
                    ? excluirCliente
                    : alterarStatusCliente
                }
              >
                <input
                  type="hidden"
                  name="id"
                  value={clienteConfirmacao.id}
                />

                {!confirmarExclusao && (
                  <input
                    type="hidden"
                    name="ativo"
                    value={confirmarReativacao ? "true" : "false"}
                  />
                )}

                <button
                  type="submit"
                  className={`rounded-xl px-5 py-3 text-sm font-bold transition hover:opacity-90 ${
                    confirmarExclusao
                      ? "bg-red-600 text-white"
                      : "bg-[#f47b20] text-black"
                  }`}
                >
                  {confirmarExclusao
                    ? "Sim, excluir"
                    : confirmarInativacao
                      ? "Sim, inativar"
                      : "Sim, reativar"}
                </button>
              </form>

              <Link
                href={criarLink(status)}
                className="rounded-xl border border-white/15 px-5 py-3 text-sm font-semibold text-white/70"
              >
                Cancelar
              </Link>
            </div>
          </div>
        )}

      <div className="mb-6 flex flex-col gap-5">
        <form
          action="/clientes"
          method="get"
          className="flex flex-wrap gap-3"
        >
          <input
            type="hidden"
            name="status"
            value={status}
          />

          <input
            type="search"
            name="busca"
            defaultValue={busca}
            placeholder="Buscar por nome ou telefone..."
            aria-label="Buscar clientes"
            className="min-w-0 flex-1 rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3 text-sm text-white outline-none placeholder:text-white/30 focus:border-[#f47b20]"
          />

          <select
            name="categoria"
            defaultValue={categoria}
            aria-label="Filtrar por categoria"
            className="w-full rounded-xl border border-white/10 bg-[#151515] px-4 py-3 text-sm text-white outline-none focus:border-[#f47b20] sm:w-auto"
          >
            <option value="todas">Todas as categorias</option>
            {categoriasClientes.map((item) => (
              <option key={item.valor} value={item.valor}>
                {item.nome}
              </option>
            ))}
          </select>

          <button
            type="submit"
            className="rounded-xl bg-[#f47b20] px-5 py-3 text-sm font-bold text-black transition hover:opacity-90"
          >
            Buscar / filtrar
          </button>

          {(busca || categoria !== "todas") && (
            <Link
              href={`/clientes?status=${status}`}
              className="rounded-xl border border-white/10 px-4 py-3 text-sm text-white/60 hover:text-white"
            >
              Limpar
            </Link>
          )}
        </form>

        <div className="flex flex-wrap gap-2">
          {[
            { valor: "ativos", nome: "Ativos", total: totalAtivos },
            { valor: "inativos", nome: "Inativos", total: totalInativos },
            { valor: "todos", nome: "Todos", total: lista.length },
          ].map((filtro) => (
            <Link
              key={filtro.valor}
              href={criarLink(filtro.valor)}
              className={`rounded-xl border px-4 py-2 text-sm font-semibold transition ${
                status === filtro.valor
                  ? "border-[#f47b20] bg-[#f47b20] text-black"
                  : "border-white/10 bg-white/[0.03] text-white/60 hover:border-[#f47b20]/50"
              }`}
            >
              {filtro.nome} ({filtro.total})
            </Link>
          ))}
        </div>

        <p className="text-sm text-white/45">
          {filtrados.length === 1
            ? "1 cliente encontrado"
            : `${filtrados.length} clientes encontrados`}
        </p>
      </div>

      {filtrados.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/10 p-12 text-center">
          <p className="font-semibold text-white/60">
            Nenhum cliente encontrado.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filtrados.map((cliente) => {
            const whatsapp = numeroWhatsApp(cliente.telefone);

            return (
              <div
                key={cliente.id}
                className={`flex flex-col gap-5 rounded-2xl border p-6 ${
                  cliente.ativo
                    ? "border-white/10 bg-white/[0.04]"
                    : "border-white/[0.06] bg-white/[0.02]"
                }`}
              >
                <div className="flex min-w-0 items-start gap-4">
                  <div
                    className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-lg font-black ${
                      cliente.ativo
                        ? "bg-[#f47b20] text-black"
                        : "bg-white/10 text-white/40"
                    }`}
                  >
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
                      <p className="mt-1 text-sm text-white/30">
                        Sem telefone cadastrado
                      </p>
                    )}

                    <div className="mt-3 flex flex-wrap gap-2">
                      {categoriasDoCliente(cliente).map((item) => (
                        <span
                          key={item.valor}
                          className={`rounded-full px-3 py-1 text-xs font-semibold ${item.estilo}`}
                        >
                          {item.nome}
                        </span>
                      ))}
                    </div>

                    {cliente.observacoes?.trim() && (
                      <p className="mt-2 text-xs font-medium text-[#f47b20]/80">
                        Observação cadastrada
                      </p>
                    )}

                    {!cliente.ativo && (
                      <p className="mt-2 text-xs font-semibold text-white/40">
                        Cadastro inativo
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 border-t border-white/[0.06] pt-4">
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

                  {cliente.ativo ? (
                    <Link
                      href={criarLink(status, "inativar", cliente.id)}
                      scroll={true}
                      className="rounded-lg border border-yellow-500/25 px-3 py-2 text-xs font-semibold text-yellow-500 transition hover:bg-yellow-500/10"
                    >
                      Inativar
                    </Link>
                  ) : (
                    <Link
                      href={criarLink(status, "reativar", cliente.id)}
                      scroll={true}
                      className="rounded-lg border border-green-500/30 px-3 py-2 text-xs font-semibold text-green-400 transition hover:bg-green-500/10"
                    >
                      Reativar
                    </Link>
                  )}

                  {podeExcluir(cliente) && (
                    <Link
                      href={criarLink(status, "excluir", cliente.id)}
                      scroll={true}
                      className="rounded-lg border border-red-500/25 px-3 py-2 text-xs font-semibold text-red-400 transition hover:bg-red-500/10"
                    >
                      Excluir
                    </Link>
                  )}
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
              Consulte e filtre os clientes cadastrados no Arena.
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
