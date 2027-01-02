import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export type ReagendamentoFixo = {
  reserva_original_id: number;
  reserva_nova_id: number;
  data_original: string;
  nova_data: string;
  novo_inicio: string;
  novo_fim: string;
  valor_diaria: number | string;
};

type Contexto = {
  reservaId: number;
  cliente: string;
  data: string;
  horaInicio: string;
  horaFim: string;
  valor: number | string | null;
  hoje: string;
  espaco: string;
  busca: string;
  reagendado: boolean;
};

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

  if (
    h < 0 ||
    h > 23 ||
    m < 0 ||
    m > 59
  ) {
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

  if (
    minutosInicio === null ||
    minutosFim === null
  ) {
    return null;
  }

  const fimNormalizado =
    minutosFim === 0
      ? 1440
      : minutosFim;

  const duracao =
    fimNormalizado - minutosInicio;

  return duracao > 0
    ? duracao
    : null;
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
    novaData ??
    String(form.get("data_atual") ?? "");

  const espaco =
    String(form.get("espaco") ?? "");

  const busca =
    String(form.get("busca") ?? "")
      .slice(0, 200);

  if (dataValida(data)) {
    query.set("semana", data);
  }

  if (
    espaco === "campo" ||
    espaco === "area"
  ) {
    query.set("espaco", espaco);
  }

  if (busca) {
    query.set("busca", busca);
  }

  query.set("retorno_fixo", retorno);

  return `/agenda?${query.toString()}`;
}

function identificarErro(
  mensagem: string,
  codigo?: string
) {
  if (
    mensagem.includes("horário está ocupado") ||
    codigo === "23P01"
  ) {
    return "horario_ocupado";
  }

  if (
    mensagem.includes("quatro horas") ||
    mensagem.includes("prazo de reagendamento expirou")
  ) {
    return "prazo_encerrado";
  }

  if (
    mensagem.includes("reserva foi alterada") ||
    mensagem.includes("reserva original foi alterada")
  ) {
    return "reserva_desatualizada";
  }

  if (
    mensagem.includes("campo está fechado") ||
    mensagem.includes("campo estará fechado")
  ) {
    return "campo_fechado";
  }

  if (mensagem.includes("domingos")) {
    return "domingo";
  }

  if (
    mensagem.includes("horário passado") ||
    mensagem.includes("já começou")
  ) {
    return "horario_passado";
  }

  if (
    mensagem.includes("condição de cancelamento mudou") ||
    mensagem.includes("condição do jogo mudou")
  ) {
    return "condicao_mudou";
  }

  if (
    mensagem.includes("conferência") ||
    mensagem.includes("pagamento vinculado")
  ) {
    return "conferencia_financeira";
  }

  if (codigo === "42501") {
    return "acesso_restrito";
  }

  return "erro_operacao";
}

