import { NextResponse } from "next/server";
import { getCurrentSessionUser } from "@/lib/auth";

export async function GET() {
  try {
    const user = await getCurrentSessionUser();
    return NextResponse.json(
      { success: true, data: user },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Erro ao verificar sessão.";
    return NextResponse.json(
      { success: false, data: null, error: message },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
