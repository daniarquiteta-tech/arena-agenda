import { Suspense } from "react";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { randomUUID } from "node:crypto";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import {
  PainelAvulsa,
  HistoricoAvulsas,
  MensagemAvulsa,
  type Avulsa,
} from "./avulsas";
import {
  MensagemReagendamentoFixo,
  OperacoesReagendamentoFixo,
  type ReagendamentoFixo,
} from "./fixos-reagendados";

const dias = [
  { chave: "segunda", nome: "Segunda" },
  { chave: "terca", nome: "Terça" },
  { chave: "quarta", nome: "Quarta" },
  { chave: "quinta", nome: "Quinta" },
  { chave: "sexta", nome: "Sexta" },
  { chave: "sabado", nome: "Sábado" },
];

type Parametros = {
  semana?: string;
  espaco?: string;
  busca?: string;
  retorno_jogo?: string;
  retorno_avulsa?: string;
  retorno_fixo?: string;
};

type Evento = {
  id: number;
  nome: string;
  categoria: string;
};

type Reserva = {
  id: number;
  data: string | null;
  dia_semana: string;
  hora_inicio: string;
  hora_fim: string;
  tipo: string | null;
  valor: number | string | null;
  status: string | null;
  recorrente: boolean | null;
  ocupa_campo: boolean;
  ocupa_area_coberta: boolean;
  clientes: { nome: string } | { nome: string }[] | null;
  eventos: Evento | Evento[] | null;
};

type Cancelamento = {
  reserva_id: number;
  data_jogo: string;
  dispensa_cobranca: boolean;
};

type Diaria = {
  cobranca_id: number;
  reserva_id: number;
  data_jogo: string;
  valor: number | string;
  recebido: number | string;
  saldo_pendente: number | string;
  status_financeiro: string;
};

type Fechamento = {
  data: string;
  motivo: string;
};

const laranja = "#f47b20";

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

  return new Date(`${ano}-${mes}-${dia}T00:00:00Z`);
}

function dataISO(data: Date) {
  return data.toISOString().slice(0, 10);
}

function adicionarDias(data: Date, quantidade: number) {
  const nova = new Date(data);
  nova.setUTCDate(nova.getUTCDate() + quantidade);
  return nova;
}

function inicioSemana(data: Date) {
  const dia = data.getUTCDay();
  return adicionarDias(data, dia === 0 ? -6 : 1 - dia);
}

function interpretarData(valor?: string) {
  if (!valor || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) return null;

  const data = new Date(`${valor}T00:00:00Z`);

  if (
    Number.isNaN(data.getTime()) ||
    dataISO(data) !== valor ||
    data.getUTCFullYear() < 1900 ||
    data.getUTCFullYear() > 2100
  ) return null;

  return data;
}

function formatarData(data: Date, curta = false) {
  return data.toLocaleDateString("pt-BR", {
    timeZone: "UTC",
    day: "2-digit",
    month: "2-digit",
    ...(!curta ? { year: "numeric" as const } : {}),
  });
}

function formatarHora(hora: string) {
  return hora?.slice(0, 5);
}

