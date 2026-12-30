import { Suspense } from "react";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import Link from "next/link";

import { createClient } from "@/lib/supabase/server";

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
  clientes:
    | { nome: string }
    | { nome: string }[]
    | null;
  eventos:
    | Evento
    | Evento[]
    | null;
};

type CancelamentoJogo = {
  reserva_id: number;
  data_jogo: string;
  dispensa_cobranca: boolean;
};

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

function adicionarDias(data: Date, quantidade: number) {
  const novaData = new Date(data);
  novaData.setUTCDate(
    novaData.getUTCDate() + quantidade
  );
  return novaData;
}

function inicioSemana(data: Date) {
  const dia = data.getUTCDay();
  const deslocamento = dia === 0 ? -6 : 1 - dia;
  return adicionarDias(data, deslocamento);
}

function dataISO(data: Date) {
  return data.toISOString().slice(0, 10);
}

function interpretarData(valor?: string) {
  if (
    typeof valor !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(valor)
  ) {
    return null;
  }

  const data = new Date(`${valor}T00:00:00Z`);

  if (
    Number.isNaN(data.getTime()) ||
    dataISO(data) !== valor ||
    data.getUTCFullYear() < 1900 ||
    data.getUTCFullYear() > 2100
  ) {
    return null;
  }

  return data;
}

