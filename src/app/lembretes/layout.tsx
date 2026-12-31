import React from "react";
import { requirePageAuth } from "@/lib/routeGuard";

export default async function LembretesLayout({ children }: { children: React.ReactNode }) {
  await requirePageAuth("leader", "/lembretes");
  return <>{children}</>;
}
