import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

const CATEGORY_GROUPS = [
  { code: "HP8", label: "Hospital / 병원" },
  { code: "SC4", label: "School / 학교" },
  { code: "AC5", label: "Academy / 학원" },
  { code: "FD6", label: "Restaurant / 음식점" },
  { code: "PO3", label: "Public institution / 공공기관" },
  { code: "CE7", label: "Cafe / 카페" },
];

const KEYWORD_SEARCHES = [
  { query: "병원", label: "Hospital / 병원" },
  { query: "의원", label: "Clinic / 의원" },
  { query: "초등학교", label: "Elementary school / 초등학교" },
  { query: "중학교", label: "Middle school / 중학교" },
  { query: "고등학교", label: "High school / 고등학교" },
  { query: "대학교", label: "University / 대학교" },
  { query: "유치원", label: "Kindergarten / 유치원" },
  { query: "어린이집", label: "Childcare / 어린이집" },
  { query: "관공서", label: "Public office / 관공서" },
  { query: "주민센터", label: "Community office / 주민센터" },
  { query: "공공기관", label: "Public institution / 공공기관" },
  { query: "정부기관", label: "Government agency / 정부기관" },
  { query: "연구기관", label: "Research institution / 연구기관" },
  { query: "공단", label: "Public corporation / 공단" },
  { query: "한국교통안전공단", label: "Public institution / 공공기관" },
  { query: "농림축산검역본부", label: "Public institution / 공공기관" },
  { query: "빵집", label: "Bakery / 빵집" },
  { query: "음식점", label: "Restaurant / 음식점" },
  { query: "회사", label: "Company / 회사" },
  { query: "기업", label: "Company / 기업" },
  { query: "공장", label: "Factory / 공장" },
  { query: "산업단지", label: "Industrial complex / 산업단지" },
  { query: "제조업체", label: "Manufacturer / 제조업체" },
  { query: "물류센터", label: "Logistics / 물류센터" },
  { query: "창고", label: "Warehouse / 창고" },
  { query: "사무실", label: "Office / 사무실" },
  { query: "사업장", label: "Workplace / 사업장" },
];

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
  collecta_category?: string;
};

function distanceMetres(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRadians = (value: number) => value * Math.PI / 180;
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2
    + Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) * Math.sin(dLng / 2) ** 2;
  return 6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

async function kakaoSearch(url: URL, kakaoKey: string): Promise<KakaoPlace[]> {
  const response = await fetch(url, {
    headers: { Authorization: `KakaoAK ${kakaoKey}` },
    cache: "no-store",
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(`Kakao Local API returned ${response.status}${detail ? `: ${detail.slice(0, 160)}` : ""}.`);
  }
  const payload = await response.json() as { documents?: KakaoPlace[] };
  return payload.documents ?? [];
}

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
  const requestedRadius = Number(request.nextUrl.searchParams.get("radius") ?? "200");
  const radius = Number.isInteger(requestedRadius) ? Math.min(1000, Math.max(0, requestedRadius)) : 200;
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    return NextResponse.json({ error: "Valid GPS coordinates are required." }, { status: 400 });
  }

  try {
    const requests = [
      ...CATEGORY_GROUPS.map(async (category) => {
        const url = new URL("https://dapi.kakao.com/v2/local/search/category.json");
        url.searchParams.set("category_group_code", category.code);
        url.searchParams.set("x", String(lng));
        url.searchParams.set("y", String(lat));
        url.searchParams.set("radius", String(radius));
        url.searchParams.set("sort", "distance");
        url.searchParams.set("size", "15");
        const documents = await kakaoSearch(url, kakaoKey);
        return documents.map((place) => ({ ...place, collecta_category: category.label }));
      }),
      ...KEYWORD_SEARCHES.map(async (keyword) => {
        const url = new URL("https://dapi.kakao.com/v2/local/search/keyword.json");
        url.searchParams.set("query", keyword.query);
        url.searchParams.set("x", String(lng));
        url.searchParams.set("y", String(lat));
        url.searchParams.set("radius", String(radius));
        url.searchParams.set("sort", "distance");
        url.searchParams.set("size", "15");
        const documents = await kakaoSearch(url, kakaoKey);
        return documents.map((place) => ({ ...place, collecta_category: keyword.label }));
      }),
    ];

    // A failed supplementary query must not cancel every successful category/keyword search.
    const settled = await Promise.allSettled(requests);
    const successfulBatches = settled
      .filter((result): result is PromiseFulfilledResult<Array<KakaoPlace & { collecta_category: string }>> => result.status === "fulfilled")
      .map((result) => result.value);
    const failedSearches = settled.filter((result) => result.status === "rejected").length;

    const unique = new Map<string, KakaoPlace & { collecta_category: string; distance: string }>();
    for (const places of successfulBatches) {
      for (const place of places) {
        const placeLat = Number(place.y);
        const placeLng = Number(place.x);
        if (!place.id || !Number.isFinite(placeLat) || !Number.isFinite(placeLng)) continue;

        // Kakao's distance can be empty on some results; calculate it from the returned coordinates.
        const reportedDistance = Number(place.distance);
        const distance = Number.isFinite(reportedDistance) && place.distance !== ""
          ? reportedDistance
          : distanceMetres(lat, lng, placeLat, placeLng);
        if (distance > radius) continue;

        const normalized = { ...place, distance: String(Math.round(distance)) };
        const existing = unique.get(place.id);
        if (!existing || (!existing.category_group_name && place.category_group_name)) {
          unique.set(place.id, normalized);
        }
      }
    }

    const places = Array.from(unique.values()).sort((a, b) => Number(a.distance) - Number(b.distance));
    return NextResponse.json({
      places,
      radius,
      origin: { latitude: lat, longitude: lng },
      total: places.length,
      searchMode: "category-and-expanded-korean-keywords",
      diagnostics: {
        attemptedSearches: requests.length,
        successfulSearches: settled.length - failedSearches,
        failedSearches,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Nearby search failed.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
