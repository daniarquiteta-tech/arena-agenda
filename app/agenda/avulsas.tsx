import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { randomUUID } from "node:crypto";
import { createClient } from "@/lib/supabase/server";

export type Avulsa = {
  cobranca_id: number;
  reserva_id: number;
  cliente: string;
  data_jogo: string;
  hora_inicio: string;
  hora_fim: string;
  valor: number | string;
  sinal: number | string;
  recebido: number | string;
  saldo_pendente: number | string;
  status_financeiro: string;
  tipo_encerramento: string | null;
  valor_retido: number | string | null;
  valor_devolver: number | string | null;
  devolucao_pendente: boolean | null;
};

type Contexto = {
  hoje: string;
  administrador: boolean;
  espaco: string;
  busca: string;
};

const formasPagamento = [
  ["pix", "Pix"],
  ["dinheiro", "Dinheiro"],
  ["cartao_debito", "Cartão de débito"],
  ["cartao_credito", "Cartão de crédito"],
  ["transferencia", "Transferência"],
  ["outro", "Outro"],
];

const campoClasse =
  "w-full rounded-lg border border-white/10 bg-[#151515] p-3 text-sm text-white outline-none focus:border-[#f47b20]";

function moeda(valor: number | string | null) {
  return Number(valor ?? 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

function dataBR(data: string) {
  const [ano, mes, dia] = data.split("-");
  return `${dia}/${mes}/${ano}`;
}

function normalizar(texto: string) {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function dataValida(data: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) {
    return false;
  }

  const valor = new Date(`${data}T00:00:00Z`);

  return (
    Number.isFinite(valor.getTime()) &&
    valor.toISOString().slice(0, 10) === data
  );
}

function horaEmMinutos(hora: string): number | null {
  if (!/^\d{2}:\d{2}$/.test(hora)) {
    return null;
  }

  const [h, m] = hora.split(":").map(Number);

  if (h < 0 || h > 23 || m < 0 || m > 59) {
    return null;
  }

  return h * 60 + m;
}

function calcularDuracao(
  inicio: string,
  fim: string
): number | null {
  const minutosInicio = horaEmMinutos(inicio);
  const minutosFim = horaEmMinutos(fim);

  if (minutosInicio === null || minutosFim === null) {
    return null;
  }

  const fimNormalizado =
    minutosFim === 0 ? 1440 : minutosFim;

  const duracao = fimNormalizado - minutosInicio;

  return duracao > 0 ? duracao : null;
}

function formatarHora(minutos: number) {
  const normalizado = minutos % 1440;

  const h = Math.floor(normalizado / 60);
  const m = normalizado % 60;

  return (
    `${String(h).padStart(2, "0")}:` +
    String(m).padStart(2, "0")
  );
}

function formatarDuracao(minutos: number) {
  const horas = Math.floor(minutos / 60);
  const restante = minutos % 60;

  if (horas === 0) {
    return `${restante} min`;
  }

  if (restante === 0) {
    return `${horas}h`;
  }

  return `${horas}h${String(restante).padStart(2, "0")}`;
}

function urlRetorno(
  form: FormData,
  retorno: string,
  novaData?: string
) {
  const query = new URLSearchParams();

  const data =
    novaData ?? String(form.get("data_jogo") ?? "");

  const espaco = String(form.get("espaco") ?? "");

  const busca = String(form.get("busca") ?? "")
    .slice(0, 200);

  if (dataValida(data)) {
    query.set("semana", data);
  }

  if (espaco === "campo" || espaco === "area") {
    query.set("espaco", espaco);
  }

  if (busca) {
    query.set("busca", busca);
  }

  query.set("retorno_avulsa", retorno);

  return `/agenda?${query.toString()}`;
}

async function receberSaldo(form: FormData) {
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
    !formasPagamento.some((f) => f[0] === forma) ||
    !dataValida(data) ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      chave
    ) ||
    form.get("confirmar") !== "sim"
  ) {
    redirect(urlRetorno(form, "invalido"));
  }

  const supabase = await createClient();

  const { data: auth, error: erroAuth } =
    await supabase.auth.getClaims();

  if (erroAuth || !auth?.claims) {
    redirect("/auth/login");
  }

  const { data: resultado, error } =
    await supabase.rpc(
      "financeiro_receber_saldo_avulsa",
      {
        p_cobranca_id: cobranca,
        p_valor_esperado: valor,
        p_forma_pagamento: forma,
        p_data_recebimento: data,
        p_chave_idempotencia: chave,
        p_observacoes:
          String(form.get("observacoes") ?? "")
            .trim()
            .slice(0, 500) || null,
      }
    );

  if (error || resultado?.sucesso !== true) {
    redirect(urlRetorno(form, "erro_saldo"));
  }

  revalidatePath("/agenda");
  revalidatePath("/financeiro");
  revalidatePath("/financeiro/recebimentos");

  redirect(urlRetorno(form, "saldo_pago"));
}

