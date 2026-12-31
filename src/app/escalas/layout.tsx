import React from "react";
import { requirePageAuth } from "@/lib/routeGuard";

export default async function EscalasLayout({ children }: { children: React.ReactNode }) {
  await requirePageAuth("member", "/escalas");
  return <>{children}</>;
}
