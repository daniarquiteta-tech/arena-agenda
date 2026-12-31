import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import CopiarHorarios from "./copiar";
import CardsDivulgacao from "./cards";

const ABERTURA = 16 * 60;
const FECHAMENTO = 24 * 60;
const DURACAO = 60;

const dias = [
  { chave: "segunda", nome: "Segunda-feira" },
  { chave: "terca", nome: "Terça-feira" },
  { chave: "quarta", nome: "Quarta-feira" },
  { chave: "quinta", nome: "Quinta-feira" },
  { chave: "sexta", nome: "Sexta-feira" },
  { chave: "sabado", nome: "Sábado" },
];

type Parametros = {
  semana?: string;
};

type Reserva = {
  id: number;
  data: string | null;
  dia_semana: string;
  hora_inicio: string;
  hora_fim: string;
  recorrente: boolean;
};

type Cancelamento = {
  reserva_id: number;
  data_jogo: string;
  dispensa_cobranca: boolean;
};

type FechamentoCampo = {
  data: string;
  motivo: string;
};

type Intervalo = {
  inicio: number;
  fim: number;
};

function dataAtualArena() {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Rio_Branco",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());

  const ano = partes.find(
    (p) => p.type === "year"
  )?.value;

  const mes = partes.find(
    (p) => p.type === "month"
  )?.value;

  const dia = partes.find(
    (p) => p.type === "day"
  )?.value;

  return new Date(
    `${ano}-${mes}-${dia}T00:00:00Z`
  );
}

function dataISO(data: Date) {
  return data.toISOString().slice(0, 10);
}

function adicionarDias(
  data: Date,
  quantidade: number
) {
  const nova = new Date(data);

  nova.setUTCDate(
    nova.getUTCDate() + quantidade
  );

  return nova;
}

function inicioSemana(data: Date) {
  const dia = data.getUTCDay();

  return adicionarDias(
    data,
    dia === 0 ? -6 : 1 - dia
  );
}

function interpretarData(valor?: string) {
  if (
    !valor ||
    typeof valor !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(valor)
  ) {
    return null;
  }

  const data = new Date(
    `${valor}T00:00:00Z`
  );

  if (
    Number.isNaN(data.getTime()) ||
    dataISO(data) !== valor ||
    data.getUTCFullYear() < 2026 ||
    data.getUTCFullYear() > 2100
  ) {
    return null;
  }

  return data;
}

function formatarData(
  data: Date,
  completa = false
) {
  return data.toLocaleDateString("pt-BR", {
    timeZone: "UTC",
    day: "2-digit",
    month: "2-digit",
    ...(completa
      ? { year: "numeric" as const }
      : {}),
  });
}

function paraMinutos(
  hora: string,
  fim = false
) {
  if (typeof hora !== "string") {
    return NaN;
  }

  const partes = hora.split(":");

  const h = Number(partes[0]);
  const m = Number(partes[1]);
  const s = Number(partes[2] ?? 0);

  if (
    partes.length < 2 ||
    !Number.isInteger(h) ||
    !Number.isInteger(m) ||
    !Number.isFinite(s) ||
    h < 0 ||
    h > 24 ||
    m < 0 ||
    m > 59 ||
    s < 0 ||
    s >= 60 ||
    (h === 24 && (m !== 0 || s !== 0))
  ) {
    return NaN;
  }

  const minutos = h * 60 + m + s / 60;

  if (fim && minutos === 0) {
    return 1440;
  }

  return minutos;
}

function formatarHorario(minutos: number) {
  const h = Math.floor(minutos / 60) % 24;
  const m = minutos % 60;

  return (
    `${String(h).padStart(2, "0")}:` +
    `${String(m).padStart(2, "0")}`
  );
}

function calcularHorariosLivres(
  ocupados: Intervalo[],
  data: string,
  agora: number
) {
  const horarios: Intervalo[] = [];

  const meiaNoite = new Date(
    `${data}T00:00:00-05:00`
  ).getTime();

  const minutosAgora =
    (agora - meiaNoite) / 60000;

  let cursor = Math.max(
    ABERTURA,
    Math.ceil(minutosAgora / 30) * 30
  );

  while (
    cursor + DURACAO <= FECHAMENTO
  ) {
    const inicio = cursor;
    const fim = cursor + DURACAO;

    const conflito = ocupados.some(
      (ocupacao) =>
        inicio < ocupacao.fim &&
        fim > ocupacao.inicio
    );

    if (!conflito) {
      horarios.push({
        inicio,
        fim,
      });

      cursor += DURACAO;

    } else {
      cursor += 30;
    }
  }

  return horarios;
}