async function reagendarAvulsa(form: FormData) {
  "use server";

  const reserva = Number(form.get("reserva_id"));

  const dataOriginal = String(
    form.get("data_jogo") ?? ""
  );

  const inicioOriginal = String(
    form.get("inicio_original") ?? ""
  );

  const fimOriginal = String(
    form.get("fim_original") ?? ""
  );

  const novaData = String(
    form.get("nova_data") ?? ""
  );

  const novoInicio = String(
    form.get("novo_inicio") ?? ""
  );

  const duracao = calcularDuracao(
    inicioOriginal,
    fimOriginal
  );

  const minutosInicio = horaEmMinutos(novoInicio);

  if (
    !Number.isSafeInteger(reserva) ||
    reserva <= 0 ||
    !dataValida(dataOriginal) ||
    !dataValida(novaData) ||
    novaData < "2027-01-01" ||
    novaData > "2100-12-31" ||
    duracao === null ||
    minutosInicio === null ||
    form.get("confirmar") !== "sim"
  ) {
    redirect(urlRetorno(form, "invalido"));
  }

  const minutosFim = minutosInicio + duracao;

  if (minutosFim > 1440) {
    redirect(urlRetorno(form, "duracao_invalida"));
  }

  const novoFim = formatarHora(minutosFim);

  if (
    novaData === dataOriginal &&
    novoInicio === inicioOriginal &&
    novoFim === fimOriginal
  ) {
    redirect(urlRetorno(form, "mesmo_horario"));
  }

  const supabase = await createClient();

  const { data: auth, error: erroAuth } =
    await supabase.auth.getClaims();

  if (erroAuth || !auth?.claims) {
    redirect("/auth/login");
  }

  const { data: perfil, error: erroPerfil } =
    await supabase.rpc("arena_perfil");

  if (
    erroPerfil ||
    !["administrador", "funcionario"].includes(perfil)
  ) {
    redirect(urlRetorno(form, "acesso_restrito"));
  }

  const { data: resultado, error } =
    await supabase.rpc(
      "reservas_reagendar_avulsa",
      {
        p_reserva_id: reserva,

        p_data_original: dataOriginal,

        p_inicio_original: inicioOriginal,

        p_fim_original: fimOriginal,

        p_nova_data: novaData,

        p_novo_inicio: novoInicio,

        p_novo_fim: novoFim,

        p_motivo:
          String(form.get("motivo") ?? "")
            .trim()
            .slice(0, 500) || null,
      }
    );

  if (error || resultado?.sucesso !== true) {
    const mensagem = error?.message ?? "";

    let retorno = "erro_reagendamento";

    if (
      mensagem.includes("horário está ocupado") ||
      error?.code === "23P01"
    ) {
      retorno = "horario_ocupado";
    } else if (
      mensagem.includes("quatro horas") ||
      mensagem.includes("prazo de reagendamento expirou")
    ) {
      retorno = "prazo_reagendamento";
    } else if (
      mensagem.includes("Esta reserva foi alterada")
    ) {
      retorno = "reserva_desatualizada";
    } else if (
      mensagem.includes("campo está fechado") ||
      mensagem.includes("campo estará fechado")
    ) {
      retorno = "campo_fechado";
    } else if (
      mensagem.includes("domingos")
    ) {
      retorno = "domingo_indisponivel";
    } else if (
      mensagem.includes("horário passado")
    ) {
      retorno = "horario_passado";
    } else if (
      error?.code === "42501"
    ) {
      retorno = "acesso_restrito";
    }

    redirect(urlRetorno(form, retorno));
  }

  revalidatePath("/agenda");
  revalidatePath("/agenda/horarios-livres");
  revalidatePath("/financeiro");
  revalidatePath("/financeiro/recebimentos");

  redirect(
    urlRetorno(form, "reagendada", novaData)
  );
}

