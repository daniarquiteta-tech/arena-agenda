import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { Suspense } from "react";
import { randomUUID } from "node:crypto";

import { createClient } from "@/lib/supabase/server";

type Cobranca = {
  cobranca_id: number;
  cliente: string;
  tipo: string;
  data_referencia: string;
  vencimento: string | null;
  valor_integral: number;
  desconto_previsto: number;
  desconto_perdido: number;
  valor_atual: number;
  recebido_liquido: number;
  saldo_pendente: number;
  status_cobranca: string;
  status_financeiro: string;
};

type Filtros = Promise<{
  mes?: string;
  situacao?: string;
  resultado?: string;
  erro?: string;
}>;

function moeda(valor: number | string) {
  return Number(valor).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

function dataBrasileira(data: string | null) {
  if (!data) return "A definir";

  const [ano, mes, dia] = data.split("-");

  return `${dia}/${mes}/${ano}`;
}

function hojeLocal() {
  const partes = new Intl.DateTimeFormat("pt-BR", {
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

function mesValido(mes: string) {
  return (
    /^\d{4}-(0[1-9]|1[0-2])$/.test(mes) &&
    mes >= "2027-01"
  );
}

function mesAtual() {
  const mes = hojeLocal().slice(0, 7);

  return mes < "2027-01" ? "2027-01" : mes;
}

function estiloSituacao(c: Cobranca, hoje: string) {
  if (c.status_financeiro === "cancelada") {
    return {
      texto: "Cancelada",
      classe: "bg-white/10 text-white/40",
    };
  }

  if (c.status_financeiro === "pago") {
    return {
      texto: "Pago",
      classe: "bg-green-500/10 text-green-400",
    };
  }

  if (c.status_financeiro === "atrasado") {
    return {
      texto: "Em atraso",
      classe: "bg-red-500/10 text-red-400",
    };
  }

  if (c.vencimento === hoje) {
    return {
      texto: "Vence hoje",
      classe: "bg-yellow-500/10 text-yellow-400",
    };
  }

  if (c.status_financeiro === "parcial") {
    return {
      texto: "Pagamento parcial",
      classe: "bg-blue-500/10 text-blue-400",
    };
  }

  if (c.status_financeiro === "sem_vencimento") {
    return {
      texto: "Sem vencimento",
      classe: "bg-yellow-500/10 text-yellow-400",
    };
  }

  return {
    texto: "A vencer",
    classe: "bg-white/10 text-white/60",
  };
}


// REGISTRAR PAGAMENTO

async function registrarPagamento(formData: FormData) {
  "use server";

  const supabase = await createClient();

  const { data: authData, error: authError } =
    await supabase.auth.getClaims();

  if (authError || !authData?.claims) {
    redirect("/auth/login");
  }

  const { data: perfil, error: erroPerfil } =
    await supabase.rpc("arena_perfil");

  if (erroPerfil || perfil !== "administrador") {
    redirect("/");
  }

  const cobrancaId = Number(
    formData.get("cobranca_id")
  );

  const valor = Number(formData.get("valor"));

  const formaPagamento = String(
    formData.get("forma_pagamento") ?? ""
  );

  const dataRecebimento = String(
    formData.get("data_recebimento") ?? ""
  );

  const chave = String(
    formData.get("chave_idempotencia") ?? ""
  );

  const observacoes = String(
    formData.get("observacoes") ?? ""
  ).trim();

  const mesInformado = String(
    formData.get("mes") ?? ""
  );

  const mes = mesValido(mesInformado)
    ? mesInformado
    : mesAtual();

  const destino = `/financeiro/recebimentos?mes=${mes}`;

  if (
    !Number.isSafeInteger(cobrancaId) ||
    cobrancaId <= 0 ||
    !Number.isFinite(valor) ||
    valor <= 0 ||
    !formaPagamento ||
    !dataRecebimento ||
    !chave ||
    formData.get("confirmar") !== "sim"
  ) {
    redirect(
      `${destino}&resultado=erro&erro=${encodeURIComponent(
        "Confira todos os dados do pagamento."
      )}`
    );
  }

  const { error } = await supabase.rpc(
    "financeiro_registrar_recebimento",
    {
      p_cobranca_id: cobrancaId,
      p_valor: valor,
      p_forma_pagamento: formaPagamento,
      p_data_recebimento: dataRecebimento,
      p_chave_idempotencia: chave,
      p_observacoes: observacoes || null,
    }
  );

  if (error) {
    redirect(
      `${destino}&resultado=erro&erro=${encodeURIComponent(
        error.message
      )}`
    );
  }

  revalidatePath("/financeiro");
  revalidatePath("/financeiro/mensalidades");
  revalidatePath("/financeiro/recebimentos");

  redirect(`${destino}&resultado=sucesso`);
}


// FORMULARIO DE RECEBIMENTO

function FormularioPagamento({
  cobranca,
  mes,
  hoje,
}: {
  cobranca: Cobranca;
  mes: string;
  hoje: string;
}) {
  const chave = randomUUID();

  return (
    <details className="mt-5 rounded-xl border border-white/10">

      <summary className="cursor-pointer rounded-xl bg-[#f47b20] px-5 py-3 text-center text-sm font-bold text-black">
        Registrar pagamento
      </summary>

      <form
        action={registrarPagamento}
        className="space-y-4 p-5"
      >
        <input
          type="hidden"
          name="cobranca_id"
          value={cobranca.cobranca_id}
        />

        <input
          type="hidden"
          name="mes"
          value={mes}
        />

        <input
          type="hidden"
          name="chave_idempotencia"
          value={chave}
        />

        <div>
          <label className="mb-2 block text-sm font-semibold">
            Valor recebido (R$)
          </label>

          <input
            type="number"
            name="valor"
            min="0.01"
            max={Number(cobranca.saldo_pendente).toFixed(2)}
            step="0.01"
            required
            defaultValue={Number(
              cobranca.saldo_pendente
            ).toFixed(2)}
            className="w-full rounded-xl border border-white/10 bg-[#151515] px-4 py-3 text-white outline-none focus:border-[#f47b20]"
          />
        </div>

        <div>
          <label className="mb-2 block text-sm font-semibold">
            Forma de pagamento
          </label>

          <select
            name="forma_pagamento"
            required
            defaultValue=""
            className="w-full rounded-xl border border-white/10 bg-[#151515] px-4 py-3 text-white outline-none focus:border-[#f47b20]"
          >
            <option value="" disabled>
              Selecione
            </option>

            <option value="pix">Pix</option>
            <option value="dinheiro">Dinheiro</option>
            <option value="cartao_credito">
              Cartão de crédito
            </option>
            <option value="cartao_debito">
              Cartão de débito
            </option>
            <option value="transferencia">
              Transferência bancária
            </option>
            <option value="outro">Outro</option>
          </select>
        </div>

        <div>
          <label className="mb-2 block text-sm font-semibold">
            Data do recebimento
          </label>

          <input
            type="date"
            name="data_recebimento"
            min="2027-01-01"
            max={hoje}
            defaultValue={hoje}
            required
            className="w-full rounded-xl border border-white/10 bg-[#151515] px-4 py-3 text-white outline-none focus:border-[#f47b20] [color-scheme:dark]"
          />

          <p className="mt-2 text-xs text-white/40">
            Informe a data em que o pagamento foi recebido.
          </p>
        </div>

        <div>
          <label className="mb-2 block text-sm font-semibold">
            Observações
          </label>

          <textarea
            name="observacoes"
            rows={3}
            placeholder="Informações adicionais..."
            className="w-full rounded-xl border border-white/10 bg-[#151515] px-4 py-3 text-white outline-none focus:border-[#f47b20]"
          />
        </div>

        <label className="flex items-start gap-3 rounded-xl border border-white/10 p-3">
          <input
            type="checkbox"
            name="confirmar"
            value="sim"
            required
            className="mt-1 h-4 w-4 accent-[#f47b20]"
          />

          <span className="text-sm text-white/60">
            Confirmo que este pagamento foi recebido.
          </span>
        </label>

        <button
          type="submit"
          className="w-full rounded-xl bg-green-500 px-5 py-3 font-bold text-black transition hover:opacity-90"
        >
          Confirmar recebimento
        </button>
      </form>

    </details>
  );
}


// PAINEL ADMINISTRATIVO

async function ConteudoRecebimentos({
  searchParams,
}: {
  searchParams: Filtros;
}) {
  const supabase = await createClient();

  const { data: authData, error: authError } =
    await supabase.auth.getClaims();

  if (authError || !authData?.claims) {
    redirect("/auth/login");
  }

  const { data: perfil, error: erroPerfil } =
    await supabase.rpc("arena_perfil");

  if (erroPerfil || perfil !== "administrador") {
    redirect("/");
  }

  const filtros = await searchParams;

  const mes =
    typeof filtros.mes === "string" &&
    mesValido(filtros.mes)
      ? filtros.mes
      : mesAtual();

  const hoje = hojeLocal();

  const situacao = [
    "todas",
    "pendentes",
    "pago",
    "atrasado",
    "parcial",
    "cancelada",
  ].includes(String(filtros.situacao))
    ? String(filtros.situacao)
    : "todas";

  const { data, error } = await supabase
    .from("financeiro_saldos")
    .select("*")
    .in("tipo", ["mensalista", "escolinha"])
    .eq("data_referencia", `${mes}-01`)
    .order("vencimento", { ascending: true })
    .order("cliente", { ascending: true });

  if (error) {
    return (
      <div className="rounded-2xl border border-red-500/20 bg-red-500/10 p-6 text-red-400">
        Não foi possível consultar os recebimentos.

        <p className="mt-2 text-sm">
          {error.message}
        </p>
      </div>
    );
  }

  const cobrancas = (data ?? []) as Cobranca[];

  const ativas = cobrancas.filter(
    (c) => c.status_cobranca !== "cancelada"
  );

  const totalRecebido = ativas.reduce(
    (soma, c) => soma + Number(c.recebido_liquido),
    0
  );

  const totalPendente = ativas.reduce(
    (soma, c) => soma + Number(c.saldo_pendente),
    0
  );

  const atrasadas = ativas.filter(
    (c) => c.status_financeiro === "atrasado"
  );

  const totalAtrasado = atrasadas.reduce(
    (soma, c) => soma + Number(c.saldo_pendente),
    0
  );

  const quantidadePendente = ativas.filter(
    (c) => Number(c.saldo_pendente) > 0
  ).length;

  const filtradas = cobrancas.filter((c) => {
    if (situacao === "todas") return true;

    if (situacao === "pendentes") {
      return (
        c.status_cobranca !== "cancelada" &&
        Number(c.saldo_pendente) > 0
      );
    }

    return c.status_financeiro === situacao;
  });

  return (
    <div className="space-y-8">

      {filtros.resultado === "sucesso" && (
        <div className="rounded-2xl border border-green-500/30 bg-green-500/10 p-5 font-semibold text-green-400">
          Recebimento registrado com sucesso.
        </div>
      )}

      {filtros.resultado === "erro" && (
        <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-5">
          <p className="font-bold text-red-400">
            Não foi possível registrar o pagamento.
          </p>

          <p className="mt-2 text-sm text-white/60">
            {filtros.erro}
          </p>
        </div>
      )}


      {/* FILTROS */}

      <form
        action="/financeiro/recebimentos"
        method="GET"
        className="rounded-2xl border border-white/10 bg-white/[0.04] p-6"
      >
        <div className="flex flex-col items-end gap-4 sm:flex-row">

          <div className="w-full sm:max-w-xs">
            <label className="mb-2 block text-sm text-white/60">
              Mês de referência
            </label>

            <input
              type="month"
              name="mes"
              min="2027-01"
              defaultValue={mes}
              required
              className="w-full rounded-xl border border-white/10 bg-[#151515] px-4 py-3 text-white [color-scheme:dark]"
            />
          </div>

          <div className="w-full sm:max-w-xs">
            <label className="mb-2 block text-sm text-white/60">
              Situação
            </label>

            <select
              name="situacao"
              defaultValue={situacao}
              className="w-full rounded-xl border border-white/10 bg-[#151515] px-4 py-3 text-white"
            >
              <option value="todas">Todas</option>
              <option value="pendentes">Em aberto</option>
              <option value="pago">Pagas</option>
              <option value="atrasado">Em atraso</option>
              <option value="parcial">Parciais</option>
              <option value="cancelada">Canceladas</option>
            </select>
          </div>

          <button
            type="submit"
            className="w-full rounded-xl bg-[#f47b20] px-6 py-3 font-bold text-black sm:w-auto"
          >
            Consultar
          </button>

        </div>
      </form>


      {/* INDICADORES */}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">

        <div className="rounded-2xl border border-[#f47b20]/30 bg-[#f47b20]/10 p-6">
          <p className="text-sm font-semibold text-[#f47b20]">
            Total a receber
          </p>

          <p className="mt-3 text-2xl font-black">
            {moeda(totalPendente)}
          </p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-6">
          <p className="text-sm text-white/60">
            Recebido líquido
          </p>

          <p className="mt-3 text-2xl font-black text-green-400">
            {moeda(totalRecebido)}
          </p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-6">
          <p className="text-sm text-white/60">
            Em atraso
          </p>

          <p className="mt-3 text-2xl font-black text-red-400">
            {moeda(totalAtrasado)}
          </p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-6">
          <p className="text-sm text-white/60">
            Cobranças pendentes
          </p>

          <p className="mt-3 text-3xl font-black">
            {quantidadePendente}
          </p>
        </div>

      </div>

      <p className="text-xs text-white/40">
        Indicadores das cobranças mensais não canceladas
        na competência selecionada.
      </p>


      {/* LISTA DE COBRANCAS */}

      <h3 className="text-2xl font-black">
        Cobranças mensais
      </h3>

      {cobrancas.length === 0 ? (

        <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-10 text-center">

          <h4 className="text-xl font-bold">
            Nenhuma cobrança gerada neste mês
          </h4>

          <p className="mx-auto mt-3 max-w-xl text-sm text-white/50">
            As cobranças aparecerão aqui após a geração
            das mensalidades.
          </p>

          <Link
            href={`/financeiro/mensalidades?mes=${mes}`}
            className="mt-6 inline-block rounded-xl bg-[#f47b20] px-6 py-3 font-bold text-black"
          >
            Consultar mensalidades
          </Link>

        </div>

      ) : filtradas.length === 0 ? (

        <div className="rounded-2xl border border-white/10 p-8 text-center text-white/50">
          Nenhuma cobrança corresponde ao filtro selecionado.
        </div>

      ) : (

        <div className="grid gap-4 lg:grid-cols-2">

          {filtradas.map((c) => {
            const status = estiloSituacao(c, hoje);

            return (
              <article
                key={c.cobranca_id}
                className="rounded-2xl border border-white/10 bg-white/[0.04] p-6"
              >

                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h4 className="text-xl font-black">
                      {c.cliente}
                    </h4>

                    <p className="mt-2 text-sm text-white/40">
                      Vencimento:{" "}
                      {dataBrasileira(c.vencimento)}
                    </p>

                    <p className="mt-1 text-xs text-white/40">
                      {c.tipo === "escolinha"
                        ? "Escolinha"
                        : "Mensalista"}
                    </p>
                  </div>

                  <span
                    className={`rounded-full px-3 py-1.5 text-xs font-semibold ${status.classe}`}
                  >
                    {status.texto}
                  </span>
                </div>


                <div className="mt-6 space-y-3 border-t border-white/10 pt-4 text-sm">

                  <div className="flex justify-between">
                    <span className="text-white/50">
                      Valor integral
                    </span>

                    <span>{moeda(c.valor_integral)}</span>
                  </div>

                  <div className="flex justify-between">
                    <span className="text-white/50">
                      Desconto previsto
                    </span>

                    <span className="text-green-400">
                      {moeda(c.desconto_previsto)}
                    </span>
                  </div>

                  {Number(c.desconto_perdido) > 0 && (
                    <div className="flex justify-between text-red-400">
                      <span>Desconto perdido</span>
                      <span>
                        {moeda(c.desconto_perdido)}
                      </span>
                    </div>
                  )}

                  <div className="flex justify-between">
                    <span className="font-semibold">
                      Valor devido atualizado
                    </span>

                    <span className="font-semibold">
                      {moeda(c.valor_atual)}
                    </span>
                  </div>

                  <div className="flex justify-between">
                    <span className="text-white/50">
                      Total recebido
                    </span>

                    <span className="font-semibold text-green-400">
                      {moeda(c.recebido_liquido)}
                    </span>
                  </div>

                </div>

                <div className="mt-5 flex items-center justify-between border-t border-white/10 pt-5">

                  <p className="font-semibold">
                    Saldo pendente
                  </p>

                  <p className="text-2xl font-black text-[#f47b20]">
                    {moeda(c.saldo_pendente)}
                  </p>

                </div>

                {c.status_cobranca === "aberta" &&
                  Number(c.saldo_pendente) > 0 &&
                  hoje >= "2027-01-01" && (

                    <FormularioPagamento
                      cobranca={c}
                      mes={mes}
                      hoje={hoje}
                    />

                  )}

              </article>
            );
          })}

        </div>

      )}

    </div>
  );
}


// PAGINA PRINCIPAL

export default function RecebimentosPage({
  searchParams,
}: {
  searchParams: Filtros;
}) {
  return (
    <main className="min-h-screen bg-[#0b0b0b] text-white">

      <header className="border-b border-white/10">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-5">

          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-[#f47b20]">
              Arena Sport & Bar
            </p>

            <h1 className="mt-1 text-xl font-black">
              Financeiro
            </h1>
          </div>

          <div className="flex flex-wrap gap-2">

            <Link
              href="/financeiro/mensalidades"
              className="rounded-lg border border-white/10 px-4 py-2 text-sm hover:border-[#f47b20]/60"
            >
              Mensalidades
            </Link>

            <Link
              href="/financeiro"
              className="rounded-lg border border-white/10 px-4 py-2 text-sm hover:border-[#f47b20]/60"
            >
              ← Financeiro
            </Link>

          </div>

        </div>
      </header>

      <section className="mx-auto max-w-7xl px-6 py-12">

        <div className="mb-8">
          <h2 className="text-3xl font-black tracking-tight sm:text-5xl">
            Contas a receber
          </h2>

          <p className="mt-3 text-white/50">
            Acompanhe pagamentos, vencimentos e
            pendências dos contratos mensais.
          </p>
        </div>

        <Suspense
          fallback={
            <div className="py-20 text-center text-white/40">
              Carregando recebimentos...
            </div>
          }
        >
          <ConteudoRecebimentos
            searchParams={searchParams}
          />
        </Suspense>

      </section>

    </main>
  );
}
