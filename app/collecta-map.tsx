"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

type Company = { id: string; name_ko: string | null; name_en: string | null; address: string; latitude: number | null; longitude: number | null; category: string };
type Collection = { company_id: string; box_count: number; collected_at: string };
type LiveLocation = { user_id: string; latitude: number; longitude: number; accuracy_m: number | null; is_sharing: boolean; updated_at: string };
declare global { interface Window { kakao?: any } }

function loadKakaoMaps(appKey: string): Promise<any> {
  if (window.kakao?.maps?.Map) return Promise.resolve(window.kakao);
  return new Promise((resolve, reject) => {
    const finish = () => {
      if (!window.kakao?.maps?.load) { reject(new Error("Kakao Maps SDK did not initialize.")); return; }
      window.kakao.maps.load(() => resolve(window.kakao));
    };
    const existing = document.querySelector<HTMLScriptElement>('script[data-collecta-kakao]');
    if (existing) {
      existing.addEventListener("load", finish, { once: true });
      existing.addEventListener("error", () => reject(new Error("Kakao Maps SDK could not be loaded.")), { once: true });
      if (window.kakao?.maps?.load) finish();
      return;
    }
    const script = document.createElement("script");
    script.src = "https://dapi.kakao.com/v2/maps/sdk.js?appkey=" + encodeURIComponent(appKey) + "&autoload=false&libraries=services";
    script.async = true;
    script.dataset.collectaKakao = "true";
    script.onload = finish;
    script.onerror = () => reject(new Error("Kakao Maps SDK could not be loaded."));
    document.head.appendChild(script);
  });
}

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

