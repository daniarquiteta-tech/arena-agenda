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
  modo?: string;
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

type Organizador = {
  nome: string;
};

type Reserva = {
  id: number;
  data: string | null;
  hora_inicio: string;
  hora_fim: string;
  status: string;
  clientes: Organizador | Organizador[] | null;
};

type Evento = {
  id: number;
  nome: string;
  valor_total: number;
  contrato_status: string;
  previsao_pagamento: string | null;
  reservas: Reserva | Reserva[] | null;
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

function texto(formData: FormData, nome: string) {
  const valor = formData.get(nome);

  return typeof valor === "string"
    ? valor.trim()
    : "";
}

function voltarComErro(
  erro: string,
  formData: FormData
): never {
  const query = new URLSearchParams();

  query.set("erro", erro);

  const campos = [
    "modo",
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

  const modo = texto(formData, "modo");
  const nome = texto(formData, "nome");
  const data = texto(formData, "data");

  const horaInicio = texto(
    formData,
    "hora_inicio"
  );

  const horaFim = texto(
    formData,
    "hora_fim"
  );

  const tarifaInformada = texto(
    formData,
    "valor_hora"
  );

  const valorHora = Number(tarifaInformada);

  const descontoInformado = texto(
    formData,
    "desconto"
  );

  const desconto = Number(descontoInformado);

  const contratoStatus = texto(
    formData,
    "contrato_status"
  );

  const previsaoPagamento = texto(
    formData,
    "previsao_pagamento"
  );

  const observacoes = texto(
    formData,
    "observacoes"
  );

  let clienteId: number | null = null;
  let novoNome: string | null = null;
  let novoTelefone: string | null = null;
  let novaOrganizacao: string | null = null;

  if (
    modo !== "existente" &&
    modo !== "novo"
  ) {
    voltarComErro("modo", formData);
  }

  if (modo === "existente") {
    clienteId = Number(
      texto(formData, "cliente_id")
    );

    if (
      !Number.isSafeInteger(clienteId) ||
      clienteId <= 0
    ) {
      voltarComErro("cliente", formData);
    }
  } else {
    novoNome = texto(
      formData,
      "novo_nome"
    );

    novoTelefone = texto(
      formData,
      "novo_telefone"
    ).replace(/\D/g, "");

    novaOrganizacao =
      texto(
        formData,
        "nova_organizacao"
      ) || null;

    if (
      novoNome.length < 2 ||
      novoNome.length > 150
    ) {
      voltarComErro(
        "organizador",
        formData
      );
    }

    if (
      ![10, 11].includes(
        novoTelefone.length
      )
    ) {
      voltarComErro(
        "telefone",
        formData
      );
    }

    if (
      novaOrganizacao &&
      novaOrganizacao.length > 150
    ) {
      voltarComErro(
        "organizacao",
        formData
      );
    }
  }

  if (!nome || nome.length > 150) {
    voltarComErro("nome", formData);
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

  const formatoValor =
    /^\d+(\.\d{1,2})?$/;

  if (
    !formatoValor.test(tarifaInformada) ||
    !formatoValor.test(descontoInformado) ||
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
    Math.round(
      duracao * valorHora * 100
    ) / 100;

  if (desconto > subtotal) {
    voltarComErro("desconto", formData);
  }

  if (
    ![
      "pendente",
      "assinado",
      "dispensado",
    ].includes(contratoStatus)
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
    voltarComErro(
      "observacoes",
      formData
    );
  }

  if (clienteId !== null) {
    const {
      data: cliente,
      error: erroCliente,
    } = await supabase
      .from("clientes")
      .select("id, ativo")
      .eq("id", clienteId)
      .maybeSingle();

    if (erroCliente) {
      voltarComErro(
        "verificacao",
        formData
      );
    }

    if (!cliente || cliente.ativo !== true) {
      voltarComErro("inativo", formData);
    }
  }

  const { error } = await supabase.rpc(
    "criar_evento_com_organizador",
    {
      p_cliente_id: clienteId,
      p_novo_nome: novoNome,
      p_novo_telefone: novoTelefone,
      p_nova_organizacao: novaOrganizacao,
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
      p_observacoes:
        observacoes || null,
    }
  );

  if (error?.code === "23P01") {
    voltarComErro("conflito", formData);
  }

  if (error?.code === "23505") {
    voltarComErro("duplicado", formData);
  }

  if (error?.code === "23514") {
    voltarComErro(
      "dados_invalidos",
      formData
    );
  }

  if (error) {
    console.error(
      "Erro no cadastro de evento:",
      error.code
    );

    voltarComErro("cadastro", formData);
  }

  revalidatePath("/clientes");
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

  const {
    data: authData,
    error: authError,
  } = await supabase.auth.getClaims();

  if (authError || !authData?.claims) {
    redirect("/auth/login");
  }

  const {
    data: clientes,
    error: clientesError,
  } = await supabase
    .from("clientes")
    .select("id, nome, organizacao")
    .eq("ativo", true)
    .order("nome", {
      ascending: true,
    });

  const {
    data: eventosData,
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
    .order("id", {
      ascending: false,
    });

  const eventos =
    (eventosData ?? []) as unknown as Evento[];

  const mensagens: Record<string, string> = {
    modo:
      "Escolha como deseja informar o organizador.",
    nome:
      "Informe um nome válido para o evento.",
    cliente:
      "Selecione um organizador cadastrado.",
    organizador:
      "Informe o nome completo do organizador.",
    telefone:
      "Informe um telefone válido com DDD.",
    organizacao:
      "Confira o nome da equipe ou organização.",
    duplicado:
      "Já existe um contato com esse nome ou telefone. Consulte os clientes cadastrados.",
    data:
      "Informe uma data válida.",
    domingo:
      "A agenda atual não possui agendamentos aos domingos.",
    horario:
      "Informe horários válidos para o evento.",
    valores:
      "Confira os valores financeiros informados.",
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
      "Confira os dados do evento e do organizador.",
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
          Não foi possível carregar o módulo
          de eventos.
        </p>
      </div>
    );
  }

  const modo =
    params.modo === "existente"
      ? "existente"
      : "novo";

  const clienteSelecionado =
    clientes?.some(
      (cliente) =>
        String(cliente.id) ===
        params.cliente_id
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
            O organizador foi vinculado
            ao evento e o horário foi
            reservado na agenda do campo.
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
              : params.erro === "duplicado"
                ? "Contato já cadastrado!"
                : "Não foi possível salvar o evento"}
          </h3>

          <p className="mt-2 text-sm text-red-200">
            {mensagemErro}
          </p>

          <p className="mt-3 text-xs text-red-200/60">
            Os dados principais do evento foram
            preservados. Por segurança, os dados
            do novo organizador e as observações
            precisam ser preenchidos novamente.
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
            Cadastre X1, campeonatos
            e competições.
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

        <fieldset className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-4 rounded-xl border border-white/10 bg-black/20 p-5">
          <legend className="px-2 text-sm font-semibold">
            Organizador responsável
          </legend>

          <input
            id="modo-novo"
            type="radio"
            name="modo"
            value="novo"
            defaultChecked={modo === "novo"}
            className="peer/novo h-5 w-5 accent-[#f47b20]"
          />

          <label
            htmlFor="modo-novo"
            className="cursor-pointer"
          >
            <span className="block font-semibold">
              Cadastrar novo organizador
            </span>

            <span className="text-xs text-white/40">
              Para pessoas ou equipes que ainda
              não possuem cadastro no Arena.
            </span>
          </label>

          <input
            id="modo-existente"
            type="radio"
            name="modo"
            value="existente"
            defaultChecked={modo === "existente"}
            className="peer/existente h-5 w-5 accent-[#f47b20]"
          />

          <label
            htmlFor="modo-existente"
            className="cursor-pointer"
          >
            <span className="block font-semibold">
              Selecionar contato existente
            </span>

            <span className="text-xs text-white/40">
              Utilize um contato que já está
              cadastrado no sistema.
            </span>
          </label>

          <div className="col-span-2 mt-3 hidden space-y-5 border-t border-white/10 pt-5 peer-checked/novo:block">
            <div>
              <label
                htmlFor="novo-nome"
                className="mb-2 block text-sm font-semibold"
              >
                Nome completo do responsável
              </label>

              <input
                id="novo-nome"
                name="novo_nome"
                type="text"
                maxLength={150}
                placeholder="Nome do organizador"
                className={campo}
              />
            </div>

            <div>
              <label
                htmlFor="novo-telefone"
                className="mb-2 block text-sm font-semibold"
              >
                Telefone / WhatsApp
              </label>

              <input
                id="novo-telefone"
                name="novo_telefone"
                type="tel"
                maxLength={25}
                placeholder="(68) 99999-9999"
                className={campo}
              />

              <p className="mt-2 text-xs text-white/40">
                Informe o telefone com DDD.
              </p>
            </div>

            <div>
              <label
                htmlFor="nova-organizacao"
                className="mb-2 block text-sm font-semibold"
              >
                Equipe ou organização
                (opcional)
              </label>

              <input
                id="nova-organizacao"
                name="nova_organizacao"
                type="text"
                maxLength={150}
                placeholder="Ex.: Organização X1"
                className={campo}
              />
            </div>

            <div className="rounded-xl border border-[#f47b20]/20 bg-[#f47b20]/[0.05] p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#f47b20]">
                Categoria automática
              </p>

              <p className="mt-2 font-bold">
                Organizador esportivo
              </p>

              <p className="mt-2 text-xs leading-relaxed text-white/50">
                O novo contato será cadastrado
                automaticamente junto com o
                evento, sem necessidade de
                sair desta página.
              </p>
            </div>
          </div>

          <div className="col-span-2 mt-3 hidden border-t border-white/10 pt-5 peer-checked/existente:block">
            <label
              htmlFor="cliente"
              className="mb-2 block text-sm font-semibold"
            >
              Organizador cadastrado
            </label>

            <select
              id="cliente"
              name="cliente_id"
              defaultValue={clienteSelecionado}
              className={campo}
            >
              <option value="">
                Selecione o contato
              </option>

              {clientes?.map((cliente) => (
                <option
                  key={cliente.id}
                  value={cliente.id}
                >
                  {cliente.nome}

                  {cliente.organizacao
                    ? ` — ${cliente.organizacao}`
                    : ""}
                </option>
              ))}
            </select>

            <p className="mt-2 text-xs text-white/40">
              Somente contatos ativos estão
              disponíveis para novos eventos.
            </p>

            <Link
              href="/clientes"
              className="mt-3 inline-block text-xs font-semibold text-[#f47b20]"
            >
              Consultar cadastro de clientes →
            </Link>
          </div>
        </fieldset>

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
              defaultValue={
                params.hora_inicio ?? ""
              }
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
              defaultValue={
                params.hora_fim ?? ""
              }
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
            A área coberta permanecerá
            disponível para outras locações.
            O bar continuará funcionando
            normalmente.
          </p>
        </div>

        <div className="border-t border-white/10 pt-6">
          <h3 className="text-xl font-bold">
            Condições comerciais
          </h3>

          <p className="mt-2 text-sm text-white/40">
            O valor será calculado
            automaticamente pela duração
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
              defaultValue={
                params.valor_hora ?? "120"
              }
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
              defaultValue={
                params.desconto ?? "0"
              }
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
              params.contrato_status ??
              "pendente"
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
            Não há exigência de pagamento
            antecipado.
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
            className="rounded-xl bg-[#f47b20] px-6 py-3 font-bold text-black transition hover:opacity-90"
          >
            Salvar evento
          </button>

          <Link
            href="/eventos"
            className="rounded-xl border border-white/10 px-6 py-3 font-semibold text-white/60"
          >
            Cancelar
          </Link>

          {mensagemErro && (
            <Link
              href={caminho}
              className="rounded-xl border border-white/10 px-6 py-3 text-sm font-semibold text-white/50"
            >
              Limpar formulário
            </Link>
          )}
        </div>
      </form>

      <section>
        <div className="mb-6">
          <h3 className="text-2xl font-black">
            Eventos esportivos cadastrados
          </h3>

          <p className="mt-2 text-sm text-white/50">
            {eventos.length === 1
              ? "1 evento registrado"
              : `${eventos.length} eventos registrados`}
          </p>
        </div>

        {eventos.length === 0 ? (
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
                    {evento.contrato_status ===
                    "assinado"
                      ? "Contrato assinado"
                      : evento.contrato_status ===
                          "dispensado"
                        ? "Contrato dispensado"
                        : "Aguardando assinatura"}
                  </p>

                  {evento.previsao_pagamento && (
                    <div className="mt-4">
                      <p className="text-xs text-white/40">
                        Previsão de pagamento
                      </p>

                      <p className="mt-1 text-sm font-semibold">
                        {evento.previsao_pagamento
                          .split("-")
                          .reverse()
                          .join("/")}
                      </p>
                    </div>
                  )}

                  <div className="mt-5 border-t border-white/10 pt-4">
                    <p className="text-xs text-white/40">
                      Valor contratado
                    </p>

                    <p className="mt-1 text-2xl font-black text-[#f47b20]">
                      {moeda(evento.valor_total)}
                    </p>
                  </div>

                  <div className="mt-6 flex flex-wrap items-center gap-3">
                    {reserva?.status === "reservado" && (
                      <Link
                        href={`/eventos/${evento.id}/editar`}
                        className="rounded-xl bg-[#f47b20] px-5 py-3 text-sm font-bold text-black transition hover:opacity-90"
                      >
                        Editar evento
                      </Link>
                    )}

                    {cancelado && (
                      <Link
                        href={`/eventos/${evento.id}/editar`}
                        className="rounded-xl border border-white/10 px-5 py-3 text-sm font-semibold text-white/60 transition hover:border-[#f47b20]/50"
                      >
                        Consultar histórico
                      </Link>
                    )}

                    {reserva?.data &&
                      reserva.status === "reservado" && (
                      <Link
                        href={`/agenda?semana=${reserva.data}&espaco=campo`}
                        className="rounded-xl border border-white/10 px-5 py-3 text-sm font-semibold text-white/60 transition hover:border-[#f47b20]/50 hover:text-[#f47b20]"
                      >
                        Consultar na agenda →
                      </Link>
                    )}
                  </div>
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
            className="rounded-lg border border-white/10 px-4 py-2 text-sm transition hover:border-[#f47b20]/60"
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
