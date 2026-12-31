import React from "react";
import { requirePageAuth } from "@/lib/routeGuard";

export default async function ConfiguracoesLayout({ children }: { children: React.ReactNode }) {
  await requirePageAuth("admin", "/configuracoes");
  return <>{children}</>;
}
