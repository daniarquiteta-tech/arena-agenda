"use client";

import { useEffect, useState } from "react";

type Intervalo = {
  inicio: number;
  fim: number;
};

type Dia = {
  nome: string;
  data: string;
  fechado: boolean;
  passado: boolean;
  horarios: Intervalo[];
};

type Propriedades = {
  dias: Dia[];
  periodo: string;
};

type Arte = {
  nome: string;
  url: string;
  arquivo: File;
};

const LARGURA = 1080;
const ALTURA = 1920;
const LARANJA = "#ff8a19";

const BASE =
  "/cards/" +
  encodeURIComponent(
    "Bola de futebol no gramado.png"
  );

const CONTATOS =
  "/cards/" +
  encodeURIComponent(
    "Card esportivo de reservas pelo WhatsApp.png"
  );

function formatarHorario(minutos: number) {
  const hora = Math.floor(minutos / 60) % 24;
  const minuto = minutos % 60;

  return (
    String(hora).padStart(2, "0") +
    ":" +
    String(minuto).padStart(2, "0")
  );
}

function carregarImagem(
  endereco: string
): Promise<HTMLImageElement> {

  return new Promise((resolve, reject) => {

    const imagem = new Image();

    imagem.onload = () => resolve(imagem);

    imagem.onerror = () =>
      reject(
        new Error(
          "Não foi possível carregar a arte-base."
        )
      );

    imagem.src = `${endereco}?v=${Date.now()}`;

  });

}

function criarCanvas() {

  const canvas = document.createElement("canvas");

  canvas.width = LARGURA;
  canvas.height = ALTURA;

  const ctx = canvas.getContext("2d");

  if (!ctx) {
    throw new Error(
      "Não foi possível criar a imagem."
    );
  }

  return { canvas, ctx };

}

function textoAjustado(
  ctx: CanvasRenderingContext2D,
  texto: string,
  x: number,
  y: number,
  larguraMaxima: number,
  tamanho: number,
  cor: string,
  peso = 700,
  alinhamento: CanvasTextAlign = "center"
) {

  let fonte = tamanho;

  ctx.font = `${peso} ${fonte}px "Arial Narrow", Arial, sans-serif`;

  while (
    ctx.measureText(texto).width > larguraMaxima &&
    fonte > 16
  ) {

    fonte -= 1;

    ctx.font = `${peso} ${fonte}px "Arial Narrow", Arial, sans-serif`;

  }

  ctx.fillStyle = cor;
  ctx.textAlign = alinhamento;
  ctx.textBaseline = "middle";

  ctx.fillText(
    texto,
    x,
    y,
    larguraMaxima
  );

}

function desenharRelogio(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  raio: number
) {

  ctx.save();

  ctx.strokeStyle = LARANJA;
  ctx.lineWidth = 3.4;
  ctx.lineCap = "round";

  ctx.beginPath();

  ctx.arc(
    x,
    y,
    raio,
    0,
    Math.PI * 2
  );

  ctx.stroke();

  ctx.beginPath();

  ctx.moveTo(
    x,
    y - raio * 0.55
  );

  ctx.lineTo(x, y);

  ctx.lineTo(
    x + raio * 0.48,
    y + raio * 0.28
  );

  ctx.stroke();

  ctx.restore();

}

function desenharCalendario(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number
) {

  ctx.save();

  ctx.fillStyle = LARANJA;

  ctx.beginPath();

  ctx.arc(
    x,
    y,
    23,
    0,
    Math.PI * 2
  );

  ctx.fill();

  ctx.strokeStyle = "#101010";
  ctx.lineWidth = 3;
  ctx.lineCap = "round";

  ctx.beginPath();

  ctx.roundRect(
    x - 13,
    y - 11,
    26,
    24,
    3
  );

  ctx.stroke();

  ctx.beginPath();

  ctx.moveTo(x - 7, y - 15);
  ctx.lineTo(x - 7, y - 7);

  ctx.moveTo(x + 7, y - 15);
  ctx.lineTo(x + 7, y - 7);

  ctx.moveTo(x - 12, y - 3);
  ctx.lineTo(x + 12, y - 3);

  ctx.stroke();

  ctx.fillStyle = "#101010";

  for (let linha = 0; linha < 2; linha++) {

    for (
      let coluna = 0;
      coluna < 3;
      coluna++
    ) {

      ctx.fillRect(
        x - 8 + coluna * 6,
        y + linha * 6,
        3,
        3
      );

    }

  }

  ctx.restore();

}

