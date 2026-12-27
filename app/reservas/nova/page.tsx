import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { Suspense } from "react";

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

const tiposValidos = [
  "a_definir",
  "diaria",
  "mensalista",
  "escolinha",
  "evento",
];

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

function voltarComErro(
  erro: string,
  formData: FormData
): never {
  const params = new URLSearchParams();

  params.set("erro", erro);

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

  redirect(`/reservas/nova?${params.toString()}`);
}

async function salvarReserva(formData: FormData) {
  "use server";

  const supabase = await createClient();
  const { data: authData, error: authError } =
    await supabase.auth.getClaims();

  if (authError || !authData?.claims) {
    redirect("/auth/login");
  }

  const cliente_id = Number(formData.get("cliente_id"));
  const modalidade = String(formData.get("modalidade"));
  const hora_inicio = String(formData.get("hora_inicio"));
  const hora_fim = String(formData.get("hora_fim"));
  const tipo = String(formData.get("tipo"));

  if (!Number.isSafeInteger(cliente_id) || cliente_id <= 0) {
    voltarComErro("cliente_invalido", formData);
  }

  if (modalidade !== "fixo" && modalidade !== "avulso") {
    voltarComErro("modalidade", formData);
  }

  const recorrente = modalidade === "fixo";

  let dia_semana = String(formData.get("dia_semana"));
  let data: string | null = null;

  if (!recorrente) {
    const dataInformada = String(formData.get("data"));
    const diaCalculado = diaDaData(dataInformada);

    if (!diaCalculado) {
      voltarComErro("data", formData);
    }

    if (diaCalculado === "domingo") {
      voltarComErro("domingo", formData);
    }

    data = dataInformada;
    dia_semana = diaCalculado;
  }

  if (!diasSemana.slice(1).includes(dia_semana)) {
    voltarComErro("dia", formData);
  }

  const formatoHora = /^([01]\d|2[0-3]):[0-5]\d$/;

  if (
    !formatoHora.test(hora_inicio) ||
    !formatoHora.test(hora_fim)
  ) {
    voltarComErro("horario", formData);
  }

  const inicio = minutos(hora_inicio);

  const fim =
    hora_fim === "00:00"
      ? 1440
      : minutos(hora_fim);

  if (inicio >= fim || hora_inicio === hora_fim) {
    voltarComErro("horario", formData);
  }

  if (!tiposValidos.includes(tipo)) {
    voltarComErro("tipo", formData);
  }

  const { data: cliente, error: erroCliente } =
    await supabase
      .from("clientes")
      .select("id, ativo")
      .eq("id", cliente_id)
      .maybeSingle();

  if (erroCliente) {
    voltarComErro("verificacao", formData);
  }

  if (!cliente || cliente.ativo !== true) {
    voltarComErro("cliente_inativo", formData);
  }

  const { error } = await supabase
    .from("reservas")
    .insert({
      cliente_id,
      data,
      dia_semana,
      hora_inicio,
      hora_fim,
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

  if (data) {
    redirect(`/agenda?semana=${data}`);
  }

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

  const { data: clientes, error } = await supabase
    .from("clientes")
    .select("id, nome")
    .eq("ativo", true)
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

  const mensagensErro: Record<string, string> = {
    cliente_invalido:
      "Selecione um cliente válido.",
    cliente_inativo:
      "O cliente está inativo ou indisponível.",
    verificacao:
      "Não foi possível verificar o cliente.",
    modalidade:
      "Selecione a recorrência da reserva.",
    data:
      "Informe uma data válida para a reserva avulsa.",
    domingo:
      "O Arena não possui agendamentos aos domingos.",
    dia:
      "Selecione um dia da semana.",
    horario:
      "Informe horários válidos. O horário final deve ser posterior ao inicial.",
    tipo:
      "Selecione um tipo válido.",
    conflito:
      "Já existe uma reserva neste intervalo. Escolha outro horário.",
    dados_invalidos:
      "Os dados da reserva são inválidos. Confira a data e os horários.",
    reserva:
      "Não foi possível salvar a reserva. Confira os dados e tente novamente.",
  };

  const mensagemErro =
    typeof params.erro === "string"
      ? mensagensErro[params.erro]
      : undefined;

  const semClientes = !clientes || clientes.length === 0;

  const modalidade =
    params.modalidade === "avulso"
      ? "avulso"
      : "fixo";

  const clienteSelecionado =
    clientes?.some(
      (cliente) =>
        String(cliente.id) === params.cliente_id
    )
      ? String(params.cliente_id)
      : "";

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

  const formatoHora = /^([01]\d|2[0-3]):[0-5]\d$/;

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
            Os dados válidos preenchidos foram preservados.
            Corrija o campo necessário e tente novamente.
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
            defaultValue={clienteSelecionado}
            disabled={semClientes}
            className="w-full rounded-xl border border-white/10 bg-[#151515] px-4 py-3 text-white outline-none focus:border-[#f47b20] disabled:opacity-50"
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
            Somente clientes ativos estão disponíveis para novas reservas.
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

          <label
            htmlFor="modalidade-fixo"
            className="cursor-pointer"
          >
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

          <label
            htmlFor="modalidade-avulso"
            className="cursor-pointer"
          >
            <span className="block font-semibold">
              Horário avulso
            </span>

            <span className="text-xs text-white/40">
              Reserva para uma única data.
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
              className="w-full rounded-xl border border-white/10 bg-[#151515] px-4 py-3 text-white outline-none focus:border-[#f47b20]"
            >
              <option value="">Selecione o dia</option>
              <option value="segunda">Segunda-feira</option>
              <option value="terca">Terça-feira</option>
              <option value="quarta">Quarta-feira</option>
              <option value="quinta">Quinta-feira</option>
              <option value="sexta">Sexta-feira</option>
              <option value="sabado">Sábado</option>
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
              className="w-full rounded-xl border border-white/10 bg-[#151515] px-4 py-3 text-white outline-none focus:border-[#f47b20]"
            />

            <p className="mt-2 text-xs text-white/40">
              O dia da semana será identificado automaticamente.
            </p>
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
              className={`w-full rounded-xl border bg-[#151515] px-4 py-3 text-white outline-none focus:border-[#f47b20] ${
                params.erro === "conflito" ||
                params.erro === "horario"
                  ? "border-red-500/50"
                  : "border-white/10"
              }`}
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
              className={`w-full rounded-xl border bg-[#151515] px-4 py-3 text-white outline-none focus:border-[#f47b20] ${
                params.erro === "conflito" ||
                params.erro === "horario"
                  ? "border-red-500/50"
                  : "border-white/10"
              }`}
            />

            <p className="mt-2 text-xs text-white/40">
              Para meia-noite, informe 00:00.
            </p>
          </div>
        </div>

        <div>
          <label
            htmlFor="tipo-reserva"
            className="mb-2 block text-sm font-semibold"
          >
            Tipo
          </label>

          <select
            id="tipo-reserva"
            name="tipo"
            defaultValue={tipoSelecionado}
            required
            className="w-full rounded-xl border border-white/10 bg-[#151515] px-4 py-3 text-white outline-none focus:border-[#f47b20]"
          >
            <option value="a_definir">A definir</option>
            <option value="diaria">Diária</option>
            <option value="mensalista">Mensalista</option>
            <option value="escolinha">Escolinha</option>
            <option value="evento">Evento</option>
          </select>

          <p className="mt-2 text-xs text-white/40">
            O tipo da reserva é independente da recorrência
            do horário. Uma diária pode ser fixa semanal
            ou avulsa.
          </p>
        </div>

        <div className="flex flex-col gap-3 pt-3 sm:flex-row">
          <button
            type="submit"
            disabled={semClientes}
            className="rounded-xl bg-[#f47b20] px-6 py-3 font-bold text-black transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Salvar reserva
          </button>

          <Link
            href="/agenda"
            className="rounded-xl border border-white/10 px-6 py-3 text-center font-semibold text-white/70 transition hover:border-white/30"
          >
            Cancelar
          </Link>

          {mensagemErro && (
            <Link
              href="/reservas/nova"
              className="rounded-xl border border-white/10 px-6 py-3 text-center text-sm font-semibold text-white/50 transition hover:text-white"
            >
              Limpar formulário
            </Link>
          )}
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
            className="rounded-lg border border-white/10 px-4 py-2 text-sm transition hover:border-[#f47b20]/60"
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
            Preencha os dados abaixo para incluir um novo horário na agenda.
          </p>
        </div>

        <Suspense
          fallback={
            <div className="py-20 text-center text-white/40">
              Carregando formulário...
            </div>
          }
        >
          <FormularioNovaReserva searchParams={searchParams} />
        </Suspense>
      </section>
    </main>
  );
}