async function encerrarAvulsa(form: FormData) {
  "use server";

  const reserva = Number(form.get("reserva_id"));

  const tipo = String(
    form.get("tipo_encerramento") ?? ""
  );

  if (
    !Number.isSafeInteger(reserva) ||
    reserva <= 0 ||
    ![
      "cancelamento_antecipado",
      "cancelamento_tardio",
      "nao_compareceu",
    ].includes(tipo) ||
    form.get("confirmar") !== "sim"
  ) {
    redirect(urlRetorno(form, "invalido"));
  }

  const supabase = await createClient();

  const { data: auth, error: erroAuth } =
    await supabase.auth.getClaims();

  if (erroAuth || !auth?.claims) {
    redirect("/auth/login");
  }

  const { data: perfil, error: erroPerfil } =
    await supabase.rpc("arena_perfil");

  if (
    erroPerfil ||
    !["administrador", "funcionario"].includes(perfil)
  ) {
    redirect(urlRetorno(form, "acesso_restrito"));
  }

  if (
    tipo === "nao_compareceu" &&
    perfil !== "administrador"
  ) {
    redirect(urlRetorno(form, "acesso_restrito"));
  }

  const { data: resultado, error } =
    await supabase.rpc(
      "financeiro_encerrar_reserva_avulsa",
      {
        p_reserva_id: reserva,

        p_tipo_esperado: tipo,

        p_motivo:
          String(form.get("motivo") ?? "")
            .trim()
            .slice(0, 500) || null,
      }
    );

  if (error || resultado?.sucesso !== true) {
    redirect(
      urlRetorno(
        form,
        error?.message?.includes(
          "condição de cancelamento mudou"
        )
          ? "condicao_mudou"
          : "erro_encerramento"
      )
    );
  }

  revalidatePath("/agenda");
  revalidatePath("/financeiro");
  revalidatePath("/reservas/canceladas");

  redirect(
    urlRetorno(
      form,
      resultado.devolucao_pendente
        ? "devolucao_pendente"
        : tipo === "nao_compareceu"
          ? "falta_registrada"
          : "cancelada"
    )
  );
}

async function registrarDevolucao(form: FormData) {
  "use server";

  const reserva = Number(form.get("reserva_id"));

  if (
    !Number.isSafeInteger(reserva) ||
    reserva <= 0 ||
    form.get("confirmar") !== "sim"
  ) {
    redirect(urlRetorno(form, "invalido"));
  }

  const supabase = await createClient();

  const { data: auth, error: erroAuth } =
    await supabase.auth.getClaims();

  if (erroAuth || !auth?.claims) {
    redirect("/auth/login");
  }

  const { data: perfil, error: erroPerfil } =
    await supabase.rpc("arena_perfil");

  if (erroPerfil || perfil !== "administrador") {
    redirect(urlRetorno(form, "acesso_restrito"));
  }

  const { data: resultado, error } =
    await supabase.rpc(
      "financeiro_registrar_devolucao_avulsa",
      {
        p_reserva_id: reserva,
      }
    );

  if (error || resultado?.sucesso !== true) {
    redirect(urlRetorno(form, "erro_devolucao"));
  }

  revalidatePath("/agenda");
  revalidatePath("/financeiro");
  revalidatePath("/financeiro/recebimentos");

  redirect(urlRetorno(form, "devolvido"));
}