function desenharDia(
  ctx: CanvasRenderingContext2D,
  dia: Dia,
  indice: number
) {

  const coluna = indice % 3;
  const linha = Math.floor(indice / 3);

  const x = 48 + coluna * 332;
  const y = 824 + linha * 324;

  const largura = 320;
  const altura = 310;

  const eixoIcones = x + 35;
  const eixoTextos = x + 65;
  const larguraTexto = largura - 78;

  const ativo =
    !dia.fechado &&
    !dia.passado &&
    dia.horarios.length > 0;

  ctx.save();

  ctx.shadowColor = ativo
    ? "#ff7900"
    : "transparent";

  ctx.shadowBlur = ativo ? 17 : 0;

  ctx.beginPath();

  ctx.roundRect(
    x,
    y,
    largura,
    altura,
    20
  );

  ctx.fillStyle = "#080808";
  ctx.fill();

  ctx.strokeStyle = ativo
    ? "#ff9c38"
    : "#625444";

  ctx.lineWidth = 3;

  ctx.stroke();

  ctx.shadowBlur = 0;

  ctx.beginPath();

  ctx.roundRect(
    x + 12,
    y + 12,
    largura - 24,
    46,
    23
  );

  ctx.fillStyle = "#101010";

  ctx.fill();

  ctx.strokeStyle = ativo
    ? LARANJA
    : "#666666";

  ctx.lineWidth = 1.5;

  ctx.stroke();

  desenharCalendario(
    ctx,
    eixoIcones,
    y + 35
  );

  const nomeDia = dia.nome
    .replace("-feira", "")
    .toUpperCase();

  // Nome do dia em branco e com destaque.

  textoAjustado(
    ctx,
    nomeDia,
    eixoTextos,
    y + 35,
    161,
    30,
    "#ffffff",
    900,
    "left"
  );

  // Data menor, em laranja e alinhada à direita.

  textoAjustado(
    ctx,
    dia.data,
    x + largura - 24,
    y + 35,
    62,
    21,
    LARANJA,
    600,
    "right"
  );

  if (dia.fechado) {

    textoAjustado(
      ctx,
      "CAMPO FECHADO",
      x + largura / 2,
      y + 170,
      largura - 35,
      29,
      "#ffb347"
    );

  } else if (dia.passado) {

    textoAjustado(
      ctx,
      "DIA ENCERRADO",
      x + largura / 2,
      y + 170,
      largura - 35,
      27,
      "#aaaaaa"
    );

  } else if (dia.horarios.length === 0) {

    textoAjustado(
      ctx,
      "SEM HORÁRIOS",
      x + largura / 2,
      y + 156,
      largura - 35,
      28,
      "#aaaaaa"
    );

    textoAjustado(
      ctx,
      "LIVRES",
      x + largura / 2,
      y + 188,
      largura - 35,
      28,
      "#aaaaaa"
    );

  } else {

    const quantidade = dia.horarios.length;

    const tamanhoFonte =
      quantidade <= 4
        ? 36
        : quantidade <= 6
          ? 31
          : 28;

    const espacamento =
      quantidade <= 4
        ? 47
        : quantidade <= 6
          ? 37
          : 29;

    const raioRelogio =
      quantidade <= 4
        ? 15
        : quantidade <= 6
          ? 13
          : 11;

    const inicioY = y + 87;

    dia.horarios.forEach((horario, i) => {

      const centroY =
        inicioY + i * espacamento;

      desenharRelogio(
        ctx,
        eixoIcones,
        centroY,
        raioRelogio
      );

      const texto =
        `${formatarHorario(horario.inicio)}` +
        ` às ${formatarHorario(horario.fim)}`;

      textoAjustado(
        ctx,
        texto,
        eixoTextos,
        centroY,
        larguraTexto,
        tamanhoFonte,
        "#ffffff",
        700,
        "left"
      );

    });

  }

  ctx.restore();

}

async function converterArte(
  canvas: HTMLCanvasElement,
  nome: string
): Promise<Arte> {

  const blob = await new Promise<Blob>(
    (resolve, reject) => {

      canvas.toBlob((resultado) => {

        if (!resultado) {

          reject(
            new Error(
              "Não foi possível salvar a imagem."
            )
          );

          return;

        }

        resolve(resultado);

      }, "image/png");

    }
  );

  const arquivo = new File(
    [blob],
    nome,
    { type: "image/png" }
  );

  return {
    nome,
    arquivo,
    url: URL.createObjectURL(blob),
  };

}

