"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function alterarStatusCliente(formData: FormData) {
  const supabase = await createClient();

  const { data: authData, error: authError } =
    await supabase.auth.getClaims();

  if (authError || !authData?.claims) {
    redirect("/auth/login");
  }

  const id = Number(formData.get("id"));
  const status = formData.get("ativo");

  if (
    !Number.isSafeInteger(id) ||
    id <= 0 ||
    (status !== "true" && status !== "false")
  ) {
    redirect("/clientes?erro=dados_invalidos");
  }

  const ativo = status === "true";

  const { data, error } = await supabase
    .from("clientes")
    .update({ ativo })
    .eq("id", id)
    .select("id")
    .maybeSingle();

  if (error || !data) {
    redirect("/clientes?erro=status");
  }

  revalidatePath("/clientes");

  redirect(
    ativo
      ? "/clientes?sucesso=reativado"
      : "/clientes?sucesso=inativado"
  );
}

export async function excluirCliente(formData: FormData) {
  const supabase = await createClient();

  const { data: authData, error: authError } =
    await supabase.auth.getClaims();

  if (authError || !authData?.claims) {
    redirect("/auth/login");
  }

  const id = Number(formData.get("id"));

  if (!Number.isSafeInteger(id) || id <= 0) {
    redirect("/clientes?erro=dados_invalidos");
  }

  const { count, error: erroReservas } = await supabase
    .from("reservas")
    .select("id", { count: "exact", head: true })
    .eq("cliente_id", id);

  if (erroReservas || count === null) {
    redirect("/clientes?erro=verificacao");
  }

  if (count > 0) {
    redirect("/clientes?erro=cliente_com_reservas");
  }

  const { data, error } = await supabase
    .from("clientes")
    .delete()
    .eq("id", id)
    .select("id")
    .maybeSingle();

  if (error?.code === "23503") {
    redirect("/clientes?erro=cliente_com_reservas");
  }

  if (error || !data) {
    redirect("/clientes?erro=exclusao");
  }

  revalidatePath("/clientes");

  redirect("/clientes?sucesso=excluido");
}
