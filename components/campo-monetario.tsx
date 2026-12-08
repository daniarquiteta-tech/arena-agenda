"use client";

import { useState } from "react";

type CampoMonetarioProps = {
  name: string;
  id?: string;
  defaultValue?: number | string;
  className?: string;
  required?: boolean;
  disabled?: boolean;
  onValueChange?: (valor: number) => void;
};

const formatador = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function CampoMonetario({
  name,
  id,
  defaultValue = 0,
  className,
  required = false,
  disabled = false,
  onValueChange,
}: CampoMonetarioProps) {
  const [centavos, setCentavos] = useState(() => {
    const valor = Number(defaultValue);

    if (!Number.isFinite(valor) || valor < 0) {
      return 0;
    }

    return Math.min(
      99999900,
      Math.round(valor * 100)
    );
  });

  function atualizarValor(texto: string) {
    const numeros = texto.replace(/\D/g, "");

    const novoValor = Math.min(
      99999900,
      Number(numeros || "0")
    );

    setCentavos(novoValor);

    onValueChange?.(novoValor / 100);
  }

  return (
    <div className="w-full">
      <input
        id={id ?? name}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        value={formatador.format(centavos / 100)}
        onChange={(event) =>
          atualizarValor(event.target.value)
        }
        required={required}
        disabled={disabled}
        className={
          className ??
          "w-full rounded-xl border border-white/10 bg-[#151515] px-4 py-3 text-white outline-none transition focus:border-[#f47b20]"
        }
      />

      <input
        type="hidden"
        name={name}
        value={(centavos / 100).toFixed(2)}
        disabled={disabled}
      />
    </div>
  );
}

export default CampoMonetario;
