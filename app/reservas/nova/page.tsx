import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { Suspense } from "react";
import { randomUUID } from "node:crypto";
import { createClient } from "@/lib/supabase/server";

type Parametros = {
  erro?: string;
  cliente_id?: string;
  modalidade?: string;
  dia_semana?: string;
  data?: string;
  hora_inicio?: string;
  hora_fim?: string;
  tipo?: string;
  etapa?: string;
  chave?: string;
};

const diasSemana = [
  "domingo",
  "segunda",
  "terca",
  "quarta",
  "quinta",
  "sexta",
  "sabado",
];

const nomesDias = [
  ["segunda", "Segunda-feira"],
  ["terca", "Terça-feira"],
  ["quarta", "Quarta-feira"],
  ["quinta", "Quinta-feira"],
  ["sexta", "Sexta-feira"],
  ["sabado", "Sábado"],
];

const tiposValidos = [
  "a_definir",
  "diaria",
  "mensalista",
  "escolinha",
  "evento",
];

const formasPagamento = [
  ["pix", "Pix"],
  ["dinheiro", "Dinheiro"],
  ["cartao_debito", "Cartão de débito"],
  ["cartao_credito", "Cartão de crédito"],
  ["transferencia", "Transferência"],
  ["outro", "Outro"],
];

const mensagensErro: Record<string, string> = {
  cliente_invalido: "Selecione um cliente válido.",
  cliente_inativo: "O cliente está inativo ou indisponível.",
  verificacao: "Não foi possível verificar os dados da reserva.",
  modalidade: "Selecione a recorrência da reserva.",
  data: "Informe uma data válida para a reserva avulsa.",
  domingo: "O Arena não possui agendamentos aos domingos.",
  dia: "Selecione um dia da semana.",
  horario: "Informe horários válidos.",
  tipo: "Selecione um tipo válido.",
  conflito: "Já existe uma reserva neste intervalo. Escolha outro horário.",
  dados_invalidos: "Os dados da reserva são inválidos.",
  reserva: "Não foi possível salvar a reserva.",
  fechado: "O campo está fechado nesta data.",
  passado: "Não é possível reservar um horário que já passou.",
  sinal: "Confirme o recebimento do sinal e a forma de pagamento.",
  valor: "O valor do sinal foi alterado. Confira novamente.",
  acesso: "Você não possui autorização para realizar esta operação.",
  pagamento: "Não foi possível confirmar a reserva e o sinal. Confira a agenda e os dados antes de tentar novamente.",
};

const campoClasse =
  "w-full rounded-xl border border-white/10 bg-[#151515] px-4 py-3 text-white outline-none focus:border-[#f47b20]";

function hojeArena() {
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

function diaDaData(valor: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) {
    return null;
  }

  const data = new Date(`${valor}T00:00:00Z`);

  if (
    Number.isNaN(data.getTime()) ||
    data.toISOString().slice(0, 10) !== valor
  ) {
    return null;
  }

  return diasSemana[data.getUTCDay()];
}

function minutos(hora: string) {
  const partes = hora.split(":");
  return Number(partes[0]) * 60 + Number(partes[1]);
}

function segundos(hora: string) {
  const partes = hora.split(":");
  return (
    Number(partes[0]) * 3600 +
    Number(partes[1]) * 60 +
    Number(partes[2] ?? 0)
  );
}

function horarioValido(inicio: string, fim: string) {
  const formato = /^([01]\d|2[0-3]):[0-5]\d$/;

  if (!formato.test(inicio) || !formato.test(fim)) {
    return false;
  }

  const a = minutos(inicio);
  const b = fim === "00:00" ? 1440 : minutos(fim);

  return inicio !== fim && b > a;
}