export default function CardsDivulgacao({
  dias,
}: Propriedades) {

  const [artes, setArtes] =
    useState<Arte[]>([]);

  const [gerando, setGerando] =
    useState(false);

  const [erro, setErro] =
    useState("");

  useEffect(() => {

    return () => {

      artes.forEach((arte) => {
        URL.revokeObjectURL(arte.url);
      });

    };

  }, [artes]);

  async function gerarCards() {

    setGerando(true);
    setErro("");
    setArtes([]);

    let primeiraArte: Arte | undefined;

    try {

      if (
        dias.length !== 6 ||
        dias.some(
          (dia) => dia.horarios.length > 8
        )
      ) {

        throw new Error(
          "Confira os horários antes de gerar os cards."
        );

      }

      const [imagemBase, imagemContatos] =
        await Promise.all([
          carregarImagem(BASE),
          carregarImagem(CONTATOS),
        ]);

      const primeira = criarCanvas();

      primeira.ctx.drawImage(
        imagemBase,
        0,
        0,
        LARGURA,
        ALTURA
      );

      dias.forEach((dia, indice) => {

        desenharDia(
          primeira.ctx,
          dia,
          indice
        );

      });

      primeiraArte = await converterArte(
        primeira.canvas,
        "01-arena-horarios-livres.png"
      );

      const segunda = criarCanvas();

      segunda.ctx.drawImage(
        imagemContatos,
        0,
        0,
        LARGURA,
        ALTURA
      );

      const segundaArte =
        await converterArte(
          segunda.canvas,
          "02-arena-contatos.png"
        );

      setArtes([
        primeiraArte,
        segundaArte,
      ]);

    } catch (e) {

      if (primeiraArte) {

        URL.revokeObjectURL(
          primeiraArte.url
        );

      }

      setErro(
        e instanceof Error
          ? e.message
          : "Não foi possível gerar os cards."
      );

    } finally {

      setGerando(false);

    }

  }

  async function compartilhar(arte: Arte) {

    setErro("");

    try {

      if (
        navigator.share &&
        navigator.canShare?.({
          files: [arte.arquivo],
        })
      ) {

        await navigator.share({
          files: [arte.arquivo],
        });

      } else {

        const link =
          document.createElement("a");

        link.href = arte.url;
        link.download = arte.nome;

        document.body.appendChild(link);

        link.click();

        link.remove();

      }

    } catch (e) {

      if (
        e instanceof Error &&
        e.name === "AbortError"
      ) {

        return;

      }

      setErro(
        "Não foi possível compartilhar. " +
        "Utilize a opção de baixar a imagem."
      );

    }

  }

  return (

    <section className="space-y-5 rounded-2xl border border-[#f47b20]/30 bg-white/[0.04] p-5">

      <div>

        <h2 className="text-xl font-black">
          Cards para divulgação
        </h2>

        <p className="mt-2 text-sm text-white/60">
          Gere os dois Stories do Arena
          com os horários da semana consultada.
          Atualize os horários antes de divulgar.
        </p>

        <p className="mt-2 text-xs text-[#f47b20]">
          Instagram Stories · 1080 × 1920 px
        </p>

      </div>

      <button
        type="button"
        onClick={gerarCards}
        disabled={gerando}
        className="w-full rounded-xl bg-[#f47b20] px-5 py-4 font-black text-black disabled:opacity-50"
      >

        {gerando
          ? "Gerando cards..."
          : "Gerar cards para Instagram"}

      </button>

      {erro && (

        <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">
          {erro}
        </div>

      )}

      {artes.length > 0 && (

        <div className="grid gap-5 sm:grid-cols-2">

          {artes.map((arte, indice) => (

            <div
              key={arte.nome}
              className="space-y-3"
            >

              <p className="font-bold text-[#f47b20]">

                {indice === 0
                  ? "1. Horários livres"
                  : "2. Reservas e contatos"}

              </p>

              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={arte.url}
                alt={
                  indice === 0
                    ? "Card de horários livres"
                    : "Card de contatos do Arena"
                }
                className="mx-auto w-full max-w-sm rounded-xl"
              />

              <button
                type="button"
                onClick={() => compartilhar(arte)}
                className="w-full rounded-xl bg-[#f47b20] px-4 py-3 text-sm font-bold text-black"
              >

                Salvar ou compartilhar

              </button>

              <a
                href={arte.url}
                download={arte.nome}
                className="block rounded-xl border border-white/15 px-4 py-3 text-center text-sm font-semibold"
              >

                Baixar imagem PNG

              </a>

            </div>

          ))}

        </div>

      )}

    </section>

  );

}
