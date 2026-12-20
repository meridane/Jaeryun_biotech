"use client";

import { useEffect, useRef } from "react";

type Company = { id: string; name_ko: string | null; name_en: string | null; address: string; latitude: number | null; longitude: number | null; category: string };
type Collection = { company_id: string; box_count: number; collected_at: string };
declare global { interface Window { L?: any } }

function loadLeaflet(): Promise<any> {
  if (window.L) return Promise.resolve(window.L);
  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-collecta-leaflet]');
    if (existing) {
      existing.addEventListener("load", () => window.L ? resolve(window.L) : reject(new Error("Map library failed to load.")), { once: true });
      existing.addEventListener("error", () => reject(new Error("Map library failed to load.")), { once: true });
      return;
    }
    if (!document.querySelector('link[data-collecta-leaflet]')) {
      const css = document.createElement("link");
      css.rel = "stylesheet";
      css.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
      css.dataset.collectaLeaflet = "true";
      document.head.appendChild(css);
    }
    const script = document.createElement("script");
    script.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
    script.async = true;
    script.dataset.collectaLeaflet = "true";
    script.onload = () => window.L ? resolve(window.L) : reject(new Error("Map library failed to load."));
    script.onerror = () => reject(new Error("Map library failed to load."));
    document.body.appendChild(script);
  });
}

export default function CollectaMap({ companies, history, language, active }: { companies: Company[]; history: Collection[]; language: "en" | "ko"; active: boolean }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);
  const markersRef = useRef<any[]>([]);
  const t = (en: string, ko: string) => language === "ko" ? ko : en;
  const flagForCompany = (id: string) => {
    const flags = ["📍","🚩","🏁","🏴","🇰🇷","🇲🇦","🇯🇵","🇺🇸","🇬🇧","🇫🇷","🇩🇪","🇮🇹"];
    let hash = 0;
    for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) | 0;
    return flags[Math.abs(hash) % flags.length];
  };

  useEffect(() => {
    if (!active || !hostRef.current) return;
    let cancelled = false;
    let map: any;
    loadLeaflet().then((L) => {
      if (cancelled || !hostRef.current) return;
      const located = companies.filter((c) => c.latitude !== null && c.longitude !== null);
      const first = located[0];
      map = L.map(hostRef.current, { scrollWheelZoom: false }).setView(first ? [first.latitude, first.longitude] : [36.1395, 128.1136], first ? 13 : 11);
      mapRef.current = map;
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
      }).addTo(map);
      const bounds: any[] = [];
      located.forEach((company) => {
        const name = company.name_ko || company.name_en || t("Unnamed company", "이름 없는 업체");
        const latest = history.find((item) => item.company_id === company.id);
        const tag = L.divIcon({
          className: "collecta-map-tag-wrap",
          html: '<span class="collecta-map-pin" aria-hidden="true">' + flagForCompany(company.id) + '</span>',
          iconSize: [28, 28],
          iconAnchor: [14, 14]
        });
        const marker = L.marker([company.latitude, company.longitude], { icon: tag }).addTo(map);
        const popup = document.createElement("div");
        popup.className = "collecta-map-popup";
        const title = document.createElement("strong");
        title.textContent = name;
        const date = document.createElement("span");
        date.textContent = latest ? new Date(latest.collected_at).toLocaleString(language === "ko" ? "ko-KR" : "en-US") : t("No collection yet", "아직 수거 내역 없음");
        const boxes = document.createElement("span");
        boxes.textContent = latest ? t("Last collection", "마지막 수거") + ": " + latest.box_count + " " + t("boxes", "박스") : t("Last collection: —", "마지막 수거: —");
        popup.append(title, date, boxes);
        marker.bindPopup(popup);
        markersRef.current.push(marker);
        bounds.push([company.latitude, company.longitude]);
      });
      if (bounds.length > 1) map.fitBounds(bounds, { padding: [35, 35], maxZoom: 15 });
      setTimeout(() => map.invalidateSize(), 100);
    }).catch(() => {
      if (hostRef.current) hostRef.current.textContent = t("Map could not be loaded. Check your internet connection.", "지도를 불러오지 못했습니다. 인터넷 연결을 확인하세요.");
    });
    return () => {
      cancelled = true;
      markersRef.current = [];
      if (map) map.remove();
      mapRef.current = null;
    };
  }, [active, companies, history, language]);

  const locatedCount = companies.filter((c) => c.latitude !== null && c.longitude !== null).length;
  return <div className="collecta-map-shell">
    <div className="collecta-map-summary">{t("Companies on map", "지도에 표시된 업체")} <strong>{locatedCount}</strong><span>{t("Tap a company tag to see its latest collection.", "업체 태그를 누르면 마지막 수거 정보를 볼 수 있습니다.")}</span></div>
    <div ref={hostRef} className="collecta-map-canvas" role="application" aria-label={t("Company map", "업체 지도")}/>
    {locatedCount === 0 && <p className="nearby-hint">{t("No companies have GPS coordinates yet. Add a location when registering a company.", "GPS 위치가 등록된 업체가 없습니다. 업체 등록 시 위치를 추가하세요.")}</p>}
  </div>;
}
