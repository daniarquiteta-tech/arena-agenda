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

const BASE =
  "/cards/" +
  encodeURIComponent(
    "Horários livres com logo original da Arena.png"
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

    imagem.src = endereco;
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
  peso = 700
) {
  let fonte = tamanho;

  ctx.font = `${peso} ${fonte}px Arial, sans-serif`;

  while (
    ctx.measureText(texto).width > larguraMaxima &&
    fonte > 16
  ) {
    fonte -= 1;
    ctx.font = `${peso} ${fonte}px Arial, sans-serif`;
  }

  ctx.fillStyle = cor;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  ctx.fillText(texto, x, y);
}

function desenharDia(
  ctx: CanvasRenderingContext2D,
  dia: Dia,
  indice: number
) {
  const coluna = indice % 2;
  const linha = Math.floor(indice / 2);

  const x = 64 + coluna * 484;
  const y = 872 + linha * 201;

  const largura = 468;
  const altura = 187;

  const ativo =
    !dia.fechado &&
    !dia.passado &&
    dia.horarios.length > 0;

  ctx.save();

  ctx.shadowColor = ativo
    ? "#ff7900"
    : "transparent";

  ctx.shadowBlur = ativo ? 15 : 0;

  ctx.beginPath();
  ctx.roundRect(
    x,
    y,
    largura,
    altura,
    18
  );

  ctx.fillStyle = "#080808";
  ctx.fill();

  ctx.strokeStyle = ativo
    ? "#ff8a19"
    : "#625444";

  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.shadowBlur = 0;

  ctx.beginPath();
  ctx.roundRect(
    x + 12,
    y + 10,
    largura - 24,
    40,
    10
  );

  ctx.fillStyle = ativo
    ? "#f47b20"
    : "#303030";

  ctx.fill();

  const nomeDia = dia.nome
    .replace("-feira", "")
    .toUpperCase();

  textoAjustado(
    ctx,
    `${nomeDia} · ${dia.data}`,
    x + largura / 2,
    y + 31,
    largura - 40,
    30,
    ativo ? "#080808" : "#ffffff",
    900
  );

  if (dia.fechado) {
    textoAjustado(
      ctx,
      "CAMPO FECHADO",
      x + largura / 2,
      y + 116,
      largura - 40,
      30,
      "#ffb347"
    );

  } else if (dia.passado) {
    textoAjustado(
      ctx,
      "DIA ENCERRADO",
      x + largura / 2,
      y + 116,
      largura - 40,
      30,
      "#aaaaaa"
    );

  } else if (dia.horarios.length === 0) {
    textoAjustado(
      ctx,
      "SEM HORÁRIOS LIVRES",
      x + largura / 2,
      y + 116,
      largura - 40,
      26,
      "#aaaaaa"
    );

  } else {
    const duasColunas =
      dia.horarios.length > 4;

    const quantidadeLinhas = duasColunas
      ? Math.ceil(dia.horarios.length / 2)
      : dia.horarios.length;

    const alturaLinha = 30;

    const inicioY =
      y + 58 +
      (altura - 66 -
        quantidadeLinhas * alturaLinha) / 2 +
      alturaLinha / 2;

    dia.horarios.forEach((horario, i) => {
      const colunaHorario = duasColunas
        ? Math.floor(i / 4)
        : 0;

      const linhaHorario = duasColunas
        ? i % 4
        : i;

      const centroX = duasColunas
        ? x + largura * (
            colunaHorario === 0 ? 0.25 : 0.75
          )
        : x + largura / 2;

      const texto =
        `${formatarHorario(horario.inicio)}` +
        ` – ${formatarHorario(horario.fim)}`;

      textoAjustado(
        ctx,
        texto,
        centroX,
        inicioY + linhaHorario * alturaLinha,
        duasColunas
          ? largura / 2 - 18
          : largura - 36,
        duasColunas ? 26 : 29,
        "#ffffff"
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
  periodo,
}: Propriedades) {
  const [artes, setArtes] = useState<Arte[]>([]);
  const [gerando, setGerando] = useState(false);
  const [erro, setErro] = useState("");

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
        dias.some((dia) => dia.horarios.length > 8)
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

      textoAjustado(
        primeira.ctx,
        periodo,
        LARGURA / 2,
        838,
        950,
        34,
        "#ffffff",
        800
      );

      dias.forEach((dia, indice) => {
        desenharDia(primeira.ctx, dia, indice);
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

      const segundaArte = await converterArte(
        segunda.canvas,
        "02-arena-contatos.png"
      );

      setArtes([
        primeiraArte,
        segundaArte,
      ]);

    } catch (e) {
      if (primeiraArte) {
        URL.revokeObjectURL(primeiraArte.url);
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
        const link = document.createElement("a");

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
