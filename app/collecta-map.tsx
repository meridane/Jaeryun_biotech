"use client";

import { useEffect, useRef } from "react";

type Company = { id: string; name_ko: string | null; name_en: string | null; address: string; latitude: number | null; longitude: number | null; category: string };
type Collection = { company_id: string; box_count: number; collected_at: string };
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

export default function CollectaMap({ companies, history, language, active }: { companies: Company[]; history: Collection[]; language: "en" | "ko"; active: boolean }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);
  const t = (en: string, ko: string) => language === "ko" ? ko : en;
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
      const center = first
        ? new kakao.maps.LatLng(first.latitude, first.longitude)
        : new kakao.maps.LatLng(36.1395, 128.1136);
      map = new kakao.maps.Map(hostRef.current, { center, level: first ? 6 : 8 });
      mapRef.current = map;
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
        const marker = new kakao.maps.CustomOverlay({
          position,
          content: markerNode,
          yAnchor: 1.05,
          zIndex: 3
        });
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
    };
  }, [active, companies, history, language]);

  const locatedCount = companies.filter((c) => c.latitude !== null && c.longitude !== null).length;
  return <div className="collecta-map-shell">
    <div className="collecta-map-summary">{t("Companies on map", "지도에 표시된 업체")} <strong>{locatedCount}</strong><span>{t("Tap a flag to see its latest collection.", "깃발을 누르면 마지막 수거 정보를 볼 수 있습니다.")}</span></div>
    <div ref={hostRef} className="collecta-map-canvas" role="application" aria-label={t("Kakao company map", "카카오 업체 지도")}/>
    {locatedCount === 0 && <p className="nearby-hint">{t("No companies have GPS coordinates yet. Add a location when registering a company.", "GPS 위치가 등록된 업체가 없습니다. 업체 등록 시 위치를 추가하세요.")}</p>}
  </div>;
}
