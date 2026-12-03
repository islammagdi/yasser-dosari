import { NextResponse } from "next/server";

export const fail = (message: string, status = 400) => NextResponse.json({ ok: false, message }, { status, headers: { "Cache-Control": "no-store" } });
export const ok = (body: Record<string, unknown> = {}) => NextResponse.json({ ok: true, ...body }, { headers: { "Cache-Control": "no-store" } });

export async function body(req: Request): Promise<Record<string, unknown> | null> {
  try {
    const b = await req.json();
    return b && typeof b === "object" ? (b as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export function ipOf(req: Request): string {
  return (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || req.headers.get("x-real-ip") || "local";
}
