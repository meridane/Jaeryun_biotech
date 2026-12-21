import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const authorization = request.headers.get("authorization");
  const token = authorization?.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!token) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const kakaoKey = process.env.KAKAO_REST_API_KEY;
  if (!supabaseUrl || !supabaseKey || !kakaoKey) return NextResponse.json({ error: "Geocoding service is not configured." }, { status: 500 });

  const supabase = createClient(supabaseUrl, supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data: { user }, error: authError } = await supabase.auth.getUser(token);
  if (authError || !user) return NextResponse.json({ error: "Invalid session." }, { status: 401 });
  const { data: profile } = await supabase.from("profiles").select("role,is_active").eq("id", user.id).maybeSingle();
  if (profile?.role !== "admin" || !profile.is_active) return NextResponse.json({ error: "Administrator access required." }, { status: 403 });

  let body: { address?: string };
  try { body = await request.json(); } catch { return NextResponse.json({ error: "A valid address is required." }, { status: 400 }); }
  const address = typeof body.address === "string" ? body.address.trim() : "";
  if (!address) return NextResponse.json({ error: "A valid address is required." }, { status: 400 });

  try {
    const url = new URL("https://dapi.kakao.com/v2/local/search/address.json");
    url.searchParams.set("query", address);
    const response = await fetch(url, { headers: { Authorization: `KakaoAK ${kakaoKey}` }, cache: "no-store" });
    if (!response.ok) throw new Error(`Kakao address search returned ${response.status}.`);
    const payload = await response.json() as { documents?: Array<{ x: string; y: string; address_name: string }> };
    const match = payload.documents?.[0];
    if (!match) return NextResponse.json({ error: "Address not found. Please check the address or set the GPS location manually." }, { status: 404 });
    return NextResponse.json({ latitude: Number(match.y), longitude: Number(match.x), matchedAddress: match.address_name });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Address lookup failed.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
