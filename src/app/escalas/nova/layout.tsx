import React from "react";
import { requirePageAuth } from "@/lib/routeGuard";

export default async function NovaEscalaLayout({ children }: { children: React.ReactNode }) {
  await requirePageAuth("leader", "/escalas/nova");
  return <>{children}</>;
}
