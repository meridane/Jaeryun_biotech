"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import CollectaMap from "./collecta-map";
import CollectRouteMap from "./collect-route-map";
import GrapeRouteManager from "./grape-route-manager";

type BillingType = "FULL_BOX" | "REAL_WEIGHT";
type Company = { id: string; name_ko: string | null; name_en: string | null; address: string; phone: string | null; category: string; is_hyoksin: boolean; billing_type: BillingType | null; latitude: number | null; longitude: number | null; is_active: boolean; is_grape_source: boolean };
type Profile = { id: string; display_name: string | null; role: "admin" | "driver"; is_active: boolean };
type Collection = { id: string; company_id: string; driver_id: string; box_count: number; weight_kg: number | null; collected_at: string; notes: string | null; company: { name_ko: string | null; name_en: string | null; billing_type: BillingType | null } | null; driver: { display_name: string | null } | null };
type NearbyPlace = { id: string; place_name: string; category_name: string; collecta_category: string; phone: string; address_name: string; road_address_name: string; x: string; y: string; distance: string; place_url: string };
type SavedRoute = { id: string; name: string; company_ids: string[]; ordered_company_ids: string[]; start_location: { latitude: number; longitude: number } | null; created_at: string };
type CollectionSession = { id: string; driver_id: string; started_at: string; ended_at: string | null; initial_empty_boxes: number };

function Icon({ name, size = 20 }: { name: "home" | "truck" | "building" | "history" | "plus" | "map" | "edit" | "logout" | "check" | "search" | "pin" | "boxes" | "hospital" | "school" | "restaurant" | "government" | "cafe" | "bakery" | "childcare" | "academy" | "locate" | "minus" | "camera" | "image"; size?: number }) {
  const paths: Record<string, React.ReactNode> = {
    home: <><path d="m3 10 9-7 9 7"/><path d="M5 9v11h14V9M9 20v-6h6v6"/></>,
    truck: <><path d="M3 6h11v11H3zM14 10h4l3 3v4h-7z"/><circle cx="7.5" cy="18" r="1.8"/><circle cx="17.5" cy="18" r="1.8"/></>,
    building: <><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M9 7h2m2 0h2M9 11h2m2 0h2M9 15h2m2 0h2M10 21v-3h4v3"/></>,
    history: <><path d="M3 12a9 9 0 1 0 2.6-6.4L3 8"/><path d="M3 3v5h5m4-1v5l3 2"/></>,
    plus: <><path d="M12 5v14M5 12h14"/></>,
    map: <><path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3z"/><path d="M9 3v15m6-12v15"/></>,
    edit: <><path d="m4 16-.8 4.8L8 20l11-11-4-4z"/><path d="m13.5 6.5 4 4"/></>,
    logout: <><path d="M10 17l5-5-5-5m5 5H3"/><path d="M12 3h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7"/></>,
    check: <path d="m5 12 4 4L19 6"/>,
    search: <><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 5 5"/></>,
    pin: <><path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></>,
    boxes: <><path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 8 9 5 9-5M3 8v9l9 5 9-5V8M12 13v9"/></>,
    hospital: <><path d="M4 21V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v16"/><path d="M9 21v-4h6v4M12 7v6m-3-3h6M8 15h.01M16 15h.01"/></>,
    school: <><path d="m3 9 9-6 9 6-9 6-9-6Z"/><path d="M6 11v6c3 3 9 3 12 0v-6M21 9v7"/></>,
    restaurant: <><path d="M7 3v7m-3-7v4a3 3 0 0 0 6 0V3M7 10v11M17 3v18m0-18c-3 3-3 7 0 9"/></>,
    government: <><path d="M3 9h18L12 3 3 9ZM5 10v8m4-8v8m6-8v8m4-8v8M3 21h18M2 18h20"/></>,
    cafe: <><path d="M4 8h13v8a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V8ZM17 10h2a2 2 0 1 1 0 4h-2M7 3v2m4-2v2m4-2v2"/></>,
    bakery: <><path d="M4 11a8 8 0 0 1 16 0v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-7Z"/><path d="M8 11V8m4 3V6m4 5V8"/></>,
    childcare: <><circle cx="12" cy="8" r="4"/><path d="M5 21c0-4 3-7 7-7s7 3 7 7M10 8h.01M14 8h.01"/></>,
    academy: <><path d="m3 9 9-6 9 6-9 6-9-6Z"/><path d="M7 12v5c3 2 7 2 10 0v-5"/></>,
    locate: <><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3"/></>,
    minus: <path d="M5 12h14"/>,
    camera: <><path d="M14 4h-4l-2 3H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2-3Z"/><circle cx="12" cy="13" r="3.5"/></>,
    image: <><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></>
  };
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}

function nearbyCategoryKey(place: NearbyPlace): "hospital" | "school" | "restaurant" | "government" | "cafe" | "bakery" | "childcare" | "academy" | "factory" | "office" | "other" {
  const text = `${place.collecta_category} ${place.category_name} ${place.place_name}`.toLowerCase();
  if (/공장|산업단지|제조|물류센터|창고|factory|industrial|manufacturer|logistics|warehouse/.test(text)) return "factory";
  if (/회사|기업|사무실|사업장|법인|company|corporate|office|business/.test(text)) return "office";
  if (/병원|의원|hospital|clinic|약국/.test(text)) return "hospital";
  if (/어린이집|유치원|childcare|kindergarten/.test(text)) return "childcare";
  if (/학교|초등|중학교|고등학교|대학교|school|university/.test(text)) return "school";
  if (/학원|academy|교육원/.test(text)) return "academy";
  if (/관공서|주민센터|시청|구청|행정복지|공공기관|government|public institution/.test(text)) return "government";
  if (/빵집|베이커리|bakery/.test(text)) return "bakery";
  if (/카페|커피|cafe|coffee/.test(text)) return "cafe";
  if (/음식점|식당|restaurant|음식/.test(text)) return "restaurant";
  return "other";
}
function nearbyIcon(place: NearbyPlace): "hospital" | "school" | "restaurant" | "government" | "cafe" | "bakery" | "childcare" | "academy" | "building" {
  const key = nearbyCategoryKey(place);
  return ["hospital","school","restaurant","government","cafe","bakery","childcare","academy"].includes(key) ? key as "hospital" | "school" | "restaurant" | "government" | "cafe" | "bakery" | "childcare" | "academy" : "building";
}

const COMPANY_CATEGORIES = ["hospital","school","restaurant","government","cafe","bakery","childcare","academy","factory","office","other"] as const;
type CompanyCategory = typeof COMPANY_CATEGORIES[number];
function companyCategoryLabel(category: string, language: AppLanguage = "en") {
  const labels: Record<string,string> = language === "ko"
    ? {hospital:"병원 / 의원",school:"학교",restaurant:"음식점",government:"관공서",cafe:"카페",bakery:"빵집",childcare:"어린이집",academy:"학원",factory:"공장 / 산업체",office:"회사 / 사무실",other:"기타"}
    : {hospital:"Hospital / Clinic",school:"School",restaurant:"Restaurant",government:"Public office",cafe:"Cafe",bakery:"Bakery",childcare:"Childcare",academy:"Academy",factory:"Factory / Industry",office:"Company / Office",other:"Other"};
  return labels[category] || labels.other;
}
function companyCategoryIcon(category: string): "hospital" | "school" | "restaurant" | "government" | "cafe" | "bakery" | "childcare" | "academy" | "building" {
  return ["hospital","school","restaurant","government","cafe","bakery","childcare","academy"].includes(category) ? category as "hospital" | "school" | "restaurant" | "government" | "cafe" | "bakery" | "childcare" | "academy" : "building";
}


type AppLanguage = "en" | "ko";
const UI_TEXT: Record<string, string> = {
"FOOD COLLECTION OPERATIONS":"식품 폐기물 수거 관리","Configuration required":"설정 필요","Connect the Supabase environment variables in Vercel to activate the application.":"앱을 활성화하려면 Vercel에서 Supabase 환경 변수를 설정하세요.","Loading COLLECTA…":"COLLECTA 로딩 중…","FOOD COLLECTION MANAGEMENT":"식품 수거 관리","One shared workspace for your collection team.":"수거팀을 위한 통합 작업 공간입니다.","Continue with Google":"Google로 계속하기","Secure sign-in · 한국어 / English":"안전한 로그인","COLLECTION WORKSPACE":"수거 작업 공간","Company list":"업체 목록","공통 거래처 목록 · Shared company directory":"공동 거래처 목록","Account inactive":"비활성 계정","Please contact the COLLECTA administrator to activate your account.":"COLLECTA 관리자에게 문의하여 계정을 활성화하세요.","Active companies · 활성 업체":"활성 업체","Recent collections · 최근 수거":"최근 수거",
 "Filter nearby places":"주변 업체 필터","All nearby categories":"전체 업종","Other places":"기타 장소","No places in this category.":"이 업종에 해당하는 장소가 없습니다.","Company / 회사":"회사 / 기업","Factory / 공장":"공장 / 산업체","Industrial complex / 산업단지":"산업단지","Manufacturer / 제조업체":"제조업체","Logistics / 물류센터":"물류센터","Warehouse / 창고":"창고","Office / 사무실":"사무실","Workplace / 사업장":"사업장",
"Record a collection":"수거 등록","수거 등록 · Save a new collection":"수거 등록","Finding nearest company…":"가장 가까운 업체 찾는 중…","Add collect by localisation":"현재 위치로 수거 등록","현재 위치로 가장 가까운 업체 자동 선택":"현재 위치에서 가장 가까운 업체를 자동으로 선택합니다.","Company / 업체":"업체","Select a company":"업체 선택","Unnamed company":"이름 없는 업체","Number of boxes":"박스 수량","수거 박스 수":"수거 박스 수","Collection note / 수거 메모":"수거 메모","Add details about this collection…":"수거 관련 내용을 입력하세요…","Collection photos / 수거 사진":"수거 사진","Take a collection photo":"수거 사진 촬영","Saving…":"저장 중…","Save collection · 수거 저장":"수거 저장","No active companies are registered yet.":"등록된 활성 업체가 없습니다.",
"Companies":"업체","Search the shared company directory.":"공동 업체 목록을 검색하세요.","HYOKSIN only":"혁신 업체만","Search / 업체 검색…":"검색 / 업체명 검색…","Filter by category / 업종 필터":"업종별 필터","All categories · 전체 업종":"전체 업종","Hospital / Clinic":"병원 / 의원","School":"학교","Restaurant":"음식점","Public office":"관공서","Cafe":"카페","Bakery":"빵집","Childcare":"어린이집","Academy":"학원","Factory / Industry":"공장 / 산업체","Company / Office":"회사 / 사무실","Other":"기타","No companies found":"검색 결과가 없습니다.","Add companies from the administrator account.":"관리자 계정에서 업체를 추가하세요.","Add company · 업체 추가":"업체 추가","Close":"닫기","Korean name (optional)":"업체명 (한국어, 선택)","English name":"업체명 (영어)","Address":"주소","Enter address or use GPS location":"주소를 입력하거나 GPS 위치를 사용하세요.","Category / 업종":"업종","Find nearby businesses · 주변 업체 찾기":"주변 업체 찾기","Search company by name":"업체명으로 검색","Type a company name…":"업체명을 입력하세요…","Searching company names…":"업체명 검색 중…","Search by name":"이름으로 검색","Company name results":"업체명 검색 결과","Enter at least 2 characters to search by company name.":"업체명을 2자 이상 입력하세요.","Searching nearby businesses…":"200m 이내 검색 중…","Search radius":"검색 반경","Nearby places":"주변 장소","GPS used:":"사용한 GPS 위치:","found":"곳 찾음","Use current location / 현재 위치 추가":"현재 위치 사용","Getting location…":"위치 확인 중…","GPS location saved:":"저장된 GPS 위치:","Phone":"전화번호","Update company":"업체 수정","Save company":"업체 저장","Cancel":"취소",
"PERFORMANCE OVERVIEW":"실적 개요","Collection analytics":"수거 분석","Team activity, collected boxes and company performance.":"팀 활동, 수거 박스 및 업체별 실적","All time":"전체 기간","Total collections":"총 수거 횟수","Total boxes collected":"총 수거 박스","Companies served":"수거 업체 수","Average boxes / collection":"회당 평균 박스","Daily collection trend":"일별 수거 추이","Boxes collected over the last 7 days":"최근 7일간 수거 박스"," boxes":"박스","Top companies":"상위 업체","Ranked by collected boxes":"수거 박스 수 기준 순위","No company data for this period.":"선택한 기간의 업체 데이터가 없습니다.","Collection history":"수거 내역","No collections recorded yet":"아직 수거 내역이 없습니다.","Saved collections will appear here.":"저장된 수거 내역이 여기에 표시됩니다.","Driver":"운전자","Showing latest 100 records. Analytics include all loaded records.":"최근 100건을 표시합니다. 분석에는 전체 기록이 포함됩니다.",
"COMPANY GALLERY":"업체 사진","Company photos and box storage location.":"업체 사진 및 박스 보관 장소","Company photos":"업체 사진","Box locations":"박스 보관 위치","Box location photos":"박스 보관 위치 사진","Take a photo":"사진 촬영","Uploading…":"업로드 중…","Loading photos…":"사진 불러오는 중…","No photos yet":"사진이 없습니다.","Add the first photo for this section.":"첫 사진을 추가하세요.","Company photos uploaded successfully.":"업체 사진이 업로드되었습니다.","Sign out":"로그아웃","Collect":"수거","Dashboard":"대시보드","No saved company has GPS coordinates. Ask an admin to add a location to the company first.":"저장된 업체 GPS 좌표가 없습니다. 관리자에게 업체 위치 등록을 요청하세요.","Location permission was denied. Allow location access in your browser.":"위치 권한이 거부되었습니다. 브라우저에서 위치 접근을 허용하세요.","Unable to get your phone location. Try again.":"휴대전화 위치를 확인할 수 없습니다. 다시 시도하세요.","Your account is inactive. Contact the administrator.":"계정이 비활성화되었습니다. 관리자에게 문의하세요.","Choose a company and enter a valid box count.":"업체를 선택하고 올바른 박스 수량을 입력하세요.","Collection saved successfully · Collecte enregistrée.":"수거 내역이 저장되었습니다.","Company added successfully · 업체가 추가되었습니다.":"업체가 추가되었습니다.","Company updated successfully.":"업체 정보가 수정되었습니다.","Enter an address or use your current location.":"주소를 입력하거나 현재 위치를 사용하세요.","Enter an address or use the location button.":"주소를 입력하거나 위치 버튼을 사용하세요.","Open KakaoMap app":"카카오맵 앱 열기","Edit company":"업체 수정","Company and box location photos":"업체 및 박스 보관 위치 사진","Photo upload failed:":"사진 업로드 실패:",
};
const UI_EN: Record<string, string> = {
  "공통 거래처 목록 · Shared company directory":"Shared company directory",
  "수거 등록 · Save a new collection":"Save a new collection",
  "현재 위치로 가장 가까운 업체 자동 선택":"Automatically select the nearest company",
  "Company / 업체":"Company",
  "Collection note / 수거 메모":"Collection note",
  "Save collection · 수거 저장":"Save collection",
  "Search / 업체 검색…":"Search companies…",
  "HYOKSIN only":"HYOKSIN only",
  "Filter by category / 업종 필터":"Filter by category",
  "All categories · 전체 업종":"All categories",
  "Add company · 업체 추가":"Add company",
  "Category / 업종":"Category",
  "Company / 회사":"Company / Business",
  "Factory / 공장":"Factory / Industry",
  "Find nearby businesses · 주변 업체 찾기":"Find nearby businesses",
  "Search company by name":"Search company by name",
  "Type a company name…":"Enter a company name…",
  "Searching company names…":"Searching company names…",
  "Search by name":"Search by name",
  "Company name results":"Company name results",
  "Enter at least 2 characters to search by company name.":"Enter at least 2 characters to search by company name.",
  "Use current location / 현재 위치 추가":"Use current location",
  "Active companies · 활성 업체":"Active companies",
  "Recent collections · 최근 수거":"Recent collections",
  "Secure sign-in · 한국어 / English":"Secure sign-in",
  "수거 횟수":"Collections",
  "총 수거 박스":"Total boxes",
  "수거 업체 수":"Companies served",
  "회당 평균 박스":"Average boxes per collection"
};
function tr(language: AppLanguage, value: string) { return language === "ko" ? (UI_TEXT[value] || value) : (UI_EN[value] || value); }

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
function getSupabase(): SupabaseClient | null {
  return supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey) : null;
}