async function operarJogoFixo(form: FormData) {
  "use server";

  const reserva = Number(
    form.get("reserva_id")
  );

  const dataAtual = String(
    form.get("data_atual") ?? ""
  );

  const inicioAtual = String(
    form.get("inicio_atual") ?? ""
  );

  const fimAtual = String(
    form.get("fim_atual") ?? ""
  );

  const acao = String(
    form.get("acao") ?? ""
  );

  const reagendado =
    form.get("reagendado") === "sim";

  const motivo =
    String(form.get("motivo") ?? "")
      .trim()
      .slice(0, 500) || null;

  if (
    !Number.isSafeInteger(reserva) ||
    reserva <= 0 ||
    !dataValida(dataAtual) ||
    dataAtual < "2027-01-01" ||
    !["reagendamento", "cancelamento"].includes(
      acao
    ) ||
    form.get("confirmar") !== "sim"
  ) {
    redirect(urlRetorno(form, "invalido"));
  }

  const duracao = calcularDuracao(
    inicioAtual,
    fimAtual
  );

  if (duracao === null) {
    redirect(urlRetorno(form, "invalido"));
  }

  if (
    acao === "cancelamento" &&
    !reagendado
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
    !["administrador", "funcionario"].includes(
      perfil
    )
  ) {
    redirect(
      urlRetorno(form, "acesso_restrito")
    );
  }

  // REAGENDAR UM JOGO FIXO

  if (acao === "reagendamento") {

    const novaData = String(
      form.get("nova_data") ?? ""
    );

    const novoInicio = String(
      form.get("novo_inicio") ?? ""
    );

    const minutosInicio =
      horaEmMinutos(novoInicio);

    if (
      !dataValida(novaData) ||
      novaData < "2027-01-01" ||
      novaData > "2100-12-31" ||
      minutosInicio === null
    ) {
      redirect(urlRetorno(form, "invalido"));
    }

    const minutosFim =
      minutosInicio + duracao;

    if (minutosFim > 1440) {
      redirect(
        urlRetorno(form, "duracao_invalida")
      );
    }

    const novoFim =
      formatarHora(minutosFim);

    if (
      novaData === dataAtual &&
      novoInicio === inicioAtual &&
      novoFim === fimAtual
    ) {
      redirect(
        urlRetorno(form, "mesmo_horario")
      );
    }

    const resposta = reagendado

      ? await supabase.rpc(
          "reservas_operar_fixo_reagendado",
          {
            p_reserva_id: reserva,
            p_data_atual: dataAtual,
            p_inicio_atual: inicioAtual,
            p_fim_atual: fimAtual,
            p_acao: "reagendamento",
            p_nova_data: novaData,
            p_novo_inicio: novoInicio,
            p_novo_fim: novoFim,
            p_dispensa_esperada: null,
            p_motivo: motivo,
          }
        )

      : await supabase.rpc(
          "reservas_reagendar_jogo_fixo",
          {
            p_reserva_id: reserva,
            p_data_original: dataAtual,
            p_inicio_original: inicioAtual,
            p_fim_original: fimAtual,
            p_nova_data: novaData,
            p_novo_inicio: novoInicio,
            p_novo_fim: novoFim,
            p_motivo: motivo,
          }
        );

    if (
      resposta.error ||
      resposta.data?.sucesso !== true
    ) {

      redirect(
        urlRetorno(
          form,
          identificarErro(
            resposta.error?.message ?? "",
            resposta.error?.code
          )
        )
      );

    }

    revalidatePath("/agenda");
    revalidatePath("/agenda/horarios-livres");
    revalidatePath("/financeiro");
    revalidatePath("/financeiro/recebimentos");
    revalidatePath("/reservas/canceladas");

    redirect(
      urlRetorno(
        form,
        "reagendado",
        novaData
      )
    );
  }

  // CANCELAR UM JOGO JÁ REAGENDADO

  const dispensa =
    String(form.get("dispensa") ?? "");

  if (
    dispensa !== "true" &&
    dispensa !== "false"
  ) {
    redirect(urlRetorno(form, "invalido"));
  }

  const { data: resultado, error } =
    await supabase.rpc(
      "reservas_operar_fixo_reagendado",
      {
        p_reserva_id: reserva,

        p_data_atual: dataAtual,

        p_inicio_atual: inicioAtual,

        p_fim_atual: fimAtual,

        p_acao: "cancelamento",

        p_dispensa_esperada:
          dispensa === "true",

        p_motivo: motivo,
      }
    );

  if (
    error ||
    resultado?.sucesso !== true
  ) {

    redirect(
      urlRetorno(
        form,
        identificarErro(
          error?.message ?? "",
          error?.code
        )
      )
    );

  }

  revalidatePath("/agenda");
  revalidatePath("/agenda/horarios-livres");
  revalidatePath("/financeiro");
  revalidatePath("/financeiro/recebimentos");
  revalidatePath("/reservas/canceladas");

  redirect(
    urlRetorno(
      form,
      resultado.dispensa_cobranca
        ? "cancelado_antecipado"
        : "cancelado_tardio"
    )
  );
}

