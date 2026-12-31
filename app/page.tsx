import { AuthButton } from "@/components/auth-button";
import Link from "next/link";
import { Suspense } from "react";

import { createClient } from "@/lib/supabase/server";

async function MenuFinanceiro() {
  const supabase = await createClient();

  const { data: authData, error: authError } =
    await supabase.auth.getClaims();

  if (authError || !authData?.claims) {
    return null;
  }

  const { data: perfil, error: erroPerfil } =
    await supabase.rpc("arena_perfil");

  if (erroPerfil || perfil !== "administrador") {
    return null;
  }

  return (
    <Link
      href="/financeiro"
      className="group flex flex-col rounded-2xl border border-[#f47b20]/20 bg-[#f47b20]/[0.05] p-6 transition hover:border-[#f47b20]/60 hover:bg-[#f47b20]/10 md:col-span-2"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">

        <div className="mb-8 flex h-11 w-11 items-center justify-center rounded-xl bg-[#f47b20] text-xl text-black">
          📊
        </div>

        <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-medium text-white/50">
          Administrativo
        </span>

      </div>

      <h3 className="text-xl font-bold">
        Financeiro
      </h3>

      <p className="mt-2 flex-1 text-sm leading-relaxed text-white/50">
        Acompanhe mensalidades, contratos, recebimentos
        e pendências financeiras do Arena.
      </p>

      <p className="mt-8 text-sm font-semibold text-[#f47b20]">
        Abrir financeiro →
      </p>
    </Link>
  );
}

export default function Home() {
  return (
    <main className="min-h-screen bg-[#0b0b0b] text-white">

      <header className="border-b border-white/10">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-5">

          <div className="flex items-center gap-3">

            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#f47b20] text-xl font-black text-black">
              A
            </div>

            <div>
              <h1 className="text-lg font-bold leading-tight">
                ARENA
              </h1>

              <p className="text-xs tracking-[0.2em] text-[#f47b20]">
                SPORT & BAR
              </p>
            </div>

          </div>

          <Suspense
            fallback={
              <div className="text-sm text-white/40">
                Carregando...
              </div>
            }
          >
            <AuthButton />
          </Suspense>

        </div>
      </header>

      <section className="mx-auto max-w-7xl px-6 py-16">

        <div className="mb-14">

          <p className="mb-3 text-sm font-semibold uppercase tracking-[0.25em] text-[#f47b20]">
            Gestão Arena
          </p>

          <h2 className="max-w-3xl text-4xl font-black tracking-tight sm:text-5xl">
            Arena Agenda
          </h2>

          <p className="mt-5 max-w-2xl text-lg leading-relaxed text-white/60">
            Controle de horários, clientes, reservas e eventos
            do Arena Sport & Bar em um só lugar.
          </p>

        </div>

        <div className="grid gap-5 md:grid-cols-2">

          <Link
            href="/agenda"
            className="group flex flex-col rounded-2xl border border-white/10 bg-white/[0.04] p-6 transition hover:border-[#f47b20]/60 hover:bg-white/[0.07]"
          >
            <div className="mb-8 flex h-11 w-11 items-center justify-center rounded-xl bg-[#f47b20] text-xl text-black">
              📅
            </div>

            <h3 className="text-xl font-bold">
              Agenda semanal
            </h3>

            <p className="mt-2 flex-1 text-sm leading-relaxed text-white/50">
              Visualize os horários ocupados e disponíveis
              durante a semana.
            </p>

            <p className="mt-8 text-sm font-semibold text-[#f47b20]">
              Abrir agenda →
            </p>
          </Link>

          <Link
            href="/agenda/horarios-livres"
            className="group flex flex-col rounded-2xl border border-[#f47b20]/30 bg-[#f47b20]/[0.05] p-6 transition hover:border-[#f47b20]/60 hover:bg-[#f47b20]/10"
          >
            <div className="mb-8 flex h-11 w-11 items-center justify-center rounded-xl bg-[#f47b20] text-xl text-black">
              🕒
            </div>

            <h3 className="text-xl font-bold">
              Horários livres
            </h3>

            <p className="mt-2 flex-1 text-sm leading-relaxed text-white/50">
              Consulte a disponibilidade do campo e gere
              automaticamente os cards para Instagram e WhatsApp.
            </p>

            <p className="mt-8 text-sm font-semibold text-[#f47b20]">
              Gerar cards →
            </p>
          </Link>

          <Link
            href="/clientes"
            className="group flex flex-col rounded-2xl border border-white/10 bg-white/[0.04] p-6 transition hover:border-[#f47b20]/60 hover:bg-white/[0.07]"
          >
            <div className="mb-8 flex h-11 w-11 items-center justify-center rounded-xl bg-[#f47b20] text-xl text-black">
              👥
            </div>

            <h3 className="text-xl font-bold">
              Clientes
            </h3>

            <p className="mt-2 flex-1 text-sm leading-relaxed text-white/50">
              Consulte equipes, responsáveis, contatos
              e observações.
            </p>

            <p className="mt-8 text-sm font-semibold text-[#f47b20]">
              Ver clientes →
            </p>
          </Link>

          <Link
            href="/reservas/nova"
            className="group flex flex-col rounded-2xl border border-white/10 bg-white/[0.04] p-6 transition hover:border-[#f47b20]/60 hover:bg-white/[0.07]"
          >
            <div className="mb-8 flex h-11 w-11 items-center justify-center rounded-xl bg-[#f47b20] text-xl text-black">
              ⚽
            </div>

            <h3 className="text-xl font-bold">
              Nova reserva
            </h3>

            <p className="mt-2 flex-1 text-sm leading-relaxed text-white/50">
              Cadastre horários fixos e avulsos
              para utilização do campo.
            </p>

            <p className="mt-8 text-sm font-semibold text-[#f47b20]">
              Cadastrar reserva →
            </p>
          </Link>

          <Link
            href="/eventos"
            className="group flex flex-col rounded-2xl border border-white/10 bg-white/[0.04] p-6 transition hover:border-[#f47b20]/60 hover:bg-white/[0.07] md:col-span-2"
          >
            <div className="mb-8 flex h-11 w-11 items-center justify-center rounded-xl bg-[#f47b20] text-xl text-black">
              🎉
            </div>

            <h3 className="text-xl font-bold">
              Eventos
            </h3>

            <p className="mt-2 flex-1 text-sm leading-relaxed text-white/50">
              Gerencie eventos esportivos, locações particulares,
              orçamentos e contratos.
            </p>

            <p className="mt-8 text-sm font-semibold text-[#f47b20]">
              Gerenciar eventos →
            </p>
          </Link>

          <Suspense fallback={null}>
            <MenuFinanceiro />
          </Suspense>

        </div>

        <div className="mt-16 border-t border-white/10 pt-6">
          <p className="text-sm text-white/30">
            Arena Sport & Bar · Cruzeiro do Sul — AC
          </p>
        </div>

      </section>

    </main>
  );
}
