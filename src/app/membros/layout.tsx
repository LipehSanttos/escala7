import React from "react";
import { requirePageAuth } from "@/lib/routeGuard";

export default async function MembrosLayout({ children }: { children: React.ReactNode }) {
  await requirePageAuth("leader", "/membros");
  return <>{children}</>;
}