const mensagens: Record<
  string,
  { sucesso: boolean; texto: string }
> = {
  saldo_pago: {
    sucesso: true,
    texto:
      "Saldo da reserva avulsa recebido com sucesso.",
  },

  reagendada: {
    sucesso: true,
    texto:
      "Jogo reagendado com sucesso! O horário anterior foi liberado e os valores recebidos foram preservados.",
  },

  cancelada: {
    sucesso: true,
    texto:
      "Reserva cancelada. Horário liberado e saldo restante dispensado.",
  },

  falta_registrada: {
    sucesso: true,
    texto:
      "Não comparecimento registrado. O sinal foi retido.",
  },

  devolucao_pendente: {
    sucesso: true,
    texto:
      "Reserva encerrada. Existe um valor pendente de devolução ao cliente. A devolução deverá ser realizada por um administrador.",
  },

  devolvido: {
    sucesso: true,
    texto:
      "Devolução registrada com sucesso.",
  },

  acesso_restrito: {
    sucesso: false,
    texto:
      "Você não possui autorização para realizar esta operação.",
  },

  invalido: {
    sucesso: false,
    texto:
      "Dados ou confirmação inválidos.",
  },

  erro_saldo: {
    sucesso: false,
    texto:
      "Não foi possível registrar o saldo. Confira os valores, a data e suas permissões.",
  },

  erro_encerramento: {
    sucesso: false,
    texto:
      "Não foi possível encerrar a reserva. Confira a situação e suas permissões.",
  },

  condicao_mudou: {
    sucesso: false,
    texto:
      "A condição de cancelamento mudou. Confira os dados novamente.",
  },

  erro_devolucao: {
    sucesso: false,
    texto:
      "Não foi possível registrar a devolução. Solicite conferência financeira.",
  },

  erro_reagendamento: {
    sucesso: false,
    texto:
      "Não foi possível reagendar o jogo. Confira os dados ou solicite auxílio à administração.",
  },

  horario_ocupado: {
    sucesso: false,
    texto:
      "O novo horário está ocupado. Escolha outro horário disponível.",
  },

  prazo_reagendamento: {
    sucesso: false,
    texto:
      "Reagendamentos exigem antecedência mínima de quatro horas. Procure a administração.",
  },

  reserva_desatualizada: {
    sucesso: false,
    texto:
      "Esta reserva foi alterada. Atualize a agenda e tente novamente.",
  },

  campo_fechado: {
    sucesso: false,
    texto:
      "O campo está fechado na data selecionada.",
  },

  domingo_indisponivel: {
    sucesso: false,
    texto:
      "Não são permitidos reagendamentos aos domingos.",
  },

  horario_passado: {
    sucesso: false,
    texto:
      "Selecione um horário futuro.",
  },

  duracao_invalida: {
    sucesso: false,
    texto:
      "A duração do jogo ultrapassa a meia-noite. Selecione um horário inicial mais cedo.",
  },

  mesmo_horario: {
    sucesso: false,
    texto:
      "Selecione uma nova data ou horário.",
  },
};

export function MensagemAvulsa({
  retorno,
}: {
  retorno?: string;
}) {
  if (
    !retorno ||
    !Object.prototype.hasOwnProperty.call(
      mensagens,
      retorno
    )
  ) {
    return null;
  }

  const mensagem = mensagens[retorno];

  return (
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
  );
}