function calcularValores(
  clienteId: number,
  horaInicio: string,
  horaFim: string
) {
  const inicio = minutos(horaInicio);

  const fim =
    horaFim === "00:00"
      ? 1440
      : minutos(horaFim);

  const duracao = fim - inicio;

  // Tarifa padrão: R$ 160/h.
  // Telégrafo: R$ 150/h.

  const tarifaCentavos =
    clienteId === 5 ? 15000 : 16000;

  const totalCentavos = Math.round(
    duracao * tarifaCentavos / 60
  );

  const sinalCentavos = Math.ceil(totalCentavos / 2);

  return {
    tarifa: tarifaCentavos / 100,
    total: totalCentavos / 100,
    sinal: sinalCentavos / 100,
    saldo: (totalCentavos - sinalCentavos) / 100,
    duracao,
  };
}

function moeda(valor: number) {
  return valor.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

function formatarData(valor: string) {
  const [ano, mes, dia] = valor.split("-");
  return `${dia}/${mes}/${ano}`;
}

function chaveValida(valor: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(valor);
}

function parametrosFormulario(formData: FormData) {
  const params = new URLSearchParams();

  const campos = [
    "cliente_id",
    "modalidade",
    "dia_semana",
    "data",
    "hora_inicio",
    "hora_fim",
    "tipo",
  ];

  for (const campo of campos) {
    const valor = formData.get(campo);

    if (typeof valor === "string" && valor) {
      params.set(campo, valor.slice(0, 100));
    }
  }

  const chave = String(
    formData.get("chave_idempotencia") ?? ""
  );

  if (chaveValida(chave)) {
    params.set("chave", chave);
  }

  return params;
}

function voltarComErro(
  erro: string,
  formData: FormData
): never {
  const params = parametrosFormulario(formData);

  params.set("erro", erro);

  redirect(`/reservas/nova?${params.toString()}`);
}

async function verificarDisponibilidade(
  supabase: Awaited<ReturnType<typeof createClient>>,
  data: string,
  diaSemana: string,
  horaInicio: string,
  horaFim: string
) {
  const [
    resultadoReservas,
    resultadoCancelamentos,
    resultadoFechamento,
  ] = await Promise.all([

    supabase
      .from("reservas")
      .select("id,data,recorrente,hora_inicio,hora_fim")
      .eq("status", "reservado")
      .eq("dia_semana", diaSemana)
      .eq("ocupa_campo", true)
      .or(`recorrente.eq.true,data.eq.${data}`),

    supabase.rpc("reservas_jogos_cancelados", {
      p_inicio: data,
      p_fim: data,
    }),

    supabase
      .from("arena_fechamentos_campo")
      .select("data")
      .eq("data", data)
      .maybeSingle(),

  ]);

  if (
    resultadoReservas.error ||
    resultadoCancelamentos.error ||
    resultadoFechamento.error
  ) {
    return "verificacao";
  }

  if (resultadoFechamento.data) {
    return "fechado";
  }

  const cancelamentos = new Set<number>(
    (
      (resultadoCancelamentos.data ?? []) as {
        reserva_id: number;
      }[]
    ).map((c) => Number(c.reserva_id))
  );

  const novoInicio = segundos(horaInicio);
  const novoFim =
    segundos(horaFim) === 0
      ? 86400
      : segundos(horaFim);

  for (const reserva of resultadoReservas.data ?? []) {

    if (
      reserva.recorrente &&
      cancelamentos.has(Number(reserva.id))
    ) {
      continue;
    }

    const inicio = segundos(reserva.hora_inicio);

    const fim =
      segundos(reserva.hora_fim) === 0
        ? 86400
        : segundos(reserva.hora_fim);

    if (
      novoInicio < fim &&
      novoFim > inicio
    ) {
      return "conflito";
    }
  }

  return null;
}

async function salvarReserva(formData: FormData) {
  "use server";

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
    voltarComErro("acesso", formData);
  }

  const clienteId = Number(
    formData.get("cliente_id")
  );

  const modalidade = String(
    formData.get("modalidade") ?? ""
  );

  const horaInicio = String(
    formData.get("hora_inicio") ?? ""
  );

  const horaFim = String(
    formData.get("hora_fim") ?? ""
  );

  const etapa = String(
    formData.get("etapa") ?? ""
  );

  if (
    !Number.isSafeInteger(clienteId) ||
    clienteId <= 0
  ) {
    voltarComErro("cliente_invalido", formData);
  }

  if (
    modalidade !== "fixo" &&
    modalidade !== "avulso"
  ) {
    voltarComErro("modalidade", formData);
  }

  if (!horarioValido(horaInicio, horaFim)) {
    voltarComErro("horario", formData);
  }

  const recorrente = modalidade === "fixo";

  const tipo = recorrente
    ? String(formData.get("tipo") ?? "")
    : "diaria";

  let diaSemana = String(
    formData.get("dia_semana") ?? ""
  );

  let data: string | null = null;

  if (!recorrente) {

    const dataInformada = String(
      formData.get("data") ?? ""
    );

    const diaCalculado = diaDaData(dataInformada);

    if (
      !diaCalculado ||
      dataInformada < "2027-01-01" ||
      dataInformada > "2100-12-31"
    ) {
      voltarComErro("data", formData);
    }

    if (diaCalculado === "domingo") {
      voltarComErro("domingo", formData);
    }

    const inicioJogo = new Date(
      `${dataInformada}T${horaInicio}:00-05:00`
    ).getTime();

    if (inicioJogo <= Date.now()) {
      voltarComErro("passado", formData);
    }

    data = dataInformada;
    diaSemana = diaCalculado;
  }

  if (!diasSemana.slice(1).includes(diaSemana)) {
    voltarComErro("dia", formData);
  }

  if (!tiposValidos.includes(tipo)) {
    voltarComErro("tipo", formData);
  }


  const { data: cliente, error: erroCliente } =
    await supabase
      .from("clientes")
      .select("id,ativo")
      .eq("id", clienteId)
      .maybeSingle();

  if (erroCliente) {
    voltarComErro("verificacao", formData);
  }

  if (!cliente || cliente.ativo !== true) {
    voltarComErro("cliente_inativo", formData);
  }


  // RESERVA AVULSA COM SINAL

  if (!recorrente && data) {

    const valores = calcularValores(
      clienteId,
      horaInicio,
      horaFim
    );

    if (etapa !== "confirmar") {

      const erroDisponibilidade =
        await verificarDisponibilidade(
          supabase,
          data,
          diaSemana,
          horaInicio,
          horaFim
        );

      if (erroDisponibilidade) {
        voltarComErro(
          erroDisponibilidade,
          formData
        );
      }

      const params =
        parametrosFormulario(formData);

      params.set("tipo", "diaria");
      params.set("etapa", "sinal");

      if (!params.has("chave")) {
        params.set("chave", randomUUID());
      }

      redirect(
        `/reservas/nova?${params.toString()}`
      );

    }


    const forma = String(
      formData.get("forma_pagamento") ?? ""
    );

    const chave = String(
      formData.get("chave_idempotencia") ?? ""
    );

    const sinalEsperado = Number(
      formData.get("valor_sinal")
    );

    if (
      formData.get("confirmar_sinal") !== "sim" ||
      !formasPagamento.some((f) => f[0] === forma) ||
      !chaveValida(chave)
    ) {
      voltarComErro("sinal", formData);
    }

    if (sinalEsperado !== valores.sinal) {
      voltarComErro("valor", formData);
    }


    const { data: resultado, error } =
      await supabase.rpc(
        "financeiro_criar_reserva_avulsa",
        {
          p_cliente_id: clienteId,
          p_data: data,
          p_hora_inicio: horaInicio,
          p_hora_fim: horaFim,
          p_valor_sinal_esperado: valores.sinal,
          p_forma_pagamento: forma,
          p_chave_idempotencia: chave,
        }
      );

    if (error?.code === "23P01") {
      voltarComErro("conflito", formData);
    }

    if (
      error?.message?.includes(
        "O campo está fechado"
      )
    ) {
      voltarComErro("fechado", formData);
    }

    if (
      error?.message?.includes(
        "valor do sinal"
      )
    ) {
      voltarComErro("valor", formData);
    }

    if (
      error ||
      resultado?.sucesso !== true
    ) {
      voltarComErro("pagamento", formData);
    }

    revalidatePath("/agenda");
    revalidatePath("/financeiro");
    revalidatePath("/financeiro/recebimentos");

    redirect(`/agenda?semana=${data}`);

  }


  // CADASTRO DOS HORÁRIOS FIXOS

  const { error } = await supabase
    .from("reservas")
    .insert({
      cliente_id: clienteId,
      data,
      dia_semana: diaSemana,
      hora_inicio: horaInicio,
      hora_fim: horaFim,
      tipo,
      recorrente,
      status: "reservado",
    });

  if (error?.code === "23P01") {
    voltarComErro("conflito", formData);
  }

  if (error?.code === "23514") {
    voltarComErro("dados_invalidos", formData);
  }

  if (error) {
    voltarComErro("reserva", formData);
  }

  revalidatePath("/agenda");

  redirect("/agenda");
}


