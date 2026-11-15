import { NextResponse } from "next/server";
import { getUser } from "@/auth/session";
import { getRoDaily } from "@/backend/romania";
import { roDailyQuerySchema } from "@/backend/validation/romania";

// GET /api/romania/daily?station=12&parameter=PM2.5
// Mediile zilnice pentru cardul „Grafic pe stație”.
export async function GET(request: Request) {
  const session = await getUser();
  if (!session) {
    return NextResponse.json({ error: "Not logged in.", code: "not_logged_in" }, { status: 401 });
  }

  const params = Object.fromEntries(new URL(request.url).searchParams);
  const parsed = roDailyQuerySchema.safeParse(params);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid station or parameter.", code: "invalid_query" }, { status: 400 });
  }

  const { station, parameter } = parsed.data;
  return NextResponse.json(await getRoDaily(station, parameter));
}
