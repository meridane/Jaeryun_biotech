import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

const CATEGORY_GROUPS = [
  { code: "HP8", label: "Hospital" },
  { code: "SC4", label: "School" },
  { code: "FD6", label: "Restaurant" },
  { code: "PO3", label: "Public institution" },
  { code: "CE7", label: "Cafe" },
];

type KakaoPlace = {
  id: string;
  place_name: string;
  category_name: string;
  category_group_name: string;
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
    return NextResponse.json({ error: "Server configuration is incomplete." }, { status: 500 });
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

  const lat = Number(request.nextUrl.searchParams.get("lat"));
  const lng = Number(request.nextUrl.searchParams.get("lng"));
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    return NextResponse.json({ error: "Valid GPS coordinates are required." }, { status: 400 });
  }

  try {
    const results = await Promise.all(CATEGORY_GROUPS.map(async (category) => {
      const url = new URL("https://dapi.kakao.com/v2/local/search/category.json");
      url.searchParams.set("category_group_code", category.code);
      url.searchParams.set("x", String(lng));
      url.searchParams.set("y", String(lat));
      url.searchParams.set("radius", "200");
      url.searchParams.set("sort", "distance");
      url.searchParams.set("size", "15");
      const response = await fetch(url, {
        headers: { Authorization: `KakaoAK ${kakaoKey}` },
        cache: "no-store",
      });
      if (!response.ok) throw new Error(`Kakao Local API returned ${response.status}.`);
      const payload = await response.json() as { documents: KakaoPlace[] };
      return payload.documents.map((place) => ({ ...place, collecta_category: category.label }));
    }));

    const unique = new Map<string, (KakaoPlace & { collecta_category: string })>();
    for (const places of results) for (const place of places) {
      if (!unique.has(place.id)) unique.set(place.id, place);
    }
    const places = Array.from(unique.values()).sort((a, b) => Number(a.distance) - Number(b.distance));
    return NextResponse.json({ places, radius: 200 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Nearby search failed.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