async function FormularioNovaReserva({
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
        Acesso não autorizado.
      </div>
    );
  }


  const { data: clientes, error } =
    await supabase
      .from("clientes")
      .select("id,nome")
      .eq("ativo", true)
      .order("nome");

  if (error) {
    return (
      <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-5 text-red-300">
        Não foi possível carregar os clientes.
      </div>
    );
  }


  const mensagemErro =
    typeof params.erro === "string" &&
    Object.prototype.hasOwnProperty.call(
      mensagensErro,
      params.erro
    )
      ? mensagensErro[params.erro]
      : undefined;

  const semClientes = !clientes?.length;

  const modalidade =
    params.modalidade === "avulso"
      ? "avulso"
      : "fixo";

  const clienteSelecionado =
    clientes?.find(
      (cliente) =>
        String(cliente.id) === params.cliente_id
    );

  const diaSelecionado =
    typeof params.dia_semana === "string" &&
    diasSemana.slice(1).includes(params.dia_semana)
      ? params.dia_semana
      : "";

  const dataSelecionada =
    typeof params.data === "string" &&
    diaDaData(params.data)
      ? params.data
      : "";

  const formatoHora =
    /^([01]\d|2[0-3]):[0-5]\d$/;

  const horaInicio =
    typeof params.hora_inicio === "string" &&
    formatoHora.test(params.hora_inicio)
      ? params.hora_inicio
      : "";

  const horaFim =
    typeof params.hora_fim === "string" &&
    formatoHora.test(params.hora_fim)
      ? params.hora_fim
      : "";

  const tipoSelecionado =
    typeof params.tipo === "string" &&
    tiposValidos.includes(params.tipo)
      ? params.tipo
      : "a_definir";

  const chave =
    typeof params.chave === "string" &&
    chaveValida(params.chave)
      ? params.chave
      : randomUUID();

  const dataMinima =
    hojeArena() > "2027-01-01"
      ? hojeArena()
      : "2027-01-01";


  // ETAPA DE CONFIRMAÇÃO DO SINAL

  if (
    params.etapa === "sinal" &&
    modalidade === "avulso" &&
    clienteSelecionado &&
    dataSelecionada >= dataMinima &&
    dataSelecionada <= "2100-12-31" &&
    diaDaData(dataSelecionada) !== "domingo" &&
    horarioValido(horaInicio, horaFim) &&
    new Date(
      `${dataSelecionada}T${horaInicio}:00-05:00`
    ).getTime() > Date.now()
  ) {

    const valores = calcularValores(
      Number(clienteSelecionado.id),
      horaInicio,
      horaFim
    );

    const voltarParams = new URLSearchParams({
      cliente_id: String(clienteSelecionado.id),
      modalidade: "avulso",
      data: dataSelecionada,
      hora_inicio: horaInicio,
      hora_fim: horaFim,
      tipo: "diaria",
      chave,
    });

    return (
      <div className="space-y-6">

        <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-6 sm:p-8">

          <p className="mb-2 text-sm font-semibold text-[#f47b20]">
            Reserva avulsa
          </p>

          <h3 className="text-2xl font-black">
            {clienteSelecionado.nome}
          </h3>

          <p className="mt-3 text-white/60">
            {formatarData(dataSelecionada)} · {horaInicio} às {horaFim}
          </p>

          <p className="mt-2 text-sm text-white/50">
            Campo society · {moeda(valores.tarifa)} por hora
          </p>

          <div className="mt-6 grid gap-3 sm:grid-cols-3">

            <div className="rounded-xl border border-white/10 bg-black/20 p-4">

              <p className="text-sm text-white/50">
                Valor total
              </p>

              <p className="mt-2 text-xl font-black">
                {moeda(valores.total)}
              </p>

            </div>

            <div className="rounded-xl border border-green-500/30 bg-green-500/10 p-4">

              <p className="text-sm text-green-400">
                Sinal obrigatório
              </p>

              <p className="mt-2 text-xl font-black text-green-400">
                {moeda(valores.sinal)}
              </p>

            </div>

            <div className="rounded-xl border border-[#f47b20]/30 bg-orange-500/10 p-4">

              <p className="text-sm text-[#f47b20]">
                Saldo no dia
              </p>

              <p className="mt-2 text-xl font-black text-[#f47b20]">
                {moeda(valores.saldo)}
              </p>

            </div>

          </div>
        </div>

        <form
          action={salvarReserva}
          className="space-y-5 rounded-2xl border border-white/10 bg-white/[0.04] p-6 sm:p-8"
        >

          <input type="hidden" name="etapa" value="confirmar" />
          <input type="hidden" name="modalidade" value="avulso" />
          <input type="hidden" name="tipo" value="diaria" />

          <input
            type="hidden"
            name="cliente_id"
            value={clienteSelecionado.id}
          />

          <input
            type="hidden"
            name="data"
            value={dataSelecionada}
          />

          <input
            type="hidden"
            name="hora_inicio"
            value={horaInicio}
          />

          <input
            type="hidden"
            name="hora_fim"
            value={horaFim}
          />

          <input
            type="hidden"
            name="valor_sinal"
            value={valores.sinal}
          />

          <input
            type="hidden"
            name="chave_idempotencia"
            value={chave}
          />


          <h3 className="text-xl font-black">
            Recebimento do sinal
          </h3>


          <div className="rounded-xl border border-yellow-500/20 bg-yellow-500/5 p-4 text-sm text-yellow-400">
            O horário ainda não está garantido.
            A disponibilidade será novamente validada ao confirmar a reserva.
            Caso surja um conflito após o recebimento do sinal, será necessário conferir o pagamento e devolver o valor se não houver agendamento.
          </div>


          <label className="block text-sm font-semibold">

            Forma de pagamento

            <select
              name="forma_pagamento"
              required
              defaultValue=""
              className={`mt-2 ${campoClasse}`}
            >

              <option value="" disabled>
                Selecionar
              </option>

              {formasPagamento.map(([valor, nome]) => (
                <option key={valor} value={valor}>
                  {nome}
                </option>
              ))}

            </select>

          </label>


          <div className="rounded-xl border border-white/10 bg-black/20 p-4 text-sm text-white/60">

            <p className="mb-2 font-semibold text-white">
              Política de cancelamento
            </p>

            <ul className="list-disc space-y-2 pl-5">
              <li>
                Cancelamento com 4 horas ou mais:
                devolução do sinal.
              </li>
              <li>
                Cancelamento com menos de 4 horas
                ou não comparecimento:
                retenção do sinal, sem cobrança do saldo.
              </li>
            </ul>

          </div>


          <label className="flex items-start gap-3 rounded-xl border border-green-500/20 bg-green-500/5 p-4 text-sm text-white/80">

            <input
              type="checkbox"
              name="confirmar_sinal"
              value="sim"
              required
              className="mt-1 h-5 w-5 shrink-0 accent-[#f47b20]"
            />

            Confirmo que recebi o sinal de{" "}
            {moeda(valores.sinal)} deste cliente.

          </label>


          <div className="flex flex-col gap-3 sm:flex-row">

            <button
              type="submit"
              className="rounded-xl bg-[#f47b20] px-6 py-3 font-black text-black hover:opacity-90"
            >
              Confirmar reserva e sinal
            </button>

            <Link
              href={`/reservas/nova?${voltarParams.toString()}`}
              className="rounded-xl border border-white/10 px-6 py-3 text-center font-semibold text-white/70"
            >
              Voltar e editar
            </Link>

          </div>

        </form>
      </div>
    );

  }


  // FORMULÁRIO INICIAL

  return (
    <div>

      {mensagemErro && (

        <div
          role="alert"
          className="mb-6 rounded-xl border border-red-500/30 bg-red-500/10 p-5"
        >

          <h3 className="font-bold text-red-300">
            {params.erro === "conflito"
              ? "Horário indisponível!"
              : "Não foi possível concluir o agendamento"}
          </h3>

          <p className="mt-2 text-sm text-red-200">
            {mensagemErro}
          </p>

          <p className="mt-3 text-xs text-red-200/60">
            Os dados preenchidos foram preservados.
            Confira antes de continuar.
          </p>

        </div>

      )}


      {semClientes && (

        <div className="mb-6 rounded-xl border border-[#f47b20]/30 bg-[#f47b20]/10 p-4">

          <p className="font-semibold text-[#f47b20]">
            Nenhum cliente ativo disponível.
          </p>

          <Link
            href="/clientes"
            className="mt-2 inline-block text-sm text-white/70 underline"
          >
            Gerenciar clientes
          </Link>

        </div>

      )}


      <form
        action={salvarReserva}
        key={JSON.stringify(params)}
        className="space-y-6 rounded-2xl border border-white/10 bg-white/[0.04] p-6 sm:p-8"
      >

        <input
          type="hidden"
          name="chave_idempotencia"
          value={chave}
        />


        <div>

          <label
            htmlFor="cliente"
            className="mb-2 block text-sm font-semibold"
          >
            Cliente
          </label>

          <select
            id="cliente"
            name="cliente_id"
            required
            defaultValue={
              clienteSelecionado
                ? String(clienteSelecionado.id)
                : ""
            }
            disabled={semClientes}
            className={campoClasse}
          >

            <option value="">
              Selecione o cliente
            </option>

            {clientes?.map((cliente) => (
              <option
                key={cliente.id}
                value={cliente.id}
              >
                {cliente.nome}
              </option>
            ))}

          </select>

          <p className="mt-2 text-xs text-white/40">
            Somente clientes ativos estão disponíveis.
          </p>

        </div>


        <fieldset className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-4 rounded-xl border border-white/10 bg-black/20 p-5">

          <legend className="px-2 text-sm font-semibold">
            Recorrência do horário
          </legend>


          <input
            id="modalidade-fixo"
            type="radio"
            name="modalidade"
            value="fixo"
            defaultChecked={modalidade === "fixo"}
            className="peer/fixo h-5 w-5 accent-[#f47b20]"
          />

          <label htmlFor="modalidade-fixo">

            <span className="block font-semibold">
              Horário fixo semanal
            </span>

            <span className="text-xs text-white/40">
              Repete-se todas as semanas.
            </span>

          </label>


          <input
            id="modalidade-avulso"
            type="radio"
            name="modalidade"
            value="avulso"
            defaultChecked={modalidade === "avulso"}
            className="peer/avulso h-5 w-5 accent-[#f47b20]"
          />

          <label htmlFor="modalidade-avulso">

            <span className="block font-semibold">
              Horário avulso
            </span>

            <span className="text-xs text-white/40">
              Uma única data, com sinal obrigatório de 50%.
            </span>

          </label>


          <div className="col-span-2 mt-3 hidden border-t border-white/10 pt-5 peer-checked/fixo:block">

            <label
              htmlFor="dia-semana"
              className="mb-2 block text-sm font-semibold"
            >
              Dia da semana
            </label>

            <select
              id="dia-semana"
              name="dia_semana"
              defaultValue={diaSelecionado}
              className={campoClasse}
            >

              <option value="">
                Selecione o dia
              </option>

              {nomesDias.map(([valor, nome]) => (
                <option key={valor} value={valor}>
                  {nome}
                </option>
              ))}

            </select>


            <label
              htmlFor="tipo-reserva"
              className="mb-2 mt-5 block text-sm font-semibold"
            >
              Tipo da reserva fixa
            </label>

            <select
              id="tipo-reserva"
              name="tipo"
              defaultValue={tipoSelecionado}
              className={campoClasse}
            >

              <option value="a_definir">
                A definir
              </option>

              <option value="diaria">
                Diária
              </option>

              <option value="mensalista">
                Mensalista
              </option>

              <option value="escolinha">
                Escolinha
              </option>

              <option value="evento">
                Evento
              </option>

            </select>

          </div>


          <div className="col-span-2 mt-3 hidden border-t border-white/10 pt-5 peer-checked/avulso:block">

            <label
              htmlFor="data-reserva"
              className="mb-2 block text-sm font-semibold"
            >
              Data da reserva
            </label>

            <input
              id="data-reserva"
              type="date"
              name="data"
              defaultValue={dataSelecionada}
              min={dataMinima}
              max="2100-12-31"
              className={`${campoClasse} [color-scheme:dark]`}
            />

            <div className="mt-4 rounded-lg border border-[#f47b20]/20 bg-orange-500/5 p-3 text-sm text-[#f47b20]">
              Diária avulsa.
              O valor total e o sinal serão calculados na próxima etapa.
            </div>

          </div>

        </fieldset>


        <div className="grid gap-5 sm:grid-cols-2">

          <div>

            <label
              htmlFor="hora-inicio"
              className="mb-2 block text-sm font-semibold"
            >
              Horário inicial
            </label>

            <input
              id="hora-inicio"
              type="time"
              name="hora_inicio"
              defaultValue={horaInicio}
              required
              className={`${campoClasse} [color-scheme:dark]`}
            />

          </div>


          <div>

            <label
              htmlFor="hora-fim"
              className="mb-2 block text-sm font-semibold"
            >
              Horário final
            </label>

            <input
              id="hora-fim"
              type="time"
              name="hora_fim"
              defaultValue={horaFim}
              required
              className={`${campoClasse} [color-scheme:dark]`}
            />

            <p className="mt-2 text-xs text-white/40">
              Para meia-noite, informe 00:00.
            </p>

          </div>

        </div>


        <div className="flex flex-col gap-3 pt-3 sm:flex-row">

          <button
            type="submit"
            disabled={semClientes}
            className="rounded-xl bg-[#f47b20] px-6 py-3 font-bold text-black hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Continuar
          </button>

          <Link
            href="/agenda"
            className="rounded-xl border border-white/10 px-6 py-3 text-center font-semibold text-white/70"
          >
            Cancelar
          </Link>

          {mensagemErro && (
            <Link
              href="/reservas/nova"
              className="rounded-xl border border-white/10 px-6 py-3 text-center text-sm font-semibold text-white/50"
            >
              Limpar formulário
            </Link>
          )}

        </div>


        <div className="border-t border-white/10 pt-4">

          <p className="text-sm text-white/50">
            Para locações particulares ou eventos esportivos,
            utilize o módulo de eventos.
          </p>

          <Link
            href="/eventos"
            className="mt-2 inline-block text-sm font-semibold text-blue-400"
          >
            Acessar eventos →
          </Link>

        </div>

      </form>
    </div>
  );

}


export default function NovaReservaPage({
  searchParams,
}: {
  searchParams: Promise<Parametros>;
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
              Nova reserva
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


      <section className="mx-auto max-w-4xl px-6 py-12">

        <div className="mb-8">

          <h2 className="text-3xl font-black sm:text-4xl">
            Cadastrar reserva
          </h2>

          <p className="mt-2 text-white/50">
            Cadastre horários fixos ou reservas avulsas do campo society.
          </p>

        </div>

        <Suspense
          fallback={
            <div className="py-20 text-center text-white/40">
              Carregando formulário...
            </div>
          }
        >

          <FormularioNovaReserva
            searchParams={searchParams}
          />

        </Suspense>

      </section>
    </main>
  );

}
