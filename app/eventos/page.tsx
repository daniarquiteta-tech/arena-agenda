import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { createClient } from "@/lib/supabase/server";

const modulos = [
  {
    icone: "🏆",
    titulo: "Eventos esportivos",
    descricao:
      "Gerencie eventos X1, campeonatos e competições esportivas.",
    acao: "Gerenciar eventos esportivos",
    href: "/eventos/esportivos",
    disponivel: true,
  },
  {
    icone: "🎉",
    titulo: "Eventos particulares",
    descricao:
      "Gerencie locações do campo, área coberta e estrutura de apoio para festas e confraternizações.",
    acao: "Gerenciar locações",
    href: "/eventos/particulares",
    disponivel: false,
  },
  {
    icone: "🧮",
    titulo: "Orçamentos",
    descricao:
      "Calcule valores de locação, taxas, descontos e serviços adicionais.",
    acao: "Gerenciar orçamentos",
    href: "/eventos/orcamentos",
    disponivel: false,
  },
  {
    icone: "📄",
    titulo: "Contratos",
    descricao:
      "Organize contratos, condições comerciais e documentos dos eventos.",
    acao: "Gerenciar contratos",
    href: "/eventos/contratos",
    disponivel: false,
  },
];

async function ModuloEventos() {
  const supabase = await createClient();

  const { data: authData, error: authError } =
    await supabase.auth.getClaims();

  if (authError || !authData?.claims) {
    redirect("/auth/login");
  }

  return (
    <div className="space-y-8">
      <div className="grid gap-5 md:grid-cols-2">
        {modulos.map((modulo) => {
          const conteudo = (
            <>
              <div
                className={`mb-8 flex h-11 w-11 items-center justify-center rounded-xl text-xl ${
                  modulo.disponivel
                    ? "bg-[#f47b20]"
                    : "bg-white/10"
                }`}
              >
                {modulo.icone}
              </div>

              <h3 className="text-xl font-bold text-white">
                {modulo.titulo}
              </h3>

              <p className="mt-3 flex-1 text-sm leading-relaxed text-white/50">
                {modulo.descricao}
              </p>

              <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
                <span className="text-sm font-semibold text-[#f47b20]">
                  {modulo.acao}
                  {modulo.disponivel ? " →" : ""}
                </span>

                {!modulo.disponivel && (
                  <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-white/40">
                    Em desenvolvimento
                  </span>
                )}
              </div>
            </>
          );

          const estilo =
            "flex flex-col rounded-2xl border border-white/10 bg-white/[0.04] p-6";

          if (modulo.disponivel) {
            return (
              <Link
                key={modulo.titulo}
                href={modulo.href}
                className={`${estilo} transition hover:border-[#f47b20]/60 hover:bg-white/[0.07]`}
              >
                {conteudo}
              </Link>
            );
          }

          return (
            <div
              key={modulo.titulo}
              className={estilo}
            >
              {conteudo}
            </div>
          );
        })}
      </div>

      <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-6">
        <h3 className="text-lg font-bold">
          Espaços disponíveis para locação
        </h3>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-white/10 bg-[#0f0f0f] p-5">
            <p className="text-xs font-semibold uppercase tracking-widest text-[#f47b20]">
              Espaço 01
            </p>

            <h4 className="mt-2 font-bold">
              Campo society
            </h4>

            <p className="mt-2 text-sm leading-relaxed text-white/50">
              Jogos, eventos esportivos e locações
              particulares.
            </p>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#0f0f0f] p-5">
            <p className="text-xs font-semibold uppercase tracking-widest text-[#f47b20]">
              Espaço 02
            </p>

            <h4 className="mt-2 font-bold">
              Área coberta e estrutura de apoio
            </h4>

            <p className="mt-2 text-sm leading-relaxed text-white/50">
              Estrutura para eventos particulares com:
            </p>

            <ul className="mt-3 space-y-2 text-sm leading-relaxed text-white/50">
              <li>• 20 jogos de mesas e cadeiras.</li>

              <li>• Caixa de som ambiente.</li>

              <li>
                • Copa de apoio equipada com balcão
                e eletrodomésticos.
              </li>

              <li>• Acesso aos vestiários.</li>
            </ul>

            <p className="mt-4 text-xs font-medium text-[#f47b20]">
              Telão de LED disponível mediante
              contratação adicional.
            </p>
          </div>
        </div>

        <p className="mt-5 text-xs leading-relaxed text-white/40">
          Os espaços podem ser contratados separadamente
          ou em conjunto. O bar do Arena mantém seu
          funcionamento comercial normal durante os eventos.
        </p>
      </div>
    </div>
  );
}

export default function EventosPage() {
  return (
    <main className="min-h-screen bg-[#0b0b0b] text-white">
      <header className="border-b border-white/10">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-[#f47b20]">
              Arena Sport & Bar
            </p>

            <h1 className="mt-1 text-xl font-black">
              Eventos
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
            Gerenciamento de eventos
          </h2>

          <p className="mt-3 text-lg text-white/50">
            Organize eventos, locações, orçamentos
            e contratos do Arena.
          </p>
        </div>

        <Suspense
          fallback={
            <div className="py-20 text-center text-white/40">
              Carregando eventos...
            </div>
          }
        >
          <ModuloEventos />
        </Suspense>

        <div className="mt-16 border-t border-white/10 pt-6">
          <p className="text-sm text-white/30">
            Arena Sport & Bar · Cruzeiro do Sul — AC
          </p>
        </div>
      </section>
    </main>
  );
}
