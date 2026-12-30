import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { Suspense } from "react";

import { createClient } from "@/lib/supabase/server";

const INICIO_FINANCEIRO = "2027-01";

type Mensalidade = {
  contrato_id: number;
  cliente: string;
  tipo: string;
  competencia: string;
  vencimento: string | null;
  valor_integral: number | string;
  desconto: number | string;
  mensalidade: number | string;
  regra_desconto: string;
  situacao: string;
};

type Filtros = Promise<{
  mes?: string | string[];
  resultado?: string | string[];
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

function mesAtual() {
  const partes = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Rio_Branco",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(new Date());

  const ano = partes.find((p) => p.type === "year")?.value;
  const mes = partes.find((p) => p.type === "month")?.value;

  return `${ano}-${mes}`;
}

function mesValido(mes: string) {
  return (
    /^\d{4}-(0[1-9]|1[0-2])$/.test(mes) &&
    mes >= INICIO_FINANCEIRO
  );
}

function nomeMes(mes: string) {
  const data = new Date(`${mes}-01T12:00:00Z`);

  const texto = new Intl.DateTimeFormat("pt-BR", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(data);

  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

function descricaoDesconto(regra: string) {
  if (regra === "pontualidade") {
    return "Desconto por pontualidade";
  }

  if (regra === "permanente") {
    return "Desconto permanente";
  }

  return "Sem desconto";
}

function estiloSituacao(situacao: string) {
  if (situacao === "pronto_para_gerar") {
    return {
      texto: "Pronto para gerar",
      classe: "bg-green-500/10 text-green-400",
    };
  }

  if (situacao === "cobranca_existente") {
    return {
      texto: "Cobrança gerada",
      classe: "bg-blue-500/10 text-blue-400",
    };
  }

  return {
    texto: "Vencimento a definir",
    classe: "bg-yellow-500/10 text-yellow-400",
  };
}


// GERACAO DAS MENSALIDADES

async function gerarMensalidades(formData: FormData) {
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

  const mes = String(formData.get("mes") ?? "");
  const confirmar = formData.get("confirmar");

  if (!mesValido(mes)) {
    redirect("/financeiro/mensalidades");
  }

  const destino = `/financeiro/mensalidades?mes=${mes}`;

  if (confirmar !== "sim") {
    redirect(`${destino}&resultado=confirmacao`);
  }

  if (mes !== mesAtual()) {
    redirect(`${destino}&resultado=periodo`);
  }

  const { error } = await supabase.rpc(
    "financeiro_gerar_mensalidades",
    {
      p_competencia: `${mes}-01`,
    }
  );

  if (error) {
    console.error("Erro ao gerar mensalidades:", error.message);

    redirect(`${destino}&resultado=erro`);
  }

  revalidatePath("/financeiro");
  revalidatePath("/financeiro/mensalidades");

  redirect(`${destino}&resultado=sucesso`);
}


// CONTEUDO DA PAGINA

async function ConteudoMensalidades({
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

  const mesInformado =
    typeof filtros.mes === "string" ? filtros.mes : "";

  const atual = mesAtual();

  const mesPadrao =
    atual < INICIO_FINANCEIRO
      ? INICIO_FINANCEIRO
      : atual;

  const mes = mesValido(mesInformado)
    ? mesInformado
    : mesPadrao;

  const { data, error } = await supabase.rpc(
    "financeiro_prever_mensalidades",
    {
      p_competencia: `${mes}-01`,
    }
  );

  if (error) {
    return (
      <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-6">
        <h3 className="font-bold text-red-300">
          Não foi possível consultar as mensalidades.
        </h3>

        <p className="mt-2 text-sm text-red-200/70">
          {error.message}
        </p>
      </div>
    );
  }

  const mensalidades = (data ?? []) as Mensalidade[];

  const receitaPrevista = mensalidades.reduce(
    (total, item) => total + Number(item.mensalidade),
    0
  );

  const valorIntegral = mensalidades.reduce(
    (total, item) => total + Number(item.valor_integral),
    0
  );

  const descontos = mensalidades.reduce(
    (total, item) => total + Number(item.desconto),
    0
  );

  const prontas = mensalidades.filter(
    (item) => item.situacao === "pronto_para_gerar"
  );

  const pendentes = mensalidades.filter(
    (item) => item.situacao === "vencimento_a_definir"
  ).length;

  const existentes = mensalidades.filter(
    (item) => item.situacao === "cobranca_existente"
  ).length;

  const valorAGerar = prontas.reduce(
    (total, item) => total + Number(item.mensalidade),
    0
  );

  const podeGerar =
    mes === atual &&
    atual >= INICIO_FINANCEIRO &&
    pendentes === 0 &&
    prontas.length > 0;

  return (
    <div className="space-y-8">

      {filtros.resultado === "sucesso" &&
        existentes > 0 && (
        <div className="rounded-2xl border border-green-500/30 bg-green-500/10 p-5">
          <p className="font-bold text-green-400">
            Geração concluída.
          </p>

          <p className="mt-2 text-sm text-white/60">
            Existem {existentes} cobranças cadastradas
            para este mês.
          </p>
        </div>
      )}

      {filtros.resultado === "erro" && (
        <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-5">
          <p className="font-bold text-red-400">
            Não foi possível gerar as mensalidades.
          </p>

          <p className="mt-2 text-sm text-white/60">
            Confira os contratos e tente novamente.
          </p>
        </div>
      )}

      {filtros.resultado === "confirmacao" && (
        <div className="rounded-2xl border border-yellow-500/30 bg-yellow-500/10 p-5 text-yellow-400">
          Confirme a conferência dos valores e vencimentos.
        </div>
      )}

      {filtros.resultado === "periodo" && (
        <div className="rounded-2xl border border-yellow-500/30 bg-yellow-500/10 p-5 text-yellow-400">
          A geração está disponível apenas para o mês atual.
        </div>
      )}


      <form
        action="/financeiro/mensalidades"
        method="GET"
        className="rounded-2xl border border-white/10 bg-white/[0.04] p-6"
      >
        <label
          htmlFor="mes"
          className="mb-3 block text-sm font-semibold text-white/60"
        >
          Mês de referência
        </label>

        <div className="flex flex-col gap-3 sm:flex-row">
          <input
            id="mes"
            name="mes"
            type="month"
            min="2027-01"
            required
            defaultValue={mes}
            className="w-full rounded-xl border border-white/10 bg-[#151515] px-4 py-3 text-white outline-none focus:border-[#f47b20] [color-scheme:dark] sm:max-w-xs"
          />

          <button
            type="submit"
            className="rounded-xl bg-[#f47b20] px-6 py-3 font-bold text-black transition hover:opacity-90"
          >
            Consultar mês
          </button>
        </div>

        <p className="mt-4 text-sm font-semibold text-[#f47b20]">
          {nomeMes(mes)}
        </p>
      </form>


      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">

        <div className="rounded-2xl border border-[#f47b20]/30 bg-[#f47b20]/10 p-6">
          <p className="text-sm font-semibold text-[#f47b20]">
            Receita prevista
          </p>

          <p className="mt-3 text-2xl font-black sm:text-3xl">
            {moeda(receitaPrevista)}
          </p>

          <p className="mt-2 text-xs text-white/40">
            Considerando os descontos previstos.
          </p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-6">
          <p className="text-sm font-semibold text-white/60">
            Valor integral
          </p>

          <p className="mt-3 text-2xl font-black sm:text-3xl">
            {moeda(valorIntegral)}
          </p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-6">
          <p className="text-sm font-semibold text-white/60">
            Descontos previstos
          </p>

          <p className="mt-3 text-2xl font-black text-green-400 sm:text-3xl">
            {moeda(descontos)}
          </p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-6">
          <p className="text-sm font-semibold text-white/60">
            Contratos previstos
          </p>

          <p className="mt-3 text-3xl font-black">
            {mensalidades.length}
          </p>
        </div>

      </div>


      {mensalidades.length > 0 && (
        <div
          className={`rounded-2xl border p-5 ${
            pendentes > 0
              ? "border-yellow-500/20 bg-yellow-500/5"
              : "border-green-500/20 bg-green-500/5"
          }`}
        >
          <p
            className={`font-semibold ${
              pendentes > 0
                ? "text-yellow-400"
                : "text-green-400"
            }`}
          >
            {pendentes > 0
              ? `${pendentes} vencimento(s) a definir`
              : "Todos os vencimentos definidos"}
          </p>

          <p className="mt-2 text-sm text-white/50">
            {prontas.length} prontas para gerar ·{" "}
            {existentes} já existentes
          </p>
        </div>
      )}


      {/* GERACAO DE COBRANCAS */}

      <section className="rounded-2xl border border-white/10 bg-white/[0.04] p-6 sm:p-8">

        <h3 className="text-xl font-black">
          Gerar mensalidades
        </h3>

        <p className="mt-2 text-sm text-white/50">
          Crie as cobranças dos contratos referentes ao mês selecionado.
        </p>

        <div className="mt-6 grid gap-4 sm:grid-cols-2">

          <div className="rounded-xl bg-black/20 p-4">
            <p className="text-xs text-white/50">
              Cobranças a gerar
            </p>

            <p className="mt-2 text-2xl font-black">
              {prontas.length}
            </p>
          </div>

          <div className="rounded-xl bg-black/20 p-4">
            <p className="text-xs text-white/50">
              Valor previsto a gerar
            </p>

            <p className="mt-2 text-2xl font-black text-[#f47b20]">
              {moeda(valorAGerar)}
            </p>
          </div>

        </div>

        {podeGerar ? (
          <form
            action={gerarMensalidades}
            className="mt-6 space-y-4"
          >
            <input
              type="hidden"
              name="mes"
              value={mes}
            />

            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-white/10 p-4">
              <input
                type="checkbox"
                name="confirmar"
                value="sim"
                required
                className="mt-1 h-5 w-5 accent-[#f47b20]"
              />

              <span className="text-sm text-white/70">
                Conferi os valores e vencimentos e autorizo
                a geração das cobranças de {nomeMes(mes)}.
              </span>
            </label>

            <button
              type="submit"
              className="w-full rounded-xl bg-[#f47b20] px-6 py-3 font-bold text-black transition hover:opacity-90 sm:w-auto"
            >
              Gerar mensalidades do mês
            </button>
          </form>
        ) : (
          <div className="mt-6 space-y-3">

            {mes > atual ? (
              <p className="rounded-xl border border-yellow-500/20 bg-yellow-500/5 p-4 text-sm text-yellow-400">
                A geração será liberada no início de{" "}
                {nomeMes(mes)}.
              </p>
            ) : mes < atual ? (
              <p className="text-sm text-white/50">
                Período disponível apenas para consulta.
              </p>
            ) : pendentes > 0 ? (
              <p className="text-sm text-yellow-400">
                Existem vencimentos pendentes de definição.
              </p>
            ) : existentes > 0 && prontas.length === 0 ? (
              <p className="font-semibold text-green-400">
                Todas as cobranças deste mês já foram geradas.
              </p>
            ) : (
              <p className="text-sm text-white/40">
                Nenhuma mensalidade disponível para gerar.
              </p>
            )}

            <button
              type="button"
              disabled
              className="w-full cursor-not-allowed rounded-xl bg-white/10 px-6 py-3 font-bold text-white/30 sm:w-auto"
            >
              Gerar mensalidades do mês
            </button>

          </div>
        )}

      </section>


      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-2xl font-black">
          Prévia das mensalidades
        </h3>

        <span className="rounded-full bg-white/10 px-4 py-2 text-xs font-semibold text-white/60">
          {mensalidades.length} contratos
        </span>
      </div>


      {mensalidades.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-12 text-center text-white/40">
          Nenhum contrato previsto para este período.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">

          {mensalidades.map((item) => {
            const situacao = estiloSituacao(item.situacao);

            return (
              <article
                key={item.contrato_id}
                className="rounded-2xl border border-white/10 bg-white/[0.04] p-6"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h4 className="text-xl font-black">
                      {item.cliente}
                    </h4>

                    <div className="mt-3 flex flex-wrap gap-2">
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-semibold ${
                          item.tipo === "escolinha"
                            ? "bg-green-500/10 text-green-400"
                            : "bg-[#f47b20]/10 text-[#f47b20]"
                        }`}
                      >
                        {item.tipo === "escolinha"
                          ? "Escolinha"
                          : "Mensalista"}
                      </span>
                    </div>
                  </div>

                  <div className="text-right">
                    <p className="whitespace-nowrap text-xl font-black text-[#f47b20]">
                      {moeda(item.mensalidade)}
                    </p>

                    <p className="mt-1 text-xs text-white/40">
                      por mês
                    </p>
                  </div>
                </div>

                <div className="mt-6 space-y-3 border-t border-white/10 pt-4 text-sm">

                  <div className="flex justify-between gap-3">
                    <span className="text-white/40">
                      Vencimento
                    </span>

                    <span className="font-semibold">
                      {dataBrasileira(item.vencimento)}
                    </span>
                  </div>

                  <div className="flex justify-between gap-3">
                    <span className="text-white/40">
                      Valor integral
                    </span>

                    <span className="font-semibold">
                      {moeda(item.valor_integral)}
                    </span>
                  </div>

                  <div className="flex justify-between gap-3">
                    <span className="text-white/40">
                      Desconto previsto
                    </span>

                    <span className="font-semibold text-green-400">
                      {moeda(item.desconto)}
                    </span>
                  </div>

                  <p className="text-xs text-white/40">
                    {descricaoDesconto(item.regra_desconto)}
                  </p>

                </div>

                <div className="mt-5 border-t border-white/10 pt-4">
                  <span
                    className={`inline-block rounded-full px-3 py-1.5 text-xs font-semibold ${situacao.classe}`}
                  >
                    {situacao.texto}
                  </span>
                </div>
              </article>
            );
          })}

        </div>
      )}

      <div className="rounded-xl border border-white/10 p-4 text-sm text-white/40">
        A geração cria os registros de cobrança no sistema.
        Não realiza débitos, não registra recebimentos e
        não envia mensagens aos clientes.
      </div>

    </div>
  );
}


export default function MensalidadesPage({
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

          <Link
            href="/financeiro"
            className="rounded-lg border border-white/10 px-4 py-2 text-sm transition hover:border-[#f47b20]/60"
          >
            ← Financeiro
          </Link>

        </div>
      </header>

      <section className="mx-auto max-w-7xl px-6 py-12">

        <div className="mb-8">
          <h2 className="text-3xl font-black tracking-tight sm:text-5xl">
            Mensalidades
          </h2>

          <p className="mt-3 text-white/50">
            Consulte e gere as cobranças dos contratos mensais.
          </p>
        </div>

        <Suspense
          fallback={
            <div className="py-20 text-center text-white/40">
              Carregando mensalidades...
            </div>
          }
        >
          <ConteudoMensalidades
            searchParams={searchParams}
          />
        </Suspense>

      </section>
    </main>
  );
}