const mensagens: Record<
  string,
  {
    sucesso: boolean;
    texto: string;
  }
> = {

  reagendado: {
    sucesso: true,
    texto:
      "Jogo reagendado com sucesso. O horário anterior foi liberado e as próximas semanas permanecem reservadas.",
  },

  cancelado_antecipado: {
    sucesso: true,
    texto:
      "Jogo reagendado cancelado. A diária foi dispensada e a reserva semanal foi preservada.",
  },

  cancelado_tardio: {
    sucesso: true,
    texto:
      "Jogo reagendado cancelado fora do prazo. A diária permanece devida.",
  },

  horario_ocupado: {
    sucesso: false,
    texto:
      "O novo horário está ocupado. Escolha outro horário disponível.",
  },

  prazo_encerrado: {
    sucesso: false,
    texto:
      "O reagendamento exige antecedência mínima de quatro horas.",
  },

  reserva_desatualizada: {
    sucesso: false,
    texto:
      "A reserva foi alterada. Atualize a agenda e tente novamente.",
  },

  campo_fechado: {
    sucesso: false,
    texto:
      "O campo está fechado em uma das datas selecionadas.",
  },

  domingo: {
    sucesso: false,
    texto:
      "Não são permitidos reagendamentos aos domingos.",
  },

  horario_passado: {
    sucesso: false,
    texto:
      "O horário informado já passou ou o jogo já começou.",
  },

  conferencia_financeira: {
    sucesso: false,
    texto:
      "Esta operação necessita de conferência financeira pela administração.",
  },

  condicao_mudou: {
    sucesso: false,
    texto:
      "A condição do jogo mudou. Confira os dados novamente.",
  },

  acesso_restrito: {
    sucesso: false,
    texto:
      "Você não possui autorização para esta operação.",
  },

  duracao_invalida: {
    sucesso: false,
    texto:
      "O horário escolhido ultrapassa a meia-noite. Escolha um horário inicial mais cedo.",
  },

  mesmo_horario: {
    sucesso: false,
    texto:
      "Selecione uma nova data ou horário.",
  },

  invalido: {
    sucesso: false,
    texto:
      "Dados ou confirmação inválidos.",
  },

  erro_operacao: {
    sucesso: false,
    texto:
      "Não foi possível concluir a operação. Confira os dados ou procure a administração.",
  },

};