function linkSemana(data: Date) {
  return (
    "/agenda/horarios-livres?semana=" +
    dataISO(data)
  );
}

async function Disponibilidade({
  searchParams,
}: {
  searchParams: Promise<Parametros>;
}) {
  const params = await searchParams;

  const supabase = await createClient();

  const {
    data: auth,
    error: erroAuth,
  } = await supabase.auth.getClaims();

  if (erroAuth || !auth?.claims) {
    redirect("/auth/login");
  }

  const {
    data: perfil,
    error: erroPerfil,
  } = await supabase.rpc("arena_perfil");

  if (
    erroPerfil ||
    !["administrador", "funcionario"]
      .includes(perfil)
  ) {
    return (
      <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-5 text-red-300">
        Não foi possível confirmar
        sua autorização de acesso.
      </div>
    );
  }

  const hoje = dataAtualArena();

  const semanaAtual = inicioSemana(hoje);

  const solicitada = inicioSemana(
    interpretarData(params.semana) ?? hoje
  );

  const segunda =
    dataISO(solicitada) < dataISO(semanaAtual)
      ? semanaAtual
      : solicitada;

  const sabado = adicionarDias(segunda, 5);

  const inicio = dataISO(segunda);
  const fim = dataISO(sabado);

  const mesmaSemana =
    inicio === dataISO(semanaAtual);

  const [
    resultadoReservas,
    resultadoCancelamentos,
    resultadoFechamentos,
  ] = await Promise.all([

    supabase
      .from("reservas")
      .select(`
        id,
        data,
        dia_semana,
        hora_inicio,
        hora_fim,
        recorrente
      `)
      .eq("status", "reservado")
      .eq("ocupa_campo", true)
      .or(
        `recorrente.eq.true,and(data.gte.${inicio},data.lte.${fim})`
      ),

    supabase.rpc(
      "reservas_jogos_cancelados",
      {
        p_inicio: inicio,
        p_fim: fim,
      }
    ),

    supabase
      .from("arena_fechamentos_campo")
      .select("data,motivo")
      .gte("data", inicio)
      .lte("data", fim),

  ]);

  if (
    resultadoReservas.error ||
    resultadoCancelamentos.error ||
    resultadoFechamentos.error
  ) {
    return (
      <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-5 text-red-300">
        Não foi possível consultar toda a agenda.
        Atualize a página antes de divulgar
        os horários disponíveis.
      </div>
    );
  }

  const reservas = (
    resultadoReservas.data ?? []
  ) as Reserva[];

  const cancelamentos = new Set<string>(
    (
      (resultadoCancelamentos.data ?? [])
      as Cancelamento[]
    ).map(
      (c) =>
        `${c.reserva_id}:${c.data_jogo}`
    )
  );

  const fechamentos = new Map<string, string>(
    (
      (resultadoFechamentos.data ?? [])
      as FechamentoCampo[]
    ).map(
      (f) => [f.data, f.motivo] as const
    )
  );

  const reservasInvalidas = reservas.some(
    (reserva) => {
      const inicio = paraMinutos(
        reserva.hora_inicio
      );

      const fim = paraMinutos(
        reserva.hora_fim,
        true
      );

      return (
        !Number.isFinite(inicio) ||
        !Number.isFinite(fim) ||
        inicio >= fim ||
        inicio >= 1440 ||
        (
          reserva.recorrente
            ? !dias.some(
                (d) =>
                  d.chave === reserva.dia_semana
              )
            : !reserva.data
        )
      );
    }
  );

  if (reservasInvalidas) {
    return (
      <div className="rounded-xl border border-yellow-500/30 bg-yellow-500/10 p-5 text-yellow-400">
        Existem reservas com dados
        que precisam de conferência.
        A divulgação foi bloqueada
        para evitar informações incorretas.
      </div>
    );
  }

  const agora = Date.now();

  const isoHoje = dataISO(
    dataAtualArena()
  );

  const disponibilidade = dias.map(
    (dia, indice) => {
      const data = adicionarDias(
        segunda,
        indice
      );

      const iso = dataISO(data);

      const fechado = fechamentos.has(iso);

      const passado = iso < isoHoje;

      if (fechado || passado) {
        return {
          ...dia,
          data,
          iso,
          fechado,
          passado,
          motivo: fechamentos.get(iso),
          horarios: [] as Intervalo[],
        };
      }

      const reservasDia = reservas.filter(
        (reserva) => {
          if (reserva.recorrente) {
            return (
              reserva.dia_semana === dia.chave &&
              !cancelamentos.has(
                `${reserva.id}:${iso}`
              )
            );
          }

          return reserva.data === iso;
        }
      );

      const ocupados = reservasDia.map(
        (reserva) => ({
          inicio: paraMinutos(
            reserva.hora_inicio
          ),

          fim: paraMinutos(
            reserva.hora_fim,
            true
          ),
        })
      );

      const horarios =
        calcularHorariosLivres(
          ocupados,
          iso,
          agora
        );

      return {
        ...dia,
        data,
        iso,
        fechado,
        passado,
        motivo: undefined,
        horarios,
      };
    }
  );

  const total = disponibilidade.reduce(
    (soma, dia) =>
      soma + dia.horarios.length,
    0
  );

  const diasComHorarios =
    disponibilidade.filter(
      (dia) => dia.horarios.length > 0
    );

  const periodo =
    `${formatarData(segunda)} a ` +
    `${formatarData(sabado, true)}`;

  const texto = [
    "ARENA SPORT & BAR",
    "HORÁRIOS DISPONÍVEIS",
    periodo,
    "",

    ...diasComHorarios.flatMap(
      (dia) => [
        `${dia.nome.toUpperCase()} — ${formatarData(dia.data)}`,

        ...dia.horarios.map(
          (h) =>
            `${formatarHorario(h.inicio)} às ${formatarHorario(h.fim)}`
        ),

        "",
      ]
    ),

    ...(total === 0
      ? [
          "Nenhum horário disponível neste período.",
          "",
        ]
      : []),

    "Disponibilidade sujeita a alterações.",
    "Reserve seu horário!",

  ].join("\n");

  const atualizadoEm =
    new Intl.DateTimeFormat("pt-BR", {
      timeZone: "America/Rio_Branco",
      dateStyle: "short",
      timeStyle: "short",
    }).format(new Date(agora));

  const diasParaCard =
    disponibilidade.map((dia) => ({
      nome: dia.nome,
      data: formatarData(dia.data),
      fechado: dia.fechado,
      passado: dia.passado,
      horarios: dia.horarios,
    }));

  return (
    <div className="space-y-6">

      <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-5">

        <div className="flex items-center justify-between gap-3">

          {mesmaSemana ? (

            <span className="rounded-xl border border-white/5 px-4 py-3 text-xl text-white/20">
              ←
            </span>

          ) : (

            <Link
              href={linkSemana(
                adicionarDias(segunda, -7)
              )}
              prefetch={false}
              aria-label="Semana anterior"
              className="rounded-xl border border-white/10 px-4 py-3 text-xl font-bold"
            >
              ←
            </Link>

          )}

          <div className="text-center">

            <p className="text-xs font-semibold uppercase tracking-widest text-[#f47b20]">
              {mesmaSemana
                ? "Semana atual"
                : "Semana selecionada"}
            </p>

            <p className="mt-2 text-sm font-bold sm:text-xl">
              {periodo}
            </p>

          </div>

          <Link
            href={linkSemana(
              adicionarDias(segunda, 7)
            )}
            prefetch={false}
            aria-label="Próxima semana"
            className="rounded-xl border border-white/10 px-4 py-3 text-xl font-bold"
          >
            →
          </Link>

        </div>

        {!mesmaSemana && (

          <div className="mt-4 text-center">

            <Link
              href={linkSemana(semanaAtual)}
              prefetch={false}
              className="text-sm font-semibold text-[#f47b20]"
            >
              Voltar à semana atual
            </Link>

          </div>

        )}

      </div>

      <div className="rounded-2xl border border-[#f47b20]/30 bg-[#f47b20]/10 p-6">

        <p className="text-sm font-semibold text-[#f47b20]">
          Horários disponíveis
        </p>

        <p className="mt-2 text-4xl font-black">
          {total}
        </p>

        <p className="mt-2 text-sm text-white/60">
          Blocos de uma hora · Campo society
        </p>

        <p className="mt-3 text-xs text-white/40">
          Consultado em {atualizadoEm}
        </p>

      </div>

      <CopiarHorarios texto={texto} />

      <CardsDivulgacao
        key={`${inicio}:${agora}`}
        dias={diasParaCard}
        periodo={periodo}
      />

      <div className="grid gap-4 sm:grid-cols-2">

        {disponibilidade.map((dia) => (

          <section
            key={dia.iso}
            className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.04]"
          >

            <div className={`px-5 py-4 ${
              dia.fechado || dia.passado
                ? "bg-[#333333] text-white/60"
                : "bg-[#f47b20] text-black"
            }`}>

              <h2 className="font-black uppercase">
                {dia.nome} · {formatarData(dia.data)}
              </h2>

            </div>

            <div className="space-y-2 p-4">

              {dia.fechado ? (

                <div className="rounded-xl border border-yellow-500/20 bg-yellow-500/5 p-4">

                  <p className="font-bold text-yellow-400">
                    Campo fechado
                  </p>

                  <p className="mt-1 text-sm text-white/50">
                    {dia.motivo}
                  </p>

                </div>

              ) : dia.passado ? (

                <p className="py-5 text-center text-sm text-white/40">
                  Data já transcorrida.
                </p>

              ) : dia.horarios.length === 0 ? (

                <p className="py-5 text-center text-sm text-white/40">
                  Nenhum horário disponível.
                </p>

              ) : (

                dia.horarios.map(
                  (horario) => (

                    <div
                      key={horario.inicio}
                      className="flex items-center justify-between gap-3 rounded-xl border border-green-500/20 bg-green-500/5 px-4 py-3"
                    >

                      <span className="font-bold text-green-400">
                        {formatarHorario(horario.inicio)}
                        {" às "}
                        {formatarHorario(horario.fim)}
                      </span>

                      <span className="rounded-full bg-green-500/10 px-2 py-1 text-xs font-semibold text-green-400">
                        Livre
                      </span>

                    </div>

                  )
                )

              )}

            </div>

          </section>

        ))}

      </div>

      <div className="rounded-xl border border-white/10 p-4 text-xs leading-relaxed text-white/50">

        Os horários são calculados conforme
        as reservas e os fechamentos registrados
        no sistema.

        Atualize a disponibilidade antes de
        gerar uma nova arte, divulgar ou
        confirmar uma reserva.

      </div>

    </div>
  );
}

