import { NextResponse } from "next/server";
import { getUser } from "@/auth/session";
import { listRoStations } from "@/backend/romania";

// GET /api/romania/stations: stațiile românești (OpenAQ) și data ultimului import.
// Fără parametri, deci fără validare Zod.
export async function GET() {
  const session = await getUser();
  if (!session) {
    return NextResponse.json({ error: "Not logged in.", code: "not_logged_in" }, { status: 401 });
  }

  return NextResponse.json(await listRoStations());
}