export function MensagemReagendamentoFixo({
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

  const mensagem =
    mensagens[retorno];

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

function CamposFixo({
  contexto,
}: {
  contexto: Contexto;
}) {

  return (
    <>

      <input
        type="hidden"
        name="reserva_id"
        value={contexto.reservaId}
      />

      <input
        type="hidden"
        name="data_atual"
        value={contexto.data}
      />

      <input
        type="hidden"
        name="inicio_atual"
        value={contexto.horaInicio.slice(0, 5)}
      />

      <input
        type="hidden"
        name="fim_atual"
        value={contexto.horaFim.slice(0, 5)}
      />

      <input
        type="hidden"
        name="reagendado"
        value={
          contexto.reagendado
            ? "sim"
            : "nao"
        }
      />

      <input
        type="hidden"
        name="espaco"
        value={contexto.espaco}
      />

      <input
        type="hidden"
        name="busca"
        value={contexto.busca}
      />

    </>
  );
}

export function OperacoesReagendamentoFixo(
  contexto: Contexto
) {

  const {

    cliente,

    data,

    horaInicio,

    horaFim,

    valor,

    hoje,

    reagendado,

  } = contexto;


  const inicio = new Date(
    `${data}T${horaInicio.slice(0, 5)}:00-05:00`
  ).getTime();


  const agora = Date.now();


  const duracao = calcularDuracao(
    horaInicio.slice(0, 5),
    horaFim.slice(0, 5)
  );


  if (
    !Number.isFinite(inicio) ||
    inicio <= agora ||
    data < "2027-01-01" ||
    duracao === null ||
    Number(valor ?? 0) <= 0
  ) {
    return null;
  }


  const antecipado =
    inicio - agora >= 4 * 60 * 60 * 1000;


  return (

    <div className="mt-4 space-y-3 border-t border-white/10 pt-3">

      {antecipado ? (

        <details className="rounded-xl border border-[#f47b20]/30 bg-orange-500/5 p-3">

          <summary className="cursor-pointer text-sm font-bold text-[#f47b20]">

            {reagendado
              ? "Reagendar jogo novamente"
              : "Reagendar somente este jogo"}

          </summary>

          <form
            action={operarJogoFixo}
            className="mt-4 space-y-4"
          >

            <CamposFixo contexto={contexto} />

            <input
              type="hidden"
              name="acao"
              value="reagendamento"
            />

            <div className="space-y-2 rounded-xl border border-white/10 bg-black/20 p-4">

              <p className="font-bold text-white">
                {cliente}
              </p>

              <p className="text-sm text-white/60">

                Horário atual: {dataBR(data)}
                {" · "}
                {horaInicio.slice(0, 5)}
                {" – "}
                {horaFim.slice(0, 5)}

              </p>

              <p className="text-sm text-white/60">

                Duração:{" "}

                <strong className="text-white">
                  {formatarDuracao(duracao)}
                </strong>

              </p>

              <p className="text-sm text-white/60">

                Valor da diária:{" "}

                <strong className="text-[#f47b20]">
                  {moeda(valor)}
                </strong>

              </p>

            </div>

            <div className="rounded-lg border border-green-500/30 bg-green-500/10 p-3 text-sm text-green-400">

              Reagendamento permitido.
              As próximas semanas permanecerão reservadas.
              Não será exigido um novo sinal.

            </div>

            <label className="block text-sm text-white/60">

              Nova data

              <input
                type="date"
                name="nova_data"
                min={hoje}
                max="2100-12-31"
                defaultValue={data}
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
              para preservar a duração de{" "}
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

              Confirmo o reagendamento somente deste jogo,
              preservando a reserva semanal.

            </label>

            <button
              type="submit"
              className="w-full rounded-lg bg-[#f47b20] px-4 py-3 text-sm font-black text-black"
            >

              Confirmar reagendamento

            </button>

          </form>

        </details>

      ) : (

        <p className="rounded-lg border border-yellow-500/20 bg-yellow-500/5 p-3 text-xs text-yellow-400">

          Prazo de reagendamento encerrado.
          A antecedência mínima é de quatro horas.

        </p>

      )}


      {reagendado && (

        <details className="rounded-xl border border-red-500/20 p-3">

          <summary className="cursor-pointer text-sm font-bold text-red-400">

            Cancelar jogo reagendado

          </summary>

          <form
            action={operarJogoFixo}
            className="mt-4 space-y-3"
          >

            <CamposFixo contexto={contexto} />

            <input
              type="hidden"
              name="acao"
              value="cancelamento"
            />

            <input
              type="hidden"
              name="dispensa"
              value={String(antecipado)}
            />

            <div
              className={`rounded-lg border p-3 text-sm ${
                antecipado
                  ? "border-green-500/30 bg-green-500/10 text-green-400"
                  : "border-yellow-500/30 bg-yellow-500/10 text-yellow-400"
              }`}
            >

              {antecipado

                ? "Cancelamento antecipado: dispensado do pagamento, salvo necessidade de conferência de valores já recebidos."

                : "Cancelamento tardio: a diária permanece integralmente devida."}

            </div>

            <p className="text-xs text-white/50">

              O cancelamento libera apenas este horário.
              A reserva fixa das próximas semanas será preservada.

            </p>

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

              Confirmo o cancelamento deste jogo
              e suas condições financeiras.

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

    </div>

  );
}
