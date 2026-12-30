import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { createClient } from "@/lib/supabase/server";

type Contrato = {
  id: number;
  tipo: string;
  valor_integral: number | string;
  desconto: number | string;
  regra_desconto: string;
  dia_vencimento: number | null;
  ativo: boolean;
  clientes:
    | { nome: string }
    | { nome: string }[]
    | null;
};

const modulos = [
  {
    nome: "Visão geral",
    icone: "📊",
    descricao: "Contratos e indicadores financeiros.",
    href: "#visao-geral",
  },
  {
    nome: "Mensalidades",
    icone: "📅",
    descricao: "Valores, vencimentos e geração de cobranças.",
    href: "/financeiro/mensalidades",
  },
  {
    nome: "Contas a receber",
    icone: "💳",
    descricao: "Pagamentos, pendências e inadimplência.",
    href: "/financeiro/recebimentos",
  },
  {
    nome: "Diárias",
    icone: "⚽",
    descricao: "Recebimentos dos horários fixos e avulsos.",
    href: null,
  },
  {
    nome: "Eventos",
    icone: "🎉",
    descricao: "Valores contratados e recebimentos.",
    href: null,
  },
  {
    nome: "Bar",
    icone: "🍺",
    descricao: "Controle financeiro da operação do bar.",
    href: null,
  },
  {
    nome: "Despesas",
    icone: "🧾",
    descricao: "Custos fixos e despesas operacionais.",
    href: null,
  },
  {
    nome: "Relatórios",
    icone: "📈",
    descricao: "Faturamento e resultados do Arena.",
    href: null,
  },
];

