import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { Suspense } from "react";

import { createClient } from "@/lib/supabase/server";

type Cliente = {
  nome: string;
  ativo: boolean;
};

type Reserva = {
  id: number;
  data: string | null;
  dia_semana: string;
  hora_inicio: string;
  hora_fim: string;
  tipo: string | null;
  recorrente: boolean | null;
  clientes: Cliente | Cliente[] | null;
};

type Parametros = {
  erro?: string;
  sucesso?: string;
};

function obterCliente(reserva: Reserva) {
  if (Array.isArray(reserva.clientes)) {
    return reserva.clientes[0] ?? null;
  }

  return reserva.clientes;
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

function formatarData(data: string) {
  const partes = data.split("-");

  if (partes.length !== 3) return data;

  return `${partes[2]}/${partes[1]}/${partes[0]}`;
}

function formatarTipo(tipo: string | null) {
  const tipos: Record<string, string> = {
    a_definir: "A definir",
    diaria: "Diária",
    escolinha: "Escolinha",
    evento: "Evento",
  };

  return tipos[tipo ?? "a_definir"] ?? tipo;
}

function dataAtualArena() {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Rio_Branco",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());

  const ano = partes.find((p) => p.type === "year")?.value;
  const mes = partes.find((p) => p.type === "month")?.value;
  const dia = partes.find((p) => p.type === "day")?.value;

  return `${ano}-${mes}-${dia}`;
}

async function restaurarReserva(formData: FormData) {
  "use server";

  const supabase = await createClient();

  const { data: authData, error: authError } =
    await supabase.auth.getClaims();

  if (authError || !authData?.claims) {
    redirect("/auth/login");
  }

  const id = Number(formData.get("id"));

  if (!Number.isSafeInteger(id) || id <= 0) {
    redirect("/reservas/canceladas?erro=invalida");
  }

  const { data: reserva, error: erroReserva } =
    await supabase
      .from("reservas")
      .select(`
        id,
        cliente_id,
        status,
        recorrente,
        data
      `)
      .eq("id", id)
      .maybeSingle();

  if (erroReserva || !reserva) {
    redirect("/reservas/canceladas?erro=verificacao");
  }

  if (reserva.status !== "cancelado") {
    redirect("/reservas/canceladas?erro=invalida");
  }

  if (reserva.recorrente !== true && !reserva.data) {
    redirect("/reservas/canceladas?erro=sem_data");
  }

  if (
    reserva.recorrente !== true &&
    reserva.data &&
    reserva.data < dataAtualArena()
  ) {
    redirect("/reservas/canceladas?erro=data_passada");
  }

  const { data: cliente, error: erroCliente } =
    await supabase
      .from("clientes")
      .select("ativo")
      .eq("id", reserva.cliente_id)
      .maybeSingle();

  if (erroCliente) {
    redirect("/reservas/canceladas?erro=verificacao");
  }

  if (!cliente || cliente.ativo !== true) {
    redirect("/reservas/canceladas?erro=inativo");
  }

  let consulta = supabase
    .from("reservas")
    .update({ status: "reservado" })
    .eq("id", id)
    .eq("status", "cancelado")
    .eq("cliente_id", reserva.cliente_id);

  consulta =
    reserva.recorrente === null
      ? consulta.is("recorrente", null)
      : consulta.eq("recorrente", reserva.recorrente);

  consulta =
    reserva.data === null
      ? consulta.is("data", null)
      : consulta.eq("data", reserva.data);

  const { data, error } = await consulta
    .select("id")
    .maybeSingle();

  if (error?.code === "23P01") {
    redirect("/reservas/canceladas?erro=conflito");
  }

  if (error || !data) {
    redirect("/reservas/canceladas?erro=restauracao");
  }

  revalidatePath("/agenda");
  revalidatePath("/reservas/canceladas");

  redirect("/reservas/canceladas?sucesso=restaurada");
}

async function ListaCanceladas({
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

  const { data, error } = await supabase
    .from("reservas")
    .select(`
      id,
      data,
      dia_semana,
      hora_inicio,
      hora_fim,
      tipo,
      recorrente,
      clientes (
        nome,
        ativo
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

  const reservas = (data ?? []) as unknown as Reserva[];
  const hoje = dataAtualArena();

  const mensagens: Record<string, string> = {
    invalida:
      "Esta reserva não está disponível para restauração.",
    verificacao:
      "Não foi possível verificar os dados.",
    inativo:
      "Reative o cliente antes de restaurar a reserva.",
    sem_data:
      "Esta reserva avulsa não possui uma data definida.",
    data_passada:
      "Não é possível restaurar uma reserva avulsa com data anterior à de hoje.",
    conflito:
      "O horário desta reserva está ocupado por outro agendamento.",
    restauracao:
      "Não foi possível restaurar a reserva. Atualize a página e tente novamente.",
  };

  const mensagemErro =
    typeof params.erro === "string"
      ? mensagens[params.erro]
      : undefined;

  return (
    <div className="space-y-4">
      {params.sucesso === "restaurada" && (
        <div className="rounded-xl border border-green-500/30 bg-green-500/10 p-4 text-sm font-semibold text-green-400">
          Reserva restaurada com sucesso.
        </div>
      )}

      {mensagemErro && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm font-semibold text-red-300">
          {mensagemErro}
        </div>
      )}

      <p className="text-sm text-white/45">
        {reservas.length === 1
          ? "1 reserva cancelada"
          : `${reservas.length} reservas canceladas`}
      </p>

      {reservas.length === 0 && (
        <div className="rounded-2xl border border-dashed border-white/10 p-12 text-center">
          <p className="font-semibold text-white/60">
            Nenhuma reserva cancelada.
          </p>

          <p className="mt-2 text-sm text-white/30">
            Quando uma reserva for cancelada, ela aparecerá aqui.
          </p>
        </div>
      )}

      {reservas.map((reserva) => {
        const cliente = obterCliente(reserva);
        const ativo = cliente?.ativo === true;
        const fixo = reserva.recorrente === true;

        const semData = !fixo && !reserva.data;

        const dataPassada =
          !fixo &&
          !!reserva.data &&
          reserva.data < hoje;

        const podeRestaurar =
          ativo && !semData && !dataPassada;

        return (
          <div
            key={reserva.id}
            className="flex flex-col gap-5 rounded-2xl border border-white/10 bg-white/[0.04] p-6 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-lg font-bold">
                  {cliente?.nome ?? "Cliente não informado"}
                </h3>

                <span className="rounded-full bg-red-500/10 px-3 py-1 text-xs font-semibold text-red-300">
                  CANCELADA
                </span>

                {fixo ? (
                  <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-white/50">
                    FIXO
                  </span>
                ) : (
                  <span className="rounded-full bg-[#f47b20]/10 px-3 py-1 text-xs font-semibold text-[#f47b20]">
                    AVULSO
                  </span>
                )}

                {!ativo && (
                  <span className="rounded-full bg-yellow-500/10 px-3 py-1 text-xs font-semibold text-yellow-400">
                    {cliente
                      ? "CLIENTE INATIVO"
                      : "CLIENTE INDISPONÍVEL"}
                  </span>
                )}

                {semData && (
                  <span className="rounded-full bg-yellow-500/10 px-3 py-1 text-xs font-semibold text-yellow-400">
                    SEM DATA
                  </span>
                )}

                {dataPassada && (
                  <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-white/40">
                    DATA PASSADA
                  </span>
                )}
              </div>

              <p className="mt-3 font-semibold text-[#f47b20]">
                {formatarDia(reserva.dia_semana)}

                {!fixo && reserva.data && (
                  <> · {formatarData(reserva.data)}</>
                )}

                {" · "}
                {reserva.hora_inicio?.slice(0, 5)} –{" "}
                {reserva.hora_fim?.slice(0, 5)}
              </p>

              <p className="mt-1 text-sm text-white/40">
                {formatarTipo(reserva.tipo)}
              </p>

              <p className="mt-2 text-xs text-white/40">
                {fixo
                  ? "Reserva recorrente semanal."
                  : "Reserva para uma única data."}
              </p>

              {!ativo && (
                <p className="mt-3 text-xs font-medium text-yellow-400">
                  {cliente
                    ? "Reative o cliente para restaurar esta reserva."
                    : "Cadastro do cliente indisponível."}
                </p>
              )}

              {semData && (
                <p className="mt-3 text-xs font-medium text-yellow-400">
                  Reserva antiga sem data definida.
                  O registro será mantido no histórico.
                </p>
              )}

              {dataPassada && (
                <p className="mt-3 text-xs font-medium text-white/45">
                  A data desta reserva já passou.
                  Para agendar novamente, crie uma nova reserva.
                </p>
              )}
            </div>

            {podeRestaurar ? (
              <form
                action={restaurarReserva}
                className="shrink-0"
              >
                <input
                  type="hidden"
                  name="id"
                  value={reserva.id}
                />

                <button
                  type="submit"
                  className="rounded-xl border border-[#f47b20]/40 px-5 py-3 text-sm font-bold text-[#f47b20] transition hover:bg-[#f47b20]/10"
                >
                  Restaurar reserva
                </button>
              </form>
            ) : (
              <div className="flex shrink-0 flex-col gap-2">
                <button
                  type="button"
                  disabled
                  className="cursor-not-allowed rounded-xl border border-white/10 px-5 py-3 text-sm font-bold text-white/25"
                >
                  Restaurar reserva
                </button>

                {!ativo && cliente && (
                  <Link
                    href="/clientes?status=inativos"
                    className="text-center text-xs font-semibold text-[#f47b20] hover:underline"
                  >
                    Gerenciar clientes
                  </Link>
                )}

                {ativo && (semData || dataPassada) && (
                  <Link
                    href="/reservas/nova"
                    className="text-center text-xs font-semibold text-[#f47b20] hover:underline"
                  >
                    Criar nova reserva
                  </Link>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export default function CanceladasPage({
  searchParams,
}: {
  searchParams: Promise<Parametros>;
}) {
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
          <ListaCanceladas searchParams={searchParams} />
        </Suspense>
      </section>
    </main>
  );
}
