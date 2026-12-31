"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function CopiarHorarios({
  texto,
}: {
  texto: string;
}) {
  const router = useRouter();

  const [mensagem, setMensagem] = useState("");

  async function copiar() {
    try {
      await navigator.clipboard.writeText(texto);
      setMensagem("Horários copiados com sucesso!");
    } catch {
      setMensagem(
        "Não foi possível copiar automaticamente. Selecione o texto abaixo e copie manualmente."
      );
    }
  }

  return (
    <div className="space-y-4 rounded-2xl border border-white/10 bg-white/[0.04] p-5">

      <div className="grid gap-3 sm:grid-cols-2">

        <button
          type="button"
          onClick={copiar}
          className="rounded-xl bg-[#f47b20] px-5 py-4 text-sm font-black text-black"
        >
          Copiar horários
        </button>

        <button
          type="button"
          onClick={() => {
            setMensagem("");
            router.refresh();
          }}
          className="rounded-xl border border-white/10 px-5 py-4 text-sm font-semibold text-white"
        >
          Atualizar disponibilidade
        </button>

      </div>

      {mensagem && (
        <p
          role="status"
          className="text-sm text-[#f47b20]"
        >
          {mensagem}
        </p>
      )}

      <label className="block text-sm font-semibold text-white/60">

        Texto para divulgação

        <textarea
          readOnly
          value={texto}
          rows={12}
          className="mt-3 w-full rounded-xl border border-white/10 bg-[#101010] p-4 text-sm leading-relaxed text-white outline-none"
        />

      </label>

    </div>
  );
}