type WorkspaceTab = "collect" | "companies" | "history" | "map" | "route" | "grape";

export default function Home({ initialTab = "history" }: { initialTab?: WorkspaceTab }) {
  const supabase = useMemo(() => getSupabase(), []);
  const [language, setLanguage] = useState<AppLanguage>("en");
  useEffect(() => { const detected: AppLanguage = navigator.language.toLowerCase().startsWith("ko") ? "ko" : "en"; setLanguage(detected); document.documentElement.lang = detected; }, []);
  const t = (value: string) => tr(language, value);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [history, setHistory] = useState<Collection[]>([]);
  const [activeSession, setActiveSession] = useState<CollectionSession | null>(null);
  const [showSessionChoice, setShowSessionChoice] = useState(true);
  const [sessionEmptyBoxes, setSessionEmptyBoxes] = useState("0");
  const [startingSession, setStartingSession] = useState(false);
  const [historyPeriod, setHistoryPeriod] = useState<"7" | "30" | "90" | "all">("30");
  const [query, setQuery] = useState("");
  const [companyCategoryFilter, setCompanyCategoryFilter] = useState("all");
  const [companyHyoksinOnly, setCompanyHyoksinOnly] = useState(false);
  const [companyBillingFilter, setCompanyBillingFilter] = useState<"all" | BillingType>("all");
  const [selectedCompany, setSelectedCompany] = useState("");
  const [boxCount, setBoxCount] = useState("1");
  const [weightKg, setWeightKg] = useState("");
  const [collectionNotes, setCollectionNotes] = useState("");
  const [collectionPhotos, setCollectionPhotos] = useState<File[]>([]);
  const [photoCompany, setPhotoCompany] = useState<Company | null>(null);
  const [companyPhotoType, setCompanyPhotoType] = useState<"general" | "box-location">("general");
  const [companyPhotos, setCompanyPhotos] = useState<{name:string;url:string;type:"general"|"box-location"}[]>([]);
  const [loadingCompanyPhotos, setLoadingCompanyPhotos] = useState(false);
  const [uploadingCompanyPhotos, setUploadingCompanyPhotos] = useState(false);
  const [uploadingCollectionPhotos, setUploadingCollectionPhotos] = useState(false);
  const [newCompany, setNewCompany] = useState({ name_ko: "", name_en: "", address: "", phone: "", category: "other" as CompanyCategory, is_hyoksin: false, billing_type: null as BillingType | null });
  const [companyLocation, setCompanyLocation] = useState<{ latitude: number; longitude: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [locatingCollect, setLocatingCollect] = useState(false);
  const [arrivalCompanies, setArrivalCompanies] = useState<Company[]>([]);
  const [arrivalSelectedId, setArrivalSelectedId] = useState("");
  const arrivalZoneKeyRef = useRef("");
  const [nearbyPlaces, setNearbyPlaces] = useState<NearbyPlace[]>([]);
  const [searchingNearby, setSearchingNearby] = useState(false);
  const [companyNameQuery, setCompanyNameQuery] = useState("");
  const [companyNameResults, setCompanyNameResults] = useState<NearbyPlace[]>([]);
  const [searchingCompanyName, setSearchingCompanyName] = useState(false);
  const [nearbyRadius, setNearbyRadius] = useState(200);
  const [nearbyCategoryFilter, setNearbyCategoryFilter] = useState("all");
  const [nearbySearchOrigin, setNearbySearchOrigin] = useState<{ latitude: number; longitude: number; accuracy: number } | null>(null);
  const [showCompanyForm, setShowCompanyForm] = useState(false);
  const [companyAddMode, setCompanyAddMode] = useState<"choices" | "manual" | "nearby" | "search">("choices");
  const [editingCompanyId, setEditingCompanyId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [activeTab] = useState<WorkspaceTab>(initialTab);
  const [collectionDay, setCollectionDay] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,"0")}-${String(now.getDate()).padStart(2,"0")}`;
  });
  const [selectedDailyCollectionId, setSelectedDailyCollectionId] = useState<string | null>(null);
  const [editingCollectionId, setEditingCollectionId] = useState<string | null>(null);
  const [editCollectionCompanyId, setEditCollectionCompanyId] = useState("");
  const [editCollectionBoxCount, setEditCollectionBoxCount] = useState("1");
  const [editCollectionWeightKg, setEditCollectionWeightKg] = useState("");
  const [editCollectionNotes, setEditCollectionNotes] = useState("");
  const [routeSelectedIds, setRouteSelectedIds] = useState<string[]>([]);
  const [routeCompanyQuery, setRouteCompanyQuery] = useState("");
  const [routeCategoryFilter, setRouteCategoryFilter] = useState("all");
  const [routeHyoksinOnly, setRouteHyoksinOnly] = useState(false);
  const [routeOrderIds, setRouteOrderIds] = useState<string[]>([]);
  const [routeStartLocation, setRouteStartLocation] = useState<{latitude:number;longitude:number} | null>(null);
  const [gettingRouteStart, setGettingRouteStart] = useState(false);
  const [savedRoutes, setSavedRoutes] = useState<SavedRoute[]>([]);
  const [routeSaveName, setRouteSaveName] = useState("");
  const [savingRoute, setSavingRoute] = useState(false);

  const loadWorkspace = useCallback(async (client: SupabaseClient) => {
    const { data: userData, error: userError } = await client.auth.getUser();
    if (userError || !userData.user) {
      setUserEmail(null); setProfile(null); setCompanies([]); setHistory([]); setSavedRoutes([]); setLoading(false); return;
    }
    setUserEmail(userData.user.email ?? null);
    const [{ data: profileData, error: profileError }, { data: companyData, error: companyError }, { data: sessionData, error: sessionError }] = await Promise.all([
      client.from("profiles").select("id, display_name, role, is_active").eq("id", userData.user.id).maybeSingle(),
      client.from("companies").select("id, name_ko, name_en, address, phone, category, is_hyoksin, billing_type, latitude, longitude, is_active, is_grape_source").eq("is_active", true).order("name_ko"),
      client.from("collection_sessions").select("id,driver_id,started_at,ended_at,initial_empty_boxes").eq("driver_id", userData.user.id).is("ended_at", null).maybeSingle()
    ]);
    let allHistory: Collection[] = [];
    let historyError: { message: string } | null = null;
    for (let start = 0; ; start += 1000) {
      const { data, error: pageError } = await client.from("collections")
        .select("id, company_id, driver_id, box_count, weight_kg, collected_at, notes, company:companies(name_ko,name_en,billing_type), driver:profiles!collections_driver_id_fkey(display_name)")
        .is("deleted_at", null).order("collected_at", { ascending: false }).range(start, start + 999);
      if (pageError) { historyError = pageError; break; }
      const page = (data ?? []) as unknown as Collection[];
      allHistory = allHistory.concat(page);
      if (page.length < 1000) break;
    }
    const { data: savedRouteData, error: savedRouteError } = await client.from("saved_routes").select("id,name,company_ids,ordered_company_ids,start_location,created_at").order("created_at", { ascending: false });
    if (!savedRouteError) setSavedRoutes((savedRouteData ?? []) as SavedRoute[]);
    if (profileError) setError(profileError.message); else setProfile(profileData as Profile | null);
    if (sessionError) setError(sessionError.message); else setActiveSession(sessionData as CollectionSession | null);
    if (companyError) setError(companyError.message); else {
      const rows = (companyData ?? []) as Company[];
      setCompanies(rows);
      setSelectedCompany((current) => current || rows[0]?.id || "");
    }
    if (historyError) setError(historyError.message); else setHistory(allHistory);
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!supabase) { setLoading(false); return; }
    void loadWorkspace(supabase);
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setUserEmail(session?.user.email ?? null);
      if (session?.user) window.setTimeout(() => void loadWorkspace(supabase), 0);
      else { setProfile(null); setCompanies([]); setHistory([]); setSavedRoutes([]); }
    });
    return () => listener.subscription.unsubscribe();
  }, [supabase, loadWorkspace]);

  async function startCollectionSession() {
    if (!supabase || !profile || !profile.is_active || (profile.role !== "driver" && profile.role !== "admin")) return;
    const count = Number(sessionEmptyBoxes);
    if (!Number.isInteger(count) || count < 0) { setError(language === "ko" ? "올바른 빈 박스 수량을 입력하세요." : "Enter a valid number of empty boxes."); return; }
    setStartingSession(true); setError("");
    const { data, error: sessionError } = await supabase.from("collection_sessions").insert({ driver_id: profile.id, initial_empty_boxes: count }).select("id,driver_id,started_at,ended_at,initial_empty_boxes").single();
    if (sessionError) setError(sessionError.message);
    else { setActiveSession(data as CollectionSession); setShowSessionChoice(false); setNotice(language === "ko" ? "수거 세션이 시작되었습니다." : "Collection session started."); }
    setStartingSession(false);
  }
  async function endCollectionSession() {
    if (!supabase || !activeSession) return;
    const confirmed = window.confirm(language === "ko" ? "오늘 수거 세션을 종료하시겠습니까?" : "End the current collection session?");
    if (!confirmed) return;
    const { error: sessionError } = await supabase.from("collection_sessions").update({ ended_at: new Date().toISOString() }).eq("id", activeSession.id);
    if (sessionError) setError(sessionError.message);
    else { setActiveSession(null); setShowSessionChoice(true); setNotice(language === "ko" ? "수거 세션이 종료되었습니다." : "Collection session ended."); }
  }

  async function signIn() {
    if (!supabase) return;
    setError("");
    const { error: authError } = await supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: "https://jaeryunbiotech.vercel.app" } });
    if (authError) setError(authError.message);
  }
  async function signOut() {
    if (!supabase) return;
    await supabase.auth.signOut(); setUserEmail(null); setProfile(null); setCompanies([]); setHistory([]); setSavedRoutes([]);
  }
  function distanceMetres(aLat: number, aLng: number, bLat: number, bLng: number) {
    const toRad = (value: number) => value * Math.PI / 180;
    const dLat = toRad(bLat - aLat);
    const dLng = toRad(bLng - aLng);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) ** 2;
    return 6371000 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  }


  function toggleRouteCompany(companyId: string) {
    setRouteSelectedIds((current) => current.includes(companyId) ? current.filter((id) => id !== companyId) : [...current, companyId]);
    setRouteOrderIds([]);
  }

  function useRouteStartLocation() {
    if (!navigator.geolocation) { setError("Geolocation is not supported by this browser."); return; }
    setGettingRouteStart(true); setError("");
    navigator.geolocation.getCurrentPosition((position) => {
      setRouteStartLocation({ latitude: position.coords.latitude, longitude: position.coords.longitude });
      setGettingRouteStart(false);
      setNotice(language === "ko" ? "출발 위치가 현재 위치로 설정되었습니다." : "Your current location is set as the route starting point.");
    }, (geoError) => {
      setGettingRouteStart(false);
      setError(geoError.code === 1 ? "Location permission was denied. Allow location access in your browser." : "Unable to get your location. Try again.");
    }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
  }

  async function saveCurrentRoute() {
    if (!supabase || orderedRouteCompanies.length === 0) return;
    const name = routeSaveName.trim() || (language === "ko" ? `수거 경로 ${new Date().toLocaleDateString("ko-KR")}` : `Collection route ${new Date().toLocaleDateString()}`);
    setSavingRoute(true); setError(""); setNotice("");
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData.user) {
      setError(language === "ko" ? "로그인 후 경로를 저장하세요." : "Please sign in to save this route.");
      setSavingRoute(false); return;
    }
    const { data, error: saveError } = await supabase.from("saved_routes").insert({
      user_id: userData.user.id,
      name,
      company_ids: routeSelectedIds,
      ordered_company_ids: orderedRouteCompanies.map((company) => company.id),
      start_location: routeStartLocation
    }).select("id,name,company_ids,ordered_company_ids,start_location,created_at").single();
    if (saveError) setError(saveError.message);
    else {
      setSavedRoutes((current) => [data as SavedRoute, ...current]);
      setRouteSaveName("");
      setNotice(language === "ko" ? "경로가 저장되었습니다." : "Route saved successfully.");
    }
    setSavingRoute(false);
  }

  function loadSavedRoute(route: SavedRoute) {
    const availableIds = new Set(companies.map((company) => company.id));
    const selected = route.company_ids.filter((id) => availableIds.has(id));
    const ordered = route.ordered_company_ids.filter((id) => availableIds.has(id));
    setRouteSelectedIds(selected);
    setRouteOrderIds(ordered);
    setRouteStartLocation(route.start_location);
    setNotice(language === "ko" ? `저장된 경로 "${route.name}"을 불러왔습니다.` : `Loaded saved route "${route.name}".`);
    setError("");
  }

  async function deleteSavedRoute(routeId: string) {
    if (!supabase) return;
    const { error: deleteError } = await supabase.from("saved_routes").delete().eq("id", routeId);
    if (deleteError) setError(deleteError.message);
    else setSavedRoutes((current) => current.filter((route) => route.id !== routeId));
  }

  function optimizeCollectionRoute() {
    const remaining = routeSelectedIds.map((id) => companies.find((company) => company.id === id))
      .filter((company): company is Company => !!company && company.latitude !== null && company.longitude !== null);
    if (remaining.length === 0) {
      setError(language === "ko" ? "GPS 좌표가 등록된 업체를 선택하세요." : "Select companies with saved GPS coordinates.");
      return;
    }
    const missing = routeSelectedIds.length - remaining.length;
    let current = routeStartLocation;
    const ordered: Company[] = [];
    while (remaining.length) {
      let nearestIndex = 0;
      if (current) {
        let best = Number.POSITIVE_INFINITY;
        remaining.forEach((company, index) => {
          const d = distanceMetres(current!.latitude, current!.longitude, company.latitude!, company.longitude!);
          if (d < best) { best = d; nearestIndex = index; }
        });
      }
      const next = remaining.splice(nearestIndex, 1)[0];
      ordered.push(next);
      current = { latitude: next.latitude!, longitude: next.longitude! };
    }
    setRouteOrderIds(ordered.map((company) => company.id));
    setError("");
    setNotice(missing > 0
      ? (language === "ko" ? `GPS 좌표가 없는 업체 ${missing}곳은 경로에서 제외했습니다.` : `${missing} selected compan${missing === 1 ? "y has" : "ies have"} no GPS coordinates and were excluded.`)
      : (language === "ko" ? "추천 방문 순서가 생성되었습니다." : "Suggested visit order generated."));
  }

  const orderedRouteCompanies = useMemo(() => routeOrderIds.map((id) => companies.find((company) => company.id === id)).filter((company): company is Company => !!company), [routeOrderIds, companies]);
  const filteredRouteCompanies = useMemo(() => {
    const search = routeCompanyQuery.trim().toLocaleLowerCase();
    return companies.filter((company) => {
      const matchesSearch = !search || [company.name_ko, company.name_en, company.address].some((value) => (value || "").toLocaleLowerCase().includes(search));
      const matchesCategory = routeCategoryFilter === "all" || company.category === routeCategoryFilter;
      const matchesHyoksin = !routeHyoksinOnly || company.is_hyoksin;
      return matchesSearch && matchesCategory && matchesHyoksin;
    });
  }, [companies, routeCompanyQuery, routeCategoryFilter, routeHyoksinOnly]);
  const unloadingDestination = { id: "jaeryun-unloading", name: "Jaeryun Biotech · 하차 / Unloading", address: "경북 김천시 오송길 125-36", latitude: 36.145374, longitude: 128.149872 };
  const routeMapStops = useMemo(() => [
    ...orderedRouteCompanies.map((company) => ({id:company.id,name:company.name_ko || company.name_en || "Company",latitude:company.latitude!,longitude:company.longitude!})),
    ...(orderedRouteCompanies.length ? [{id:unloadingDestination.id,name:unloadingDestination.name,latitude:unloadingDestination.latitude,longitude:unloadingDestination.longitude}] : [])
  ], [orderedRouteCompanies]);
  const estimatedRouteMetres = orderedRouteCompanies.reduce((total, company, index) => {
    const previous = index === 0 ? routeStartLocation : { latitude: orderedRouteCompanies[index - 1].latitude!, longitude: orderedRouteCompanies[index - 1].longitude! };
    return total + (previous ? distanceMetres(previous.latitude, previous.longitude, company.latitude!, company.longitude!) : 0);
  }, 0) + (orderedRouteCompanies.length ? distanceMetres(orderedRouteCompanies[orderedRouteCompanies.length - 1].latitude!, orderedRouteCompanies[orderedRouteCompanies.length - 1].longitude!, unloadingDestination.latitude, unloadingDestination.longitude) : 0);
  const kakaoRouteUrl = (() => {
    if (orderedRouteCompanies.length === 0) return null;
    const hasCurrentOrigin = !!routeStartLocation;
    const origin = routeStartLocation || {
      latitude: orderedRouteCompanies[0].latitude!,
      longitude: orderedRouteCompanies[0].longitude!
    };
    const routeDestinations = [
      ...(hasCurrentOrigin ? orderedRouteCompanies : orderedRouteCompanies.slice(1)),
      unloadingDestination
    ];
    // KakaoMap route links accept a limited number of stops. Keep the final unloading point even when the route is long.
    const included = routeDestinations.length <= 6
      ? routeDestinations
      : [...routeDestinations.slice(0, 5), unloadingDestination];
    const params = new URLSearchParams({
      sp: `${origin.latitude},${origin.longitude}`,
      ep: `${included[included.length - 1].latitude},${included[included.length - 1].longitude}`,
      by: "car"
    });
    included.slice(0, -1).forEach((stop, index) => {
      if (index < 5) params.set(index === 0 ? "vp" : `vp${index + 1}`, `${stop.latitude},${stop.longitude}`);
    });
    return { url: `https://m.map.kakao.com/scheme/route?${params.toString()}`, includedCount: included.length + (hasCurrentOrigin ? 0 : 1), totalCount: routeDestinations.length + (hasCurrentOrigin ? 0 : 1) };
  })();


  function addCollectionByLocation() {
    if (!navigator.geolocation) { setError("Geolocation is not supported by this browser."); return; }
    setLocatingCollect(true); setError(""); setNotice("");
    navigator.geolocation.getCurrentPosition((position) => {
      const { latitude, longitude } = position.coords;
      const nearest = companies
        .filter((company) => company.latitude !== null && company.longitude !== null)
        .map((company) => ({ company, distance: distanceMetres(latitude, longitude, company.latitude!, company.longitude!) }))
        .sort((a, b) => a.distance - b.distance)[0];
      setLocatingCollect(false);
      if (!nearest) {
        setError("No saved company has GPS coordinates. Ask an admin to add a location to the company first.");
        return;
      }
      setSelectedCompany(nearest.company.id);
      setWeightKg("");
      setNotice(`Nearest company selected: ${nearest.company.name_ko || nearest.company.name_en || "Company"} · ${Math.round(nearest.distance)} m away`);
    }, (geoError) => {
      setLocatingCollect(false);
      setError(geoError.code === 1 ? "Location permission was denied. Allow location access in your browser." : "Unable to get your phone location. Try again.");
    }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
  }

  useEffect(() => {
    if (activeTab !== "collect" || !profile?.is_active || companies.length === 0 || typeof navigator === "undefined" || !navigator.geolocation) return;
    const watchId = navigator.geolocation.watchPosition((position) => {
      const { latitude, longitude } = position.coords;
      const nearby = companies
        .filter((company) => company.is_active && company.latitude !== null && company.longitude !== null)
        .map((company) => ({ company, distance: distanceMetres(latitude, longitude, company.latitude!, company.longitude!) }))
        .filter((item) => item.distance <= 120)
        .sort((a, b) => a.distance - b.distance)
        .map((item) => item.company);
      if (nearby.length === 0) {
        arrivalZoneKeyRef.current = "";
        return;
      }
      const zoneKey = nearby.map((company) => company.id).sort().join("|");
      if (zoneKey === arrivalZoneKeyRef.current) return;
      arrivalZoneKeyRef.current = zoneKey;
      setArrivalCompanies(nearby);
      setArrivalSelectedId(nearby.length === 1 ? nearby[0].id : "");
      if (nearby.length === 1) {
        setSelectedCompany(nearby[0].id);
        setWeightKg("");
      }
    }, () => {
      // Keep the collection page usable if location permission is unavailable.
    }, { enableHighAccuracy: true, maximumAge: 3000, timeout: 20000 });
    return () => {
      navigator.geolocation.clearWatch(watchId);
      arrivalZoneKeyRef.current = "";
    };
  }, [activeTab, profile?.is_active, companies]);

  function startEditCollection(item: Collection) {
    setEditingCollectionId(item.id);
    setEditCollectionCompanyId(item.company_id);
    setEditCollectionBoxCount(String(item.box_count));
    setEditCollectionWeightKg(item.weight_kg === null ? "" : String(item.weight_kg));
    setEditCollectionNotes(item.notes || "");
    setError(""); setNotice("");
  }

  async function updateCollection(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || profile?.role !== "admin" || !profile.is_active || !editingCollectionId) return;
    const count = Number(editCollectionBoxCount);
    const weight = editCollectionWeightKg.trim() === "" ? null : Number(editCollectionWeightKg);
    if (!editCollectionCompanyId || !Number.isInteger(count) || count < 1 || (weight !== null && (!Number.isFinite(weight) || weight < 0))) {
      setError(language === "ko" ? "업체를 선택하고 올바른 박스 수를 입력하세요." : "Choose a company and enter a valid box count.");
      return;
    }
    setSaving(true); setError(""); setNotice("");
    const { error: updateError } = await supabase.from("collections").update({
      company_id: editCollectionCompanyId,
      box_count: count,
      weight_kg: weight,
      notes: editCollectionNotes.trim() || null
    }).eq("id", editingCollectionId);
    if (updateError) setError(updateError.message);
    else {
      setNotice(language === "ko" ? "수거 기록이 수정되었습니다. 변경 내역이 감사 로그에 저장되었습니다." : "Collection updated. The change has been recorded in the audit log.");
      setEditingCollectionId(null);
      await loadWorkspace(supabase);
    }
    setSaving(false);
  }

  async function deleteCollection(item: Collection) {
    if (!supabase || profile?.role !== "admin" || !profile.is_active) return;
    const companyName = item.company?.name_ko || item.company?.name_en || "Company";
    const confirmed = window.confirm(language === "ko"
      ? `정말 이 수거 기록을 삭제하시겠습니까?\\n업체: ${companyName}\\n박스: ${item.box_count}\\n삭제된 기록은 일반 목록과 통계에서 제외됩니다.`
      : `Delete this collection record?\\nCompany: ${companyName}\\nBoxes: ${item.box_count}\\nIt will be hidden from collection history and analytics.`);
    if (!confirmed) return;
    setSaving(true); setError(""); setNotice("");
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData.user) {
      setError(language === "ko" ? "로그인 상태를 확인할 수 없습니다." : "Please sign in again.");
      setSaving(false);
      return;
    }
    const { error: deleteError } = await supabase.from("collections")
      .update({ deleted_at: new Date().toISOString(), deleted_by: userData.user.id })
      .eq("id", item.id)
      .is("deleted_at", null);
    if (deleteError) setError(deleteError.message);
    else {
      setSelectedDailyCollectionId(null);
      setEditingCollectionId(null);
      setNotice(language === "ko" ? "수거 기록이 삭제되었습니다." : "Collection deleted successfully.");
      await loadWorkspace(supabase);
    }
    setSaving(false);
  }

  async function saveCollection(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || !profile || profile.role !== "driver" && profile.role !== "admin") return;
    if (!profile.is_active) { setError("Your account is inactive. Contact the administrator."); return; }
    const count = Number(boxCount);
    const weight = weightKg.trim() === "" ? null : Number(weightKg);
    if (!selectedCompany || !Number.isInteger(count) || count < 1 || (weight !== null && (!Number.isFinite(weight) || weight < 0))) { setError("Choose a company and enter a valid box count."); return; }
    setSaving(true); setError(""); setNotice("");
    const { data: createdCollection, error: insertError } = await supabase.from("collections").insert({
      company_id: selectedCompany, driver_id: profile.id, box_count: count, weight_kg: weight,
      notes: collectionNotes.trim() || null
    }).select("id").single();
    if (insertError) setError(insertError.message);
    else {
      let photoError = "";
      if (collectionPhotos.length > 0 && createdCollection?.id) {
        setUploadingCollectionPhotos(true);
        const uploads = await Promise.all(collectionPhotos.map((file) => {
          const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
          const path = `collections/${createdCollection.id}/${crypto.randomUUID()}-${safeName}`;
          return supabase.storage.from("collecta-media").upload(path, file, { contentType: file.type, upsert: false });
        }));
        photoError = uploads.find((result) => result.error)?.error?.message ?? "";
        setUploadingCollectionPhotos(false);
      }
      setNotice(photoError ? `Collection saved, but a photo could not be uploaded: ${photoError}` : "Collection saved successfully · Collecte enregistrée.");
      setBoxCount("1"); setWeightKg(""); setCollectionNotes(""); setCollectionPhotos([]); await loadWorkspace(supabase);
    }
    setSaving(false);
  }
  async function geocodeCompanyAddress(address: string) {
    if (!supabase) throw new Error("Please sign in again.");
    const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
    if (sessionError || !sessionData.session?.access_token) throw new Error("Please sign in again to locate this address.");
    const response = await fetch("/api/geocode", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${sessionData.session.access_token}` },
      body: JSON.stringify({ address }),
    });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || "Could not find the address on the map.");
    return { latitude: Number(payload.latitude), longitude: Number(payload.longitude) };
  }

  async function saveCompany(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || profile?.role !== "admin" || !profile.is_active) return;
    if (!newCompany.address.trim() && !companyLocation) { setError("Enter an address or use your current location."); return; }
    setSaving(true); setError(""); setNotice("");
    let coordinates = companyLocation;
    try {
      if (newCompany.address.trim()) coordinates = await geocodeCompanyAddress(newCompany.address.trim());
    } catch (geocodeError) {
      setError(geocodeError instanceof Error ? geocodeError.message : "Could not locate this address.");
      setSaving(false);
      return;
    }
    const { error: insertError } = await supabase.from("companies").insert({
      name_ko: newCompany.name_ko.trim() || null, name_en: newCompany.name_en.trim() || null,
      address: newCompany.address.trim() || `GPS: ${coordinates!.latitude}, ${coordinates!.longitude}`,
      latitude: coordinates?.latitude ?? null, longitude: coordinates?.longitude ?? null,
      phone: newCompany.phone.trim() || null,
      category: newCompany.category,
      is_hyoksin: newCompany.is_hyoksin,
      billing_type: newCompany.billing_type,
      created_by: profile.id, updated_by: profile.id
    });
    if (insertError) setError(insertError.message);
    else { setNotice("Company added successfully · 업체가 추가되었습니다."); setNewCompany({ name_ko: "", name_en: "", address: "", phone: "", category: "other", is_hyoksin: false, billing_type: null }); setCompanyLocation(null); setShowCompanyForm(false); await loadWorkspace(supabase); }
    setSaving(false);
  }

  async function openCompanyPhotos(company: Company) {
    if (!supabase) return;
    setPhotoCompany(company); setCompanyPhotos([]); setCompanyPhotoType("general"); setLoadingCompanyPhotos(true);
    const folders = ["general", "box-location"] as const;
    const results = await Promise.all(folders.map(async (type) => {
      const prefix = `companies/${company.id}/${type}`;
      const { data, error: listError } = await supabase.storage.from("collecta-media").list(prefix, { limit: 100, sortBy: { column: "created_at", order: "desc" } });
      if (listError) return [];
      const files = (data ?? []).filter((item) => item.name && !item.name.endsWith("/"));
      const signed = await Promise.all(files.map(async (item) => {
        const path = `${prefix}/${item.name}`;
        const { data: signedData } = await supabase.storage.from("collecta-media").createSignedUrl(path, 3600);
        return signedData?.signedUrl ? { name: item.name, url: signedData.signedUrl, type } : null;
      }));
      return signed.filter((item): item is {name:string;url:string;type:"general"|"box-location"} => item !== null);
    }));
    setCompanyPhotos(results.flat()); setLoadingCompanyPhotos(false);
  }

  async function uploadCompanyPhotos(files: File[] | null) {
    if (!supabase || !photoCompany || !files?.length) return;
    setUploadingCompanyPhotos(true); setError("");
    const uploads = await Promise.all(files.map((file) => {
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const path = `companies/${photoCompany.id}/${companyPhotoType}/${crypto.randomUUID()}-${safeName}`;
      return supabase.storage.from("collecta-media").upload(path, file, { contentType: file.type, upsert: false });
    }));
    const failed = uploads.find((result) => result.error)?.error;
    if (failed) setError(`Photo upload failed: ${failed.message}`);
    else setNotice("Company photos uploaded successfully.");
    await openCompanyPhotos(photoCompany);
    setUploadingCompanyPhotos(false);
  }

  function startEditCompany(company: Company) {
    setEditingCompanyId(company.id);
    setNewCompany({ name_ko: company.name_ko ?? "", name_en: company.name_en ?? "", address: company.address.startsWith("GPS:") ? "" : company.address, phone: company.phone ?? "", category: (company.category || "other") as CompanyCategory, is_hyoksin: !!company.is_hyoksin, billing_type: company.billing_type ?? null });
    setCompanyLocation(company.latitude !== null && company.longitude !== null ? { latitude: company.latitude, longitude: company.longitude } : null);
    setShowCompanyForm(false);
    setError(""); setNotice("");
  }

  async function updateCompany(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || profile?.role !== "admin" || !profile.is_active || !editingCompanyId) return;
    if (!newCompany.address.trim() && !companyLocation) { setError("Enter an address or use the location button."); return; }
    setSaving(true); setError(""); setNotice("");
    let coordinates = companyLocation;
    try {
      if (newCompany.address.trim()) coordinates = await geocodeCompanyAddress(newCompany.address.trim());
    } catch (geocodeError) {
      setError(geocodeError instanceof Error ? geocodeError.message : "Could not locate this address.");
      setSaving(false);
      return;
    }
    const { error: updateError } = await supabase.from("companies").update({
      name_ko: newCompany.name_ko.trim() || null,
      name_en: newCompany.name_en.trim() || null,
      address: newCompany.address.trim() || `GPS: ${coordinates!.latitude}, ${coordinates!.longitude}`,
      latitude: coordinates?.latitude ?? null,
      longitude: coordinates?.longitude ?? null,
      phone: newCompany.phone.trim() || null,
      category: newCompany.category,
      is_hyoksin: newCompany.is_hyoksin,
      billing_type: newCompany.billing_type,
      updated_by: profile.id
    }).eq("id", editingCompanyId);
    if (updateError) setError(updateError.message);
    else { setNotice("Company updated successfully."); setEditingCompanyId(null); setNewCompany({ name_ko: "", name_en: "", address: "", phone: "", category: "other", is_hyoksin: false, billing_type: null }); setCompanyLocation(null); await loadWorkspace(supabase); }
    setSaving(false);
  }

  function useCurrentLocation() {
    if (!navigator.geolocation) { setError("Geolocation is not supported by this browser."); return; }
    setLocating(true); setError("");
    navigator.geolocation.getCurrentPosition(
      (position) => { setCompanyLocation({ latitude: position.coords.latitude, longitude: position.coords.longitude }); setLocating(false); },
      (geoError) => { setError(geoError.code === 1 ? "Location permission was denied. Allow location access in your browser." : "Unable to get your location. Try again."); setLocating(false); },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  }

  async function searchCompaniesByName() {
    if (!supabase || profile?.role !== "admin" || !profile.is_active) return;
    const searchTerm = companyNameQuery.trim();
    if (searchTerm.length < 2) { setError("Enter at least 2 characters to search by company name."); return; }
    setSearchingCompanyName(true); setCompanyNameResults([]); setError(""); setNotice("");
    try {
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError || !sessionData.session?.access_token) throw new Error("Please sign in again to search companies.");
      const response = await fetch(`/api/company-search?q=${encodeURIComponent(searchTerm)}`, { headers: { Authorization: `Bearer ${sessionData.session.access_token}` } });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Company name search failed.");
      setCompanyNameResults((payload.places ?? []) as NearbyPlace[]);
      if ((payload.places ?? []).length === 0) setNotice("No companies found. Try another name or use manual entry.");
    } catch (searchError) {
      setError(searchError instanceof Error ? searchError.message : "Company name search failed.");
    } finally { setSearchingCompanyName(false); }
  }

  function selectCompanyNameResult(place: NearbyPlace) {
    setNewCompany({ name_ko: place.place_name, name_en: "", address: place.road_address_name || place.address_name, phone: place.phone || "", category: nearbyCategoryKey(place) === "other" ? "other" : nearbyCategoryKey(place) as CompanyCategory, is_hyoksin: false, billing_type: null });
    setCompanyLocation({ latitude: Number(place.y), longitude: Number(place.x) });
    setCompanyNameResults([]); setCompanyNameQuery(""); setCompanyAddMode("manual"); setNotice(`Selected: ${place.place_name}`); setError("");
  }

  async function findNearbyPlaces() {
    if (!supabase) return;
    if (!navigator.geolocation) { setError("Geolocation is not supported by this browser."); return; }
    setSearchingNearby(true); setNearbyPlaces([]); setError(""); setNotice("");
    navigator.geolocation.getCurrentPosition(async (position) => {
      const latitude = position.coords.latitude;
      const longitude = position.coords.longitude;
      setCompanyLocation({ latitude, longitude });
      setNearbySearchOrigin({ latitude, longitude, accuracy: position.coords.accuracy });
      try {
        const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
        if (sessionError || !sessionData.session?.access_token) throw new Error("Please sign in again to search nearby places.");
        const response = await fetch(`/api/nearby-places?lat=${latitude}&lng=${longitude}&radius=${nearbyRadius}`, {
          headers: { Authorization: `Bearer ${sessionData.session.access_token}` },
        });
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || "Nearby search failed.");
        setNearbyPlaces((payload.places ?? []) as NearbyPlace[]);
        if ((payload.places ?? []).length === 0) setNotice(`No matching places found within ${nearbyRadius} metres.`);
      } catch (searchError) {
        setError(searchError instanceof Error ? searchError.message : "Nearby search failed.");
      } finally {
        setSearchingNearby(false);
      }
    }, (geoError) => {
      setError(geoError.code === 1 ? "Location permission was denied. Allow location access in your browser." : "Unable to get your location. Try again.");
      setSearchingNearby(false);
    }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
  }

  function selectNearbyPlace(place: NearbyPlace) {
    setNewCompany({
      name_ko: place.place_name,
      name_en: "",
      address: place.road_address_name || place.address_name,
      phone: place.phone || "",
      category: nearbyCategoryKey(place) === "other" ? "other" : nearbyCategoryKey(place) as CompanyCategory,
      is_hyoksin: false,
      billing_type: null,
    });
    setCompanyLocation({ latitude: Number(place.y), longitude: Number(place.x) });
    setNearbyPlaces([]);
    setCompanyAddMode("manual");
    setNotice(`Selected: ${place.place_name}`);
    setError("");
  }

  const filteredCompanies = companies.filter((company) => {
    const term = query.trim().toLowerCase();
    const matchesText = !term || [company.name_ko ?? "", company.name_en ?? "", company.address, company.phone ?? ""].some((value) => value.toLowerCase().includes(term));
    return matchesText && (companyCategoryFilter === "all" || company.category === companyCategoryFilter) && (!companyHyoksinOnly || company.is_hyoksin) && (companyBillingFilter === "all" || company.billing_type === companyBillingFilter);
  });
  const selected = companies.find((company) => company.id === selectedCompany);
  const historyCutoff = historyPeriod === "all" ? null : Date.now() - Number(historyPeriod) * 24 * 60 * 60 * 1000;
  const filteredNearbyPlaces = nearbyPlaces.filter((place) => nearbyCategoryFilter === "all" || nearbyCategoryKey(place) === nearbyCategoryFilter);
  const periodHistory = history.filter((item) => !historyCutoff || new Date(item.collected_at).getTime() >= historyCutoff);
  const totalBoxes = periodHistory.reduce((sum, item) => sum + Number(item.box_count || 0), 0);
  const activeCollectionDays = new Set(periodHistory.map((item) => new Date(item.collected_at).toLocaleDateString("en-CA"))).size;
  const averageBoxes = periodHistory.length ? totalBoxes / periodHistory.length : 0;
  const companyTotals = Object.values(periodHistory.reduce<Record<string, {name:string; collections:number; boxes:number}>>((acc, item) => {
    const key = item.company_id || item.company?.name_en || item.company?.name_ko || "unknown";
    if (!acc[key]) acc[key] = { name: item.company?.name_ko || item.company?.name_en || "Company", collections: 0, boxes: 0 };
    acc[key].collections += 1; acc[key].boxes += Number(item.box_count || 0); return acc;
  }, {})).sort((a,b) => b.boxes - a.boxes).slice(0,5);
  const chartDays = Array.from({length: historyPeriod === "7" ? 7 : 7}, (_, i) => {
    const date = new Date(); date.setHours(0,0,0,0); date.setDate(date.getDate() - (6-i));
    const key = date.toLocaleDateString("en-CA");
    const dayItems = periodHistory.filter((item) => new Date(item.collected_at).toLocaleDateString("en-CA") === key);
    return { key, label: date.toLocaleDateString("en", {weekday:"short"}), collections: dayItems.length, boxes: dayItems.reduce((sum,item) => sum + Number(item.box_count || 0),0) };
  });
  const maxDailyBoxes = Math.max(1, ...chartDays.map((day) => day.boxes));
  const dailyCollections = history.filter((item) => {
    const d = new Date(item.collected_at);
    const key = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
    return key === collectionDay;
  });
  const dailyBoxes = dailyCollections.reduce((sum, item) => sum + Number(item.box_count || 0), 0);
  const selectedDailyCollection = dailyCollections.find((item) => item.id === selectedDailyCollectionId) || dailyCollections[0] || null;

  if (!supabase) return <main className="setup-screen"><section className="setup-card"><img className="brand-logo-large" src="/icon.svg" alt="COLLECTA BIOTECH" /><p className="eyebrow">{t("FOOD COLLECTION OPERATIONS")}</p><h1>COLLECTA</h1><p className="brand-subtitle">BIOTECH</p><p className="muted">Connect the Supabase environment variables in Vercel to activate the application.</p><div className="notice"><strong>{t("Configuration required")}</strong><span>Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in Vercel → Project Settings → Environment Variables, then redeploy.</span></div></section></main>;
  if (loading) return <main className="center-screen"><div className="loader" /><p>{t("Loading COLLECTA…")}</p></main>;
  if (!userEmail) return <main className="setup-screen"><section className="setup-card"><img className="brand-logo-large" src="/icon.svg" alt="COLLECTA BIOTECH" /><p className="eyebrow">{t("FOOD COLLECTION MANAGEMENT")}</p><h1>COLLECTA</h1><p className="brand-subtitle">BIOTECH</p><p className="muted">{t("One shared workspace for your collection team.")}</p><button className="primary-button full-button" onClick={signIn}>{t("Continue with Google")}</button>{error && <p className="error">{error}</p>}<p className="small">{t("Secure sign-in · 한국어 / English")}</p></section></main>;

  return <main className={`app-shell mobile-tab-${activeTab}`}>
    <header className="topbar"><div className="brand"><img className="brand-logo-small" src="/icon.svg" alt="" /><span className="brand-wordmark">COLLECTA <small>BIOTECH</small></span></div><div className="account"><span className="account-email">{userEmail}</span><button className="text-button signout-button" onClick={signOut}><Icon name="logout" size={17} /><span>{t("Sign out")}</span></button></div></header>
    <section className="content">
      <div className="welcome-row"><div><p className="eyebrow">{t("COLLECTION WORKSPACE")}</p><h1>{t("Company list")}</h1><p className="muted">{t("공통 거래처 목록 · Shared company directory")}</p></div><span className="role-pill">{profile?.role ?? "pending"}{profile?.is_active === false ? " · inactive" : ""}</span></div>
      {profile?.is_active === false && <div className="notice warning"><strong>{t("Account inactive")}</strong><span>{t("Please contact the COLLECTA administrator to activate your account.")}</span></div>}
      {error && <div className="notice warning">{error}</div>}{notice && <div className="notice"><strong>{notice}</strong></div>}
      <div className="stats-grid"><article className="stat-card"><span>{t("Active companies · 활성 업체")}</span><strong>{companies.length}</strong></article><article className="stat-card"><span>{t("Recent collections · 최근 수거")}</span><strong>{history.length}</strong></article></div>
      {activeSession && (() => {
        const sessionCollections = history.filter((item) => item.driver_id === activeSession.driver_id && new Date(item.collected_at).getTime() >= new Date(activeSession.started_at).getTime());
        const sessionBoxes = sessionCollections.reduce((sum, item) => sum + Number(item.box_count || 0), 0);
        return <section className="live-session-dashboard">
          <div className="live-session-heading"><div><p className="eyebrow">LIVE COLLECTION SESSION</p><h2>{language === "ko" ? "오늘의 수거 현황" : "Today's collection"}</h2><p>{language === "ko" ? "세션 시작" : "Session started"} · {new Date(activeSession.started_at).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"})}</p></div><span className="session-live-pill"><i/> LIVE</span></div>
          <div className="session-kpis">
            <article className="session-kpi session-kpi-active"><span>{language === "ko" ? "수거 진행" : "Collections made"}</span><strong>{sessionCollections.length}</strong><small>{language === "ko" ? "방문 기록" : "company visits"}</small></article>
            <article className="session-kpi session-kpi-collected"><span>{language === "ko" ? "수거 박스" : "BOX collected"}</span><strong>{sessionBoxes.toLocaleString()}</strong><small>{language === "ko" ? "총 수거 수량" : "total collected"}</small></article>
            <article className="session-kpi session-kpi-empty"><span>{language === "ko" ? "빈 박스 출발 수량" : "Empty BOX at start"}</span><strong>{activeSession.initial_empty_boxes.toLocaleString()}</strong><small>{language === "ko" ? "차량 적재 수량" : "loaded in vehicle"}</small></article>
          </div>
          <div className="session-timeline-panel"><div className="session-timeline-title"><div><h3>{language === "ko" ? "오늘의 활동" : "Collection timeline"}</h3><p>{language === "ko" ? "시간순으로 표시" : "Visits in chronological order"}</p></div><span>{sessionCollections.length} {language === "ko" ? "건" : "visits"}</span></div>
            {sessionCollections.length ? <div className="session-timeline">{[...sessionCollections].sort((a,b)=>new Date(a.collected_at).getTime()-new Date(b.collected_at).getTime()).map((item)=><div className="session-timeline-item" key={item.id}><time>{new Date(item.collected_at).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"})}</time><span className="session-timeline-dot"/><div className="session-timeline-copy"><strong>{item.company?.name_ko || item.company?.name_en || "Company"}</strong><small>{item.box_count} BOX {language === "ko" ? "수거" : "collected"}</small></div><b>{item.box_count} <small>BOX</small></b></div>)}</div> : <div className="session-timeline-empty"><span>01</span><div><strong>{language === "ko" ? "첫 수거를 기다리는 중" : "Ready for your first collection"}</strong><p>{language === "ko" ? "수거를 저장하면 여기에 시간순으로 표시됩니다." : "Saved collections will appear here automatically."}</p></div></div>}
          </div>
          <div className="session-footer"><span>{language === "ko" ? "빈 박스 출발 수량은 참고용이며, 현재 재고는 별도 교환 기록이 필요합니다." : "Empty-box figure is the starting vehicle count; live stock changes require exchange tracking."}</span><button type="button" className="secondary-button" onClick={() => void endCollectionSession()}>{language === "ko" ? "세션 종료" : "End session"}</button></div>
        </section>;
      })()}
      <div className="workspace-grid">
        <section className="panel tab-panel tab-collect"><div className="panel-heading"><div className="section-icon green-icon"><Icon name="truck" size={21} /></div><div><h2>{t("Record a collection")}</h2><p className="muted">{t("수거 등록 · Save a new collection")}</p></div></div>
          <form className="stack-form" onSubmit={saveCollection}>
            <button type="button" className="location-collect-button" onClick={addCollectionByLocation} disabled={locatingCollect || companies.length === 0}>
              <span className="location-collect-icon"><Icon name="locate" size={22} /></span>
              <span><strong>{t(locatingCollect ? "Finding nearest company…" : "Add collect by localisation")}</strong><small>{t("현재 위치로 가장 가까운 업체 자동 선택")}</small></span>
              <span className="location-collect-arrow">›</span>
            </button>
            <label>{t("Company / 업체")}<select className="search-input" value={selectedCompany} onChange={(e) => { setSelectedCompany(e.target.value); setWeightKg(""); }} required><option value="">{t("Select a company")}</option>{companies.map((c) => <option key={c.id} value={c.id}>{c.name_ko || c.name_en || "Unnamed company"}{c.name_ko && c.name_en ? " · " + c.name_en : ""}</option>)}</select></label>
            <div className="box-count-card">
              <div className="box-count-heading"><span className="box-count-icon"><Icon name="boxes" size={23} /></span><span><strong>{t("Number of boxes")}</strong><small>{language === "ko" ? "수거 박스 수" : "Boxes"}</small></span></div>
              <div className="box-stepper"><button type="button" aria-label="Decrease box count" onClick={() => setBoxCount(String(Math.max(1, (Number(boxCount) || 1) - 1)))}><Icon name="minus" size={20} /></button><strong>{boxCount || "1"}</strong><button type="button" aria-label="Increase box count" onClick={() => setBoxCount(String((Number(boxCount) || 1) + 1))}><Icon name="plus" size={20} /></button></div>
            </div>
            {selected && <div className="billing-collection-banner"><strong><span aria-hidden="true">⚠</span> {selected.billing_type || "BILLING TYPE NOT SET"}</strong><small>{selected.billing_type === "FULL_BOX" ? "Billing by box" : selected.billing_type === "REAL_WEIGHT" ? "Billing by actual weight" : "Ask admin to configure billing"}</small></div>}
            {selected?.billing_type && <label className="weight-kg-field">KG (optional)<input className="search-input" type="number" min="0" step="0.001" inputMode="decimal" value={weightKg} onChange={(e) => setWeightKg(e.target.value)} placeholder="Enter weight in kg" /></label>}
            <label>{t("Collection note / 수거 메모")}<textarea className="search-input notes-input" value={collectionNotes} onChange={(e) => setCollectionNotes(e.target.value)} placeholder={t("Add details about this collection…")} /></label>
            <div className="collection-camera-row"><label className={`camera-icon-button${uploadingCollectionPhotos ? " disabled" : ""}`} title="Take a collection photo" aria-label="Take a collection photo">{uploadingCollectionPhotos ? <span className="photo-upload-spinner" aria-label="Uploading" /> : <Icon name="camera" size={24}/>}<input type="file" accept="image/*" capture="environment" disabled={uploadingCollectionPhotos || saving} onChange={(e) => { const file = e.target.files?.[0]; if (file) setCollectionPhotos((current) => [...current, file]); e.currentTarget.value = ""; }}/></label></div>
            {collectionPhotos.length > 0 && <div className="selected-photo-list">{collectionPhotos.map((file,i) => <span key={i}><Icon name="image" size={15}/>{file.name}</span>)}</div>}
            <button className="primary-button save-button" disabled={saving || !profile?.is_active || companies.length === 0}><Icon name="check" size={19} />{saving ? t("Saving…") : t("Save collection · 수거 저장")}</button>
          </form>
          {companies.length === 0 && <p className="small">{t("No active companies are registered yet.")}</p>}
          <section aria-label="Daily collection details" style={{marginTop:24,paddingTop:22,borderTop:"1px solid var(--border, #e5e7eb)"}}>
            <div className="panel-heading" style={{alignItems:"center",flexWrap:"wrap"}}>
              <div><h2>{language === "ko" ? "일일 수거 상세" : "Daily collection details"}</h2><p className="muted">{language === "ko" ? "선택한 날짜의 모든 수거 기록" : "All collection records for the selected day"}</p></div>
              <label style={{display:"flex",alignItems:"center",gap:8}}><span className="small">{language === "ko" ? "날짜" : "Date"}</span><input aria-label="Collection date" type="date" className="search-input" style={{width:"auto"}} value={collectionDay} onChange={(e) => {setCollectionDay(e.target.value);setSelectedDailyCollectionId(null);}} /></label>
            </div>
            <div className="stats-grid" style={{margin:"14px 0"}}>
              <article className="stat-card"><span>{language === "ko" ? "수거 횟수" : "Collections"}</span><strong>{dailyCollections.length}</strong></article>
              <article className="stat-card"><span>{language === "ko" ? "수거 박스" : "Boxes collected"}</span><strong>{dailyBoxes.toLocaleString()}</strong></article>
              <article className="stat-card"><span>{language === "ko" ? "업체 수" : "Companies visited"}</span><strong>{new Set(dailyCollections.map((item) => item.company_id)).size}</strong></article>
            </div>
            {dailyCollections.length === 0 ? <div className="empty-state"><strong>{language === "ko" ? "이 날짜에 수거 기록이 없습니다." : "No collections recorded for this date."}</strong><p>{language === "ko" ? "날짜를 변경하거나 새 수거를 등록하세요." : "Choose another date or record a new collection."}</p></div> :
              <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,260px),1fr))",gap:14}}>
                <div style={{display:"grid",gap:8,alignContent:"start"}}>
                  {dailyCollections.map((item) => <button type="button" key={item.id} onClick={() => setSelectedDailyCollectionId(item.id)} aria-pressed={(selectedDailyCollection?.id === item.id)} style={{textAlign:"left",padding:14,borderRadius:12,border:selectedDailyCollection?.id === item.id ? "2px solid var(--primary, #16a34a)" : "1px solid var(--border, #e5e7eb)",background:selectedDailyCollection?.id === item.id ? "var(--surface-soft, #f0fdf4)" : "var(--surface, #fff)",color:"inherit",cursor:"pointer"}}>
                    <div style={{display:"flex",justifyContent:"space-between",gap:8,alignItems:"center"}}><strong>{item.company?.name_ko || item.company?.name_en || "Company"}</strong><span className="history-box-badge"><Icon name="boxes" size={14}/>{item.box_count}{item.weight_kg !== null ? ` · ${Number(item.weight_kg).toLocaleString()} kg` : ""}</span></div>
                    <small className="muted">{new Date(item.collected_at).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"})} · {item.driver?.display_name || "Driver"}</small>
                  </button>)}
                </div>
                {selectedDailyCollection && <article className="analytics-card" style={{padding:18,alignSelf:"start"}}>
                  <p className="eyebrow">{language === "ko" ? "수거 기록 상세" : "COLLECTION RECORD"}</p>
                  <h3 style={{margin:"4px 0 12px"}}>{selectedDailyCollection.company?.name_ko || selectedDailyCollection.company?.name_en || "Company"}</h3>
                  <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}>
                    <div><small className="muted">{language === "ko" ? "수거 날짜" : "Date & time"}</small><strong style={{display:"block"}}>{new Date(selectedDailyCollection.collected_at).toLocaleString()}</strong></div>
                    <div><small className="muted">{language === "ko" ? "박스 수" : "Boxes"}</small><strong style={{display:"block",fontSize:24}}>{selectedDailyCollection.box_count}</strong></div>
                    {selectedDailyCollection.weight_kg !== null && <div><small className="muted">KG</small><strong style={{display:"block",fontSize:24}}>{Number(selectedDailyCollection.weight_kg).toLocaleString()} kg</strong></div>}
                    <div><small className="muted">{language === "ko" ? "담당 기사" : "Driver"}</small><strong style={{display:"block"}}>{selectedDailyCollection.driver?.display_name || "—"}</strong></div>
                  </div>
                  <div style={{marginTop:14}}><small className="muted">{language === "ko" ? "수거 메모" : "Collection notes"}</small><p style={{margin:"5px 0 0",whiteSpace:"pre-wrap"}}>{selectedDailyCollection.notes || (language === "ko" ? "메모 없음" : "No notes added.")}</p></div>
                  <p className="small muted" style={{marginTop:14}}>ID: {selectedDailyCollection.id}</p>
                  {profile?.role === "admin" && <div className="collection-detail-actions"><button type="button" className="secondary-button" onClick={() => startEditCollection(selectedDailyCollection)} disabled={saving}><Icon name="edit" size={17}/>{language === "ko" ? "수거 기록 수정" : "Edit collection"}</button><button type="button" className="collection-delete-button" onClick={() => void deleteCollection(selectedDailyCollection)} disabled={saving}>{language === "ko" ? "수거 기록 삭제" : "Delete collection"}</button></div>}
                  {editingCollectionId === selectedDailyCollection.id && <form className="stack-form" style={{marginTop:16,paddingTop:16,borderTop:"1px solid var(--border, #e5e7eb)"}} onSubmit={updateCollection}>
                    <h3>{language === "ko" ? "수거 기록 수정" : "Correct collection record"}</h3>
                    <label>{language === "ko" ? "업체" : "Company"}<select className="search-input" value={editCollectionCompanyId} onChange={(e) => { setEditCollectionCompanyId(e.target.value); setEditCollectionWeightKg(""); }} required>{companies.map((c) => <option key={c.id} value={c.id}>{c.name_ko || c.name_en || "Unnamed company"}{c.name_ko && c.name_en ? " · " + c.name_en : ""}</option>)}</select></label>
                    <label>{language === "ko" ? "박스 수량" : "Number of boxes"}<input className="search-input" type="number" min="1" step="1" value={editCollectionBoxCount} onChange={(e) => setEditCollectionBoxCount(e.target.value)} required /></label>
                    {companies.find((c) => c.id === editCollectionCompanyId)?.billing_type && <label className="weight-kg-field">KG (optional)<input className="search-input" type="number" min="0" step="0.001" inputMode="decimal" value={editCollectionWeightKg} onChange={(e) => setEditCollectionWeightKg(e.target.value)} placeholder="Enter weight in kg" /></label>}
                    <label>{language === "ko" ? "메모" : "Notes"}<textarea className="search-input notes-input" value={editCollectionNotes} onChange={(e) => setEditCollectionNotes(e.target.value)} /></label>
                    <div className="company-actions"><button className="primary-button" disabled={saving}>{saving ? (language === "ko" ? "저장 중…" : "Saving…") : (language === "ko" ? "변경 저장" : "Save correction")}</button><button type="button" className="secondary-button" disabled={saving} onClick={() => setEditingCollectionId(null)}>{language === "ko" ? "취소" : "Cancel"}</button></div>
                  </form>}
                </article>}
              </div>}
          </section>
        </section>
        <section className="panel tab-panel tab-companies"><div className="panel-heading"><div className="section-icon blue-icon"><Icon name="building" size={21} /></div><div><h2>{t("Companies")}</h2><p className="muted">{t("Search the shared company directory.")}</p></div><span className="count">{filteredCompanies.length}</span></div>
          {profile?.role === "admin" && <button type="button" className="primary-button add-company-button company-add-top-button" onClick={() => { setEditingCompanyId(null); setCompanyAddMode("choices"); setShowCompanyForm(true); }}><Icon name="plus" size={18} />{t("Add company · 업체 추가")}</button>}
          <input className="search-input" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("Search / 업체 검색…")} />
          <button type="button" className={`secondary-button${companyHyoksinOnly ? " active" : ""}`} aria-pressed={companyHyoksinOnly} onClick={() => setCompanyHyoksinOnly((current) => !current)} style={{margin:"10px 0"}}>{companyHyoksinOnly ? "✓ " : ""}{t("HYOKSIN only")} · {companies.filter((company) => company.is_hyoksin).length}</button>
          <label className="category-filter-label">{t("Filter by category / 업종 필터")}
            <select className="search-input category-filter" value={companyCategoryFilter} onChange={(e) => setCompanyCategoryFilter(e.target.value)}>
              <option value="all">{t("All categories · 전체 업종")}</option>
              {COMPANY_CATEGORIES.map((category) => <option key={category} value={category}>{companyCategoryLabel(category, language)}</option>)}
            </select>
          </label>
          <label className="category-filter-label">Billing type
            <select className="search-input category-filter" value={companyBillingFilter} onChange={(e) => setCompanyBillingFilter(e.target.value as "all" | BillingType)}>
              <option value="all">All billing types</option><option value="FULL_BOX">FULL_BOX</option><option value="REAL_WEIGHT">REAL_WEIGHT</option>
            </select>
          </label>
          <div className="company-list">{filteredCompanies.map((c) => <article className="company-row" key={c.id}><div className={`company-avatar company-category-avatar company-category-${c.category || "other"}`} title={companyCategoryLabel(c.category || "other", language)}><Icon name={companyCategoryIcon(c.category || "other")} size={21}/></div><div className="company-info"><strong>{c.name_ko || c.name_en || "Unnamed company"}</strong>{c.name_en && <span>{c.name_en}</span>}<span className="company-category-label">{companyCategoryLabel(c.category || "other", language)}</span>{c.is_hyoksin && <span className="hyoksin-tag">HYOKSIN</span>}{c.billing_type && <span className="billing-type-tag">{c.billing_type}</span>}<small>{c.address}</small>{c.phone && <small>{c.phone}</small>}<div className="company-actions">{profile?.role === "admin" && <button type="button" className="icon-action edit-action" aria-label="Edit company" title="Edit company" onClick={() => startEditCompany(c)}><Icon name="edit" size={17} /></button>}<a className="icon-action map-action" href={c.latitude !== null && c.longitude !== null ? `kakaomap://look?p=${c.latitude},${c.longitude}` : `kakaomap://search?q=${encodeURIComponent(c.address)}`} aria-label="Open KakaoMap app" title="Open KakaoMap app"><Icon name="map" size={17} /></a><button type="button" className="icon-action photo-action" aria-label="Company photos" title="Company and box location photos" onClick={() => void openCompanyPhotos(c)}><Icon name="camera" size={17}/></button></div></div><span className="active-dot" /></article>)}
          {filteredCompanies.length === 0 && <div className="empty-state"><strong>{t("No companies found")}</strong><p>{t("Add companies from the administrator account.")}</p></div>}</div>
          {(showCompanyForm || editingCompanyId) && profile?.role === "admin" && <div className="company-modal-backdrop" role="presentation" onClick={(event) => { if (event.target === event.currentTarget) { setShowCompanyForm(false); setEditingCompanyId(null); } }}><section className="company-modal" role="dialog" aria-modal="true" aria-label={editingCompanyId ? t("Edit company") : t("Add company")}><div className="company-modal-heading"><div><p className="eyebrow">COLLECTA</p><h2>{editingCompanyId ? t("Edit company") : t("Add company · 업체 추가")}</h2></div><button type="button" className="icon-action" aria-label={t("Close")} onClick={() => { setShowCompanyForm(false); setEditingCompanyId(null); }}>×</button></div>{!editingCompanyId && companyAddMode === "choices" && <div className="company-add-choices"><button type="button" className="company-add-choice" onClick={() => setCompanyAddMode("manual")}><span className="company-choice-icon"><Icon name="edit" size={21}/></span><span><strong>Manually</strong><small>{language === "ko" ? "업체 정보를 직접 입력" : "Enter company details yourself"}</small></span><b>›</b></button><button type="button" className="company-add-choice" onClick={() => setCompanyAddMode("nearby")}><span className="company-choice-icon"><Icon name="pin" size={21}/></span><span><strong>Nearby company</strong><small>{language === "ko" ? "현재 위치 주변 업체 검색" : "Find businesses around your location"}</small></span><b>›</b></button><button type="button" className="company-add-choice" onClick={() => setCompanyAddMode("search")}><span className="company-choice-icon"><Icon name="search" size={21}/></span><span><strong>Search company</strong><small>{language === "ko" ? "업체명으로 검색" : "Search by company name"}</small></span><b>›</b></button></div>}{(editingCompanyId || companyAddMode !== "choices") && <form className="stack-form company-form" onSubmit={editingCompanyId ? updateCompany : saveCompany}>{(editingCompanyId || companyAddMode === "manual") && <><label>{t("Korean name (optional)")}<input className="search-input" value={newCompany.name_ko} onChange={(e) => setNewCompany({...newCompany,name_ko:e.target.value})} /></label><label>{t("English name")}<input className="search-input" value={newCompany.name_en} onChange={(e) => setNewCompany({...newCompany,name_en:e.target.value})} /></label><label>{t("Address")}<input className="search-input" value={newCompany.address} onChange={(e) => setNewCompany({...newCompany,address:e.target.value})} placeholder="Enter address or use GPS location" /></label><label>{t("Category / 업종")}<select className="search-input" value={newCompany.category} onChange={(e) => setNewCompany({...newCompany,category:e.target.value as CompanyCategory})}>{COMPANY_CATEGORIES.map((category) => <option key={category} value={category}>{companyCategoryLabel(category, language)}</option>)}</select></label><label className="hyoksin-checkbox"><input type="checkbox" checked={newCompany.is_hyoksin} onChange={(e) => setNewCompany({...newCompany,is_hyoksin:e.target.checked})} /><span><strong>Hyoksin</strong><small>{language === "ko" ? "혁신 업체 태그" : "Mark this company with the Hyoksin tag"}</small></span></label>
          <label>Billing type / 결제 방식<select className="search-input" value={newCompany.billing_type ?? ""} onChange={(e) => setNewCompany({...newCompany,billing_type:(e.target.value || null) as BillingType | null})}><option value="">Standard / No special billing</option><option value="FULL_BOX">FULL_BOX</option><option value="REAL_WEIGHT">REAL_WEIGHT</option></select></label></>}
          {!editingCompanyId && companyAddMode === "search" && <div className="company-name-search-block">
            <label>{t("Search company by name")}<input className="search-input" value={companyNameQuery} onChange={(e) => setCompanyNameQuery(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void searchCompaniesByName(); } }} placeholder={t("Type a company name…")} /></label>
            <button type="button" className="secondary-button" onClick={() => void searchCompaniesByName()} disabled={searchingCompanyName || companyNameQuery.trim().length < 2}>{searchingCompanyName ? t("Searching company names…") : t("Search by name")}</button>
            {companyNameResults.length > 0 && <div className="nearby-results"><div className="nearby-results-heading">{t("Company name results")} <span>{companyNameResults.length}</span></div>
              {companyNameResults.map((place) => <button type="button" className="nearby-place" key={place.id} onClick={() => selectCompanyNameResult(place)}><span className={`nearby-place-icon nearby-icon-${nearbyIcon(place)}`}><Icon name={nearbyIcon(place)} size={19} /></span><span className="nearby-place-info"><strong>{place.place_name}</strong><small>{place.category_name} · {place.road_address_name || place.address_name}</small></span><Icon name="check" size={17} /></button>)}
            </div>}
          </div>}
          {!editingCompanyId && companyAddMode === "nearby" && <div className="nearby-search-block">
            <button type="button" className="nearby-search-button" onClick={findNearbyPlaces} disabled={searchingNearby}>
              <Icon name="pin" size={19} />{t(searchingNearby ? "Searching within 200 m…" : "Find nearby businesses · 주변 업체 찾기")}
            </button>
            <div className="nearby-radius-control"><div className="nearby-radius-label"><label htmlFor="nearby-radius">{t("Search radius")}</label><strong>{nearbyRadius} m</strong></div><input id="nearby-radius" type="range" min="0" max="200" step="10" value={nearbyRadius} onChange={(e) => setNearbyRadius(Number(e.target.value))} disabled={searchingNearby} /><div className="nearby-radius-scale"><span>0 m</span><span>100 m</span><span>200 m</span></div></div>
            <p className="nearby-hint">{t("Hospitals · Schools · Restaurants · Public offices · Cafes · Bakeries")}{language === "ko" ? " · 회사 · 공장 · 산업단지 · 물류센터" : " · Companies · Factories · Industrial sites · Logistics"}</p>
            {nearbySearchOrigin && <p className="nearby-origin">GPS used: {nearbySearchOrigin.latitude.toFixed(6)}, {nearbySearchOrigin.longitude.toFixed(6)} · accuracy ±{Math.round(nearbySearchOrigin.accuracy)} m</p>}
            {nearbyPlaces.length > 0 && <div className="nearby-results"><div className="nearby-results-heading">{t("Nearby places ")}<span>{filteredNearbyPlaces.length} found</span></div>
              <label className="nearby-filter-label">{t("Filter nearby places")}<select className="search-input category-filter" value={nearbyCategoryFilter} onChange={(e) => setNearbyCategoryFilter(e.target.value)}><option value="all">{t("All nearby categories")}</option>{(["hospital","school","academy","restaurant","government","cafe","bakery","childcare","factory","office","other"] as const).map((category) => <option key={category} value={category}>{category === "other" ? t("Other places") : companyCategoryLabel(category, language)}</option>)}</select></label>
              {filteredNearbyPlaces.map((place) => <button type="button" className="nearby-place" key={place.id} onClick={() => selectNearbyPlace(place)}>
                <span className={`nearby-place-icon nearby-icon-${nearbyIcon(place)}`}><Icon name={nearbyIcon(place)} size={19} /></span>
                <span className="nearby-place-info"><strong>{place.place_name}</strong><small>{place.collecta_category} · {place.road_address_name || place.address_name}</small></span>
                <span className="nearby-distance">{Number(place.distance)} m</span>
              </button>)}
              {filteredNearbyPlaces.length === 0 && <p className="nearby-hint">{t("No places in this category.")}</p>}
            </div>}
          </div>}
          {(editingCompanyId || companyAddMode === "manual") && <><button type="button" className="secondary-button" onClick={useCurrentLocation} disabled={locating}>{locating ? t("Getting location…") : "＋ " + t("Use current location / 현재 위치 추가")}</button>{companyLocation && <p className="small">GPS location saved: {companyLocation.latitude.toFixed(6)}, {companyLocation.longitude.toFixed(6)}</p>}<label>{t("Phone")}<input className="search-input" value={newCompany.phone} onChange={(e) => setNewCompany({...newCompany,phone:e.target.value})} /></label><div className="company-actions"><button className="primary-button" disabled={saving}>{saving ? t("Saving…") : editingCompanyId ? t("Update company") : t("Save company")}</button><button type="button" className="secondary-button" onClick={() => { setEditingCompanyId(null); setShowCompanyForm(false); setNewCompany({ name_ko: "", name_en: "", address: "", phone: "", category: "other", is_hyoksin: false, billing_type: null }); setCompanyLocation(null); }}>{t("Cancel")}</button></div></>}</form>}{(editingCompanyId || companyAddMode !== "choices") && <button type="button" className="secondary-button company-modal-back" onClick={() => { setCompanyAddMode("choices"); setNewCompany({ name_ko: "", name_en: "", address: "", phone: "", category: "other", is_hyoksin: false, billing_type: null }); setCompanyLocation(null); setCompanyNameResults([]); setNearbyPlaces([]); }}>{language === "ko" ? "다른 방법 선택" : "Back to choices"}</button>}</section></div>}
        </section>
      </div>

      <section className="panel tab-panel tab-route">
        <div className="panel-heading"><div className="section-icon green-icon"><Icon name="map" size={21}/></div><div><h2>{language === "ko" ? "수거 경로 관리자" : "Collect Route Manager"}</h2><p className="muted">{language === "ko" ? "방문할 업체를 선택하면 간단한 방문 순서를 추천합니다." : "Choose the companies to visit and get a simple optimized visit order."}</p></div></div>
        <div className="route-toolbar">
          <button type="button" className="secondary-button" style={{marginTop:0}} onClick={useRouteStartLocation} disabled={gettingRouteStart}><Icon name="locate" size={17}/>{gettingRouteStart ? (language === "ko" ? "위치 확인 중…" : "Getting location…") : (language === "ko" ? "현재 위치에서 출발" : "Start from my location")}</button>
          <span className="small" style={{margin:0}}>{routeStartLocation ? (language === "ko" ? "출발지: 현재 위치" : "Start: current location") : (language === "ko" ? "출발지 미설정 · 첫 업체부터 시작" : "No start point · starts at the first selected company")}</span>
        </div>
        <div className="route-company-filters">
          <input type="search" value={routeCompanyQuery} onChange={(event) => setRouteCompanyQuery(event.target.value)} placeholder={language === "ko" ? "업체명 또는 주소 검색…" : "Search company name or address…"} aria-label={language === "ko" ? "업체명 또는 주소 검색" : "Search company name or address"}/>
          <select value={routeCategoryFilter} onChange={(event) => setRouteCategoryFilter(event.target.value)} aria-label={language === "ko" ? "업체 업종 필터" : "Filter companies by activity"}>
            <option value="all">{language === "ko" ? "전체 업종" : "All activities"}</option>
            {COMPANY_CATEGORIES.map((category) => <option key={category} value={category}>{companyCategoryLabel(category, language)}</option>)}
          </select>
          <label className="route-tag-filter">
            <input type="checkbox" checked={routeHyoksinOnly} onChange={(event) => setRouteHyoksinOnly(event.target.checked)} />
            <span>{language === "ko" ? "혁신 TAG만" : "HYOKSIN tag only"}</span>
          </label>
          <span>{filteredRouteCompanies.length} / {companies.length} {language === "ko" ? "개 업체 표시" : "companies shown"}</span>
        </div>
        <div className="route-company-list">
          {filteredRouteCompanies.map((company) => {
            const hasGps = company.latitude !== null && company.longitude !== null;
            return <label className="route-company-option" key={company.id}>
              <input type="checkbox" checked={routeSelectedIds.includes(company.id)} onChange={() => toggleRouteCompany(company.id)} disabled={!hasGps}/>
              <span className="route-company-copy"><strong>{company.name_ko || company.name_en || "Company"}</strong><small>{company.address}</small></span>
              {!hasGps && <em>{language === "ko" ? "GPS 없음" : "No GPS"}</em>}
            </label>;
          })}
          {filteredRouteCompanies.length === 0 && <div className="empty-state">{language === "ko" ? "검색 조건에 맞는 업체가 없습니다." : "No companies match these filters."}</div>}
        </div>
        <div className="route-actions">
          <span>{routeSelectedIds.length} {language === "ko" ? "개 업체 선택" : "companies selected"}</span>
          <button type="button" className="primary-button" onClick={optimizeCollectionRoute} disabled={routeSelectedIds.length === 0}>{language === "ko" ? "최적 순서 추천" : "Suggest best order"}</button>
        </div>
        {orderedRouteCompanies.length > 0 && <div className="route-result">
          <div className="route-result-heading"><div><h3>{language === "ko" ? "추천 방문 순서" : "Suggested visit order"}</h3><p className="muted">{language === "ko" ? "직선거리 기준의 간단한 근사 경로입니다. 실제 도로 거리와 교통 상황은 지도 앱에서 확인하세요." : "A simple straight-line estimate, not live road routing. Check actual roads and traffic in your map app."}</p></div><strong>{(estimatedRouteMetres / 1000).toFixed(1)} km*</strong></div>
          <ol className="route-stop-list">{orderedRouteCompanies.map((company,index) => {
            const previous = index === 0 ? routeStartLocation : {latitude:orderedRouteCompanies[index-1].latitude!,longitude:orderedRouteCompanies[index-1].longitude!};
            const leg = previous ? distanceMetres(previous.latitude,previous.longitude,company.latitude!,company.longitude!) : null;
            const name = company.name_ko || company.name_en || "Company";
            const kakaoUrl = `https://map.kakao.com/link/to/${encodeURIComponent(name)},${company.latitude},${company.longitude}`;
            return <li key={company.id}><span className="route-stop-number">{index+1}</span><span className="route-stop-copy"><strong>{name}</strong><small>{company.address}{leg !== null ? ` · ${(leg/1000).toFixed(1)} km from previous stop` : ""}</small></span><a href={kakaoUrl} target="_blank" rel="noreferrer" className="route-map-link">{language === "ko" ? "지도" : "Map"}</a></li>;
          })}
            <li key={unloadingDestination.id} className="route-unloading-stop"><span className="route-stop-number">{orderedRouteCompanies.length+1}</span><span className="route-stop-copy"><strong>{language === "ko" ? "재륜바이오텍 · 하차 지점" : "Jaeryun Biotech · Unloading point"}</strong><small>{unloadingDestination.address} · {language === "ko" ? "최종 하차 장소" : "Final unloading destination"}</small></span><a href={`https://map.kakao.com/link/search/${encodeURIComponent("재륜바이오텍 경북 김천시 오송길 125-36")}`} target="_blank" rel="noreferrer" className="route-map-link">{language === "ko" ? "지도" : "Map"}</a></li>
          </ol>
          <p className="small" style={{marginTop:12}}>* {language === "ko" ? "예상 총 직선거리이며 실제 주행거리가 아닙니다." : "Estimated total straight-line distance, not driving distance."}</p>
          <div className="route-save-row">
            <input aria-label={language === "ko" ? "경로 이름" : "Route name"} value={routeSaveName} onChange={(event) => setRouteSaveName(event.target.value)} placeholder={language === "ko" ? "경로 이름 (선택)" : "Route name (optional)"} maxLength={80}/>
            <button type="button" className="primary-button" onClick={saveCurrentRoute} disabled={savingRoute}>{savingRoute ? (language === "ko" ? "저장 중…" : "Saving…") : (language === "ko" ? "경로 저장" : "Save route")}</button>
          </div>
          <div className="route-map-actions">
            {kakaoRouteUrl && <a className="primary-button route-kakao-button" href={kakaoRouteUrl.url} target="_blank" rel="noreferrer">
              {language === "ko" ? "전체 경로를 카카오맵에서 열기" : "Open multi-stop route in KakaoMap"}
            </a>}
            {kakaoRouteUrl && kakaoRouteUrl.includedCount < kakaoRouteUrl.totalCount && <p className="route-map-disclaimer">{language === "ko" ? `카카오맵 링크는 한 번에 최대 7개 방문 지점만 전달합니다. 처음 ${kakaoRouteUrl.includedCount}개 지점을 엽니다.` : `KakaoMap supports up to 7 route points in this link. Opening the first ${kakaoRouteUrl.includedCount} of ${kakaoRouteUrl.totalCount} selected stops.`}</p>}
          </div>
          <CollectRouteMap stops={routeMapStops} origin={routeStartLocation} language={language} />
        </div>}
        {savedRoutes.length > 0 && <div className="saved-route-panel">
          <div className="saved-route-heading"><strong>{language === "ko" ? "저장된 경로" : "Saved routes"}</strong><span>{savedRoutes.length}</span></div>
          <div className="saved-route-list">{savedRoutes.map((route) => <div className="saved-route-item" key={route.id}>
            <div><strong>{route.name}</strong><small>{route.ordered_company_ids.length} {language === "ko" ? "개 방문 업체" : "stops"} · {new Date(route.created_at).toLocaleDateString()}</small></div>
            <button type="button" className="secondary-button" onClick={() => loadSavedRoute(route)}>{language === "ko" ? "불러오기" : "Load"}</button>
            <button type="button" className="saved-route-delete" aria-label={language === "ko" ? "경로 삭제" : "Delete route"} onClick={() => deleteSavedRoute(route.id)}>×</button>
          </div>)}</div>
        </div>}
      </section>

      <section className="history-dashboard tab-panel tab-history">
        <div className="history-dashboard-heading"><div><p className="eyebrow">{t("PERFORMANCE OVERVIEW")}</p><h2>{t("Collection analytics")}</h2><p className="muted">{t("Team activity, collected boxes and company performance.")}</p></div><div className="period-switch">{(["7","30","90","all"] as const).map((period) => <button type="button" key={period} className={historyPeriod === period ? "active" : ""} onClick={() => setHistoryPeriod(period)}>{period === "all" ? "All time" : ` ${period} days`}</button>)}</div></div>
        <div className="analytics-kpis">
          <article className="analytics-kpi"><span className="analytics-kpi-icon kpi-green"><Icon name="truck" size={20}/></span><small>{t("Total collections")}</small><strong>{periodHistory.length.toLocaleString()}</strong><em>{t("수거 횟수")}</em></article>
          <article className="analytics-kpi"><span className="analytics-kpi-icon kpi-orange"><Icon name="boxes" size={20}/></span><small>{t("Total boxes collected")}</small><strong>{totalBoxes.toLocaleString()}</strong><em>{t("총 수거 박스")}</em></article>
          <article className="analytics-kpi"><span className="analytics-kpi-icon kpi-blue"><Icon name="building" size={20}/></span><small>{t("Companies served")}</small><strong>{new Set(periodHistory.map((item) => item.company_id)).size.toLocaleString()}</strong><em>{t("수거 업체 수")}</em></article>
          <article className="analytics-kpi"><span className="analytics-kpi-icon kpi-purple"><Icon name="history" size={20}/></span><small>{t("Average boxes / collection")}</small><strong>{averageBoxes.toFixed(1)}</strong><em>{t("회당 평균 박스")}</em></article>
        </div>
        <div className="analytics-grid">
          <article className="analytics-card trend-card"><div className="analytics-card-heading"><div><h3>{t("Daily collection trend")}</h3><p>{t("Boxes collected over the last 7 days")}</p></div><span className="trend-total">{chartDays.reduce((sum,day)=>sum+day.boxes,0)} boxes</span></div>
            <div className="trend-chart">{chartDays.map((day) => <div className="trend-column" key={day.key}><strong>{day.boxes}</strong><div className="trend-bar-track"><span style={{height:`${Math.max(day.boxes ? 5 : 0, day.boxes / maxDailyBoxes * 100)}%`}}/></div><small>{day.label}</small></div>)}</div>
          </article>
          <article className="analytics-card top-companies-card"><div className="analytics-card-heading"><div><h3>{t("Top companies")}</h3><p>{t("Ranked by collected boxes")}</p></div></div>
            {companyTotals.length ? <div className="top-company-list">{companyTotals.map((item,index)=><div className="top-company-row" key={item.name}><span className="top-company-rank">{index+1}</span><div className="top-company-info"><strong>{item.name}</strong><div className="company-progress"><span style={{width:`${Math.max(4,item.boxes / Math.max(1,companyTotals[0].boxes)*100)}%`}}/></div></div><b>{item.boxes}<small> boxes</small></b></div>)}</div> : <div className="empty-state">{t("No company data for this period.")}</div>}
          </article>
        </div>
        <article className="analytics-card recent-history-card"><div className="analytics-card-heading"><div><h3>{t("Collection history")}</h3><p>{periodHistory.length.toLocaleString()} records in selected period · Latest first</p></div><span className="history-days-active">{activeCollectionDays} active days</span></div>
          {periodHistory.length === 0 ? <div className="empty-state"><strong>{t("No collections recorded yet")}</strong><p>{t("Saved collections will appear here.")}</p></div> : <div className="history-table">{periodHistory.slice(0,100).map((item)=><div className="history-table-row" key={item.id}><div className="history-date">{new Date(item.collected_at).toLocaleDateString()}<small>{new Date(item.collected_at).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"})}</small></div><div className="history-company"><strong>{item.company?.name_ko || item.company?.name_en || "Company"}</strong><small>{item.driver?.display_name || "Driver"}{item.notes ? ` · ${item.notes}` : ""}</small></div><span className="history-box-badge"><Icon name="boxes" size={15}/>{item.box_count} boxes{item.weight_kg !== null ? ` · ${Number(item.weight_kg).toLocaleString()} kg` : ""}</span></div>)}</div>}
          {periodHistory.length > 100 && <p className="history-limit-note">Showing latest 100 records. Analytics include all loaded records.</p>}
        </article>
      </section>
      {photoCompany && <div className="photo-modal-backdrop" role="presentation" onClick={(e) => { if (e.target === e.currentTarget) setPhotoCompany(null); }}>
        <section className="photo-modal" role="dialog" aria-modal="true" aria-label="Company photos">
          <div className="photo-modal-heading"><div><p className="eyebrow">{t("COMPANY GALLERY")}</p><h2>{photoCompany.name_ko || photoCompany.name_en || "Company photos"}</h2><p className="muted">{t("Company photos and box storage location.")}</p></div><button type="button" className="icon-action" onClick={() => setPhotoCompany(null)} aria-label="Close">×</button></div>
          <div className="photo-type-tabs"><button type="button" className={companyPhotoType === "general" ? "active" : ""} onClick={() => setCompanyPhotoType("general")}><Icon name="building" size={16}/> Company photos</button><button type="button" className={companyPhotoType === "box-location" ? "active" : ""} onClick={() => setCompanyPhotoType("box-location")}><Icon name="boxes" size={16}/> Box locations</button></div>
          <div className="company-photo-upload-row"><span>{companyPhotoType === "general" ? "Company photos" : "Box location photos"}</span><label className={`camera-icon-button${uploadingCompanyPhotos ? " disabled" : ""}`} title={uploadingCompanyPhotos ? "Uploading…" : "Take a photo"} aria-label="Take a photo">{uploadingCompanyPhotos ? <span className="photo-upload-spinner" aria-label="Uploading" /> : <Icon name="camera" size={24}/>}<input type="file" accept="image/*" capture="environment" disabled={uploadingCompanyPhotos} onChange={(e) => { const file = e.target.files?.[0]; if (file) void uploadCompanyPhotos([file]); e.currentTarget.value = ""; }}/></label></div>
          {loadingCompanyPhotos ? <div className="empty-state">{t("Loading photos…")}</div> : <div className="company-photo-grid">{companyPhotos.filter((photo) => photo.type === companyPhotoType).map((photo) => <a key={photo.name} href={photo.url} target="_blank" rel="noreferrer"><img src={photo.url} alt="Company location" /></a>)}{companyPhotos.filter((photo) => photo.type === companyPhotoType).length === 0 && <div className="empty-state"><strong>{t("No photos yet")}</strong><p>{t("Add the first photo for this section.")}</p></div>}</div>}
        </section>
      </div>}
      <section className="panel tab-map"><div className="panel-heading"><div className="section-icon green-icon"><Icon name="map" size={21}/></div><div><h2>{language === "ko" ? "업체 지도" : "Company map"}</h2><p className="muted">{language === "ko" ? "업체 위치와 마지막 수거 정보" : "Company locations and latest collection details"}</p></div></div><CollectaMap companies={companies} history={history} language={language} active={activeTab === "map" || (typeof window !== "undefined" && window.innerWidth > 760)}/></section>
      <div className={`tab-panel tab-grape${activeTab === "grape" ? " active" : ""}`}><GrapeRouteManager companies={companies.filter((company) => company.is_grape_source)} supabase={supabase} language={language} canManage={profile?.role === "admin" && profile.is_active}/></div>
      {arrivalCompanies.length > 0 && <div className="arrival-alert-backdrop" role="presentation">
        <section className="arrival-alert-card" role="dialog" aria-modal="true" aria-labelledby="arrival-alert-title">
          <div className="arrival-alert-heading"><span className="arrival-alert-icon" aria-hidden="true">!</span><div><small>{language === "ko" ? "업체 도착 감지" : "COMPANY ARRIVAL DETECTED"}</small><h2 id="arrival-alert-title">{arrivalCompanies.length > 1 ? (language === "ko" ? "어느 업체에 도착했습니까?" : "Which company are you at?") : (language === "ko" ? "업체 근처에 도착했습니다" : "You are near a company")}</h2></div><button type="button" aria-label="Close" onClick={() => { setArrivalCompanies([]); setArrivalSelectedId(""); }}>×</button></div>
          {arrivalCompanies.length > 1 && !arrivalSelectedId ? <div className="arrival-company-choices">{arrivalCompanies.map((company) => <button type="button" key={company.id} onClick={() => { setArrivalSelectedId(company.id); setSelectedCompany(company.id); setWeightKg(""); }}><span>{company.name_ko || company.name_en || "Unnamed company"}</span><strong>{company.billing_type || "NOT SET"}</strong></button>)}</div> : (() => {
            const arrivalCompany = arrivalCompanies.find((company) => company.id === arrivalSelectedId) || arrivalCompanies[0];
            if (!arrivalCompany) return null;
            return <div className="arrival-company-details">
              <h3>{arrivalCompany.name_ko || arrivalCompany.name_en || "Unnamed company"}</h3>
              <div className="arrival-billing-warning"><span aria-hidden="true">⚠</span><strong>{arrivalCompany.billing_type || "BILLING TYPE NOT SET"}</strong></div>
              <p>{arrivalCompany.billing_type === "FULL_BOX" ? (language === "ko" ? "박스 단위로 수거량을 기록하세요." : "Record the collection by number of boxes.") : arrivalCompany.billing_type === "REAL_WEIGHT" ? (language === "ko" ? "실제 중량 기준 업체입니다. 박스 수와 실제 중량을 확인하세요." : "Actual-weight company. Check box count and measured weight.") : (language === "ko" ? "관리자에게 과금 유형 설정을 요청하세요." : "Ask an admin to configure this company's billing type.")}</p>
              <div className="arrival-counter"><span>{language === "ko" ? "수거 박스 수" : "BOX COUNT"}</span><div className="box-stepper"><button type="button" aria-label="Decrease box count" onClick={() => setBoxCount(String(Math.max(1, (Number(boxCount) || 1) - 1)))}><Icon name="minus" size={20}/></button><strong>{boxCount || "1"}</strong><button type="button" aria-label="Increase box count" onClick={() => setBoxCount(String((Number(boxCount) || 1) + 1))}><Icon name="plus" size={20}/></button></div></div>
              <button type="button" className="arrival-confirm-button" onClick={() => { setSelectedCompany(arrivalCompany.id); setArrivalCompanies([]); setArrivalSelectedId(""); }}> {language === "ko" ? "수거 입력 계속" : "Continue to collection"} </button>
            </div>;
          })()}
          {arrivalCompanies.length > 1 && arrivalSelectedId && <button type="button" className="arrival-back-button" onClick={() => setArrivalSelectedId("")}>{language === "ko" ? "업체 다시 선택" : "Choose another company"}</button>}
        </section>
      </div>}
      {profile?.is_active && (profile.role === "driver" || profile.role === "admin") && !activeSession && showSessionChoice && <div className="session-start-backdrop"><section className="session-start-card" role="dialog" aria-modal="true" aria-labelledby="session-start-title"><div className="session-start-brand"><span className="session-start-mark">C</span><div><strong>COLLECTA</strong><small>DAILY OPERATIONS</small></div></div><p className="eyebrow">{language === "ko" ? "새로운 작업일" : "NEW WORK SESSION"}</p><h2 id="session-start-title">{language === "ko" ? "오늘 수거를 시작하시겠습니까?" : "Ready to start collecting?"}</h2><p className="muted">{language === "ko" ? "수거 세션을 시작하거나 앱으로 바로 이동할 수 있습니다." : "Start a collection session or open the app without starting one."}</p><label className="session-empty-input"><span>{language === "ko" ? "빈 BOX" : "Empty box"}</span><input type="number" min="0" step="1" inputMode="numeric" value={sessionEmptyBoxes} onChange={(e)=>setSessionEmptyBoxes(e.target.value)} /></label><button type="button" className="primary-button session-start-button" onClick={()=>void startCollectionSession()} disabled={startingSession}>{startingSession ? (language === "ko" ? "시작 중…" : "Starting…") : (language === "ko" ? "수거 시작" : "START COLLECT")}</button><button type="button" className="session-use-app-button" onClick={()=>setShowSessionChoice(false)}>{language === "ko" ? "앱만 사용하기" : "USE APP"} <span>→</span></button></section></div>}
      <footer>COLLECTA · Food collection operations · v0.2.0</footer>
    </section>
    <nav className="mobile-bottom-nav" aria-label="Main navigation">
      <a className={activeTab === "history" ? "active" : ""} href="/dashboard"><Icon name="history" size={21} /><span>{t("Dashboard")}</span></a>
      <a className={activeTab === "collect" ? "active" : ""} href="/collect"><Icon name="truck" size={21} /><span>{t("Collect")}</span></a>
      <a className={activeTab === "companies" ? "active" : ""} href="/companies"><Icon name="building" size={21} /><span>{t("Companies")}</span></a>
      <a className={activeTab === "map" ? "active" : ""} href="/map"><Icon name="map" size={21} /><span>{language === "ko" ? "지도" : "Map"}</span></a>
      <a className={activeTab === "route" ? "active" : ""} href="/route"><Icon name="locate" size={21} /><span>{language === "ko" ? "경로" : "Route"}</span></a>
      <a className={activeTab === "grape" ? "active" : ""} href="/grape"><span aria-hidden="true">🍇</span><span>{language === "ko" ? "포도 수거" : "Grape"}</span></a>
    </nav>
  </main>;
}
