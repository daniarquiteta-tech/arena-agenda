import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { Suspense } from "react";

import { createClient } from "@/lib/supabase/server";

const caminho = "/eventos/esportivos";

const campo =
  "w-full rounded-xl border border-white/10 bg-[#151515] px-4 py-3 text-white outline-none focus:border-[#f47b20]";

type Parametros = {
  erro?: string;
  sucesso?: string;
  nome?: string;
  cliente_id?: string;
  data?: string;
  hora_inicio?: string;
  hora_fim?: string;
  valor_hora?: string;
  desconto?: string;
  contrato_status?: string;
  previsao_pagamento?: string;
};

function dataValida(valor: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) {
    return false;
  }

  const data = new Date(`${valor}T00:00:00Z`);

  return (
    !Number.isNaN(data.getTime()) &&
    data.toISOString().slice(0, 10) === valor
  );
}

function minutos(hora: string) {
  const partes = hora.split(":");

  return Number(partes[0]) * 60 + Number(partes[1]);
}

function moeda(valor: number) {
  return Number(valor).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

function voltarComErro(
  erro: string,
  formData: FormData
): never {
  const query = new URLSearchParams();

  query.set("erro", erro);

  const campos = [
    "nome",
    "cliente_id",
    "data",
    "hora_inicio",
    "hora_fim",
    "valor_hora",
    "desconto",
    "contrato_status",
    "previsao_pagamento",
  ];

  for (const nome of campos) {
    const valor = formData.get(nome);

    if (typeof valor === "string") {
      query.set(nome, valor.slice(0, 150));
    }
  }

  redirect(`${caminho}?${query.toString()}`);
}

async function salvarEvento(formData: FormData) {
  "use server";

  const supabase = await createClient();

  const { data: authData, error: authError } =
    await supabase.auth.getClaims();

  if (authError || !authData?.claims) {
    redirect("/auth/login");
  }

  const clienteId = Number(
    formData.get("cliente_id")
  );

  const nome = String(
    formData.get("nome") ?? ""
  ).trim();

  const data = String(
    formData.get("data") ?? ""
  );

  const horaInicio = String(
    formData.get("hora_inicio") ?? ""
  );

  const horaFim = String(
    formData.get("hora_fim") ?? ""
  );

  const tarifaInformada = String(
    formData.get("valor_hora") ?? ""
  );

  const valorHora = Number(tarifaInformada);

  const desconto = Number(
    formData.get("desconto") ?? 0
  );

  const contratoStatus = String(
    formData.get("contrato_status") ?? ""
  );

  const previsaoPagamento = String(
    formData.get("previsao_pagamento") ?? ""
  );

  const observacoes = String(
    formData.get("observacoes") ?? ""
  ).trim();

  if (!nome || nome.length > 150) {
    voltarComErro("nome", formData);
  }

  if (
    !Number.isSafeInteger(clienteId) ||
    clienteId <= 0
  ) {
    voltarComErro("cliente", formData);
  }

  if (!dataValida(data)) {
    voltarComErro("data", formData);
  }

  const dataEvento = new Date(
    `${data}T00:00:00Z`
  );

  if (dataEvento.getUTCDay() === 0) {
    voltarComErro("domingo", formData);
  }

  const formatoHora =
    /^([01]\d|2[0-3]):[0-5]\d$/;

  if (
    !formatoHora.test(horaInicio) ||
    !formatoHora.test(horaFim)
  ) {
    voltarComErro("horario", formData);
  }

  const inicio = minutos(horaInicio);

  const fim =
    horaFim === "00:00"
      ? 1440
      : minutos(horaFim);

  if (
    inicio >= fim ||
    horaInicio === horaFim
  ) {
    voltarComErro("horario", formData);
  }

  if (
    tarifaInformada === "" ||
    !Number.isFinite(valorHora) ||
    valorHora < 0 ||
    valorHora > 999999 ||
    !Number.isFinite(desconto) ||
    desconto < 0
  ) {
    voltarComErro("valores", formData);
  }

  const duracao = (fim - inicio) / 60;

  const subtotal =
    Math.round(duracao * valorHora * 100) / 100;

  if (desconto > subtotal) {
    voltarComErro("desconto", formData);
  }

  if (
    !["pendente", "assinado", "dispensado"]
      .includes(contratoStatus)
  ) {
    voltarComErro("contrato", formData);
  }

  if (
    previsaoPagamento &&
    !dataValida(previsaoPagamento)
  ) {
    voltarComErro("pagamento", formData);
  }

  if (observacoes.length > 3000) {
    voltarComErro("observacoes", formData);
  }

  const { data: cliente, error: erroCliente } =
    await supabase
      .from("clientes")
      .select("id, ativo")
      .eq("id", clienteId)
      .maybeSingle();

  if (erroCliente) {
    voltarComErro("verificacao", formData);
  }

  if (!cliente || cliente.ativo !== true) {
    voltarComErro("inativo", formData);
  }

  const { error } = await supabase.rpc(
    "criar_evento",
    {
      p_cliente_id: clienteId,
      p_nome: nome,
      p_categoria: "esportivo",
      p_data: data,
      p_hora_inicio: horaInicio,
      p_hora_fim: horaFim,
      p_ocupa_campo: true,
      p_ocupa_area_coberta: false,
      p_valor_hora: valorHora,
      p_valor_area_coberta: 0,
      p_taxa_limpeza: 0,
      p_taxa_telao: 0,
      p_desconto: desconto,
      p_contrato_status: contratoStatus,
      p_previsao_pagamento:
        previsaoPagamento || null,
      p_observacoes: observacoes || null,
    }
  );

  if (error?.code === "23P01") {
    voltarComErro("conflito", formData);
  }

  if (error?.code === "23514") {
    voltarComErro("dados_invalidos", formData);
  }

  if (error) {
    console.error("Erro ao cadastrar evento:", error);
    voltarComErro("cadastro", formData);
  }

  revalidatePath("/agenda");
  revalidatePath("/eventos");
  revalidatePath(caminho);

  redirect(`${caminho}?sucesso=cadastrado`);
}

async function ConteudoEventos({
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

  const {
    data: clientes,
    error: clientesError,
  } = await supabase
    .from("clientes")
    .select("id, nome")
    .eq("ativo", true)
    .order("nome", { ascending: true });

  const {
    data: eventos,
    error: eventosError,
  } = await supabase
    .from("eventos")
    .select(`
      id,
      nome,
      valor_total,
      contrato_status,
      previsao_pagamento,
      reservas (
        id,
        data,
        hora_inicio,
        hora_fim,
        status,
        clientes (
          nome
        )
      )
    `)
    .eq("categoria", "esportivo")
    .order("id", { ascending: false });

  const mensagens: Record<string, string> = {
    nome:
      "Informe um nome válido para o evento.",
    cliente:
      "Selecione o organizador responsável.",
    data:
      "Informe uma data válida.",
    domingo:
      "A agenda atual não possui agendamentos aos domingos.",
    horario:
      "Informe horários válidos para o evento.",
    valores:
      "Confira os valores informados.",
    desconto:
      "O desconto não pode ultrapassar o valor contratado.",
    contrato:
      "Selecione uma situação válida para o contrato.",
    pagamento:
      "Informe uma previsão de pagamento válida.",
    observacoes:
      "As observações ultrapassaram o limite permitido.",
    verificacao:
      "Não foi possível verificar o cliente.",
    inativo:
      "O cliente está inativo ou indisponível.",
    conflito:
      "O campo já possui uma reserva neste intervalo. Escolha outro horário.",
    dados_invalidos:
      "Confira os dados do evento e o cadastro do cliente.",
    cadastro:
      "Não foi possível cadastrar o evento. Tente novamente.",
  };

  const mensagemErro =
    typeof params.erro === "string"
      ? mensagens[params.erro]
      : undefined;

  if (clientesError || eventosError) {
    return (
      <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-5">
        <p className="font-semibold text-red-300">
          Não foi possível carregar o módulo de eventos.
        </p>
      </div>
    );
  }

  const semClientes =
    !clientes || clientes.length === 0;

  const clienteSelecionado =
    clientes?.some(
      (cliente) =>
        String(cliente.id) === params.cliente_id
    )
      ? params.cliente_id
      : "";

  return (
    <div className="space-y-10">
      {params.sucesso === "cadastrado" && (
        <div
          role="status"
          className="rounded-xl border border-green-500/30 bg-green-500/10 p-5"
        >
          <p className="font-bold text-green-400">
            Evento cadastrado com sucesso!
          </p>

          <p className="mt-2 text-sm text-green-300/80">
            O horário foi reservado automaticamente
            na agenda do campo society.
          </p>

          <Link
            href="/agenda"
            className="mt-4 inline-block text-sm font-bold text-[#f47b20]"
          >
            Consultar agenda →
          </Link>
        </div>
      )}

      {mensagemErro && (
        <div
          role="alert"
          className="rounded-xl border border-red-500/30 bg-red-500/10 p-5"
        >
          <h3 className="font-bold text-red-300">
            {params.erro === "conflito"
              ? "Horário indisponível!"
              : "Não foi possível salvar o evento"}
          </h3>

          <p className="mt-2 text-sm text-red-200">
            {mensagemErro}
          </p>

          <p className="mt-3 text-xs text-red-200/60">
            Confira os dados e tente novamente.
            As observações precisam ser preenchidas
            novamente.
          </p>
        </div>
      )}

      <form
        action={salvarEvento}
        key={JSON.stringify(params)}
        className="space-y-6 rounded-2xl border border-white/10 bg-white/[0.04] p-6 sm:p-8"
      >
        <div>
          <h3 className="text-2xl font-black">
            Novo evento esportivo
          </h3>

          <p className="mt-2 text-sm text-white/50">
            Cadastre X1, campeonatos e competições.
          </p>
        </div>

        <div>
          <label
            htmlFor="nome"
            className="mb-2 block text-sm font-semibold"
          >
            Nome do evento
          </label>

          <input
            id="nome"
            name="nome"
            required
            maxLength={150}
            defaultValue={params.nome ?? ""}
            placeholder="Ex.: Campeonato Arena"
            className={campo}
          />
        </div>

        <div>
          <label
            htmlFor="cliente"
            className="mb-2 block text-sm font-semibold"
          >
            Organizador responsável
          </label>

          <select
            id="cliente"
            name="cliente_id"
            required
            disabled={semClientes}
            defaultValue={clienteSelecionado}
            className={campo}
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

          <Link
            href="/clientes/novo"
            className="mt-3 inline-block text-xs font-semibold text-[#f47b20]"
          >
            + Cadastrar organizador
          </Link>
        </div>

        <div>
          <label
            htmlFor="data"
            className="mb-2 block text-sm font-semibold"
          >
            Data do evento
          </label>

          <input
            id="data"
            type="date"
            name="data"
            required
            defaultValue={params.data ?? ""}
            className={campo}
          />
        </div>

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
              required
              defaultValue={params.hora_inicio ?? ""}
              className={campo}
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
              required
              defaultValue={params.hora_fim ?? ""}
              className={campo}
            />

            <p className="mt-2 text-xs text-white/40">
              Para meia-noite, informe 00:00.
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-[#f47b20]/25 bg-[#f47b20]/[0.05] p-5">
          <p className="text-sm font-bold text-[#f47b20]">
            Espaço contratado
          </p>

          <p className="mt-2 font-semibold">
            Campo society
          </p>

          <p className="mt-2 text-xs leading-relaxed text-white/50">
            A área coberta permanecerá disponível
            para outras locações. O bar continuará
            funcionando normalmente.
          </p>
        </div>

        <div className="border-t border-white/10 pt-6">
          <h3 className="text-xl font-bold">
            Condições comerciais
          </h3>

          <p className="mt-2 text-sm text-white/40">
            O valor será calculado pela duração
            contratada.
          </p>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label
              htmlFor="valor-hora"
              className="mb-2 block text-sm font-semibold"
            >
              Valor por hora (R$)
            </label>

            <input
              id="valor-hora"
              type="number"
              name="valor_hora"
              min="0"
              max="999999"
              step="0.01"
              required
              defaultValue={params.valor_hora ?? "120"}
              className={campo}
            />
          </div>

          <div>
            <label
              htmlFor="desconto"
              className="mb-2 block text-sm font-semibold"
            >
              Desconto negociado (R$)
            </label>

            <input
              id="desconto"
              type="number"
              name="desconto"
              min="0"
              step="0.01"
              required
              defaultValue={params.desconto ?? "0"}
              className={campo}
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="contrato"
            className="mb-2 block text-sm font-semibold"
          >
            Situação do contrato
          </label>

          <select
            id="contrato"
            name="contrato_status"
            required
            defaultValue={
              params.contrato_status ?? "pendente"
            }
            className={campo}
          >
            <option value="pendente">
              Aguardando assinatura
            </option>

            <option value="assinado">
              Contrato assinado
            </option>

            <option value="dispensado">
              Contrato dispensado
            </option>
          </select>

          <p className="mt-2 text-xs text-white/40">
            Não há exigência de pagamento antecipado.
          </p>
        </div>

        <div>
          <label
            htmlFor="previsao"
            className="mb-2 block text-sm font-semibold"
          >
            Previsão de pagamento
          </label>

          <input
            id="previsao"
            type="date"
            name="previsao_pagamento"
            defaultValue={
              params.previsao_pagamento ?? ""
            }
            className={campo}
          />
        </div>

        <div>
          <label
            htmlFor="observacoes"
            className="mb-2 block text-sm font-semibold"
          >
            Observações
          </label>

          <textarea
            id="observacoes"
            name="observacoes"
            rows={4}
            maxLength={3000}
            placeholder="Condições negociadas com o organizador..."
            className={campo}
          />
        </div>

        <div className="flex flex-wrap gap-3 border-t border-white/10 pt-6">
          <button
            type="submit"
            disabled={semClientes}
            className="rounded-xl bg-[#f47b20] px-6 py-3 font-bold text-black transition hover:opacity-90 disabled:opacity-40"
          >
            Salvar evento
          </button>

          <Link
            href="/eventos"
            className="rounded-xl border border-white/10 px-6 py-3 font-semibold text-white/60"
          >
            Cancelar
          </Link>
        </div>
      </form>

      <section>
        <div className="mb-6">
          <h3 className="text-2xl font-black">
            Eventos esportivos cadastrados
          </h3>

          <p className="mt-2 text-sm text-white/50">
            {eventos?.length ?? 0} eventos registrados
          </p>
        </div>

        {!eventos?.length ? (
          <div className="rounded-2xl border border-dashed border-white/10 p-10 text-center text-sm text-white/40">
            Nenhum evento esportivo cadastrado.
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {eventos.map((evento) => {
              const reserva = Array.isArray(
                evento.reservas
              )
                ? evento.reservas[0]
                : evento.reservas;

              const cliente = Array.isArray(
                reserva?.clientes
              )
                ? reserva.clientes[0]
                : reserva?.clientes;

              const cancelado =
                reserva?.status === "cancelado";

              return (
                <div
                  key={evento.id}
                  className="rounded-2xl border border-white/10 bg-white/[0.04] p-6"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h4 className="text-xl font-bold">
                      {evento.nome}
                    </h4>

                    <span
                      className={`rounded-full px-3 py-1 text-xs font-semibold ${
                        cancelado
                          ? "bg-red-500/10 text-red-400"
                          : "bg-[#f47b20]/10 text-[#f47b20]"
                      }`}
                    >
                      {cancelado
                        ? "CANCELADO"
                        : "ESPORTIVO"}
                    </span>
                  </div>

                  <p className="mt-3 text-sm text-white/50">
                    {cliente?.nome ??
                      "Organizador não informado"}
                  </p>

                  <p className="mt-3 text-sm font-bold text-[#f47b20]">
                    {reserva?.data
                      ?.split("-")
                      .reverse()
                      .join("/")}
                    {" · "}
                    {reserva?.hora_inicio?.slice(0, 5)}
                    {" – "}
                    {reserva?.hora_fim?.slice(0, 5)}
                  </p>

                  <p className="mt-4 text-xs text-white/40">
                    Situação do contrato
                  </p>

                  <p className="mt-1 text-sm font-semibold">
                    {evento.contrato_status === "assinado"
                      ? "Contrato assinado"
                      : evento.contrato_status === "dispensado"
                        ? "Contrato dispensado"
                        : "Aguardando assinatura"}
                  </p>

                  <div className="mt-5 border-t border-white/10 pt-4">
                    <p className="text-xs text-white/40">
                      Valor contratado
                    </p>

                    <p className="mt-1 text-2xl font-black text-[#f47b20]">
                      {moeda(evento.valor_total)}
                    </p>
                  </div>

                  {reserva?.data && (
                    <Link
                      href={`/agenda?semana=${reserva.data}&espaco=campo`}
                      className="mt-5 inline-block text-sm font-semibold text-white/60 hover:text-[#f47b20]"
                    >
                      Consultar na agenda →
                    </Link>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

export default function EventosEsportivosPage({
  searchParams,
}: {
  searchParams: Promise<Parametros>;
}) {
  return (
    <main className="min-h-screen bg-[#0b0b0b] text-white">
      <header className="border-b border-white/10">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-6 py-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-[#f47b20]">
              Arena Sport & Bar
            </p>

            <h1 className="mt-1 text-xl font-black">
              Eventos esportivos
            </h1>
          </div>

          <Link
            href="/eventos"
            className="rounded-lg border border-white/10 px-4 py-2 text-sm"
          >
            ← Eventos
          </Link>
        </div>
      </header>

      <section className="mx-auto max-w-5xl px-6 py-12">
        <div className="mb-10">
          <h2 className="text-4xl font-black sm:text-5xl">
            Eventos esportivos
          </h2>

          <p className="mt-3 text-lg text-white/50">
            Gerencie competições, locações do campo
            e condições comerciais.
          </p>
        </div>

        <Suspense
          fallback={
            <div className="py-20 text-center text-white/40">
              Carregando eventos...
            </div>
          }
        >
          <ConteudoEventos
            searchParams={searchParams}
          />
        </Suspense>
      </section>
    </main>
  );
}
