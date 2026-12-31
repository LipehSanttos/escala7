import React from "react";
import { requirePageAuth } from "@/lib/routeGuard";

export default async function DepartamentosLayout({ children }: { children: React.ReactNode }) {
  await requirePageAuth("admin", "/departamentos");
  return <>{children}</>;
}