function moeda(valor: number) {
  return valor.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

function valorMensal(contrato: Contrato) {
  return (
    Number(contrato.valor_integral) -
    Number(contrato.desconto)
  );
}

function nomeCliente(contrato: Contrato) {
  if (Array.isArray(contrato.clientes)) {
    return (
      contrato.clientes[0]?.nome ??
      "Cliente não informado"
    );
  }

  return (
    contrato.clientes?.nome ??
    "Cliente não informado"
  );
}

function quantidadeContratos(quantidade: number) {
  return quantidade === 1
    ? "1 contrato ativo"
    : `${quantidade} contratos ativos`;
}


// MENU FINANCEIRO

function MenuFinanceiro() {
  return (
    <nav
      aria-label="Módulos financeiros"
      className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
    >

      {modulos.map((modulo) => {
        const conteudo = (
          <>
            <div
              className={`mb-5 flex h-11 w-11 items-center justify-center rounded-xl text-xl ${
                modulo.href
                  ? "bg-[#f47b20]/15"
                  : "bg-white/5"
              }`}
            >
              {modulo.icone}
            </div>

            <h3 className="text-lg font-bold">
              {modulo.nome}
            </h3>

            <p className="mt-2 flex-1 text-sm leading-relaxed text-white/45">
              {modulo.descricao}
            </p>

            {modulo.href ? (
              <p className="mt-5 text-sm font-semibold text-[#f47b20]">
                Acessar →
              </p>
            ) : (
              <p className="mt-5 text-xs font-medium text-white/30">
                Em desenvolvimento
              </p>
            )}
          </>
        );

        if (modulo.href) {
          return (
            <Link
              key={modulo.nome}
              href={modulo.href}
              className="flex flex-col rounded-2xl border border-white/10 bg-white/[0.04] p-5 transition hover:border-[#f47b20]/60 hover:bg-white/[0.07]"
            >
              {conteudo}
            </Link>
          );
        }

        return (
          <div
            key={modulo.nome}
            className="flex flex-col rounded-2xl border border-white/5 bg-white/[0.02] p-5 opacity-60"
          >
            {conteudo}
          </div>
        );
      })}

    </nav>
  );
}


// PAINEL FINANCEIRO

async function PainelFinanceiro() {
  const supabase = await createClient();

  const { data: authData, error: authError } =
    await supabase.auth.getClaims();

  if (authError || !authData?.claims) {
    redirect("/auth/login");
  }

  const { data: perfil, error: erroPerfil } =
    await supabase.rpc("arena_perfil");

  if (erroPerfil || perfil !== "administrador") {
    return (
      <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-6">

        <h2 className="font-bold text-red-300">
          Acesso restrito
        </h2>

        <p className="mt-2 text-sm text-white/60">
          Esta página está disponível somente
          para administradores.
        </p>

        <Link
          href="/"
          className="mt-4 inline-block font-semibold text-[#f47b20]"
        >
          ← Voltar ao início
        </Link>

      </div>
    );
  }

  const { data, error } = await supabase
    .from("financeiro_contratos")
    .select(`
      id,
      tipo,
      valor_integral,
      desconto,
      regra_desconto,
      dia_vencimento,
      ativo,
      clientes (
        nome
      )
    `)
    .eq("ativo", true);

  if (error) {
    return (
      <div className="space-y-8">

        <MenuFinanceiro />

        <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-6">
          <p className="font-semibold text-red-300">
            Não foi possível carregar os contratos.
          </p>
        </div>

      </div>
    );
  }

  const contratos =
    (data ?? []) as unknown as Contrato[];

  contratos.sort((a, b) => {
    const diaA = a.dia_vencimento ?? 32;
    const diaB = b.dia_vencimento ?? 32;

    return (
      diaA - diaB ||
      nomeCliente(a).localeCompare(
        nomeCliente(b),
        "pt-BR"
      )
    );
  });

  const mensalistas = contratos.filter(
    (c) => c.tipo === "mensalista"
  );

  const escolinhas = contratos.filter(
    (c) => c.tipo === "escolinha"
  );

  const receitaMensal = contratos.reduce(
    (total, c) => total + valorMensal(c),
    0
  );

  const totalMensalistas = mensalistas.reduce(
    (total, c) => total + valorMensal(c),
    0
  );

  const totalEscolinhas = escolinhas.reduce(
    (total, c) => total + valorMensal(c),
    0
  );

  const semVencimento = contratos.filter(
    (c) => c.dia_vencimento === null
  ).length;

  return (
    <div className="space-y-10">

      {/* MENU DE NAVEGACAO */}

      <MenuFinanceiro />


      {/* INDICADORES FINANCEIROS */}

      <section
        id="visao-geral"
        className="scroll-mt-6 space-y-5"
      >

        <h2 className="text-2xl font-black">
          Visão geral
        </h2>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">

          <div className="rounded-2xl border border-[#f47b20]/30 bg-[#f47b20]/10 p-6">

            <p className="text-sm font-semibold text-[#f47b20]">
              Receita contratual prevista
            </p>

            <p className="mt-3 text-3xl font-black text-white">
              {moeda(receitaMensal)}
            </p>

            <p className="mt-2 text-xs text-white/50">
              Valor mensal considerando os descontos.
            </p>

          </div>

          <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-6">

            <p className="text-sm text-white/60">
              Mensalistas
            </p>

            <p className="mt-3 text-3xl font-black">
              {moeda(totalMensalistas)}
            </p>

            <p className="mt-2 text-xs text-white/40">
              {quantidadeContratos(mensalistas.length)}
            </p>

          </div>

          <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-6">

            <p className="text-sm text-white/60">
              Escolinhas
            </p>

            <p className="mt-3 text-3xl font-black text-green-400">
              {moeda(totalEscolinhas)}
            </p>

            <p className="mt-2 text-xs text-white/40">
              {quantidadeContratos(escolinhas.length)}
            </p>

          </div>

          <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-6">

            <p className="text-sm text-white/60">
              Vencimentos a definir
            </p>

            <p
              className={`mt-3 text-3xl font-black ${
                semVencimento > 0
                  ? "text-yellow-400"
                  : "text-green-400"
              }`}
            >
              {semVencimento}
            </p>

            <p className="mt-2 text-xs text-white/40">
              De {quantidadeContratos(contratos.length)}
            </p>

          </div>

        </div>

        {semVencimento > 0 && (
          <div className="rounded-xl border border-yellow-500/20 bg-yellow-500/5 p-4">

            <p className="text-sm font-semibold text-yellow-400">
              Existem contratos sem vencimento definido.
            </p>

            <p className="mt-1 text-xs text-white/50">
              As cobranças desses clientes serão
              configuradas após a confirmação das datas.
            </p>

          </div>
        )}

      </section>


      {/* CONTRATOS MENSAIS */}

      <section>

        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">

          <h2 className="text-2xl font-black">
            Contratos mensais
          </h2>

          <span className="rounded-full bg-white/10 px-4 py-2 text-sm font-semibold text-white/60">
            {contratos.length} ativos
          </span>

        </div>

        {contratos.length === 0 ? (

          <div className="rounded-2xl border border-dashed border-white/10 p-10 text-center text-white/40">
            Nenhum contrato ativo cadastrado.
          </div>

        ) : (

          <div className="grid gap-4 lg:grid-cols-2">

            {contratos.map((contrato) => (
              <article
                key={contrato.id}
                className="rounded-2xl border border-white/10 bg-white/[0.04] p-6"
              >

                <div className="flex flex-wrap items-start justify-between gap-4">

                  <div className="min-w-0">

                    <h3 className="break-words text-xl font-black">
                      {nomeCliente(contrato)}
                    </h3>

                    <div className="mt-3 flex flex-wrap gap-2">

                      <span
                        className={`rounded-full px-3 py-1 text-xs font-bold ${
                          contrato.tipo === "escolinha"
                            ? "bg-green-500/10 text-green-400"
                            : "bg-[#f47b20]/10 text-[#f47b20]"
                        }`}
                      >
                        {contrato.tipo === "escolinha"
                          ? "Escolinha"
                          : "Mensalista"}
                      </span>

                      <span className="rounded-full bg-green-500/10 px-3 py-1 text-xs font-semibold text-green-400">
                        Ativo
                      </span>

                    </div>

                  </div>

                  <div className="text-right">

                    <p className="text-2xl font-black text-[#f47b20]">
                      {moeda(valorMensal(contrato))}
                    </p>

                    <p className="mt-1 text-xs text-white/40">
                      por mês
                    </p>

                  </div>

                </div>

                <div className="mt-5 space-y-3 border-t border-white/10 pt-5">

                  <div className="flex items-center justify-between gap-3 text-sm">

                    <span className="text-white/50">
                      Valor integral
                    </span>

                    <span>
                      {moeda(Number(contrato.valor_integral))}
                    </span>

                  </div>

                  <div className="flex items-center justify-between gap-3 text-sm">

                    <span className="text-white/50">
                      Desconto
                    </span>

                    <span className="text-green-400">
                      {moeda(Number(contrato.desconto))}
                    </span>

                  </div>

                  <div className="flex items-center justify-between gap-3 text-sm">

                    <span className="text-white/50">
                      Condição
                    </span>

                    <span className="text-right">
                      {contrato.regra_desconto === "permanente"
                        ? "Desconto permanente"
                        : contrato.regra_desconto === "pontualidade"
                          ? "Pagamento em dia"
                          : "Sem desconto"}
                    </span>

                  </div>

                  <div className="flex items-center justify-between gap-3 text-sm">

                    <span className="text-white/50">
                      Vencimento
                    </span>

                    {contrato.dia_vencimento !== null ? (

                      <span className="rounded-full bg-white/10 px-3 py-1 font-semibold">
                        Dia {contrato.dia_vencimento}
                      </span>

                    ) : (

                      <span className="rounded-full bg-yellow-500/10 px-3 py-1 font-semibold text-yellow-400">
                        A definir
                      </span>

                    )}

                  </div>

                </div>

              </article>
            ))}

          </div>

        )}

      </section>

      <p className="text-xs leading-relaxed text-white/40">
        A receita contratual é uma previsão mensal,
        não representa pagamentos efetivamente recebidos
        e não inclui diárias, eventos ou receitas do bar.
      </p>

    </div>
  );
}


export default function FinanceiroPage() {
  return (
    <main className="min-h-screen bg-[#0b0b0b] text-white">

      <header className="border-b border-white/10">

        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-5">

          <div>

            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-[#f47b20]">
              Arena Sport & Bar
            </p>

            <h1 className="mt-1 text-xl font-black">
              Financeiro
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

        <div className="mb-10">

          <h2 className="text-4xl font-black sm:text-5xl">
            Controle financeiro
          </h2>

          <p className="mt-3 text-lg text-white/50">
            Gerencie as receitas, despesas e recebimentos
            do Arena Sport & Bar.
          </p>

        </div>

        <Suspense
          fallback={
            <div className="py-20 text-center text-white/40">
              Carregando financeiro...
            </div>
          }
        >
          <PainelFinanceiro />
        </Suspense>

      </section>

    </main>
  );
}
