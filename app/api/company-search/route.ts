import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

type KakaoPlace = {
  id: string;
  place_name: string;
  category_name: string;
  category_group_name: string;
  category_group_code: string;
  phone: string;
  address_name: string;
  road_address_name: string;
  x: string;
  y: string;
  distance: string;
  place_url: string;
};

export async function GET(request: NextRequest) {
  const authorization = request.headers.get("authorization");
  const token = authorization?.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!token) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const kakaoKey = process.env.KAKAO_REST_API_KEY;
  if (!supabaseUrl || !supabaseKey || !kakaoKey) {
    return NextResponse.json({ error: "Company search is not configured." }, { status: 500 });
  }

  const supabase = createClient(supabaseUrl, supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data: { user }, error: authError } = await supabase.auth.getUser(token);
  if (authError || !user) return NextResponse.json({ error: "Invalid session." }, { status: 401 });

  const { data: profile, error: profileError } = await supabase
    .from("profiles").select("role,is_active").eq("id", user.id).maybeSingle();
  if (profileError || profile?.role !== "admin" || !profile.is_active) {
    return NextResponse.json({ error: "Administrator access required." }, { status: 403 });
  }

  const query = request.nextUrl.searchParams.get("q")?.trim() ?? "";
  if (query.length < 2 || query.length > 100) {
    return NextResponse.json({ error: "Enter a company name between 2 and 100 characters." }, { status: 400 });
  }

  try {
    const url = new URL("https://dapi.kakao.com/v2/local/search/keyword.json");
    url.searchParams.set("query", query);
    url.searchParams.set("size", "15");
    url.searchParams.set("page", "1");
    const response = await fetch(url, {
      headers: { Authorization: `KakaoAK ${kakaoKey}` },
      cache: "no-store",
    });
    if (!response.ok) throw new Error(`Kakao company search returned ${response.status}.`);
    const payload = await response.json() as { documents?: KakaoPlace[] };
    const places = (payload.documents ?? []).map((place) => ({
      ...place,
      collecta_category: place.category_group_name || place.category_name || "Other",
    }));
    return NextResponse.json({ places, total: places.length, searchMode: "company-name" });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Company name search failed.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