function formatarData(data: Date) {
  return data.toLocaleDateString("pt-BR", {
    timeZone: "UTC",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

function formatarDataCurta(data: Date) {
  return data.toLocaleDateString("pt-BR", {
    timeZone: "UTC",
    day: "2-digit",
    month: "2-digit",
  });
}

function nomeCliente(reserva: Reserva) {
  if (!reserva.clientes) {
    return "Cliente não informado";
  }

  if (Array.isArray(reserva.clientes)) {
    return (
      reserva.clientes[0]?.nome ??
      "Cliente não informado"
    );
  }

  return reserva.clientes.nome;
}

function obterEvento(reserva: Reserva) {
  if (!reserva.eventos) {
    return null;
  }

  if (Array.isArray(reserva.eventos)) {
    return reserva.eventos[0] ?? null;
  }

  return reserva.eventos;
}

function normalizarBusca(texto: string) {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function formatarHora(hora: string) {
  return hora?.slice(0, 5);
}

function formatarTipo(tipo: string | null) {
  if (!tipo) return "A definir";

  const tipos: Record<string, string> = {
    a_definir: "A definir",
    diaria: "Diária",
    mensalista: "Mensalista",
    escolinha: "Escolinha",
    evento: "Evento",
    evento_esportivo: "Evento esportivo",
    evento_particular: "Evento particular",
  };

  return tipos[tipo] ?? tipo;
}

function estiloTipoReserva(tipo: string | null) {
  const estilosTipo: Record<string, string> = {
    diaria: "bg-yellow-500/10 text-yellow-400",
    mensalista: "bg-[#f47b20]/10 text-[#f47b20]",
    escolinha: "bg-green-500/10 text-green-400",
    a_definir: "bg-white/10 text-white/50",
    evento: "bg-white/10 text-white/60",
    evento_esportivo: "bg-purple-500/10 text-purple-400",
    evento_particular: "bg-blue-500/10 text-blue-400",
  };

  return (
    estilosTipo[tipo ?? "a_definir"] ??
    "bg-white/10 text-white/50"
  );
}

function identificarModalidade(reserva: Reserva) {
  const evento = obterEvento(reserva);

  if (
    evento?.categoria === "esportivo" ||
    reserva.tipo === "evento_esportivo"
  ) {
    return "esportivo";
  }

  if (
    evento?.categoria === "particular" ||
    reserva.tipo === "evento_particular"
  ) {
    return "particular";
  }

  if (
    reserva.ocupa_area_coberta &&
    !reserva.ocupa_campo
  ) {
    return "particular";
  }

  return "convencional";
}

const estilos = {
  convencional: {
    texto: "text-[#f47b20]",
    borda: "border-l-[#f47b20]",
    etiqueta: "bg-[#f47b20]/10 text-[#f47b20]",
    botao: "hover:border-[#f47b20]/60 hover:text-[#f47b20]",
    fundo: "bg-[#0f0f0f]",
  },

  particular: {
    texto: "text-blue-400",
    borda: "border-l-blue-400",
    etiqueta: "bg-blue-500/10 text-blue-400",
    botao: "hover:border-blue-500/60 hover:text-blue-400",
    fundo: "bg-blue-500/[0.035]",
  },

  esportivo: {
    texto: "text-purple-400",
    borda: "border-l-purple-400",
    etiqueta: "bg-purple-500/10 text-purple-400",
    botao: "hover:border-purple-500/60 hover:text-purple-400",
    fundo: "bg-purple-500/[0.035]",
  },
};

function inicioJogoArena(data: string, hora: string) {
  return new Date(
    `${data}T${hora.slice(0, 8)}-05:00`
  ).getTime();
}

function moeda(valor: number | string | null) {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(Number(valor ?? 0));
}

function urlRetornoJogo(
  formData: FormData,
  retorno: string
) {
  const query = new URLSearchParams();

  const data = String(
    formData.get("data_jogo") ?? ""
  );

  const espaco = String(
    formData.get("espaco") ?? ""
  );

  const busca = String(
    formData.get("busca") ?? ""
  ).slice(0, 200);

  if (interpretarData(data)) {
    query.set("semana", data);
  }

  if (espaco === "campo" || espaco === "area") {
    query.set("espaco", espaco);
  }

  if (busca) {
    query.set("busca", busca);
  }

  query.set("retorno_jogo", retorno);

  return `/agenda?${query.toString()}`;
}

async function cancelarJogoIndividual(
  formData: FormData
) {
  "use server";

  const id = Number(formData.get("reserva_id"));
  const data = String(formData.get("data_jogo") ?? "");
  const dispensa = String(formData.get("dispensa") ?? "");

  if (
    !Number.isSafeInteger(id) ||
    id <= 0 ||
    !interpretarData(data) ||
    (dispensa !== "true" && dispensa !== "false") ||
    formData.get("confirmar") !== "sim"
  ) {
    redirect(urlRetornoJogo(formData, "invalido"));
  }

  const supabase = await createClient();

  const { data: authData, error: authError } =
    await supabase.auth.getClaims();

  if (authError || !authData?.claims) {
    redirect("/auth/login");
  }

  const { data: resultado, error } =
    await supabase.rpc(
      "reservas_cancelar_jogo_fixo",
      {
        p_reserva_id: id,
        p_data_jogo: data,
        p_dispensa_esperada: dispensa === "true",
        p_motivo:
          String(formData.get("motivo") ?? "")
            .trim()
            .slice(0, 500) || null,
      }
    );

  if (error) {
    const msg = error.message ?? "";

    const retorno = msg.includes(
      "condição de cobrança mudou"
    )
      ? "mudou"
      : msg.includes("cobrança")
        ? "financeiro"
        : "erro_cancelar";

    redirect(urlRetornoJogo(formData, retorno));
  }

  revalidatePath("/agenda");
  revalidatePath("/reservas/canceladas");

  redirect(
    urlRetornoJogo(
      formData,
      resultado?.dispensa_cobranca === true
        ? "isento"
        : "cobrar"
    )
  );
}

async function restaurarJogoIndividual(
  formData: FormData
) {
  "use server";

  const id = Number(formData.get("reserva_id"));
  const data = String(formData.get("data_jogo") ?? "");

  if (
    !Number.isSafeInteger(id) ||
    id <= 0 ||
    !interpretarData(data) ||
    formData.get("confirmar") !== "sim"
  ) {
    redirect(urlRetornoJogo(formData, "invalido"));
  }

  const supabase = await createClient();

  const { data: authData, error: authError } =
    await supabase.auth.getClaims();

  if (authError || !authData?.claims) {
    redirect("/auth/login");
  }

  const { error } = await supabase.rpc(
    "reservas_restaurar_jogo_fixo",
    {
      p_reserva_id: id,
      p_data_jogo: data,
    }
  );

  if (error) {
    redirect(
      urlRetornoJogo(
        formData,
        error.code === "23P01"
          ? "ocupado"
          : error.message?.includes("cobrança")
            ? "financeiro"
            : "erro_restaurar"
      )
    );
  }

  revalidatePath("/agenda");
  revalidatePath("/reservas/canceladas");

  redirect(urlRetornoJogo(formData, "restaurado"));
}

function CamposJogo({
  id,
  data,
  espaco,
  busca,
}: {
  id: number;
  data: string;
  espaco: string;
  busca: string;
}) {
  return (
    <>
      <input
        type="hidden"
        name="reserva_id"
        value={id}
      />
      <input
        type="hidden"
        name="data_jogo"
        value={data}
      />
      <input
        type="hidden"
        name="espaco"
        value={espaco}
      />
      <input
        type="hidden"
        name="busca"
        value={busca}
      />
    </>
  );
}

const mensagensJogo: Record<
  string,
  { sucesso: boolean; texto: string }
> = {
  isento: {
    sucesso: true,
    texto:
      "Jogo cancelado. Horário liberado; cliente dispensado do pagamento.",
  },

  cobrar: {
    sucesso: true,
    texto:
      "Jogo cancelado. Horário liberado; diária permanece devida.",
  },

  restaurado: {
    sucesso: true,
    texto:
      "Jogo restaurado. O horário voltou a ficar reservado.",
  },

  ocupado: {
    sucesso: false,
    texto:
      "Não foi possível restaurar: outro agendamento ocupa esse horário.",
  },

  mudou: {
    sucesso: false,
    texto:
      "O prazo de quatro horas mudou. Confira a condição e confirme novamente.",
  },

  financeiro: {
    sucesso: false,
    texto:
      "Existe cobrança vinculada. A operação requer conciliação financeira.",
  },

  invalido: {
    sucesso: false,
    texto:
      "Dados ou confirmação inválidos. Confira a reserva.",
  },

  erro_cancelar: {
    sucesso: false,
    texto:
      "Não foi possível cancelar o jogo. Confira a data, o valor da diária e suas permissões.",
  },

  erro_restaurar: {
    sucesso: false,
    texto:
      "Não foi possível restaurar o jogo. Confira se a reserva fixa e a data continuam válidas.",
  },
};

async function Agenda({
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

  const { data: perfil, error: erroPerfil } =
    await supabase.rpc("arena_perfil");

  if (
    erroPerfil ||
    (perfil !== "administrador" &&
      perfil !== "funcionario")
  ) {
    return (
      <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-5 text-red-300">
        Não foi possível confirmar sua autorização
        de acesso à agenda.
      </div>
    );
  }

  const administrador = perfil === "administrador";
  const agora = Date.now();

  const espaco =
    params.espaco === "campo"
      ? "campo"
      : params.espaco === "area"
        ? "area"
        : "todos";

  const busca =
    typeof params.busca === "string"
      ? params.busca.trim()
      : "";

  const termosBusca = normalizarBusca(busca)
    .split(/\s+/)
    .filter(Boolean);

  const hoje = dataAtualArena();
  const semanaAtual = inicioSemana(hoje);

  const dataSelecionada =
    interpretarData(params.semana) ?? hoje;

  const segunda = inicioSemana(dataSelecionada);
  const sabado = adicionarDias(segunda, 5);

  const anterior = adicionarDias(segunda, -7);
  const proxima = adicionarDias(segunda, 7);

  const mesmaSemana =
    dataISO(segunda) === dataISO(semanaAtual);

  function criarLink(
    dataSemana: Date,
    filtro: string,
    textoBusca: string = busca
  ) {
    const query = new URLSearchParams();

    query.set("semana", dataISO(dataSemana));

    if (filtro !== "todos") {
      query.set("espaco", filtro);
    }

    if (textoBusca) {
      query.set("busca", textoBusca);
    }

    return `/agenda?${query.toString()}`;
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
      valor,
      status,
      recorrente,
      ocupa_campo,
      ocupa_area_coberta,
      clientes (
        nome
      ),
      eventos (
        id,
        nome,
        categoria
      )
    `)
    .eq("status", "reservado")
    .or(
      `recorrente.eq.true,data.is.null,and(data.gte.${dataISO(segunda)},data.lte.${dataISO(sabado)})`
    )
    .order("hora_inicio", { ascending: true });

  if (error) {
    return (
      <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-6">
        <p className="font-semibold text-red-300">
          Não foi possível carregar a agenda.
        </p>

        <p className="mt-2 text-sm text-red-200/60">
          {error.message}
        </p>
      </div>
    );
  }

  const {
    data: dadosCancelamentos,
    error: erroCancelamentos,
  } = await supabase.rpc(
    "reservas_jogos_cancelados",
    {
      p_inicio: dataISO(segunda),
      p_fim: dataISO(sabado),
    }
  );

  if (erroCancelamentos) {
    return (
      <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-5 text-red-300">
        Não foi possível verificar os cancelamentos
        desta semana. Atualize a página antes de
        consultar a disponibilidade.
      </div>
    );
  }

  const reservas =
    (data ?? []) as unknown as Reserva[];

  const cancelamentos =
    new Map<string, CancelamentoJogo>(
      (
        (dadosCancelamentos ?? []) as CancelamentoJogo[]
      ).map(
        (c) =>
          [
            `${c.reserva_id}:${c.data_jogo}`,
            c,
          ] as const
      )
    );

  function cancelamentoDaReserva(reserva: Reserva) {
    if (!reserva.recorrente) {
      return undefined;
    }

    const indice = dias.findIndex(
      (dia) => dia.chave === reserva.dia_semana
    );

    if (indice < 0) {
      return undefined;
    }

    const dataJogo = dataISO(
      adicionarDias(segunda, indice)
    );

    return cancelamentos.get(
      `${reserva.id}:${dataJogo}`
    );
  }

  const reservasAtivas = reservas.filter(
    (r) => !cancelamentoDaReserva(r)
  );

  const totalCampo = reservasAtivas.filter(
    (r) => r.ocupa_campo
  ).length;

  const totalArea = reservasAtivas.filter(
    (r) => r.ocupa_area_coberta
  ).length;

  const reservasDoEspaco = reservas.filter(
    (reserva) => {
      if (espaco === "campo") {
        return reserva.ocupa_campo;
      }

      if (espaco === "area") {
        return reserva.ocupa_area_coberta;
      }

      return true;
    }
  );

  const reservasFiltradas = reservasDoEspaco.filter(
    (reserva) => {
      if (termosBusca.length === 0) return true;

      const evento = obterEvento(reserva);

      const texto = normalizarBusca(
        [
          nomeCliente(reserva),
          evento?.nome ?? "",
        ].join(" ")
      );

      return termosBusca.every(
        (termo) => texto.includes(termo)
      );
    }
  );

  const semData = reservasDoEspaco.filter(
    (reserva) =>
      !reserva.recorrente && !reserva.data
  );

  const mensagem =
    typeof params.retorno_jogo === "string" &&
    Object.prototype.hasOwnProperty.call(
      mensagensJogo,
      params.retorno_jogo
    )
      ? mensagensJogo[params.retorno_jogo]
      : undefined;

  return (
    <div className="space-y-6">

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

      <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-5">

        <div className="flex items-center justify-between gap-3">

          <Link
            href={criarLink(anterior, espaco)}
            aria-label="Semana anterior"
            className="rounded-xl border border-white/10 px-4 py-3 text-lg font-bold transition hover:border-[#f47b20]/60 hover:text-[#f47b20]"
          >
            ←
          </Link>

          <div className="text-center">
            <p className="text-xs font-semibold uppercase tracking-widest text-[#f47b20]">
              {mesmaSemana
                ? "Semana atual"
                : "Semana selecionada"}
            </p>

            <p className="mt-2 text-sm font-bold sm:text-xl">
              {formatarData(segunda)} a{" "}
              {formatarData(sabado)}
            </p>
          </div>

          <Link
            href={criarLink(proxima, espaco)}
            aria-label="Próxima semana"
            className="rounded-xl border border-white/10 px-4 py-3 text-lg font-bold transition hover:border-[#f47b20]/60 hover:text-[#f47b20]"
          >
            →
          </Link>

        </div>

        {!mesmaSemana && (
          <div className="mt-4 text-center">
            <Link
              href={criarLink(semanaAtual, espaco)}
              className="inline-block rounded-lg border border-[#f47b20]/30 px-4 py-2 text-xs font-semibold text-[#f47b20] transition hover:bg-[#f47b20]/10"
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

          {[
            {
              valor: "todos",
              nome: "Todos",
              total: reservasAtivas.length,
            },
            {
              valor: "campo",
              nome: "Campo society",
              total: totalCampo,
            },
            {
              valor: "area",
              nome: "Área coberta",
              total: totalArea,
            },
          ].map((filtro) => (
            <Link
              key={filtro.valor}
              href={criarLink(segunda, filtro.valor)}
              aria-current={
                espaco === filtro.valor
                  ? "page"
                  : undefined
              }
              className={`rounded-xl border px-4 py-3 text-sm font-semibold transition ${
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

          <div className="flex flex-wrap gap-x-6 gap-y-3">

            <div className="flex items-center gap-2">
              <span className="h-3 w-3 rounded-full bg-[#f47b20]" />
              <span className="text-xs text-white/60">
                Reservas convencionais
              </span>
            </div>

            <div className="flex items-center gap-2">
              <span className="h-3 w-3 rounded-full bg-blue-400" />
              <span className="text-xs text-white/60">
                Eventos particulares
              </span>
            </div>

            <div className="flex items-center gap-2">
              <span className="h-3 w-3 rounded-full bg-purple-400" />
              <span className="text-xs text-white/60">
                Eventos esportivos
              </span>
            </div>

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

          <input
            type="hidden"
            name="semana"
            value={dataISO(segunda)}
          />

          <input
            type="hidden"
            name="espaco"
            value={espaco}
          />

          <input
            type="search"
            name="busca"
            defaultValue={busca}
            placeholder="Buscar cliente, equipe ou evento..."
            aria-label="Buscar cliente, equipe ou evento na semana"
            className="min-w-0 flex-1 rounded-xl border border-white/10 bg-[#151515] px-4 py-3 text-sm text-white outline-none placeholder:text-white/30 focus:border-[#f47b20]"
          />

          <button
            type="submit"
            className="rounded-xl bg-[#f47b20] px-5 py-3 text-sm font-bold text-black transition hover:opacity-90"
          >
            Buscar
          </button>

          {busca && (
            <Link
              href={criarLink(segunda, espaco, "")}
              className="rounded-xl border border-white/10 px-4 py-3 text-sm text-white/60 transition hover:text-white"
            >
              Limpar
            </Link>
          )}

        </form>

        {busca && (
          <div className="mt-4 space-y-2">

            <p className="text-sm text-white/70">
              {reservasFiltradas.length === 1
                ? "1 registro encontrado"
                : `${reservasFiltradas.length} registros encontrados`}
              {" · "}

              <span className="font-semibold text-[#f47b20]">
                {busca}
              </span>
            </p>

            <p className="text-xs text-yellow-400/90">
              A pesquisa oculta os demais agendamentos.
              Os resultados não indicam disponibilidade
              de horários.
            </p>

          </div>
        )}

      </div>

      {semData.length > 0 && (
        <div className="rounded-xl border border-yellow-500/30 bg-yellow-500/10 p-4">

          <p className="text-sm font-semibold text-yellow-400">
            Existem reservas avulsas sem data específica.
          </p>

          <p className="mt-2 text-xs text-white/60">
            Esses registros continuam visíveis
            provisoriamente até que suas datas
            sejam definidas.
          </p>

        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">

        {dias.map((dia, indice) => {

          const dataDia = adicionarDias(segunda, indice);
          const isoDia = dataISO(dataDia);
          const ehHoje = isoDia === dataISO(hoje);

          const reservasDoDia =
            reservasFiltradas.filter((reserva) => {
              if (reserva.recorrente) {
                return reserva.dia_semana === dia.chave;
              }

              if (reserva.data) {
                return reserva.data === isoDia;
              }

              return reserva.dia_semana === dia.chave;
            });

          return (
            <section
              key={dia.chave}
              className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.04]"
            >

              <div
                className={`flex items-center justify-between gap-3 px-6 py-5 ${
                  espaco === "area"
                    ? "bg-blue-500"
                    : "bg-[#f47b20]"
                }`}
              >

                <h2
                  className={`text-lg font-black uppercase ${
                    espaco === "area"
                      ? "text-white"
                      : "text-black"
                  }`}
                >
                  {dia.nome} ·{" "}
                  {formatarDataCurta(dataDia)}
                </h2>

                {ehHoje && (
                  <span
                    className={`rounded-full bg-black/15 px-3 py-1 text-xs font-bold ${
                      espaco === "area"
                        ? "text-white"
                        : "text-black"
                    }`}
                  >
                    HOJE
                  </span>
                )}

              </div>

              <div className="space-y-4 p-4">

                {reservasDoDia.length === 0 ? (

                  <div className="rounded-xl border border-dashed border-white/10 px-5 py-8 text-center text-sm text-white/30">
                    {busca
                      ? "Nenhum agendamento corresponde à pesquisa"
                      : "Sem reservas neste espaço"}
                  </div>

                ) : (

                  reservasDoDia.map((reserva) => {

                    const evento = obterEvento(reserva);

                    const modalidade =
                      identificarModalidade(reserva);

                    const estilo = estilos[modalidade];

                    const ehEvento =
                      modalidade !== "convencional";

                    const eventoSemVinculo =
                      ehEvento && !evento;

                    const titulo =
                      evento?.nome ??
                      nomeCliente(reserva);

                    const cancelamento =
                      reserva.recorrente
                        ? cancelamentos.get(
                            `${reserva.id}:${isoDia}`
                          )
                        : undefined;

                    const inicio = inicioJogoArena(
                      isoDia,
                      reserva.hora_inicio
                    );

                    const futuro =
                      Number.isFinite(inicio) &&
                      inicio > agora;

                    const podeCancelar =
                      administrador &&
                      reserva.recorrente === true &&
                      reserva.tipo === "diaria" &&
                      isoDia >= "2027-01-01" &&
                      Number(reserva.valor) > 0 &&
                      futuro;

                    const dispensa =
                      inicio - agora >=
                      4 * 60 * 60 * 1000;

                    if (cancelamento) {
                      return (
                        <div
                          key={reserva.id}
                          className="rounded-xl border border-white/10 border-l-4 border-l-white/20 bg-[#0f0f0f] p-5"
                        >

                          <div className="flex flex-wrap items-start justify-between gap-3">

                            <div>
                              <p className="text-lg font-bold text-white/60">
                                {formatarHora(reserva.hora_inicio)}
                                {" – "}
                                {formatarHora(reserva.hora_fim)}
                              </p>

                              <p className="mt-2 break-words text-lg font-bold text-white/70">
                                {titulo}
                              </p>
                            </div>

                            <span className="rounded-full bg-red-500/10 px-3 py-1 text-xs font-bold text-red-400">
                              JOGO CANCELADO
                            </span>

                          </div>

                          <div className="mt-3 flex flex-wrap gap-2">

                            <span
                              className={`rounded-full px-3 py-1 text-xs font-bold ${
                                cancelamento.dispensa_cobranca
                                  ? "bg-green-500/10 text-green-400"
                                  : "bg-yellow-500/10 text-yellow-400"
                              }`}
                            >
                              {cancelamento.dispensa_cobranca
                                ? "Dispensado do pagamento"
                                : "Diária permanece devida"}
                            </span>

                            {reserva.ocupa_campo && (
                              <span className="rounded-full bg-white/10 px-3 py-1 text-xs text-white/50">
                                CAMPO
                              </span>
                            )}

                            {reserva.ocupa_area_coberta && (
                              <span className="rounded-full bg-white/10 px-3 py-1 text-xs text-white/50">
                                ÁREA COBERTA
                              </span>
                            )}

                          </div>

                          <p className="mt-3 text-xs text-white/50">
                            Este cancelamento não ocupa o
                            horário. As demais semanas
                            permanecem reservadas.
                          </p>

                          {administrador && futuro && (

                            <details className="mt-4 border-t border-white/10 pt-3">

                              <summary className="cursor-pointer text-sm font-semibold text-[#f47b20]">
                                Restaurar jogo
                              </summary>

                              <form
                                action={restaurarJogoIndividual}
                                className="mt-3 space-y-3"
                              >

                                <CamposJogo
                                  id={reserva.id}
                                  data={isoDia}
                                  espaco={espaco}
                                  busca={busca}
                                />

                                <p className="text-sm text-white/60">
                                  A restauração somente será
                                  possível se não houver outro
                                  agendamento no horário.
                                </p>

                                <label className="flex items-start gap-2 text-sm text-white/70">

                                  <input
                                    type="checkbox"
                                    name="confirmar"
                                    value="sim"
                                    required
                                    className="mt-1 accent-[#f47b20]"
                                  />

                                  Confirmo a restauração
                                  deste jogo.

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

                    return (
                      <div
                        key={reserva.id}
                        className={`rounded-xl border border-white/10 border-l-4 p-5 ${estilo.borda} ${estilo.fundo}`}
                      >

                        <div className="flex flex-wrap items-start justify-between gap-4">

                          <div className="min-w-0 flex-1">

                            <p className={`text-lg font-bold ${estilo.texto}`}>
                              {formatarHora(reserva.hora_inicio)}
                              {" – "}
                              {formatarHora(reserva.hora_fim)}
                            </p>

                            <p className="mt-3 break-words text-lg font-bold text-white">
                              {titulo}
                            </p>

                            {evento && (
                              <p className="mt-1 break-words text-sm text-white/50">
                                {modalidade === "esportivo"
                                  ? "Organizador: "
                                  : "Contratante: "}

                                {nomeCliente(reserva)}
                              </p>
                            )}

                            {!ehEvento && (
                              <div className="mt-3">

                                <span
                                  className={`inline-block rounded-full px-3 py-1 text-xs font-bold ${estiloTipoReserva(reserva.tipo)}`}
                                >
                                  {formatarTipo(reserva.tipo)}
                                </span>

                              </div>
                            )}

                            {ehEvento && (
                              <div className="mt-3">

                                <span
                                  className={`inline-block rounded-full px-3 py-1 text-xs font-bold ${estilo.etiqueta}`}
                                >
                                  {modalidade === "esportivo"
                                    ? "EVENTO ESPORTIVO"
                                    : "EVENTO PARTICULAR"}
                                </span>

                              </div>
                            )}

                            {eventoSemVinculo && (
                              <p className="mt-2 text-xs text-yellow-400">
                                Dados complementares
                                do evento indisponíveis.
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
                                  ÁREA COBERTA
                                </span>
                              )}

                            </div>

                          </div>

                          <div className="flex shrink-0 flex-col items-end gap-3">

                            {reserva.recorrente ? (

                              <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-white/50">
                                FIXO
                              </span>

                            ) : reserva.data ? (

                              <span
                                className={`rounded-full px-3 py-1 text-xs font-medium ${estilo.etiqueta}`}
                              >
                                AVULSO
                              </span>

                            ) : (

                              <span className="rounded-full bg-yellow-500/10 px-3 py-1 text-xs font-medium text-yellow-400">
                                SEM DATA
                              </span>

                            )}

                            {evento ? (

                              <Link
                                href={`/eventos/${evento.id}/editar`}
                                className={`rounded-lg border border-white/10 px-3 py-2 text-xs font-semibold text-white/60 transition ${estilo.botao}`}
                              >
                                Editar evento
                              </Link>

                            ) : ehEvento ||
                                reserva.ocupa_area_coberta ? (

                              <Link
                                href={
                                  modalidade === "esportivo"
                                    ? "/eventos/esportivos"
                                    : "/eventos/particulares"
                                }
                                className={`rounded-lg border border-white/10 px-3 py-2 text-xs font-semibold text-white/60 transition ${estilo.botao}`}
                              >
                                Ver eventos
                              </Link>

                            ) : (

                              <Link
                                href={`/reservas/${reserva.id}/editar`}
                                className="rounded-lg border border-white/10 px-3 py-2 text-xs font-semibold text-white/60 transition hover:border-[#f47b20]/60 hover:text-[#f47b20]"
                              >
                                Editar
                              </Link>

                            )}

                          </div>

                        </div>

                        {podeCancelar && (

                          <details className="mt-4 border-t border-white/10 pt-3">

                            <summary className="cursor-pointer text-sm font-semibold text-red-400 hover:text-red-300">
                              Cancelar somente este jogo
                            </summary>

                            <form
                              action={cancelarJogoIndividual}
                              className="mt-4 space-y-3"
                            >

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
                                Cancelamento de {titulo},
                                em {formatarData(dataDia)},
                                às {formatarHora(reserva.hora_inicio)}.
                                Os horários das próximas semanas
                                serão preservados.
                              </p>

                              <div
                                className={`rounded-lg border p-3 text-sm font-semibold ${
                                  dispensa
                                    ? "border-green-500/30 bg-green-500/10 text-green-400"
                                    : "border-yellow-500/30 bg-yellow-500/10 text-yellow-400"
                                }`}
                              >
                                {dispensa
                                  ? "Cancelamento antecipado: dispensado do pagamento."
                                  : `Cancelamento com menos de quatro horas: diária de ${moeda(reserva.valor)} permanece devida.`}
                              </div>

                              <label className="block text-sm text-white/60">

                                Motivo (opcional)

                                <textarea
                                  name="motivo"
                                  maxLength={500}
                                  rows={2}
                                  className="mt-2 w-full rounded-lg border border-white/10 bg-[#151515] px-3 py-2 text-sm text-white outline-none focus:border-[#f47b20]"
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

                                Confirmo o cancelamento
                                somente desta data,
                                nas condições acima.

                              </label>

                              <button
                                type="submit"
                                className="rounded-lg border border-red-500/50 bg-red-500/10 px-4 py-2 text-sm font-bold text-red-300 transition hover:bg-red-500/20"
                              >
                                Confirmar cancelamento
                              </button>

                            </form>

                          </details>

                        )}

                      </div>
                    );

                  })

                )}

              </div>

            </section>
          );

        })}

      </div>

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
              Horários da semana
            </h2>

            <p className="mt-3 text-lg text-white/50">
              Consulte as reservas e os eventos
              do campo society e da área coberta
              do Arena.
            </p>

          </div>

          <div className="flex flex-wrap gap-3">

            <Link
              href="/reservas/canceladas"
              className="rounded-xl border border-white/10 px-5 py-3 text-center text-sm font-semibold text-white/70 transition hover:border-[#f47b20]/60"
            >
              Reservas canceladas
            </Link>

            <Link
              href="/eventos"
              className="rounded-xl border border-blue-500/30 px-5 py-3 text-center text-sm font-semibold text-blue-400 transition hover:bg-blue-500/10"
            >
              Eventos
            </Link>

            <Link
              href="/reservas/nova"
              className="rounded-xl bg-[#f47b20] px-5 py-3 text-center text-sm font-bold text-black transition hover:opacity-90"
            >
              + Nova reserva
            </Link>

          </div>

        </div>

        <Suspense
          fallback={
            <div className="py-20 text-center text-white/40">
              Carregando agenda...
            </div>
          }
        >
          <Agenda searchParams={searchParams} />
        </Suspense>

      </section>

    </main>
  );
}