function CamposAvulsa({
  avulsa,
  espaco,
  busca,
}: {
  avulsa: Avulsa;
  espaco: string;
  busca: string;
}) {
  return (
    <>
      <input
        type="hidden"
        name="reserva_id"
        value={avulsa.reserva_id}
      />

      <input
        type="hidden"
        name="cobranca_id"
        value={avulsa.cobranca_id}
      />

      <input
        type="hidden"
        name="data_jogo"
        value={avulsa.data_jogo}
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

export function PainelAvulsa({
  avulsa,
  erroFinanceiro,
  hoje,
  administrador,
  espaco,
  busca,
}: Contexto & {
  avulsa?: Avulsa;
  erroFinanceiro: boolean;
}) {
  if (erroFinanceiro || !avulsa) {
    return (
      <div className="mt-4 rounded-lg border border-yellow-500/30 bg-yellow-500/5 p-3 text-xs text-yellow-400">
        {erroFinanceiro
          ? "Controle financeiro temporariamente indisponível."
          : "Cobrança da avulsa não localizada. Solicite conferência ao administrador."}
      </div>
    );
  }

  if (avulsa.tipo_encerramento) {
    return (
      <div className="mt-4 text-xs text-yellow-400">
        Reserva encerrada. Consulte o histórico de avulsas.
      </div>
    );
  }

  const saldo = Number(avulsa.saldo_pendente);

  const statusPago =
    avulsa.status_financeiro === "pago";

  const statusAtrasado =
    avulsa.status_financeiro === "atrasado";

  const podeReceber =
    saldo > 0 &&
    avulsa.data_jogo <= hoje &&
    ["pendente", "parcial", "atrasado"].includes(
      avulsa.status_financeiro
    );

  const agora = Date.now();

  const inicio = new Date(
    `${avulsa.data_jogo}T${avulsa.hora_inicio.slice(0, 8)}-05:00`
  ).getTime();

  const horaFim = avulsa.hora_fim.slice(0, 8);

  let fim = new Date(
    `${avulsa.data_jogo}T${horaFim}-05:00`
  ).getTime();

  if (horaFim.startsWith("00:00")) {
    fim += 86400000;
  }

  const antecipado =
    inicio - agora >= 4 * 60 * 60 * 1000;

  const podeCancelar =
    Number.isFinite(inicio) &&
    agora < inicio;

  const duracao = calcularDuracao(
    avulsa.hora_inicio.slice(0, 5),
    avulsa.hora_fim.slice(0, 5)
  );

  const podeReagendar =
    Number.isFinite(inicio) &&
    antecipado &&
    duracao !== null &&
    ["pendente", "parcial", "pago"].includes(
      avulsa.status_financeiro
    );

  const podeRegistrarFalta =
    administrador &&
    Number.isFinite(fim) &&
    agora >= fim;

  return (
    <div className="mt-4 space-y-3 border-t border-white/10 pt-4">

      <div className="flex flex-wrap items-center justify-between gap-2">

        <span className="text-sm font-semibold text-white/60">
          Financeiro da reserva
        </span>

        <span
          className={`rounded-full px-3 py-1 text-xs font-bold ${
            statusPago
              ? "bg-green-500/10 text-green-400"
              : statusAtrasado
                ? "bg-red-500/10 text-red-400"
                : "bg-yellow-500/10 text-yellow-400"
          }`}
        >
          {statusPago
            ? "Pago"
            : statusAtrasado
              ? "Saldo atrasado"
              : "Sinal recebido"}
        </span>

      </div>

      <div className="space-y-3 rounded-xl bg-black/20 p-4">

        <div className="flex justify-between gap-3 text-sm">

          <span className="text-white/50">
            Valor total
          </span>

          <strong>
            {moeda(avulsa.valor)}
          </strong>

        </div>

        <div className="flex justify-between gap-3 text-sm">

          <span className="text-white/50">
            Sinal recebido
          </span>

          <strong className="text-green-400">
            {moeda(avulsa.sinal)}
          </strong>

        </div>

        <div className="flex justify-between gap-3 text-sm">

          <span className="text-white/50">
            Total recebido
          </span>

          <strong className="text-green-400">
            {moeda(avulsa.recebido)}
          </strong>

        </div>

        <div className="flex justify-between gap-3 border-t border-white/10 pt-3">

          <span className="text-sm text-white/60">
            Saldo a receber
          </span>

          <strong className="text-lg text-[#f47b20]">
            {moeda(avulsa.saldo_pendente)}
          </strong>

        </div>

      </div>

      {avulsa.data_jogo > hoje && saldo > 0 && (
        <p className="text-xs text-white/50">
          O saldo será recebido a partir do dia do jogo.
        </p>
      )}

      {podeReceber && (
        <details className="rounded-xl border border-[#f47b20]/30 bg-orange-500/5 p-3">

          <summary className="cursor-pointer text-sm font-bold text-[#f47b20]">
            Registrar pagamento do saldo
          </summary>

          <form
            action={receberSaldo}
            className="mt-4 space-y-4"
          >

            <CamposAvulsa
              avulsa={avulsa}
              espaco={espaco}
              busca={busca}
            />

            <input
              type="hidden"
              name="valor"
              value={avulsa.saldo_pendente}
            />

            <input
              type="hidden"
              name="chave_idempotencia"
              value={randomUUID()}
            />

            <p className="text-xl font-black text-[#f47b20]">
              {moeda(avulsa.saldo_pendente)}
            </p>

            <label className="block text-sm text-white/60">

              Forma de pagamento

              <select
                name="forma_pagamento"
                required
                defaultValue=""
                className={`mt-2 ${campoClasse}`}
              >

                <option disabled value="">
                  Selecionar
                </option>

                {formasPagamento.map(([valor, nome]) => (
                  <option key={valor} value={valor}>
                    {nome}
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
                  min={avulsa.data_jogo}
                  max={hoje}
                  defaultValue={hoje}
                  required
                  className={`mt-2 ${campoClasse} [color-scheme:dark]`}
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
                maxLength={500}
                rows={2}
                className={`mt-2 ${campoClasse}`}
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

              Confirmo que recebi o saldo integral.

            </label>

            <button
              type="submit"
              className="w-full rounded-lg bg-[#f47b20] px-4 py-3 text-sm font-black text-black"
            >
              Confirmar recebimento
            </button>

          </form>

        </details>
      )}

      {podeReagendar && duracao !== null && (
        <details className="rounded-xl border border-[#f47b20]/30 bg-orange-500/5 p-3">

          <summary className="cursor-pointer text-sm font-bold text-[#f47b20]">
            Reagendar jogo
          </summary>

          <form
            action={reagendarAvulsa}
            className="mt-4 space-y-4"
          >

            <CamposAvulsa
              avulsa={avulsa}
              espaco={espaco}
              busca={busca}
            />

            <input
              type="hidden"
              name="inicio_original"
              value={avulsa.hora_inicio.slice(0, 5)}
            />

            <input
              type="hidden"
              name="fim_original"
              value={avulsa.hora_fim.slice(0, 5)}
            />

            <div className="space-y-2 rounded-xl border border-white/10 bg-black/20 p-4">

              <p className="font-bold text-white">
                {avulsa.cliente}
              </p>

              <p className="text-sm text-white/60">
                Horário atual: {dataBR(avulsa.data_jogo)}
                {" · "}
                {avulsa.hora_inicio.slice(0, 5)}
                {" – "}
                {avulsa.hora_fim.slice(0, 5)}
              </p>

              <p className="text-sm text-white/60">

                Duração do jogo:{" "}

                <strong className="text-white">
                  {formatarDuracao(duracao)}
                </strong>

              </p>

              <p className="text-sm text-white/60">

                Valor preservado:{" "}

                <strong className="text-[#f47b20]">
                  {moeda(avulsa.valor)}
                </strong>

              </p>

              <p className="text-sm text-white/60">

                Total já recebido:{" "}

                <strong className="text-green-400">
                  {moeda(avulsa.recebido)}
                </strong>

              </p>

            </div>

            <div className="rounded-lg border border-green-500/30 bg-green-500/10 p-3 text-sm text-green-400">
              Reagendamento permitido.
              O valor contratado e os pagamentos
              já recebidos serão preservados.
            </div>

            <label className="block text-sm text-white/60">

              Nova data

              <input
                type="date"
                name="nova_data"
                min={hoje}
                max="2100-12-31"
                defaultValue={avulsa.data_jogo}
                required
                className={`mt-2 ${campoClasse} [color-scheme:dark]`}
              />

            </label>

            <label className="block text-sm text-white/60">

              Novo horário inicial

              <input
                type="time"
                name="novo_inicio"
                step={60}
                required
                className={`mt-2 ${campoClasse} [color-scheme:dark]`}
              />

            </label>

            <p className="text-xs leading-relaxed text-white/50">
              O horário final será calculado automaticamente
              para manter a duração original de{" "}
              {formatarDuracao(duracao)}.
              A disponibilidade será verificada ao confirmar.
            </p>

            <label className="block text-sm text-white/60">

              Motivo do reagendamento (opcional)

              <textarea
                name="motivo"
                rows={2}
                maxLength={500}
                className={`mt-2 ${campoClasse}`}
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

              Confirmo a mudança do jogo para a nova data
              e horário, com a liberação do horário anterior.

            </label>

            <button
              type="submit"
              className="w-full rounded-lg bg-[#f47b20] px-4 py-3 text-sm font-black text-black"
            >
              Confirmar reagendamento
            </button>

          </form>

        </details>
      )}

      {podeCancelar && !antecipado && (
        <p className="rounded-lg border border-yellow-500/20 bg-yellow-500/5 p-3 text-xs text-yellow-400">
          Prazo de reagendamento encerrado.
          Alterações exigem antecedência mínima de quatro horas.
          Procure a administração.
        </p>
      )}

      {podeCancelar && (
        <details className="rounded-xl border border-red-500/20 p-3">

          <summary className="cursor-pointer text-sm font-bold text-red-400">
            Cancelar reserva avulsa
          </summary>

          <form
            action={encerrarAvulsa}
            className="mt-4 space-y-3"
          >

            <CamposAvulsa
              avulsa={avulsa}
              espaco={espaco}
              busca={busca}
            />

            <input
              type="hidden"
              name="tipo_encerramento"
              value={
                antecipado
                  ? "cancelamento_antecipado"
                  : "cancelamento_tardio"
              }
            />

            <div className="rounded-lg border border-yellow-500/30 bg-yellow-500/10 p-3 text-sm text-yellow-400">

              {antecipado
                ? "Cancelamento antecipado. O valor recebido ficará pendente de devolução."
                : "Cancelamento tardio. O sinal será retido e o saldo dispensado. Eventuais valores excedentes ficarão pendentes de devolução."}

            </div>

            {!administrador && (

              <p className="text-xs text-white/60">
                O cancelamento libera o horário na agenda.
                Qualquer devolução de dinheiro deverá ser
                encaminhada a um administrador.
              </p>

            )}

            <label className="block text-sm text-white/60">

              Motivo (opcional)

              <textarea
                name="motivo"
                rows={2}
                maxLength={500}
                className={`mt-2 ${campoClasse}`}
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

              Confirmo o cancelamento e suas condições financeiras.

            </label>

            <button
              type="submit"
              className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm font-bold text-red-300"
            >
              Confirmar cancelamento
            </button>

          </form>

        </details>
      )}

      {podeRegistrarFalta && (
        <details className="rounded-xl border border-red-500/20 p-3">

          <summary className="cursor-pointer text-sm font-bold text-red-400">
            Registrar não comparecimento
          </summary>

          <form
            action={encerrarAvulsa}
            className="mt-4 space-y-3"
          >

            <CamposAvulsa
              avulsa={avulsa}
              espaco={espaco}
              busca={busca}
            />

            <input
              type="hidden"
              name="tipo_encerramento"
              value="nao_compareceu"
            />

            <p className="text-sm text-yellow-400">
              O sinal será retido. O saldo será dispensado.
              Se houver pagamento excedente, será registrada
              uma devolução pendente.
            </p>

            <label className="block text-sm text-white/60">

              Observações (opcional)

              <textarea
                name="motivo"
                rows={2}
                maxLength={500}
                className={`mt-2 ${campoClasse}`}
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

              Confirmo que o cliente não compareceu ao jogo.

            </label>

            <button
              type="submit"
              className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm font-bold text-red-300"
            >
              Confirmar não comparecimento
            </button>

          </form>

        </details>
      )}

    </div>
  );
}

export function HistoricoAvulsas({
  avulsas,
  administrador,
  espaco,
  busca,
}: {
  avulsas: Avulsa[];
  administrador: boolean;
  espaco: string;
  busca: string;
}) {
  if (espaco === "area") {
    return null;
  }

  const encerradas = avulsas.filter(
    (a) =>
      Boolean(a.tipo_encerramento) &&
      normalizar(a.cliente).includes(
        normalizar(busca)
      )
  );

  if (!encerradas.length) {
    return null;
  }

  const tipos: Record<string, string> = {
    cancelamento_antecipado:
      "Cancelamento antecipado",

    cancelamento_tardio:
      "Cancelamento tardio",

    nao_compareceu:
      "Não comparecimento",
  };

  return (
    <section className="space-y-4">

      <div>

        <h2 className="text-2xl font-black">
          Avulsas encerradas
        </h2>

        <p className="mt-2 text-sm text-white/50">
          Cancelamentos e não comparecimentos da semana.
        </p>

      </div>

      <div className="grid gap-4 md:grid-cols-2">

        {encerradas.map((avulsa) => (

          <div
            key={avulsa.cobranca_id}
            className="space-y-3 rounded-2xl border border-white/10 bg-[#151515] p-5"
          >

            <p className="text-xs font-semibold text-white/50">

              {dataBR(avulsa.data_jogo)}
              {" · "}
              {avulsa.hora_inicio.slice(0, 5)}
              {" – "}
              {avulsa.hora_fim.slice(0, 5)}

            </p>

            <h3 className="text-lg font-bold">
              {avulsa.cliente}
            </h3>

            <span className="inline-block rounded-full bg-red-500/10 px-3 py-1 text-xs font-semibold text-red-400">

              {tipos[avulsa.tipo_encerramento ?? ""] ??
                "Encerrada"}

            </span>

            {administrador && (
              <>

                <div className="space-y-2 border-t border-white/10 pt-3 text-sm">

                  <div className="flex justify-between gap-3">

                    <span className="text-white/50">
                      Valor retido
                    </span>

                    <strong className="text-green-400">
                      {moeda(avulsa.valor_retido)}
                    </strong>

                  </div>

                  <div className="flex justify-between gap-3">

                    <span className="text-white/50">

                      {avulsa.devolucao_pendente
                        ? "Devolução pendente"
                        : "Valor devolvido"}

                    </span>

                    <strong className="text-[#f47b20]">
                      {moeda(avulsa.valor_devolver)}
                    </strong>

                  </div>

                </div>

                {avulsa.devolucao_pendente && (

                  <details className="rounded-xl border border-yellow-500/30 bg-yellow-500/5 p-3">

                    <summary className="cursor-pointer text-sm font-bold text-yellow-400">
                      Registrar devolução
                    </summary>

                    <form
                      action={registrarDevolucao}
                      className="mt-4 space-y-3"
                    >

                      <CamposAvulsa
                        avulsa={avulsa}
                        espaco={espaco}
                        busca={busca}
                      />

                      <p className="text-xl font-black text-yellow-400">
                        {moeda(avulsa.valor_devolver)}
                      </p>

                      <p className="text-xs text-white/60">
                        Confirme somente após devolver
                        efetivamente o dinheiro ao cliente.
                        O aplicativo não realiza transferências
                        bancárias.
                      </p>

                      <label className="flex items-start gap-2 text-sm text-white/70">

                        <input
                          type="checkbox"
                          name="confirmar"
                          value="sim"
                          required
                          className="mt-1 accent-[#f47b20]"
                        />

                        Confirmo que devolvi o valor integral ao cliente.

                      </label>

                      <button
                        type="submit"
                        className="rounded-lg bg-[#f47b20] px-4 py-3 text-sm font-bold text-black"
                      >
                        Confirmar devolução
                      </button>

                    </form>

                  </details>

                )}

              </>
            )}

          </div>

        ))}

      </div>

    </section>
  );
}