export default function CollectaMap({ companies, history, language, active }: { companies: Company[]; history: Collection[]; language: "en" | "ko"; active: boolean }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);
  const ownOverlayRef = useRef<any>(null);
  const liveOverlaysRef = useRef<Map<string, any>>(new Map());
  const watchIdRef = useRef<number | null>(null);
  const lastSentAtRef = useRef(0);
  const userIdRef = useRef<string | null>(null);
  const supabaseRef = useRef<SupabaseClient | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [fullScreen, setFullScreen] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [gpsMessage, setGpsMessage] = useState("");
  const [lastGpsUpdate, setLastGpsUpdate] = useState<string | null>(null);
  const t = (en: string, ko: string) => language === "ko" ? ko : en;

  if (!supabaseRef.current && SUPABASE_URL && SUPABASE_KEY) {
    supabaseRef.current = createClient(SUPABASE_URL, SUPABASE_KEY);
  }

  const stopGps = useCallback(async (showMessage = true) => {
    if (watchIdRef.current !== null && typeof navigator !== "undefined" && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setSharing(false);
    const userId = userIdRef.current;
    const client = supabaseRef.current;
    if (userId && client) {
      await client.from("live_phone_locations").update({ is_sharing: false, updated_at: new Date().toISOString() }).eq("user_id", userId);
    }
    if (ownOverlayRef.current) {
      ownOverlayRef.current.setMap(null);
      ownOverlayRef.current = null;
    }
    if (showMessage) setGpsMessage(t("GPS tracking stopped.", "GPS 추적이 중지되었습니다."));
  }, [language]);

  const startGps = useCallback(async () => {
    const client = supabaseRef.current;
    if (!client) {
      setGpsMessage(t("Supabase is not configured.", "Supabase 설정을 확인하세요."));
      return;
    }
    if (!navigator.geolocation) {
      setGpsMessage(t("This browser does not support GPS location.", "이 브라우저는 GPS 위치 기능을 지원하지 않습니다."));
      return;
    }
    const { data: { user }, error: authError } = await client.auth.getUser();
    if (authError || !user) {
      setGpsMessage(t("Please sign in again to use GPS tracking.", "GPS 추적을 사용하려면 다시 로그인하세요."));
      return;
    }
    userIdRef.current = user.id;
    setGpsMessage(t("Waiting for GPS position…", "GPS 위치를 확인하는 중…"));
    const onPosition = async (position: GeolocationPosition) => {
      const now = Date.now();
      if (now - lastSentAtRef.current < 5000) return;
      lastSentAtRef.current = now;
      const payload = {
        user_id: user.id,
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        accuracy_m: position.coords.accuracy,
        is_sharing: true,
        updated_at: new Date(now).toISOString()
      };
      const { error } = await client.from("live_phone_locations").upsert(payload, { onConflict: "user_id" });
      if (error) {
        setGpsMessage(t("Could not save GPS position: ", "GPS 위치 저장 실패: ") + error.message);
        return;
      }
      setSharing(true);
      setLastGpsUpdate(new Date(now).toLocaleTimeString(language === "ko" ? "ko-KR" : "en-US", { hour: "2-digit", minute: "2-digit", second: "2-digit" }));
      setGpsMessage(t("Your phone is visible on the map.", "휴대전화 위치가 지도에 표시되고 있습니다."));
      const kakao = window.kakao;
      if (mapRef.current && kakao?.maps) {
        const positionOnMap = new kakao.maps.LatLng(payload.latitude, payload.longitude);
        if (!ownOverlayRef.current) {
          const node = document.createElement("div");
          node.className = "collecta-live-phone-pin";
          node.textContent = "●";
          node.title = t("Your phone", "내 휴대전화");
          ownOverlayRef.current = new kakao.maps.CustomOverlay({ position: positionOnMap, content: node, yAnchor: 0.5, zIndex: 100 });
          ownOverlayRef.current.setMap(mapRef.current);
        } else {
          ownOverlayRef.current.setPosition(positionOnMap);
        }
        mapRef.current.panTo(positionOnMap);
      }
    };
    const onError = (error: GeolocationPositionError) => {
      const message = error.code === 1
        ? t("Location permission denied. Allow location access for COLLECTA in your browser settings.", "위치 권한이 거부되었습니다. 브라우저 설정에서 COLLECTA 위치 권한을 허용하세요.")
        : error.code === 2
          ? t("GPS position is unavailable. Check your phone's location settings.", "GPS 위치를 확인할 수 없습니다. 휴대전화 위치 설정을 확인하세요.")
          : t("GPS request timed out. Try again in an open area.", "GPS 요청 시간이 초과되었습니다. 탁 트인 곳에서 다시 시도하세요.");
      setGpsMessage(message);
      if (error.code === 1) void stopGps(false);
    };
    if (watchIdRef.current !== null) navigator.geolocation.clearWatch(watchIdRef.current);
    watchIdRef.current = navigator.geolocation.watchPosition(onPosition, onError, {
      enableHighAccuracy: true,
      maximumAge: 3000,
      timeout: 20000
    });
  }, [language, stopGps]);

  useEffect(() => {
    if (!active || !hostRef.current) return;
    const appKey = process.env.NEXT_PUBLIC_KAKAO_MAP_KEY;
    if (!appKey) {
      hostRef.current.textContent = t("Kakao Map setup required: add NEXT_PUBLIC_KAKAO_MAP_KEY to Vercel.", "카카오맵 설정 필요: Vercel에 NEXT_PUBLIC_KAKAO_MAP_KEY를 추가하세요.");
      return;
    }
    let cancelled = false;
    let map: any;
    loadKakaoMaps(appKey).then((kakao) => {
      if (cancelled || !hostRef.current) return;
      const located = companies.filter((c) => c.latitude !== null && c.longitude !== null);
      const first = located[0];
      const center = first ? new kakao.maps.LatLng(first.latitude, first.longitude) : new kakao.maps.LatLng(36.1395, 128.1136);
      map = new kakao.maps.Map(hostRef.current, { center, level: first ? 6 : 8 });
      mapRef.current = map;
      setMapReady(true);
      const bounds = new kakao.maps.LatLngBounds();
      let selectedInfo: any = null;

      located.forEach((company) => {
        const position = new kakao.maps.LatLng(company.latitude, company.longitude);
        bounds.extend(position);
        const markerNode = document.createElement("button");
        markerNode.type = "button";
        markerNode.className = "collecta-map-pin";
        markerNode.innerHTML = '<span class="collecta-map-pin-symbol" aria-hidden="true">C</span>';
        markerNode.setAttribute("aria-label", t("Show company details", "업체 정보 보기"));
        markerNode.title = t("Tap to view company", "눌러서 업체 정보 보기");
        const marker = new kakao.maps.CustomOverlay({ position, content: markerNode, yAnchor: 1.05, zIndex: 3 });
        marker.setMap(map);
        const name = company.name_ko || company.name_en || t("Unnamed company", "이름 없는 업체");
        const latest = history.find((item) => item.company_id === company.id);
        const popup = document.createElement("div");
        popup.className = "collecta-map-popup";
        const heading = document.createElement("div");
        heading.className = "collecta-map-popup-heading";
        const title = document.createElement("strong");
        title.textContent = name;
        const close = document.createElement("button");
        close.type = "button";
        close.className = "collecta-map-popup-close";
        close.textContent = "×";
        close.setAttribute("aria-label", t("Close", "닫기"));
        const navigate = document.createElement("button");
        navigate.type = "button";
        navigate.className = "collecta-map-navigate";
        navigate.textContent = t("Open in KakaoMap", "카카오맵에서 길찾기");
        navigate.setAttribute("aria-label", t("Get directions in KakaoMap", "카카오맵에서 길찾기"));
        heading.append(title, close);
        const status = document.createElement("span");
        status.className = latest ? "collecta-map-status is-active" : "collecta-map-status";
        status.textContent = latest ? t("Collection recorded", "수거 기록 있음") : t("No collection yet", "아직 수거 내역 없음");
        const details = document.createElement("div");
        details.className = "collecta-map-popup-details";
        const dateLabel = document.createElement("small");
        dateLabel.textContent = t("Last collection", "마지막 수거");
        const date = document.createElement("span");
        date.textContent = latest ? new Date(latest.collected_at).toLocaleString(language === "ko" ? "ko-KR" : "en-US") : "—";
        const boxesLabel = document.createElement("small");
        boxesLabel.textContent = t("Boxes", "박스 수");
        const boxes = document.createElement("span");
        boxes.textContent = latest ? String(latest.box_count) : "—";
        details.append(dateLabel, date, boxesLabel, boxes);
        popup.append(heading, status, details, navigate);
        navigate.addEventListener("click", (event) => {
          event.stopPropagation();
          const kakaoUrl = "https://map.kakao.com/link/to/" + encodeURIComponent(name) + "," + company.latitude + "," + company.longitude;
          window.open(kakaoUrl, "_blank", "noopener,noreferrer");
        });
        const info = new kakao.maps.CustomOverlay({ position, content: popup, xAnchor: 0.5, yAnchor: 1.12, zIndex: 50, clickable: true });
        markerNode.addEventListener("click", () => {
          if (selectedInfo) selectedInfo.setMap(null);
          selectedInfo = info;
          info.setMap(map);
        });
        close.addEventListener("click", (event) => {
          event.stopPropagation();
          info.setMap(null);
          if (selectedInfo === info) selectedInfo = null;
        });
      });
      if (located.length > 1) map.setBounds(bounds);
      window.setTimeout(() => { if (!cancelled && map) map.relayout(); }, 120);
    }).catch(() => {
      if (hostRef.current && !cancelled) hostRef.current.textContent = t(
        "Kakao Map could not be loaded. Check the JavaScript key and registered domain in Kakao Developers.",
        "카카오맵을 불러오지 못했습니다. 카카오 디벨로퍼스의 JavaScript 키와 등록 도메인을 확인하세요."
      );
    });
    return () => {
      cancelled = true;
      if (map) map = null;
      if (hostRef.current) hostRef.current.innerHTML = "";
      mapRef.current = null;
      setMapReady(false);
    };
  }, [active, companies, history, language]);

  useEffect(() => {
    const client = supabaseRef.current;
    if (!active || !mapReady || !client) return;
    let cancelled = false;
    const refresh = async () => {
      const cutoff = new Date(Date.now() - 120000).toISOString();
      const { data, error } = await client.from("live_phone_locations").select("user_id,latitude,longitude,accuracy_m,is_sharing,updated_at").eq("is_sharing", true).gte("updated_at", cutoff);
      if (error || cancelled || !mapRef.current || !window.kakao?.maps) return;
      const currentIds = new Set((data || []).map((row: LiveLocation) => row.user_id));
      for (const [id, overlay] of liveOverlaysRef.current.entries()) {
        if (!currentIds.has(id)) {
          overlay.setMap(null);
          liveOverlaysRef.current.delete(id);
        }
      }
      (data || []).forEach((row: LiveLocation) => {
        const position = new window.kakao.maps.LatLng(row.latitude, row.longitude);
        let overlay = liveOverlaysRef.current.get(row.user_id);
        if (!overlay) {
          const node = document.createElement("div");
          node.className = row.user_id === userIdRef.current ? "collecta-live-phone-pin is-self" : "collecta-live-phone-pin";
          node.textContent = "●";
          node.title = row.user_id === userIdRef.current ? t("Your phone", "내 휴대전화") : t("COLLECTA phone", "COLLECTA 휴대전화");
          overlay = new window.kakao.maps.CustomOverlay({ position, content: node, yAnchor: 0.5, zIndex: 100 });
          liveOverlaysRef.current.set(row.user_id, overlay);
        } else {
          overlay.setPosition(position);
        }
        overlay.setMap(mapRef.current);
      });
    };
    void refresh();
    const channel = client.channel("collecta-live-phone-locations")
      .on("postgres_changes", { event: "*", schema: "public", table: "live_phone_locations" }, () => { void refresh(); })
      .subscribe();
    const interval = window.setInterval(() => { void refresh(); }, 20000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
      void client.removeChannel(channel);
    };
  }, [active, mapReady, language]);

  useEffect(() => {
    if (!active) {
      void stopGps(false);
      return;
    }
    void startGps();
    return () => { void stopGps(false); };
  }, [active, startGps, stopGps]);

  useEffect(() => {
    const onPageHide = () => {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
    window.addEventListener("pagehide", onPageHide);
    return () => window.removeEventListener("pagehide", onPageHide);
  }, []);

  useEffect(() => {
    if (!fullScreen) return;
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") setFullScreen(false); };
    window.addEventListener("keydown", onKeyDown);
    const timer = window.setTimeout(() => mapRef.current?.relayout(), 150);
    return () => { window.removeEventListener("keydown", onKeyDown); window.clearTimeout(timer); };
  }, [fullScreen]);

  const locatedCount = companies.filter((c) => c.latitude !== null && c.longitude !== null).length;
  return <div className={`collecta-map-shell${fullScreen ? " is-fullscreen" : ""}`}>
    <button type="button" className="collecta-map-fullscreen-button" onClick={() => setFullScreen((value) => !value)} aria-label={fullScreen ? t("Exit full screen", "전체 화면 종료") : t("View full screen", "전체 화면으로 보기")} title={fullScreen ? t("Exit full screen", "전체 화면 종료") : t("View full screen", "전체 화면으로 보기")}>
      <span aria-hidden="true">{fullScreen ? "⤢" : "⛶"}</span>{fullScreen ? t("Exit full screen", "전체 화면 종료") : t("Full screen", "전체 화면")}
    </button>
    <div className="collecta-map-summary">{t("Companies on map", "지도에 표시된 업체")} <strong>{locatedCount}</strong><span>{t("Tap a flag to see its latest collection.", "깃발을 누르면 마지막 수거 정보를 볼 수 있습니다.")}</span></div>
    <div className="collecta-live-gps-panel">
      <div className="collecta-live-gps-copy">
        <strong>{t("Phone GPS location", "휴대전화 GPS 위치")}</strong>
        <span className={sharing ? "collecta-live-gps-status is-on" : "collecta-live-gps-status"}>{sharing ? t("LIVE · Sharing location", "실시간 · 위치 공유 중") : t("Connecting to phone GPS…", "휴대전화 GPS 연결 중…")}</span>
        {lastGpsUpdate && <small>{t("Last update", "마지막 업데이트")}: {lastGpsUpdate}</small>}
      </div>
      {gpsMessage && <p role="status" className="collecta-gps-message">{gpsMessage}</p>}
    </div>
    <div ref={hostRef} className="collecta-map-canvas" role="application" aria-label={t("Kakao company map", "카카오 업체 지도")}/>
    {locatedCount === 0 && <p className="nearby-hint">{t("No companies have GPS coordinates yet. Add a location when registering a company.", "GPS 위치가 등록된 업체가 없습니다. 업체 등록 시 위치를 추가하세요.")}</p>}
    <p className="collecta-live-gps-note">{t("GPS starts automatically when COLLECTA opens and updates about every 5 seconds. Location sharing stops when you leave COLLECTA. Recent locations disappear from the map after 2 minutes without an update.", "COLLECTA를 열면 GPS가 자동으로 시작되고 약 5초마다 업데이트됩니다. COLLECTA를 닫으면 위치 공유가 중지됩니다. 2분 동안 업데이트가 없으면 지도에서 최근 위치가 사라집니다.")}</p>
  </div>;
}
