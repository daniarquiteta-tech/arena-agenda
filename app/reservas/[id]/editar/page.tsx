import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { Suspense } from "react";

import { createClient } from "@/lib/supabase/server";

type Parametros = {
  erro?: string;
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

async function atualizarReserva(formData: FormData) {
  "use server";

  const supabase = await createClient();

  const { data: authData, error: authError } =
    await supabase.auth.getClaims();

  if (authError || !authData?.claims) {
    redirect("/auth/login");
  }

  const id = Number(formData.get("id"));
  const cliente_id = Number(formData.get("cliente_id"));
  const modalidade = String(formData.get("modalidade"));
  const hora_inicio = String(formData.get("hora_inicio"));
  const hora_fim = String(formData.get("hora_fim"));
  const tipo = String(formData.get("tipo"));

  if (!Number.isSafeInteger(id) || id <= 0) {
    redirect("/agenda");
  }

  const pagina = `/reservas/${id}/editar`;

  if (
    !Number.isSafeInteger(cliente_id) ||
    cliente_id <= 0
  ) {
    redirect(`${pagina}?erro=cliente_invalido`);
  }

  if (modalidade !== "fixo" && modalidade !== "avulso") {
    redirect(`${pagina}?erro=modalidade`);
  }

  const recorrente = modalidade === "fixo";

  let dia_semana = String(formData.get("dia_semana"));
  let data: string | null = null;

  if (!recorrente) {
    const dataInformada = String(formData.get("data"));
    const diaCalculado = diaDaData(dataInformada);

    if (!diaCalculado) {
      redirect(`${pagina}?erro=data`);
    }

    if (diaCalculado === "domingo") {
      redirect(`${pagina}?erro=domingo`);
    }

    data = dataInformada;
    dia_semana = diaCalculado;
  }

  if (!diasSemana.slice(1).includes(dia_semana)) {
    redirect(`${pagina}?erro=dia`);
  }

  const formatoHora = /^([01]\d|2[0-3]):[0-5]\d$/;

  if (
    !formatoHora.test(hora_inicio) ||
    !formatoHora.test(hora_fim)
  ) {
    redirect(`${pagina}?erro=horario`);
  }

  const inicio = minutos(hora_inicio);

  const fim =
    hora_fim === "00:00"
      ? 1440
      : minutos(hora_fim);

  if (inicio >= fim || hora_inicio === hora_fim) {
    redirect(`${pagina}?erro=horario`);
  }

  if (
    !["a_definir", "diaria", "escolinha", "evento"].includes(tipo)
  ) {
    redirect(`${pagina}?erro=tipo`);
  }

  const { data: reservaAtual, error: erroReserva } =
    await supabase
      .from("reservas")
      .select("id, cliente_id, status")
      .eq("id", id)
      .maybeSingle();

  if (erroReserva || !reservaAtual) {
    redirect(`${pagina}?erro=verificacao`);
  }

  if (reservaAtual.status !== "reservado") {
    redirect(`${pagina}?erro=cancelada`);
  }

  if (cliente_id !== reservaAtual.cliente_id) {
    const { data: cliente, error: erroCliente } =
      await supabase
        .from("clientes")
        .select("id, ativo")
        .eq("id", cliente_id)
        .maybeSingle();

    if (erroCliente) {
      redirect(`${pagina}?erro=verificacao`);
    }

    if (!cliente || cliente.ativo !== true) {
      redirect(`${pagina}?erro=cliente_inativo`);
    }
  }

  const { data: atualizada, error } = await supabase
    .from("reservas")
    .update({
      cliente_id,
      data,
      dia_semana,
      hora_inicio,
      hora_fim,
      tipo,
      recorrente,
    })
    .eq("id", id)
    .eq("status", "reservado")
    .eq("cliente_id", reservaAtual.cliente_id)
    .select("id")
    .maybeSingle();

  if (error || !atualizada) {
    redirect(`${pagina}?erro=atualizacao`);
  }

  revalidatePath("/agenda");

  if (data) {
    redirect(`/agenda?semana=${data}`);
  }

  redirect("/agenda");
}

async function cancelarReserva(formData: FormData) {
  "use server";

  const supabase = await createClient();

  const { data: authData, error: authError } =
    await supabase.auth.getClaims();

  if (authError || !authData?.claims) {
    redirect("/auth/login");
  }

  const id = Number(formData.get("id"));

  if (!Number.isSafeInteger(id) || id <= 0) {
    redirect("/agenda");
  }

  const { data, error } = await supabase
    .from("reservas")
    .update({ status: "cancelado" })
    .eq("id", id)
    .eq("status", "reservado")
    .select("id")
    .maybeSingle();

  if (error || !data) {
    redirect(`/reservas/${id}/editar?erro=cancelamento`);
  }

  revalidatePath("/agenda");
  revalidatePath("/reservas/canceladas");

  redirect("/agenda");
}

async function FormularioEditarReserva({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Parametros>;
}) {
  const { id } = await params;
  const query = await searchParams;

  const supabase = await createClient();

  const { data: authData, error: authError } =
    await supabase.auth.getClaims();

  if (authError || !authData?.claims) {
    redirect("/auth/login");
  }

  const reservaId = Number(id);

  if (!Number.isSafeInteger(reservaId) || reservaId <= 0) {
    redirect("/agenda");
  }

  const { data: reserva, error: reservaError } =
    await supabase
      .from("reservas")
      .select(`
        id,
        cliente_id,
        data,
        dia_semana,
        hora_inicio,
        hora_fim,
        tipo,
        recorrente,
        status
      `)
      .eq("id", reservaId)
      .single();

  if (reservaError || !reserva) {
    return (
      <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-6">
        <p className="font-semibold text-red-300">
          Reserva não encontrada.
        </p>

        <Link
          href="/agenda"
          className="mt-4 inline-block text-sm font-semibold text-[#f47b20]"
        >
          ← Voltar para a agenda
        </Link>
      </div>
    );
  }

  if (reserva.status !== "reservado") {
    redirect("/reservas/canceladas");
  }

  const { data: clientes, error: clientesError } =
    await supabase
      .from("clientes")
      .select("id, nome, ativo")
      .or(`ativo.eq.true,id.eq.${reserva.cliente_id}`)
      .order("nome", { ascending: true });

  if (clientesError) {
    return (
      <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-6">
        <p className="font-semibold text-red-300">
          Não foi possível carregar os clientes.
        </p>
      </div>
    );
  }

  const clienteAtual = clientes?.find(
    (cliente) => cliente.id === reserva.cliente_id
  );

  const clienteAtualInativo =
    clienteAtual?.ativo === false;

  const mensagensErro: Record<string, string> = {
    cliente_invalido:
      "Selecione um cliente válido.",
    cliente_inativo:
      "Não é possível transferir a reserva para um cliente inativo.",
    verificacao:
      "Não foi possível verificar os dados da reserva.",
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
    cancelada:
      "Esta reserva já está cancelada.",
    atualizacao:
      "Não foi possível salvar as alterações.",
    cancelamento:
      "Não foi possível cancelar a reserva.",
  };

  const mensagemErro =
    typeof query.erro === "string"
      ? mensagensErro[query.erro]
      : undefined;

  return (
    <div className="space-y-6">
      {mensagemErro && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm font-semibold text-red-300">
          {mensagemErro}
        </div>
      )}

      {clienteAtualInativo && (
        <div className="rounded-xl border border-yellow-500/30 bg-yellow-500/10 p-4">
          <p className="text-sm font-bold text-yellow-400">
            Esta reserva pertence a um cliente inativo.
          </p>

          <p className="mt-2 text-sm text-white/60">
            Você pode manter ou editar esta reserva existente.
            Novas reservas exigem um cadastro ativo.
          </p>
        </div>
      )}

      <form
        action={atualizarReserva}
        className="space-y-6 rounded-2xl border border-white/10 bg-white/[0.04] p-6 sm:p-8"
      >
        <input
          type="hidden"
          name="id"
          value={reserva.id}
        />

        <div>
          <label className="mb-2 block text-sm font-semibold">
            Cliente
          </label>

          <select
            name="cliente_id"
            required
            defaultValue={String(reserva.cliente_id)}
            className="w-full rounded-xl border border-white/10 bg-[#151515] px-4 py-3 text-white outline-none focus:border-[#f47b20]"
          >
            {clientes?.map((cliente) => (
              <option key={cliente.id} value={cliente.id}>
                {cliente.nome}
                {!cliente.ativo ? " (Inativo)" : ""}
              </option>
            ))}
          </select>

          <p className="mt-2 text-xs text-white/40">
            A transferência de reservas está disponível
            somente para clientes ativos.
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
            defaultChecked={reserva.recorrente === true}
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
            defaultChecked={reserva.recorrente !== true}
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
            <label className="mb-2 block text-sm font-semibold">
              Dia da semana
            </label>

            <select
              name="dia_semana"
              defaultValue={reserva.dia_semana}
              className="w-full rounded-xl border border-white/10 bg-[#151515] px-4 py-3 text-white outline-none focus:border-[#f47b20]"
            >
              <option value="segunda">Segunda-feira</option>
              <option value="terca">Terça-feira</option>
              <option value="quarta">Quarta-feira</option>
              <option value="quinta">Quinta-feira</option>
              <option value="sexta">Sexta-feira</option>
              <option value="sabado">Sábado</option>
            </select>
          </div>

          <div className="col-span-2 mt-3 hidden border-t border-white/10 pt-5 peer-checked/avulso:block">
            <label className="mb-2 block text-sm font-semibold">
              Data da reserva
            </label>

            <input
              type="date"
              name="data"
              defaultValue={reserva.data ?? ""}
              className="w-full rounded-xl border border-white/10 bg-[#151515] px-4 py-3 text-white outline-none focus:border-[#f47b20]"
            />

            <p className="mt-2 text-xs text-white/40">
              O dia da semana será identificado automaticamente.
            </p>
          </div>
        </fieldset>

        {reserva.recorrente && (
          <div className="rounded-xl border border-[#f47b20]/20 bg-[#f47b20]/[0.05] p-4">
            <p className="text-xs font-medium text-[#f47b20]">
              Atenção: alterações em um horário fixo
              modificam a reserva semanal, e não apenas
              uma ocorrência específica.
            </p>
          </div>
        )}

        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label className="mb-2 block text-sm font-semibold">
              Horário inicial
            </label>

            <input
              type="time"
              name="hora_inicio"
              required
              defaultValue={reserva.hora_inicio?.slice(0, 5)}
              className="w-full rounded-xl border border-white/10 bg-[#151515] px-4 py-3 text-white outline-none focus:border-[#f47b20]"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-semibold">
              Horário final
            </label>

            <input
              type="time"
              name="hora_fim"
              required
              defaultValue={reserva.hora_fim?.slice(0, 5)}
              className="w-full rounded-xl border border-white/10 bg-[#151515] px-4 py-3 text-white outline-none focus:border-[#f47b20]"
            />

            <p className="mt-2 text-xs text-white/40">
              Para meia-noite, informe 00:00.
            </p>
          </div>
        </div>

        <div>
          <label className="mb-2 block text-sm font-semibold">
            Tipo
          </label>

          <select
            name="tipo"
            required
            defaultValue={reserva.tipo ?? "a_definir"}
            className="w-full rounded-xl border border-white/10 bg-[#151515] px-4 py-3 text-white outline-none focus:border-[#f47b20]"
          >
            <option value="a_definir">A definir</option>
            <option value="diaria">Diária</option>
            <option value="escolinha">Escolinha</option>
            <option value="evento">Evento</option>
          </select>

          <p className="mt-2 text-xs text-white/40">
            A modalidade Diária pode ser utilizada tanto
            em horários fixos quanto avulsos.
          </p>
        </div>

        <div className="flex flex-col gap-3 pt-3 sm:flex-row">
          <button
            type="submit"
            className="rounded-xl bg-[#f47b20] px-6 py-3 font-bold text-black transition hover:opacity-90"
          >
            Salvar alterações
          </button>

          <Link
            href="/agenda"
            className="rounded-xl border border-white/10 px-6 py-3 text-center font-semibold text-white/70 transition hover:border-white/30"
          >
            Voltar
          </Link>
        </div>
      </form>

      <div className="rounded-2xl border border-red-500/20 bg-red-500/[0.04] p-6">
        <h3 className="font-bold text-white">
          Cancelar esta reserva
        </h3>

        <p className="mt-1 text-sm text-white/40">
          {reserva.recorrente
            ? "O horário fixo deixará de aparecer em todas as semanas, mas permanecerá registrado no histórico."
            : "A reserva deixará de aparecer na agenda, mas permanecerá registrada no histórico."}
        </p>

        <form
          action={cancelarReserva}
          className="mt-5"
        >
          <input
            type="hidden"
            name="id"
            value={reserva.id}
          />

          <button
            type="submit"
            className="rounded-xl border border-red-500/40 px-5 py-3 text-sm font-bold text-red-300 transition hover:bg-red-500/10"
          >
            Cancelar reserva
          </button>
        </form>
      </div>
    </div>
  );
}

export default function EditarReservaPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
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
              Editar reserva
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

      <section className="mx-auto max-w-4xl px-6 py-12">
        <div className="mb-8">
          <h2 className="text-3xl font-black sm:text-4xl">
            Alterar reserva
          </h2>

          <p className="mt-2 text-white/50">
            Atualize os dados do horário selecionado.
          </p>
        </div>

        <Suspense
          fallback={
            <div className="py-20 text-center text-white/40">
              Carregando reserva...
            </div>
          }
        >
          <FormularioEditarReserva
            params={params}
            searchParams={searchParams}
          />
        </Suspense>
      </section>
    </main>
  );
}
