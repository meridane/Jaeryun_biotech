import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
export const dynamic = "force-dynamic";
const CATEGORY_GROUPS = [
  { code: "HP8", label: "Hospital / 병원" }, { code: "SC4", label: "School / 학교" },
  { code: "AC5", label: "Academy / 학원" }, { code: "FD6", label: "Restaurant / 음식점" },
  { code: "PO3", label: "Public institution / 공공기관" }, { code: "CE7", label: "Cafe / 카페" },
  { code: "BK9", label: "Bank / 은행" }, { code: "PS3", label: "Childcare / 어린이집" },
];
const KEYWORD_SEARCHES = [
  ["병원","Hospital / 병원"],["의원","Clinic / 의원"],["학교","School / 학교"],
  ["대학교","University / 대학교"],["유치원","Kindergarten / 유치원"],["어린이집","Childcare / 어린이집"],
  ["관공서","Public office / 관공서"],["공공기관","Public institution / 공공기관"],
  ["정부기관","Government agency / 정부기관"],["공단","Public corporation / 공단"],
  ["공사","Public corporation / 공사"],["연구원","Research institution / 연구원"],
  ["은행","Bank / 은행"],["회사","Company / 회사"],["기업","Company / 기업"],
  ["본사","Head office / 본사"],["공장","Factory / 공장"],["산업단지","Industrial complex / 산업단지"],
  ["제조업체","Manufacturer / 제조업체"],["물류센터","Logistics / 물류센터"],["창고","Warehouse / 창고"],
  ["사무실","Office / 사무실"],["사업장","Workplace / 사업장"],
  ["한국도로공사","Public corporation / 공사"],["한국도로공사 본사","Public corporation / 공사"],
  ["하나은행","Bank / 은행"],["던킨","Restaurant / 음식점"],
  ["농림축산검역본부","Public institution / 공공기관"],["한국교통안전공단","Public corporation / 공단"],
].map(([query,label])=>({query,label}));
type KakaoPlace = {
  id:string; place_name:string; category_name:string; category_group_name:string; category_group_code:string;
  phone:string; address_name:string; road_address_name:string; x:string; y:string; distance:string; place_url:string;
  collecta_category?:string;
};
function distanceMetres(lat1:number,lng1:number,lat2:number,lng2:number):number {
  const rad=(v:number)=>v*Math.PI/180, dLat=rad(lat2-lat1), dLng=rad(lng2-lng1);
  const a=Math.sin(dLat/2)**2+Math.cos(rad(lat1))*Math.cos(rad(lat2))*Math.sin(dLng/2)**2;
  return 6371000*2*Math.atan2(Math.sqrt(a),Math.sqrt(1-a));
}
async function kakaoSearch(url:URL,key:string):Promise<KakaoPlace[]> {
  const response=await fetch(url,{headers:{Authorization:`KakaoAK ${key}`},cache:"no-store"});
  if(!response.ok){const detail=await response.text().catch(()=>"");throw new Error(`Kakao Local API returned ${response.status}${detail?`: ${detail.slice(0,160)}`:""}.`);}
  const payload=await response.json() as {documents?:KakaoPlace[]}; return payload.documents??[];
}
export async function GET(request:NextRequest) {
  const auth=request.headers.get("authorization"), token=auth?.startsWith("Bearer ")?auth.slice(7):"";
  if(!token)return NextResponse.json({error:"Authentication required."},{status:401});
  const supabaseUrl=process.env.NEXT_PUBLIC_SUPABASE_URL, supabaseKey=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, kakaoKey=process.env.KAKAO_REST_API_KEY;
  if(!supabaseUrl||!supabaseKey||!kakaoKey)return NextResponse.json({error:"Server configuration is incomplete."},{status:500});
  const supabase=createClient(supabaseUrl,supabaseKey,{auth:{persistSession:false,autoRefreshToken:false},global:{headers:{Authorization:`Bearer ${token}`}}});
  const {data:{user},error:authError}=await supabase.auth.getUser(token);
  if(authError||!user)return NextResponse.json({error:"Invalid session."},{status:401});
  const {data:profile,error:profileError}=await supabase.from("profiles").select("role,is_active").eq("id",user.id).maybeSingle();
  if(profileError||profile?.role!=="admin"||!profile.is_active)return NextResponse.json({error:"Administrator access required."},{status:403});
  const lat=Number(request.nextUrl.searchParams.get("lat")), lng=Number(request.nextUrl.searchParams.get("lng"));
  const requestedRadius=Number(request.nextUrl.searchParams.get("radius")??"200");
  const radius=Number.isInteger(requestedRadius)?Math.min(10000,Math.max(0,requestedRadius)):200;
  if(!Number.isFinite(lat)||!Number.isFinite(lng)||lat < -90||lat>90||lng < -180||lng>180)return NextResponse.json({error:"Valid GPS coordinates are required."},{status:400});
  try {
    const requests=[
      ...CATEGORY_GROUPS.map(async c=>{const u=new URL("https://dapi.kakao.com/v2/local/search/category.json");u.searchParams.set("category_group_code",c.code);u.searchParams.set("x",String(lng));u.searchParams.set("y",String(lat));u.searchParams.set("radius",String(radius));u.searchParams.set("sort","distance");u.searchParams.set("size","15");return (await kakaoSearch(u,kakaoKey)).map(p=>({...p,collecta_category:c.label}));}),
      ...KEYWORD_SEARCHES.map(async k=>{const u=new URL("https://dapi.kakao.com/v2/local/search/keyword.json");u.searchParams.set("query",k.query);u.searchParams.set("x",String(lng));u.searchParams.set("y",String(lat));u.searchParams.set("radius",String(radius));u.searchParams.set("sort","distance");u.searchParams.set("size","15");return (await kakaoSearch(u,kakaoKey)).map(p=>({...p,collecta_category:k.label}));})
    ];
    const settled=await Promise.allSettled(requests);
    const batches=settled.filter((r):r is PromiseFulfilledResult<Array<KakaoPlace&{collecta_category:string}>>=>r.status==="fulfilled").map(r=>r.value);
    const failedSearches=settled.filter(r=>r.status==="rejected").length;
    const unique=new Map<string,KakaoPlace&{collecta_category:string;distance:string}>();
    for(const batch of batches)for(const p of batch){
      const pLat=Number(p.y),pLng=Number(p.x);if(!p.id||!Number.isFinite(pLat)||!Number.isFinite(pLng))continue;
      const reported=Number(p.distance),d=p.distance!==""&&Number.isFinite(reported)?reported:distanceMetres(lat,lng,pLat,pLng);
      if(d>radius)continue;
      const normalized={...p,distance:String(Math.round(d))},existing=unique.get(p.id);
      if(!existing||(!existing.category_group_name&&p.category_group_name))unique.set(p.id,normalized);
    }
    const places=Array.from(unique.values()).sort((a,b)=>Number(a.distance)-Number(b.distance));
    return NextResponse.json({places,radius,origin:{latitude:lat,longitude:lng},total:places.length,searchMode:"category-and-expanded-korean-keywords",diagnostics:{attemptedSearches:requests.length,successfulSearches:settled.length-failedSearches,failedSearches}});
  }catch(error){const message=error instanceof Error?error.message:"Nearby search failed.";return NextResponse.json({error:message},{status:502});}
}
