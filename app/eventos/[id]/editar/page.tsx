import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { Suspense } from "react";

import { createClient } from "@/lib/supabase/server";

const campo =
  "w-full rounded-xl border border-white/10 bg-[#151515] px-4 py-3 text-white outline-none focus:border-[#f47b20]";

type Parametros = {
  erro?: string;
  sucesso?: string;
};

type Reserva = {
  id: number;
  cliente_id: number;
  data: string;
  hora_inicio: string;
  hora_fim: string;
  status: string;
  ocupa_campo: boolean;
  ocupa_area_coberta: boolean;
};

type Evento = {
  id: number;
  nome: string;
  categoria: string;
  valor_hora: number;
  valor_campo: number;
  valor_area_coberta: number;
  taxa_limpeza: number;
  taxa_telao: number;
  desconto: number;
  valor_total: number;
  contrato_status: string;
  previsao_pagamento: string | null;
  observacoes: string | null;
  reservas: Reserva | Reserva[] | null;
};

function texto(formData: FormData, nome: string) {
  const valor = formData.get(nome);

  return typeof valor === "string"
    ? valor.trim()
    : "";
}

function moeda(valor: number) {
  return Number(valor).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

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

function voltarComErro(
  id: number,
  erro: string
): never {
  redirect(`/eventos/${id}/editar?erro=${erro}`);
}

async function salvarAlteracoes(formData: FormData) {
  "use server";

  const supabase = await createClient();

  const { data: authData, error: authError } =
    await supabase.auth.getClaims();

  if (authError || !authData?.claims) {
    redirect("/auth/login");
  }

  const id = Number(texto(formData, "id"));

  if (!Number.isSafeInteger(id) || id <= 0) {
    redirect("/eventos");
  }

  const clienteId = Number(
    texto(formData, "cliente_id")
  );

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

  if (
    !Number.isSafeInteger(clienteId) ||
    clienteId <= 0
  ) {
    voltarComErro(id, "cliente");
  }

  if (!nome || nome.length > 150) {
    voltarComErro(id, "nome");
  }

  if (!dataValida(data)) {
    voltarComErro(id, "data");
  }

  if (
    new Date(`${data}T00:00:00Z`)
      .getUTCDay() === 0
  ) {
    voltarComErro(id, "domingo");
  }

  const formatoHora =
    /^([01]\d|2[0-3]):[0-5]\d$/;

  if (
    !formatoHora.test(horaInicio) ||
    !formatoHora.test(horaFim)
  ) {
    voltarComErro(id, "horario");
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
    voltarComErro(id, "horario");
  }

  const { data: evento, error: erroEvento } =
    await supabase
      .from("eventos")
      .select("id, categoria")
      .eq("id", id)
      .maybeSingle();

  if (erroEvento || !evento) {
    voltarComErro(id, "verificacao");
  }

  const esportivo =
    evento.categoria === "esportivo";

  const ocupaCampo =
    esportivo ||
    formData.get("ocupa_campo") === "on";

  const ocupaArea =
    !esportivo &&
    formData.get("ocupa_area_coberta") === "on";

  if (!ocupaCampo && !ocupaArea) {
    voltarComErro(id, "espaco");
  }

  const camposFinanceiros = [
    "valor_hora",
    "valor_area_coberta",
    "taxa_limpeza",
    "taxa_telao",
    "desconto",
  ];

  const valores: Record<string, number> = {};

  for (const nomeCampo of camposFinanceiros) {
    const valor = texto(formData, nomeCampo);

    if (
      !/^\d+(\.\d{1,2})?$/.test(valor) ||
      !Number.isFinite(Number(valor)) ||
      Number(valor) < 0 ||
      Number(valor) > 999999
    ) {
      voltarComErro(id, "valores");
    }

    valores[nomeCampo] = Number(valor);
  }

  const valorHora =
    ocupaCampo ? valores.valor_hora : 0;

  const valorArea =
    ocupaArea ? valores.valor_area_coberta : 0;

  const taxaLimpeza =
    esportivo ? 0 : valores.taxa_limpeza;

  const taxaTelao =
    esportivo ? 0 : valores.taxa_telao;

  const desconto = valores.desconto;

  const duracao = (fim - inicio) / 60;

  const valorCampo =
    ocupaCampo
      ? Math.round(duracao * valorHora * 100) / 100
      : 0;

  const subtotal =
    valorCampo +
    valorArea +
    taxaLimpeza +
    taxaTelao;

  if (desconto > subtotal) {
    voltarComErro(id, "desconto");
  }

  if (
    ![
      "pendente",
      "assinado",
      "dispensado",
    ].includes(contratoStatus)
  ) {
    voltarComErro(id, "contrato");
  }

  if (
    previsaoPagamento &&
    !dataValida(previsaoPagamento)
  ) {
    voltarComErro(id, "pagamento");
  }

  if (observacoes.length > 3000) {
    voltarComErro(id, "observacoes");
  }

  const { error } = await supabase.rpc(
    "atualizar_evento",
    {
      p_evento_id: id,
      p_cliente_id: clienteId,
      p_nome: nome,
      p_data: data,
      p_hora_inicio: horaInicio,
      p_hora_fim: horaFim,
      p_ocupa_campo: ocupaCampo,
      p_ocupa_area_coberta: ocupaArea,
      p_valor_hora: valorHora,
      p_valor_area_coberta: valorArea,
      p_taxa_limpeza: taxaLimpeza,
      p_taxa_telao: taxaTelao,
      p_desconto: desconto,
      p_contrato_status: contratoStatus,
      p_previsao_pagamento:
        previsaoPagamento || null,
      p_observacoes:
        observacoes || null,
    }
  );

  if (error?.code === "23P01") {
    voltarComErro(id, "conflito");
  }

  if (error?.code === "23514") {
    voltarComErro(id, "dados_invalidos");
  }

  if (error) {
    console.error(
      "Erro ao atualizar evento:",
      error.code
    );

    voltarComErro(id, "atualizacao");
  }

  revalidatePath("/agenda");
  revalidatePath("/clientes");
  revalidatePath("/eventos");
  revalidatePath("/eventos/esportivos");
  revalidatePath("/eventos/particulares");
  revalidatePath(`/eventos/${id}/editar`);

  redirect(
    `/eventos/${id}/editar?sucesso=atualizado`
  );
}

async function cancelarEvento(formData: FormData) {
  "use server";

  const supabase = await createClient();

  const { data: authData, error: authError } =
    await supabase.auth.getClaims();

  if (authError || !authData?.claims) {
    redirect("/auth/login");
  }

  const id = Number(texto(formData, "id"));

  if (!Number.isSafeInteger(id) || id <= 0) {
    redirect("/eventos");
  }

  if (
    formData.get("confirmar_cancelamento") !== "on"
  ) {
    voltarComErro(id, "confirmacao");
  }

  const { error } = await supabase.rpc(
    "cancelar_evento",
    {
      p_evento_id: id,
    }
  );

  if (error) {
    console.error(
      "Erro ao cancelar evento:",
      error.code
    );

    voltarComErro(id, "cancelamento");
  }

  revalidatePath("/agenda");
  revalidatePath("/reservas/canceladas");
  revalidatePath("/eventos");
  revalidatePath("/eventos/esportivos");
  revalidatePath("/eventos/particulares");
  revalidatePath(`/eventos/${id}/editar`);

  redirect(
    `/eventos/${id}/editar?sucesso=cancelado`
  );
}

async function FormularioEditarEvento({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Parametros>;
}) {
  const parametros = await params;
  const query = await searchParams;

  const id = Number(parametros.id);

  const supabase = await createClient();

  const { data: authData, error: authError } =
    await supabase.auth.getClaims();

  if (authError || !authData?.claims) {
    redirect("/auth/login");
  }

  if (!Number.isSafeInteger(id) || id <= 0) {
    redirect("/eventos");
  }

  const { data, error } = await supabase
    .from("eventos")
    .select(`
      id,
      nome,
      categoria,
      valor_hora,
      valor_campo,
      valor_area_coberta,
      taxa_limpeza,
      taxa_telao,
      desconto,
      valor_total,
      contrato_status,
      previsao_pagamento,
      observacoes,
      reservas (
        id,
        cliente_id,
        data,
        hora_inicio,
        hora_fim,
        status,
        ocupa_campo,
        ocupa_area_coberta
      )
    `)
    .eq("id", id)
    .single();

  if (error || !data) {
    return (
      <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-5">
        <p className="font-bold text-red-300">
          Evento não encontrado.
        </p>

        <Link
          href="/eventos"
          className="mt-4 inline-block text-sm font-semibold text-[#f47b20]"
        >
          ← Voltar para eventos
        </Link>
      </div>
    );
  }

  const evento = data as unknown as Evento;

  const reserva = Array.isArray(evento.reservas)
    ? evento.reservas[0]
    : evento.reservas;

  if (!reserva) {
    return (
      <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-5">
        <p className="font-semibold text-red-300">
          Não foi possível localizar a reserva
          vinculada ao evento.
        </p>
      </div>
    );
  }

  const esportivo =
    evento.categoria === "esportivo";

  const cancelado =
    reserva.status === "cancelado";

  const podeEditar =
    reserva.status === "reservado";

  const voltar = esportivo
    ? "/eventos/esportivos"
    : "/eventos";

  const { data: clientes, error: erroClientes } =
    await supabase
      .from("clientes")
      .select("id, nome, organizacao, ativo")
      .or(
        `ativo.eq.true,id.eq.${reserva.cliente_id}`
      )
      .order("nome", { ascending: true });

  if (erroClientes) {
    return (
      <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-5">
        <p className="font-semibold text-red-300">
          Não foi possível carregar os organizadores.
        </p>
      </div>
    );
  }

  const mensagens: Record<string, string> = {
    cliente:
      "Selecione um organizador válido.",
    nome:
      "Informe o nome do evento.",
    data:
      "Informe uma data válida.",
    domingo:
      "A agenda atual não possui agendamentos aos domingos.",
    horario:
      "Informe horários válidos.",
    espaco:
      "Selecione pelo menos um espaço.",
    valores:
      "Confira os valores financeiros informados.",
    desconto:
      "O desconto não pode ultrapassar o valor contratado.",
    contrato:
      "Confira a situação do contrato.",
    pagamento:
      "Informe uma previsão de pagamento válida.",
    observacoes:
      "As observações ultrapassaram o limite permitido.",
    verificacao:
      "Não foi possível verificar os dados do evento.",
    conflito:
      "Já existe uma reserva neste intervalo para o espaço selecionado.",
    dados_invalidos:
      "Confira os dados do evento e a situação do organizador.",
    atualizacao:
      "Não foi possível salvar as alterações.",
    confirmacao:
      "Confirme o cancelamento antes de continuar.",
    cancelamento:
      "Não foi possível cancelar o evento.",
  };

  const mensagemErro =
    typeof query.erro === "string"
      ? mensagens[query.erro]
      : undefined;

  return (
    <div className="space-y-6">

      {query.sucesso === "atualizado" && (
        <div
          role="status"
          className="rounded-xl border border-green-500/30 bg-green-500/10 p-5"
        >
          <p className="font-bold text-green-400">
            Evento atualizado com sucesso!
          </p>

          <p className="mt-2 text-sm text-green-300/80">
            Os dados comerciais e a agenda foram
            atualizados.
          </p>
        </div>
      )}

      {query.sucesso === "cancelado" && cancelado && (
        <div
          role="status"
          className="rounded-xl border border-green-500/30 bg-green-500/10 p-5"
        >
          <p className="font-bold text-green-400">
            Evento cancelado com sucesso!
          </p>

          <p className="mt-2 text-sm text-green-300/80">
            Os espaços foram liberados e o histórico
            comercial foi preservado.
          </p>
        </div>
      )}

      {mensagemErro && (
        <div
          role="alert"
          className="rounded-xl border border-red-500/30 bg-red-500/10 p-5"
        >
          <h3 className="font-bold text-red-300">
            {query.erro === "conflito"
              ? "Horário indisponível!"
              : "Não foi possível concluir a operação"}
          </h3>

          <p className="mt-2 text-sm text-red-200">
            {mensagemErro}
          </p>

          <p className="mt-3 text-xs text-red-200/60">
            Os dados registrados no banco foram
            mantidos. Confira o formulário e tente
            novamente.
          </p>
        </div>
      )}

      <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-2xl font-black">
            {evento.nome}
          </h3>

          <span
            className={`rounded-full px-3 py-1 text-xs font-bold ${
              cancelado
                ? "bg-red-500/10 text-red-400"
                : "bg-[#f47b20]/10 text-[#f47b20]"
            }`}
          >
            {cancelado
              ? "CANCELADO"
              : esportivo
                ? "ESPORTIVO"
                : "PARTICULAR"}
          </span>
        </div>

        <p className="mt-3 text-sm font-semibold text-[#f47b20]">
          {reserva.data
            ?.split("-")
            .reverse()
            .join("/")}
          {" · "}
          {reserva.hora_inicio?.slice(0, 5)}
          {" – "}
          {reserva.hora_fim?.slice(0, 5)}
        </p>

        <div className="mt-5 border-t border-white/10 pt-4">
          <p className="text-xs text-white/40">
            Valor atualmente contratado
          </p>

          <p className="mt-1 text-3xl font-black text-[#f47b20]">
            {moeda(evento.valor_total)}
          </p>
        </div>
      </div>

      {!podeEditar ? (
        <div className="rounded-xl border border-yellow-500/30 bg-yellow-500/10 p-5">
          <p className="font-bold text-yellow-400">
            Este evento não está ativo.
          </p>

          <p className="mt-2 text-sm text-white/60">
            Os dados permanecem disponíveis no
            histórico. Não é possível editar
            este evento nesta tela.
          </p>

          <Link
            href={voltar}
            className="mt-4 inline-block text-sm font-semibold text-[#f47b20]"
          >
            ← Voltar para eventos
          </Link>
        </div>
      ) : (
        <>
          <form
            action={salvarAlteracoes}
            key={JSON.stringify(query)}
            className="space-y-6 rounded-2xl border border-white/10 bg-white/[0.04] p-6 sm:p-8"
          >
            <input
              type="hidden"
              name="id"
              value={evento.id}
            />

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
                defaultValue={evento.nome}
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
                defaultValue={
                  String(reserva.cliente_id)
                }
                className={campo}
              >
                <option value="">
                  Selecione o organizador
                </option>

                {clientes?.map((cliente) => (
                  <option
                    key={cliente.id}
                    value={cliente.id}
                    disabled={!cliente.ativo}
                  >
                    {cliente.nome}

                    {cliente.organizacao
                      ? ` — ${cliente.organizacao}`
                      : ""}

                    {!cliente.ativo
                      ? " (Inativo)"
                      : ""}
                  </option>
                ))}
              </select>

              <p className="mt-2 text-xs text-white/40">
                Somente organizadores ativos
                podem receber eventos.
              </p>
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
                name="data"
                type="date"
                required
                defaultValue={reserva.data}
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
                  name="hora_inicio"
                  type="time"
                  required
                  defaultValue={
                    reserva.hora_inicio?.slice(0, 5)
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
                  name="hora_fim"
                  type="time"
                  required
                  defaultValue={
                    reserva.hora_fim?.slice(0, 5)
                  }
                  className={campo}
                />

                <p className="mt-2 text-xs text-white/40">
                  Para meia-noite, informe 00:00.
                </p>
              </div>
            </div>

            <fieldset className="space-y-4 rounded-xl border border-white/10 bg-black/20 p-5">
              <legend className="px-2 text-sm font-semibold">
                Espaços contratados
              </legend>

              {esportivo ? (
                <div>
                  <p className="font-bold text-[#f47b20]">
                    Campo society
                  </p>

                  <p className="mt-2 text-xs text-white/50">
                    Eventos esportivos utilizam
                    exclusivamente o campo.
                  </p>
                </div>
              ) : (
                <>
                  <label className="flex cursor-pointer items-center gap-3">
                    <input
                      type="checkbox"
                      name="ocupa_campo"
                      defaultChecked={
                        reserva.ocupa_campo
                      }
                      className="h-5 w-5 accent-[#f47b20]"
                    />

                    <span className="font-semibold">
                      Campo society
                    </span>
                  </label>

                  <label className="flex cursor-pointer items-start gap-3">
                    <input
                      type="checkbox"
                      name="ocupa_area_coberta"
                      defaultChecked={
                        reserva.ocupa_area_coberta
                      }
                      className="mt-1 h-5 w-5 accent-[#f47b20]"
                    />

                    <div>
                      <p className="font-semibold">
                        Área coberta e estrutura de apoio
                      </p>

                      <p className="mt-2 text-xs leading-relaxed text-white/50">
                        Inclui 20 jogos de mesas e
                        cadeiras, caixa de som ambiente,
                        copa equipada e acesso aos
                        vestiários.
                      </p>
                    </div>
                  </label>
                </>
              )}

              <p className="text-xs leading-relaxed text-white/40">
                O bar mantém seu funcionamento
                comercial normal.
              </p>
            </fieldset>

            <div className="border-t border-white/10 pt-6">
              <h3 className="text-xl font-bold">
                Condições comerciais
              </h3>

              <p className="mt-2 text-sm text-white/50">
                O valor total será recalculado
                ao salvar as alterações.
              </p>
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="valor-hora"
                  className="mb-2 block text-sm font-semibold"
                >
                  Valor por hora do campo (R$)
                </label>

                <input
                  id="valor-hora"
                  name="valor_hora"
                  type="number"
                  min="0"
                  max="999999"
                  step="0.01"
                  required
                  defaultValue={evento.valor_hora}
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
                  name="desconto"
                  type="number"
                  min="0"
                  max="999999"
                  step="0.01"
                  required
                  defaultValue={evento.desconto}
                  className={campo}
                />
              </div>
            </div>

            {esportivo ? (
              <>
                <input
                  type="hidden"
                  name="valor_area_coberta"
                  value="0"
                />

                <input
                  type="hidden"
                  name="taxa_limpeza"
                  value="0"
                />

                <input
                  type="hidden"
                  name="taxa_telao"
                  value="0"
                />
              </>
            ) : (
              <div className="grid gap-5 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="valor-area"
                    className="mb-2 block text-sm font-semibold"
                  >
                    Área coberta (R$)
                  </label>

                  <input
                    id="valor-area"
                    name="valor_area_coberta"
                    type="number"
                    min="0"
                    max="999999"
                    step="0.01"
                    required
                    defaultValue={
                      evento.valor_area_coberta
                    }
                    className={campo}
                  />
                </div>

                <div>
                  <label
                    htmlFor="taxa-limpeza"
                    className="mb-2 block text-sm font-semibold"
                  >
                    Taxa de limpeza (R$)
                  </label>

                  <input
                    id="taxa-limpeza"
                    name="taxa_limpeza"
                    type="number"
                    min="0"
                    max="999999"
                    step="0.01"
                    required
                    defaultValue={evento.taxa_limpeza}
                    className={campo}
                  />
                </div>

                <div>
                  <label
                    htmlFor="taxa-telao"
                    className="mb-2 block text-sm font-semibold"
                  >
                    Telão de LED (R$)
                  </label>

                  <input
                    id="taxa-telao"
                    name="taxa_telao"
                    type="number"
                    min="0"
                    max="999999"
                    step="0.01"
                    required
                    defaultValue={evento.taxa_telao}
                    className={campo}
                  />
                </div>
              </div>
            )}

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
                  evento.contrato_status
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
                name="previsao_pagamento"
                type="date"
                defaultValue={
                  evento.previsao_pagamento ?? ""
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
                defaultValue={
                  evento.observacoes ?? ""
                }
                className={campo}
              />
            </div>

            <div className="flex flex-wrap gap-3 border-t border-white/10 pt-6">
              <button
                type="submit"
                className="rounded-xl bg-[#f47b20] px-6 py-3 font-bold text-black transition hover:opacity-90"
              >
                Salvar alterações
              </button>

              <Link
                href={voltar}
                className="rounded-xl border border-white/10 px-6 py-3 font-semibold text-white/60 transition hover:border-white/30"
              >
                Voltar
              </Link>

              {reserva.data && (
                <Link
                  href={`/agenda?semana=${reserva.data}`}
                  className="rounded-xl border border-white/10 px-6 py-3 font-semibold text-white/60 transition hover:border-[#f47b20]/50"
                >
                  Ver na agenda
                </Link>
              )}
            </div>
          </form>

          <div className="rounded-2xl border border-red-500/25 bg-red-500/[0.04] p-6">
            <h3 className="text-xl font-bold">
              Cancelar este evento
            </h3>

            <p className="mt-3 text-sm leading-relaxed text-white/50">
              O cancelamento liberará os espaços
              contratados na agenda. Os valores,
              condições comerciais e informações
              do evento serão mantidos no histórico.
            </p>

            <form
              action={cancelarEvento}
              className="mt-5 space-y-5"
            >
              <input
                type="hidden"
                name="id"
                value={evento.id}
              />

              <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-red-500/20 bg-black/20 p-4">
                <input
                  type="checkbox"
                  name="confirmar_cancelamento"
                  required
                  className="mt-0.5 h-5 w-5 accent-red-500"
                />

                <span className="text-sm font-medium text-red-300">
                  Confirmo que desejo cancelar este
                  evento e liberar os espaços reservados.
                </span>
              </label>

              <button
                type="submit"
                className="rounded-xl border border-red-500/40 px-6 py-3 text-sm font-bold text-red-300 transition hover:bg-red-500/10"
              >
                Cancelar evento
              </button>
            </form>
          </div>
        </>
      )}
    </div>
  );
}

export default function EditarEventoPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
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
              Editar evento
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
            Alterar evento
          </h2>

          <p className="mt-3 text-lg text-white/50">
            Gerencie a reserva e as condições
            comerciais do evento contratado.
          </p>
        </div>

        <Suspense
          fallback={
            <div className="py-20 text-center text-white/40">
              Carregando evento...
            </div>
          }
        >
          <FormularioEditarEvento
            params={params}
            searchParams={searchParams}
          />
        </Suspense>
      </section>
    </main>
  );
}