function moeda(valor: number | string | null) {
  return Number(valor ?? 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

function nomeCliente(reserva: Reserva) {
  const cliente = Array.isArray(reserva.clientes)
    ? reserva.clientes[0]
    : reserva.clientes;

  return cliente?.nome ?? "Cliente não informado";
}

function obterEvento(reserva: Reserva) {
  return Array.isArray(reserva.eventos)
    ? reserva.eventos[0] ?? null
    : reserva.eventos;
}

function normalizar(texto: string) {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function inicioJogo(data: string, hora: string) {
  return new Date(`${data}T${hora.slice(0, 8)}-05:00`).getTime();
}

function tipoReserva(tipo: string | null) {
  const nomes: Record<string, string> = {
    diaria: "Diária",
    mensalista: "Mensalista",
    escolinha: "Escolinha",
    a_definir: "A definir",
    evento: "Evento",
    evento_esportivo: "Evento esportivo",
    evento_particular: "Evento particular",
  };

  return nomes[tipo ?? "a_definir"] ?? tipo ?? "A definir";
}

function estiloTipo(tipo: string | null) {
  const classes: Record<string, string> = {
    diaria: "bg-yellow-500/10 text-yellow-400",
    mensalista: "bg-orange-500/10 text-[#f47b20]",
    escolinha: "bg-green-500/10 text-green-400",
  };

  return classes[tipo ?? ""] ?? "bg-white/10 text-white/60";
}

function modalidade(reserva: Reserva) {
  const evento = obterEvento(reserva);

  if (
    evento?.categoria === "esportivo" ||
    reserva.tipo === "evento_esportivo"
  ) return "esportivo";

  if (
    evento?.categoria === "particular" ||
    reserva.tipo === "evento_particular" ||
    (reserva.ocupa_area_coberta && !reserva.ocupa_campo)
  ) return "particular";

  return "convencional";
}

const estilos = {
  convencional: {
    texto: "text-[#f47b20]",
    borda: "border-l-[#f47b20]",
    fundo: "bg-[#0f0f0f]",
    etiqueta: "bg-orange-500/10 text-[#f47b20]",
  },
  particular: {
    texto: "text-blue-400",
    borda: "border-l-blue-400",
    fundo: "bg-blue-500/[0.035]",
    etiqueta: "bg-blue-500/10 text-blue-400",
  },
  esportivo: {
    texto: "text-purple-400",
    borda: "border-l-purple-400",
    fundo: "bg-purple-500/[0.035]",
    etiqueta: "bg-purple-500/10 text-purple-400",
  },
};

const formasPagamento = [
  { valor: "pix", nome: "Pix" },
  { valor: "dinheiro", nome: "Dinheiro" },
  { valor: "cartao_debito", nome: "Cartão de débito" },
  { valor: "cartao_credito", nome: "Cartão de crédito" },
  { valor: "transferencia", nome: "Transferência" },
  { valor: "outro", nome: "Outro" },
];

const mensagens: Record<
  string,
  { sucesso: boolean; texto: string }
> = {
  pago: {
    sucesso: true,
    texto: "Pagamento registrado com sucesso.",
  },
  isento: {
    sucesso: true,
    texto: "Jogo cancelado. Cliente dispensado do pagamento.",
  },
  cobrar: {
    sucesso: true,
    texto: "Jogo cancelado. A diária permanece devida.",
  },
  restaurado: {
    sucesso: true,
    texto: "Jogo restaurado com sucesso.",
  },
  ocupado: {
    sucesso: false,
    texto: "O horário já está ocupado por outro agendamento.",
  },
  mudou: {
    sucesso: false,
    texto: "A condição de cobrança mudou. Confira e confirme novamente.",
  },
  financeiro: {
    sucesso: false,
    texto: "Existe uma cobrança vinculada que requer conferência financeira.",
  },
  invalido: {
    sucesso: false,
    texto: "Dados ou confirmação inválidos.",
  },
  erro_pagamento: {
    sucesso: false,
    texto: "Não foi possível registrar. Confira o saldo, a data e suas permissões.",
  },
  erro_cancelar: {
    sucesso: false,
    texto: "Não foi possível cancelar o jogo.",
  },
  erro_restaurar: {
    sucesso: false,
    texto: "Não foi possível restaurar o jogo.",
  },
};

function urlRetorno(form: FormData, retorno: string) {
  const query = new URLSearchParams();
  const data = String(form.get("data_jogo") ?? "");
  const espaco = String(form.get("espaco") ?? "");
  const busca = String(form.get("busca") ?? "").slice(0, 200);

  if (interpretarData(data)) query.set("semana", data);

  if (espaco === "campo" || espaco === "area") {
    query.set("espaco", espaco);
  }

  if (busca) query.set("busca", busca);

  query.set("retorno_jogo", retorno);

  return `/agenda?${query.toString()}`;
}

async function registrarPagamento(form: FormData) {
  "use server";

  const cobranca = Number(form.get("cobranca_id"));
  const valor = Number(form.get("valor"));
  const forma = String(form.get("forma_pagamento") ?? "");
  const data = String(form.get("data_recebimento") ?? "");
  const chave = String(form.get("chave_idempotencia") ?? "");

  if (
    !Number.isSafeInteger(cobranca) ||
    cobranca <= 0 ||
    !Number.isFinite(valor) ||
    valor <= 0 ||
    !interpretarData(data) ||
    !formasPagamento.some((f) => f.valor === forma) ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(chave) ||
    form.get("confirmar") !== "sim"
  ) {
    redirect(urlRetorno(form, "invalido"));
  }

  const supabase = await createClient();

  const { data: auth, error: erroAuth } =
    await supabase.auth.getClaims();

  if (erroAuth || !auth?.claims) redirect("/auth/login");

  const { data: resultado, error } = await supabase.rpc(
    "financeiro_receber_diaria_fixa",
    {
      p_cobranca_id: cobranca,
      p_valor_esperado: valor,
      p_forma_pagamento: forma,
      p_data_recebimento: data,
      p_chave_idempotencia: chave,
      p_observacoes:
        String(form.get("observacoes") ?? "").trim().slice(0, 500) || null,
    }
  );

  if (error || resultado?.sucesso !== true) {
    redirect(urlRetorno(form, "erro_pagamento"));
  }

  revalidatePath("/agenda");
  revalidatePath("/financeiro");
  revalidatePath("/financeiro/recebimentos");

  redirect(urlRetorno(form, "pago"));
}

async function cancelarJogo(form: FormData) {
  "use server";

  const id = Number(form.get("reserva_id"));
  const data = String(form.get("data_jogo") ?? "");
  const dispensa = String(form.get("dispensa") ?? "");

  if (
    !Number.isSafeInteger(id) ||
    id <= 0 ||
    !interpretarData(data) ||
    !["true", "false"].includes(dispensa) ||
    form.get("confirmar") !== "sim"
  ) {
    redirect(urlRetorno(form, "invalido"));
  }

  const supabase = await createClient();

  const { data: auth, error: erroAuth } =
    await supabase.auth.getClaims();

  if (erroAuth || !auth?.claims) redirect("/auth/login");

  const { data: resultado, error } = await supabase.rpc(
    "reservas_cancelar_jogo_fixo",
    {
      p_reserva_id: id,
      p_data_jogo: data,
      p_dispensa_esperada: dispensa === "true",
      p_motivo:
        String(form.get("motivo") ?? "").trim().slice(0, 500) || null,
    }
  );

  if (error) {
    const msg = error.message ?? "";

    redirect(urlRetorno(
      form,
      msg.includes("condição de cobrança mudou")
        ? "mudou"
        : msg.includes("cobrança")
          ? "financeiro"
          : "erro_cancelar"
    ));
  }

  revalidatePath("/agenda");
  revalidatePath("/financeiro");
  revalidatePath("/reservas/canceladas");

  redirect(urlRetorno(
    form,
    resultado?.dispensa_cobranca === true ? "isento" : "cobrar"
  ));
}

async function restaurarJogo(form: FormData) {
  "use server";

  const id = Number(form.get("reserva_id"));
  const data = String(form.get("data_jogo") ?? "");

  if (
    !Number.isSafeInteger(id) ||
    id <= 0 ||
    !interpretarData(data) ||
    form.get("confirmar") !== "sim"
  ) {
    redirect(urlRetorno(form, "invalido"));
  }

  const supabase = await createClient();

  const { data: auth, error: erroAuth } =
    await supabase.auth.getClaims();

  if (erroAuth || !auth?.claims) redirect("/auth/login");

  const { error } = await supabase.rpc(
    "reservas_restaurar_jogo_fixo",
    {
      p_reserva_id: id,
      p_data_jogo: data,
    }
  );

  if (error) {
    redirect(urlRetorno(
      form,
      error.code === "23P01"
        ? "ocupado"
        : error.message?.includes("cobrança")
          ? "financeiro"
          : "erro_restaurar"
    ));
  }

  revalidatePath("/agenda");
  revalidatePath("/financeiro");
  revalidatePath("/reservas/canceladas");

  redirect(urlRetorno(form, "restaurado"));
}

function CamposJogo({
  id, data, espaco, busca,
}: {
  id: number;
  data: string;
  espaco: string;
  busca: string;
}) {
  return (
    <>
      <input type="hidden" name="reserva_id" value={id} />
      <input type="hidden" name="data_jogo" value={data} />
      <input type="hidden" name="espaco" value={espaco} />
      <input type="hidden" name="busca" value={busca} />
    </>
  );
}

function PainelDiaria({
  reserva,
  diaria,
  data,
  hoje,
  administrador,
  espaco,
  busca,
  erroFinanceiro,
  reagendado = false,
}: {
  reserva: Reserva;
  diaria?: Diaria;
  data: string;
  hoje: string;
  administrador: boolean;
  espaco: string;
  busca: string;
  erroFinanceiro: boolean;
  reagendado?: boolean;
}) {
  if (
    reserva.tipo !== "diaria" ||
    (!reserva.recorrente && !reagendado) ||
    !reserva.ocupa_campo ||
    reserva.ocupa_area_coberta ||
    data < "2027-01-01"
  ) return null;

  if (erroFinanceiro) {
    return (
      <div className="mt-4 rounded-lg border border-yellow-500/20 bg-yellow-500/5 p-3 text-xs text-yellow-400">
        Controle financeiro temporariamente indisponível.
      </div>
    );
  }

  if (!diaria) {
    const futuro = data > hoje;

    return (
      <div className="mt-4 border-t border-white/10 pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm text-white/50">
            Valor previsto
          </span>
          <span className="font-bold text-[#f47b20]">
            {moeda(reserva.valor)}
          </span>
        </div>

        <p className="mt-2 text-xs text-yellow-400">
          {futuro
            ? "Cobrança prevista para o dia do jogo."
            : data === hoje
              ? "Aguardando geração automática da cobrança. Atualize a agenda."
              : "Cobrança não localizada. Solicite conferência ao administrador."}
        </p>
      </div>
    );
  }

  const status: Record<string, { nome: string; classe: string }> = {
    pago: {
      nome: "Pago",
      classe: "bg-green-500/10 text-green-400",
    },
    pendente: {
      nome: "Pendente",
      classe: "bg-yellow-500/10 text-yellow-400",
    },
    atrasado: {
      nome: "Atrasado",
      classe: "bg-red-500/10 text-red-400",
    },
    parcial: {
      nome: "Parcial",
      classe: "bg-yellow-500/10 text-yellow-400",
    },
    cancelada: {
      nome: "Cobrança cancelada",
      classe: "bg-white/10 text-white/50",
    },
    sem_vencimento: {
      nome: "Sem vencimento",
      classe: "bg-white/10 text-white/50",
    },
  };

  const atual = status[diaria.status_financeiro] ?? {
    nome: "Conferir",
    classe: "bg-white/10 text-white/50",
  };

  const podeReceber =
    data <= hoje &&
    Number(diaria.saldo_pendente) > 0 &&
    ["pendente", "atrasado", "parcial", "sem_vencimento"]
      .includes(diaria.status_financeiro);

  return (
    <div className="mt-4 space-y-3 border-t border-white/10 pt-4">

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs text-white/50">
            Valor da diária
          </p>

          <p className="mt-1 text-xl font-black text-[#f47b20]">
            {moeda(diaria.valor)}
          </p>
        </div>

        <span className={`rounded-full px-3 py-1 text-xs font-bold ${atual.classe}`}>
          {atual.nome}
        </span>
      </div>

      {Number(diaria.recebido) > 0 && (
        <div className="flex justify-between gap-3 text-xs text-green-400">
          <span>Recebido</span>
          <span>{moeda(diaria.recebido)}</span>
        </div>
      )}

      {podeReceber && (
        <details className="rounded-xl border border-[#f47b20]/30 bg-orange-500/5 p-3">

          <summary className="cursor-pointer text-sm font-bold text-[#f47b20]">
            Registrar pagamento
          </summary>

          <form action={registrarPagamento} className="mt-4 space-y-4">

            <CamposJogo
              id={reserva.id}
              data={data}
              espaco={espaco}
              busca={busca}
            />

            <input
              type="hidden"
              name="cobranca_id"
              value={diaria.cobranca_id}
            />

            <input
              type="hidden"
              name="valor"
              value={diaria.saldo_pendente}
            />

            <input
              type="hidden"
              name="chave_idempotencia"
              value={randomUUID()}
            />

            <div className="rounded-lg bg-black/30 p-3">
              <p className="text-xs text-white/50">
                Valor a receber
              </p>

              <p className="mt-1 text-xl font-black text-white">
                {moeda(diaria.saldo_pendente)}
              </p>
            </div>

            <label className="block text-sm text-white/60">
              Forma de pagamento

              <select
                name="forma_pagamento"
                required
                defaultValue=""
                className="mt-2 w-full rounded-lg border border-white/10 bg-[#151515] p-3 text-white outline-none focus:border-[#f47b20]"
              >
                <option value="" disabled>
                  Selecionar
                </option>

                {formasPagamento.map((forma) => (
                  <option key={forma.valor} value={forma.valor}>
                    {forma.nome}
                  </option>
                ))}
              </select>
            </label>

            {administrador ? (
              <label className="block text-sm text-white/60">
                Data do recebimento

                <input
                  type="date"
                  name="data_recebimento"
                  defaultValue={hoje}
                  min={data}
                  max={hoje}
                  required
                  className="mt-2 w-full rounded-lg border border-white/10 bg-[#151515] p-3 text-white [color-scheme:dark]"
                />
              </label>
            ) : (
              <input
                type="hidden"
                name="data_recebimento"
                value={hoje}
              />
            )}

            <label className="block text-sm text-white/60">
              Observações (opcional)

              <textarea
                name="observacoes"
                rows={2}
                maxLength={500}
                className="mt-2 w-full rounded-lg border border-white/10 bg-[#151515] p-3 text-white"
              />
            </label>

            <label className="flex items-start gap-2 text-sm text-white/70">
              <input
                type="checkbox"
                name="confirmar"
                value="sim"
                required
                className="mt-1 accent-[#f47b20]"
              />

              Confirmo que o valor foi efetivamente recebido.
            </label>

            <button
              type="submit"
              className="w-full rounded-lg bg-[#f47b20] px-4 py-3 text-sm font-black text-black hover:opacity-90"
            >
              Confirmar recebimento
            </button>

          </form>
        </details>
      )}
    </div>
  );
}

async function Agenda({
  searchParams,
}: {
  searchParams: Promise<Parametros>;
}) {
  const params = await searchParams;
  const supabase = await createClient();

  const { data: auth, error: erroAuth } =
    await supabase.auth.getClaims();

  if (erroAuth || !auth?.claims) redirect("/auth/login");

  const { data: perfil, error: erroPerfil } =
    await supabase.rpc("arena_perfil");

  if (
    erroPerfil ||
    !["administrador", "funcionario"].includes(perfil)
  ) {
    return (
      <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-5 text-red-300">
        Não foi possível confirmar sua autorização de acesso.
      </div>
    );
  }

  const administrador = perfil === "administrador";
  const agora = Date.now();
  const hoje = dataAtualArena();
  const isoHoje = dataISO(hoje);

  const semanaAtual = inicioSemana(hoje);

  const segunda = inicioSemana(
    interpretarData(params.semana) ?? hoje
  );

  const sabado = adicionarDias(segunda, 5);

  const inicio = dataISO(segunda);
  const fim = dataISO(sabado);

  const mesmaSemana = inicio === dataISO(semanaAtual);

  const espaco =
    params.espaco === "campo"
      ? "campo"
      : params.espaco === "area"
        ? "area"
        : "todos";

  const busca =
    typeof params.busca === "string"
      ? params.busca.trim().slice(0, 200)
      : "";

  const termos = normalizar(busca).split(/\s+/).filter(Boolean);

  function linkSemana(
    data: Date,
    filtro: string,
    pesquisa = busca
  ) {
    const query = new URLSearchParams();

    query.set("semana", dataISO(data));

    if (filtro !== "todos") query.set("espaco", filtro);
    if (pesquisa) query.set("busca", pesquisa);

    return `/agenda?${query.toString()}`;
  }

  const [
    resultadoReservas,
    resultadoCancelamentos,
    resultadoDiarias,
    resultadoFechamentos,
    resultadoAvulsas,
    resultadoReagendamentos,
  ] = await Promise.all([
    supabase
      .from("reservas")
      .select(`
        id,
        data,
        dia_semana,
        hora_inicio,
        hora_fim,
        tipo,
        valor,
        status,
        recorrente,
        ocupa_campo,
        ocupa_area_coberta,
        clientes(nome),
        eventos(id,nome,categoria)
      `)
      .in("status", ["reservado", "cancelado"])
      .or(
        `recorrente.eq.true,data.is.null,and(data.gte.${inicio},data.lte.${fim})`
      )
      .order("hora_inicio"),

    supabase.rpc("reservas_jogos_cancelados", {
      p_inicio: inicio,
      p_fim: fim,
    }),

    supabase.rpc("financeiro_diarias_da_semana", {
      p_inicio: inicio,
      p_fim: fim,
    }),

    supabase
      .from("arena_fechamentos_campo")
      .select("data,motivo")
      .gte("data", inicio)
      .lte("data", fim),

    supabase.rpc("financeiro_avulsas_da_semana", {
      p_inicio: inicio,
      p_fim: fim,
    }),

    supabase.rpc("reservas_reagendamentos_fixos_da_semana", {
      p_inicio: inicio,
      p_fim: fim,
    }),
  ]);

  if (
    resultadoReservas.error ||
    resultadoCancelamentos.error ||
    resultadoFechamentos.error ||
    resultadoReagendamentos.error
  ) {
    return (
      <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-5 text-red-300">
        Não foi possível verificar a disponibilidade da agenda.
        Atualize a página antes de realizar novos agendamentos.
      </div>
    );
  }

  const reagendamentos =
    (resultadoReagendamentos.data ?? []) as ReagendamentoFixo[];

  const mapaOrigens = new Map<string, ReagendamentoFixo>(
    reagendamentos.map((r) => [
      `${r.reserva_original_id}:${r.data_original}`,
      r
    ] as const)
  );

  const mapaDestinos = new Map<string, ReagendamentoFixo>(
    reagendamentos.map((r) => [
      `${r.reserva_nova_id}:${r.nova_data}`,
      r
    ] as const)
  );

  const reservas = ((resultadoReservas.data ?? []) as unknown as Reserva[])
    .filter((r) =>
      r.status === "reservado" ||
      (r.status === "cancelado" && !r.recorrente &&
        mapaDestinos.has(`${r.id}:${r.data}`))
    );

  const cancelamentos = new Map<string, Cancelamento>(
    ((resultadoCancelamentos.data ?? []) as Cancelamento[])
      .map((c) => [`${c.reserva_id}:${c.data_jogo}`, c] as const)
  );

  const diarias = new Map<string, Diaria>(
    ((resultadoDiarias.data ?? []) as Diaria[])
      .map((d) => [`${d.reserva_id}:${d.data_jogo}`, d] as const)
  );

  const fechamentos = new Map<string, string>(
    ((resultadoFechamentos.data ?? []) as Fechamento[])
      .map((f) => [f.data, f.motivo] as const)
  );

  const avulsas = resultadoAvulsas.error
    ? []
    : ((resultadoAvulsas.data ?? []) as Avulsa[]);

  const mapaAvulsas = new Map<string, Avulsa>(
    avulsas.map((a) => [`${a.reserva_id}:${a.data_jogo}`, a] as const)
  );

  function dataReserva(reserva: Reserva) {
    if (!reserva.recorrente && reserva.data) {
      return reserva.data;
    }

    const indice = dias.findIndex(
      (dia) => dia.chave === reserva.dia_semana
    );

    return indice >= 0
      ? dataISO(adicionarDias(segunda, indice))
      : "";
  }

  function reservaAtiva(reserva: Reserva) {
    const data = dataReserva(reserva);

    if (reserva.status !== "reservado") return false;

    if (mapaOrigens.has(`${reserva.id}:${data}`)) return false;

    if (
      reserva.recorrente &&
      cancelamentos.has(`${reserva.id}:${data}`)
    ) return false;

    if (
      reserva.ocupa_campo &&
      fechamentos.has(data)
    ) return false;

    return true;
  }

  const ativas = reservas.filter(reservaAtiva);

  const filtros = [
    {
      valor: "todos",
      nome: "Todos",
      total: ativas.length,
    },
    {
      valor: "campo",
      nome: "Campo society",
      total: ativas.filter((r) => r.ocupa_campo).length,
    },
    {
      valor: "area",
      nome: "Área social para eventos",
      total: ativas.filter((r) => r.ocupa_area_coberta).length,
    },
  ];

  const reservasDoEspaco = reservas.filter((r) => {
    if (espaco === "campo") return r.ocupa_campo;
    if (espaco === "area") return r.ocupa_area_coberta;
    return true;
  });

  const filtradas = reservasDoEspaco.filter((r) => {
    const texto = normalizar(
      `${nomeCliente(r)} ${obterEvento(r)?.nome ?? ""}`
    );

    return termos.every((termo) => texto.includes(termo));
  });

  const semData = reservasDoEspaco.some(
    (r) => !r.recorrente && !r.data
  );

  const retorno = params.retorno_jogo;

  const mensagem =
    typeof retorno === "string" &&
    Object.prototype.hasOwnProperty.call(mensagens, retorno)
      ? mensagens[retorno]
      : undefined;

  return (
    <div className="space-y-6">

      <MensagemAvulsa retorno={params.retorno_avulsa} />

      <MensagemReagendamentoFixo retorno={params.retorno_fixo} />

      {resultadoAvulsas.error && (
        <div
          role="alert"
          className="rounded-xl border border-yellow-500/30 bg-yellow-500/10 p-4 text-sm text-yellow-400"
        >
          Não foi possível consultar o financeiro das reservas avulsas.
          Os agendamentos continuam visíveis, mas os recebimentos,
          cancelamentos e devoluções das avulsas estão indisponíveis nesta consulta.
        </div>
      )}

      {mensagem && (
        <div
          role="status"
          className={`rounded-xl border p-4 text-sm font-semibold ${
            mensagem.sucesso
              ? "border-green-500/30 bg-green-500/10 text-green-400"
              : "border-red-500/30 bg-red-500/10 text-red-300"
          }`}
        >
          {mensagem.texto}
        </div>
      )}

      {resultadoDiarias.error && (
        <div className="rounded-xl border border-yellow-500/30 bg-yellow-500/10 p-4 text-sm text-yellow-400">
          Não foi possível consultar as diárias.
          A agenda continua disponível, mas os pagamentos não podem ser registrados neste momento.
        </div>
      )}

      <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-5">

        <div className="flex items-center justify-between gap-3">

          <Link
            href={linkSemana(adicionarDias(segunda, -7), espaco)}
            aria-label="Semana anterior"
            className="rounded-xl border border-white/10 px-4 py-3 text-xl font-bold hover:text-[#f47b20]"
          >
            ←
          </Link>

          <div className="text-center">
            <p className="text-xs font-semibold uppercase tracking-widest text-[#f47b20]">
              {mesmaSemana ? "Semana atual" : "Semana selecionada"}
            </p>

            <p className="mt-2 text-sm font-bold sm:text-xl">
              {formatarData(segunda)} a {formatarData(sabado)}
            </p>
          </div>

          <Link
            href={linkSemana(adicionarDias(segunda, 7), espaco)}
            aria-label="Próxima semana"
            className="rounded-xl border border-white/10 px-4 py-3 text-xl font-bold hover:text-[#f47b20]"
          >
            →
          </Link>

        </div>

        {!mesmaSemana && (
          <div className="mt-4 text-center">
            <Link
              href={linkSemana(semanaAtual, espaco)}
              className="inline-block rounded-lg border border-[#f47b20]/30 px-4 py-2 text-xs font-semibold text-[#f47b20]"
            >
              Voltar à semana atual
            </Link>
          </div>
        )}

      </div>

      <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-5">

        <p className="mb-4 text-sm font-semibold text-white/60">
          Visualizar espaços
        </p>

        <div className="flex flex-wrap gap-2">

          {filtros.map((filtro) => (
            <Link
              key={filtro.valor}
              href={linkSemana(segunda, filtro.valor)}
              aria-current={espaco === filtro.valor ? "page" : undefined}
              className={`rounded-xl border px-4 py-3 text-sm font-semibold ${
                espaco === filtro.valor
                  ? filtro.valor === "area"
                    ? "border-blue-500 bg-blue-500 text-white"
                    : "border-[#f47b20] bg-[#f47b20] text-black"
                  : "border-white/10 bg-white/[0.03] text-white/60 hover:border-[#f47b20]/50"
              }`}
            >
              {filtro.nome} ({filtro.total})
            </Link>
          ))}

        </div>

        <div className="mt-5 border-t border-white/10 pt-5">

          <p className="mb-3 text-xs font-semibold text-white/40">
            Identificação dos agendamentos
          </p>

          <div className="flex flex-wrap gap-x-6 gap-y-3 text-xs text-white/60">

            <span className="flex items-center gap-2">
              <span
                className="h-3 w-3 rounded-full"
                style={{ backgroundColor: laranja }}
              />
              Reservas convencionais
            </span>

            <span className="flex items-center gap-2">
              <span className="h-3 w-3 rounded-full bg-blue-400" />
              Eventos particulares
            </span>

            <span className="flex items-center gap-2">
              <span className="h-3 w-3 rounded-full bg-purple-400" />
              Eventos esportivos
            </span>

          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-5">

        <form
          action="/agenda"
          method="get"
          className="flex flex-wrap gap-3"
          key={busca}
        >

          <input type="hidden" name="semana" value={inicio} />
          <input type="hidden" name="espaco" value={espaco} />

          <input
            type="search"
            name="busca"
            defaultValue={busca}
            placeholder="Buscar cliente, equipe ou evento..."
            aria-label="Buscar cliente, equipe ou evento"
            className="min-w-0 flex-1 rounded-xl border border-white/10 bg-[#151515] px-4 py-3 text-sm outline-none placeholder:text-white/30 focus:border-[#f47b20]"
          />

          <button
            type="submit"
            className="rounded-xl bg-[#f47b20] px-5 py-3 text-sm font-bold text-black"
          >
            Buscar
          </button>

          {busca && (
            <Link
              href={linkSemana(segunda, espaco, "")}
              className="rounded-xl border border-white/10 px-4 py-3 text-sm text-white/60"
            >
              Limpar
            </Link>
          )}

        </form>

        {busca && (
          <div className="mt-4 space-y-2">

            <p className="text-sm text-white/70">
              {filtradas.length} registro(s) encontrado(s).
            </p>

            <p className="text-xs text-yellow-400">
              A pesquisa oculta outros agendamentos e não indica disponibilidade.
            </p>

          </div>
        )}

      </div>

      {semData && (
        <div className="rounded-xl border border-yellow-500/30 bg-yellow-500/10 p-4 text-sm text-yellow-400">
          Existem reservas avulsas sem data específica.
          Confira esses registros.
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">

        {dias.map((dia, indice) => {
          const dataDia = adicionarDias(segunda, indice);
          const isoDia = dataISO(dataDia);
          const fechamento = fechamentos.has(isoDia);
          const motivoFechamento = fechamentos.get(isoDia);

          const reservasDia = filtradas.filter(
            (r) => dataReserva(r) === isoDia
          );

          return (
            <section
              key={dia.chave}
              className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.04]"
            >

              <div className={`flex items-center justify-between gap-3 px-6 py-5 ${
                espaco === "area"
                  ? "bg-blue-500 text-white"
                  : fechamento
                    ? "bg-[#333333] text-white"
                    : "bg-[#f47b20] text-black"
              }`}>

                <h2 className="text-lg font-black uppercase">
                  {dia.nome} · {formatarData(dataDia, true)}
                </h2>

                {isoDia === isoHoje && (
                  <span className="rounded-full bg-black/15 px-3 py-1 text-xs font-bold">
                    HOJE
                  </span>
                )}

              </div>

              <div className="space-y-4 p-4">

                {fechamento && espaco !== "area" && (
                  <div className="rounded-xl border border-yellow-500/30 bg-yellow-500/10 p-4">

                    <p className="font-black text-yellow-400">
                      CAMPO FECHADO
                    </p>

                    <p className="mt-1 text-sm text-white/70">
                      {motivoFechamento}
                    </p>

                    <p className="mt-2 text-xs text-white/50">
                      Não haverá jogos no campo nesta data.
                      Os horários fixos das demais semanas serão mantidos.
                    </p>

                  </div>
                )}

                {reservasDia.length === 0 && !(
                  fechamento && espaco === "campo"
                ) && (
                  <div className="rounded-xl border border-dashed border-white/10 px-5 py-8 text-center text-sm text-white/40">
                    {busca
                      ? "Nenhum agendamento corresponde à pesquisa"
                      : "Sem reservas neste espaço"}
                  </div>
                )}

                {reservasDia.map((reserva) => {

                  const evento = obterEvento(reserva);
                  const mod = modalidade(reserva);
                  const estilo = estilos[mod];

                  const titulo =
                    evento?.nome ?? nomeCliente(reserva);

                  const chave = `${reserva.id}:${isoDia}` as const;

                  const reagendamentoOrigem = mapaOrigens.get(chave);
                  const reagendamentoDestino = mapaDestinos.get(chave);

                  const cancelamento =
                    reserva.recorrente || reagendamentoDestino
                      ? cancelamentos.get(chave)
                      : undefined;

                  const diaria = diarias.get(chave);
                  const avulsa = mapaAvulsas.get(chave);

                  const ehAvulsaFinanceira =
                    !reagendamentoDestino &&
                    reserva.recorrente === false &&
                    reserva.tipo === "diaria" &&
                    reserva.ocupa_campo &&
                    !reserva.ocupa_area_coberta &&
                    isoDia >= "2027-01-01";

                  const campoFechado =
                    fechamento && reserva.ocupa_campo;

                  const inicio =
                    inicioJogo(isoDia, reserva.hora_inicio);

                  const futuro =
                    Number.isFinite(inicio) && inicio > agora;

                  const dispensa =
                    inicio - agora >= 4 * 60 * 60 * 1000;

                  const podeCancelar =
                    reserva.recorrente === true &&
                    reserva.tipo === "diaria" &&
                    reserva.ocupa_campo &&
                    !reserva.ocupa_area_coberta &&
                    isoDia >= "2027-01-01" &&
                    Number(reserva.valor) > 0 &&
                    futuro &&
                    !campoFechado;

                  if (reagendamentoOrigem) {
                    const destino = interpretarData(
                      reagendamentoOrigem.nova_data
                    );

                    return (
                      <div
                        key={reserva.id}
                        className="rounded-xl border border-white/10 border-l-4 border-l-blue-400/60 bg-[#0f0f0f] p-5"
                      >

                        <div className="flex flex-wrap items-start justify-between gap-3">

                          <div>
                            <p className="text-lg font-bold text-white/60">
                              {formatarHora(reserva.hora_inicio)} – {formatarHora(reserva.hora_fim)}
                            </p>

                            <p className="mt-2 text-lg font-bold text-white/70">
                              {titulo}
                            </p>
                          </div>

                          <span className="rounded-full bg-blue-500/10 px-3 py-1 text-xs font-bold text-blue-400">
                            JOGO REAGENDADO
                          </span>

                        </div>

                        <p className="mt-3 text-sm text-blue-300">
                          Transferência registrada para{" "}
                          {destino
                            ? formatarData(destino)
                            : reagendamentoOrigem.nova_data}
                          {" · "}
                          {formatarHora(reagendamentoOrigem.novo_inicio)}
                          {" – "}
                          {formatarHora(reagendamentoOrigem.novo_fim)}.
                        </p>

                        <p className="mt-2 text-xs text-white/50">
                          Horário original liberado. As próximas semanas permanecem reservadas.
                        </p>

                        {destino && (
                          <Link
                            href={linkSemana(inicioSemana(destino), espaco)}
                            className="mt-3 inline-block text-sm font-semibold text-[#f47b20]"
                          >
                            Consultar semana do reagendamento →
                          </Link>
                        )}

                      </div>
                    );
                  }

                  if (campoFechado && !(reagendamentoDestino && cancelamento)) {
                    return (
                      <div
                        key={reserva.id}
                        className="rounded-xl border border-white/10 bg-[#0f0f0f] p-5 text-white/50"
                      >

                        <p className="font-bold">
                          {formatarHora(reserva.hora_inicio)} – {formatarHora(reserva.hora_fim)}
                        </p>

                        <p className="mt-2 font-semibold">
                          {titulo}
                        </p>

                        <span className="mt-3 inline-block rounded-full bg-white/10 px-3 py-1 text-xs">
                          {reserva.recorrente
                            ? "Suspenso — campo fechado"
                            : "Reserva avulsa — conferir fechamento"}
                        </span>

                        {diaria && diaria.status_financeiro !== "cancelada" && (
                          <p className="mt-3 text-xs text-yellow-400">
                            Existe cobrança vinculada. Solicite conferência ao administrador.
                          </p>
                        )}

                      </div>
                    );
                  }

                  if (cancelamento) {
                    return (
                      <div
                        key={reserva.id}
                        className="rounded-xl border border-white/10 border-l-4 border-l-white/20 bg-[#0f0f0f] p-5"
                      >

                        <div className="flex flex-wrap items-start justify-between gap-3">

                          <div>
                            <p className="text-lg font-bold text-white/60">
                              {formatarHora(reserva.hora_inicio)} – {formatarHora(reserva.hora_fim)}
                            </p>

                            <p className="mt-2 text-lg font-bold text-white/70">
                              {titulo}
                            </p>
                          </div>

                          <span className="rounded-full bg-red-500/10 px-3 py-1 text-xs font-bold text-red-400">
                            {reagendamentoDestino
                              ? "JOGO REAGENDADO CANCELADO"
                              : "JOGO CANCELADO"}
                          </span>

                        </div>

                        <span className={`mt-3 inline-block rounded-full px-3 py-1 text-xs font-bold ${
                          cancelamento.dispensa_cobranca
                            ? "bg-green-500/10 text-green-400"
                            : "bg-yellow-500/10 text-yellow-400"
                        }`}>
                          {cancelamento.dispensa_cobranca
                            ? "Dispensado do pagamento"
                            : "Diária permanece devida"}
                        </span>

                        <p className="mt-3 text-xs text-white/50">
                          Horário liberado. As próximas semanas permanecem reservadas.
                        </p>

                        {(!cancelamento.dispensa_cobranca || (
                          diaria && diaria.status_financeiro !== "cancelada"
                        )) && (
                          <PainelDiaria
                            reserva={reserva}
                            diaria={diaria}
                            data={isoDia}
                            hoje={isoHoje}
                            administrador={administrador}
                            espaco={espaco}
                            busca={busca}
                            erroFinanceiro={!!resultadoDiarias.error}
                            reagendado={!!reagendamentoDestino}
                          />
                        )}

                        {administrador && futuro && !reagendamentoDestino && (
                          <details className="mt-4 border-t border-white/10 pt-3">

                            <summary className="cursor-pointer text-sm font-semibold text-[#f47b20]">
                              Restaurar jogo
                            </summary>

                            <form action={restaurarJogo} className="mt-3 space-y-3">

                              <CamposJogo
                                id={reserva.id}
                                data={isoDia}
                                espaco={espaco}
                                busca={busca}
                              />

                              <p className="text-xs text-white/60">
                                O horário precisa estar disponível para ser restaurado.
                              </p>

                              <label className="flex items-start gap-2 text-sm text-white/70">

                                <input
                                  type="checkbox"
                                  name="confirmar"
                                  value="sim"
                                  required
                                  className="mt-1 accent-[#f47b20]"
                                />

                                Confirmo a restauração deste jogo.
                              </label>

                              <button
                                type="submit"
                                className="rounded-lg bg-[#f47b20] px-4 py-2 text-sm font-bold text-black"
                              >
                                Confirmar restauração
                              </button>

                            </form>
                          </details>
                        )}

                      </div>
                    );
                  }

                  if (reserva.status !== "reservado") {
                    return (
                      <div
                        key={reserva.id}
                        className="rounded-xl border border-white/10 bg-[#0f0f0f] p-5"
                      >
                        <p className="font-bold text-white/60">
                          {formatarHora(reserva.hora_inicio)} – {formatarHora(reserva.hora_fim)} · {titulo}
                        </p>

                        <p className="mt-2 text-sm text-red-400">
                          Jogo reagendado cancelado.
                        </p>

                        <p className="mt-2 text-xs text-yellow-400">
                          Detalhes do cancelamento indisponíveis.
                          Solicite conferência ao administrador.
                        </p>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={reserva.id}
                      className={`rounded-xl border border-white/10 border-l-4 p-5 ${estilo.borda} ${estilo.fundo}`}
                    >

                      <div className="flex flex-wrap items-start justify-between gap-4">

                        <div className="min-w-0 flex-1">

                          <p className={`text-lg font-bold ${estilo.texto}`}>
                            {formatarHora(reserva.hora_inicio)} – {formatarHora(reserva.hora_fim)}
                          </p>

                          <p className="mt-3 break-words text-lg font-bold">
                            {titulo}
                          </p>

                          {reagendamentoDestino && (
                            <p className="mt-2 text-xs text-blue-300">
                              Jogo fixo transferido de{" "}
                              {reagendamentoDestino.data_original.split("-").reverse().join("/")}.
                            </p>
                          )}

                          {evento && (
                            <p className="mt-1 text-sm text-white/50">
                              {mod === "esportivo"
                                ? "Organizador: "
                                : "Contratante: "}

                              {nomeCliente(reserva)}
                            </p>
                          )}

                          <span className={`mt-3 inline-block rounded-full px-3 py-1 text-xs font-bold ${
                            mod === "convencional"
                              ? estiloTipo(reserva.tipo)
                              : estilo.etiqueta
                          }`}>

                            {mod === "esportivo"
                              ? "EVENTO ESPORTIVO"
                              : mod === "particular"
                                ? "EVENTO PARTICULAR"
                                : tipoReserva(reserva.tipo)}

                          </span>

                          {mod !== "convencional" && !evento && (
                            <p className="mt-2 text-xs text-yellow-400">
                              Dados complementares do evento indisponíveis.
                            </p>
                          )}

                          <div className="mt-4 flex flex-wrap gap-2">

                            {reserva.ocupa_campo && (
                              <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-white/60">
                                CAMPO
                              </span>
                            )}

                            {reserva.ocupa_area_coberta && (
                              <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-white/60">
                                ÁREA SOCIAL PARA EVENTOS
                              </span>
                            )}

                          </div>
                        </div>

                        <div className="flex shrink-0 flex-col items-end gap-3">

                          <span className="rounded-full bg-white/10 px-3 py-1 text-xs text-white/50">
                            {reagendamentoDestino
                              ? "REAGENDADO"
                              : reserva.recorrente
                                ? "FIXO"
                                : reserva.data
                                  ? "AVULSO"
                                  : "SEM DATA"}
                          </span>

                          {administrador && !ehAvulsaFinanceira && !reagendamentoDestino && (
                            <Link
                              href={
                                evento
                                  ? `/eventos/${evento.id}/editar`
                                  : mod !== "convencional" || reserva.ocupa_area_coberta
                                    ? mod === "esportivo"
                                      ? "/eventos/esportivos"
                                      : "/eventos/particulares"
                                    : `/reservas/${reserva.id}/editar`
                              }
                              className="rounded-lg border border-white/10 px-3 py-2 text-xs font-semibold text-white/60 hover:border-[#f47b20]/60 hover:text-[#f47b20]"
                            >

                              {evento
                                ? "Editar evento"
                                : mod !== "convencional" || reserva.ocupa_area_coberta
                                  ? "Ver eventos"
                                  : "Editar"}

                            </Link>
                          )}

                        </div>
                      </div>

                      {ehAvulsaFinanceira && (
                        <PainelAvulsa
                          avulsa={avulsa}
                          erroFinanceiro={!!resultadoAvulsas.error}
                          hoje={isoHoje}
                          administrador={administrador}
                          espaco={espaco}
                          busca={busca}
                        />
                      )}

                      <PainelDiaria
                        reserva={reserva}
                        diaria={diaria}
                        data={isoDia}
                        hoje={isoHoje}
                        administrador={administrador}
                        espaco={espaco}
                        busca={busca}
                        erroFinanceiro={!!resultadoDiarias.error}
                        reagendado={!!reagendamentoDestino}
                      />

                      {(podeCancelar || (
                        reagendamentoDestino &&
                        futuro &&
                        !campoFechado
                      )) && (
                        <OperacoesReagendamentoFixo
                          reservaId={reserva.id}
                          cliente={titulo}
                          data={isoDia}
                          horaInicio={reserva.hora_inicio}
                          horaFim={reserva.hora_fim}
                          valor={reserva.valor}
                          hoje={isoHoje}
                          espaco={espaco}
                          busca={busca}
                          reagendado={!!reagendamentoDestino}
                        />
                      )}

                      {podeCancelar && (
                        <details className="mt-4 border-t border-white/10 pt-3">

                          <summary className="cursor-pointer text-sm font-semibold text-red-400">
                            Cancelar somente este jogo
                          </summary>

                          <form action={cancelarJogo} className="mt-4 space-y-3">

                            <CamposJogo
                              id={reserva.id}
                              data={isoDia}
                              espaco={espaco}
                              busca={busca}
                            />

                            <input
                              type="hidden"
                              name="dispensa"
                              value={String(dispensa)}
                            />

                            <p className="text-sm text-white/70">
                              Cancelamento de {titulo}, em {formatarData(dataDia)},
                              às {formatarHora(reserva.hora_inicio)}.
                              As próximas semanas serão preservadas.
                            </p>

                            <div className={`rounded-lg border p-3 text-sm font-semibold ${
                              dispensa
                                ? "border-green-500/30 bg-green-500/10 text-green-400"
                                : "border-yellow-500/30 bg-yellow-500/10 text-yellow-400"
                            }`}>

                              {dispensa
                                ? "Cancelamento antecipado: dispensado do pagamento."
                                : `Cancelamento com menos de quatro horas: diária de ${moeda(reserva.valor)} permanece devida.`}

                            </div>

                            <label className="block text-sm text-white/60">
                              Motivo (opcional)

                              <textarea
                                name="motivo"
                                rows={2}
                                maxLength={500}
                                className="mt-2 w-full rounded-lg border border-white/10 bg-[#151515] px-3 py-2 text-sm text-white"
                              />
                            </label>

                            <label className="flex items-start gap-2 text-sm text-white/70">

                              <input
                                type="checkbox"
                                name="confirmar"
                                value="sim"
                                required
                                className="mt-1 accent-[#f47b20]"
                              />

                              Confirmo o cancelamento somente desta data.
                            </label>

                            <button
                              type="submit"
                              className="rounded-lg border border-red-500/50 bg-red-500/10 px-4 py-2 text-sm font-bold text-red-300"
                            >
                              Confirmar cancelamento
                            </button>

                          </form>
                        </details>
                      )}

                    </div>
                  );
                })}

              </div>
            </section>
          );
        })}

      </div>

      {!resultadoAvulsas.error && (
        <HistoricoAvulsas
          avulsas={avulsas}
          administrador={administrador}
          espaco={espaco}
          busca={busca}
        />
      )}

    </div>
  );
}

export default function AgendaPage({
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
              Agenda semanal
            </h1>
          </div>

          <Link
            href="/"
            className="rounded-lg border border-white/10 px-4 py-2 text-sm hover:border-[#f47b20]/60"
          >
            ← Início
          </Link>

        </div>
      </header>

      <section className="mx-auto max-w-7xl px-6 py-12">

        <div className="mb-10 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">

          <div>
            <h2 className="text-4xl font-black sm:text-5xl">
              Horários da semana
            </h2>

            <p className="mt-3 max-w-2xl text-lg text-white/50">
              Consulte as reservas, os eventos e os pagamentos
              das diárias do Arena.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">

            <Link
              href="/reservas/canceladas"
              className="rounded-xl border border-white/10 px-5 py-3 text-center text-sm font-semibold text-white/70 hover:border-[#f47b20]/60"
            >
              Reservas canceladas
            </Link>

            <Link
              href="/eventos"
              className="rounded-xl border border-blue-500/30 px-5 py-3 text-center text-sm font-semibold text-blue-400"
            >
              Eventos
            </Link>

            <Link
              href="/reservas/nova"
              className="rounded-xl bg-[#f47b20] px-5 py-3 text-center text-sm font-bold text-black"
            >
              + Nova reserva
            </Link>

          </div>
        </div>

        <Suspense fallback={
          <div className="py-20 text-center text-white/40">
            Carregando agenda...
          </div>
        }>
          <Agenda searchParams={searchParams} />
        </Suspense>

      </section>
    </main>
  );
}