export default function HorariosLivresPage({
  searchParams,
}: {
  searchParams: Promise<Parametros>;
}) {

  return (

    <main className="min-h-screen bg-[#0b0b0b] text-white">

      <header className="border-b border-white/10">

        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-5 py-5">

          <div>

            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#f47b20]">
              Arena Sport & Bar
            </p>

            <h1 className="mt-1 text-lg font-black">
              Disponibilidade
            </h1>

          </div>

          <Link
            href="/"
            className="rounded-lg border border-white/10 px-4 py-2 text-sm"
          >
            ← Início
          </Link>

        </div>

      </header>

      <section className="mx-auto max-w-5xl px-5 py-10">

        <div className="mb-8">

          <h2 className="text-3xl font-black sm:text-5xl">
            Horários disponíveis
          </h2>

          <p className="mt-3 max-w-xl text-sm leading-relaxed text-white/50">
            Consulte os horários livres do campo,
            copie as informações ou gere os
            cards para divulgação no Instagram.
          </p>

          <p className="mt-3 text-sm font-semibold text-[#f47b20]">
            Segunda a sábado · 16:00 às 00:00
          </p>

        </div>

        <Suspense fallback={
          <div className="py-20 text-center text-white/50">
            Consultando disponibilidade...
          </div>
        }>

          <Disponibilidade
            searchParams={searchParams}
          />

        </Suspense>

      </section>

    </main>

  );
}
