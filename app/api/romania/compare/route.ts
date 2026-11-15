import { NextResponse } from "next/server";
import { getUser } from "@/auth/session";
import { compareCities } from "@/backend/romania";
import { roCompareQuerySchema } from "@/backend/validation/romania";

// GET /api/romania/compare?parameter=PM2.5&period=30d
// Media parametrului pe fiecare oraș, pentru cardul „Comparație orașe”.
export async function GET(request: Request) {
  const session = await getUser();
  if (!session) {
    return NextResponse.json({ error: "Not logged in.", code: "not_logged_in" }, { status: 401 });
  }

  const params = Object.fromEntries(new URL(request.url).searchParams);
  const parsed = roCompareQuerySchema.safeParse(params);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid parameter or period.", code: "invalid_query" }, { status: 400 });
  }

  const { parameter, period } = parsed.data;
  return NextResponse.json(await compareCities(parameter, period));
}
