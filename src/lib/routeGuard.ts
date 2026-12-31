import { redirect } from "next/navigation";
import { getCurrentSessionUser, type SessionUser } from "@/lib/auth";

export type RequiredPageRole = "member" | "leader" | "admin";

/**
 * Guard de servidor (Server Component / Layout) para defesa em profundidade.
 * Valida sessão e privilégio diretamente no banco de dados antes de renderizar qualquer página protegida.
 */
export async function requirePageAuth(
  requiredRole: RequiredPageRole,
  currentPath: string
): Promise<SessionUser> {
  const user = await getCurrentSessionUser();

  if (!user) {
    redirect(`/login?next=${encodeURIComponent(currentPath)}`);
  }

  if (requiredRole === "admin" && !user.is_general_admin) {
    redirect("/?acesso=admin");
  }

  if (requiredRole === "leader" && !user.is_leader) {
    redirect("/?acesso=restrito");
  }

  return user;
}
