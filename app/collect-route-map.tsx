"use client";

import { useEffect, useRef } from "react";

type RouteStop = { id: string; name: string; latitude: number; longitude: number };
type RouteOrigin = { latitude: number; longitude: number } | null;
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

export default function CollectRouteMap({ stops, origin, language }: { stops: RouteStop[]; origin: RouteOrigin; language: "en" | "ko" }) {
  const hostRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!hostRef.current || stops.length === 0) return;
    const host = hostRef.current;
    const appKey = process.env.NEXT_PUBLIC_KAKAO_MAP_KEY;
    const t = (en: string, ko: string) => language === "ko" ? ko : en;
    if (!appKey) {
      host.textContent = t("Kakao Map setup required: add NEXT_PUBLIC_KAKAO_MAP_KEY to Vercel.", "카카오맵 설정 필요: Vercel에 NEXT_PUBLIC_KAKAO_MAP_KEY를 추가하세요.");
      return;
    }
    let cancelled = false;
    let map: any = null;
    loadKakaoMaps(appKey).then((kakao) => {
      if (cancelled || !hostRef.current) return;
      const first = stops[0];
      const center = origin
        ? new kakao.maps.LatLng(origin.latitude, origin.longitude)
        : new kakao.maps.LatLng(first.latitude, first.longitude);
      map = new kakao.maps.Map(hostRef.current, { center, level: 7 });
      const bounds = new kakao.maps.LatLngBounds();
      const path: any[] = [];
      if (origin) {
        const start = new kakao.maps.LatLng(origin.latitude, origin.longitude);
        bounds.extend(start);
        path.push(start);
        const startNode = document.createElement("div");
        startNode.className = "route-map-origin";
        startNode.textContent = t("Start", "출발");
        new kakao.maps.CustomOverlay({ position: start, content: startNode, yAnchor: 1.5, zIndex: 10 }).setMap(map);
      }
      stops.forEach((stop, index) => {
        const position = new kakao.maps.LatLng(stop.latitude, stop.longitude);
        bounds.extend(position);
        path.push(position);
        const node = document.createElement("div");
        node.className = stop.id === "jaeryun-unloading" ? "route-map-number route-map-unloading" : "route-map-number";
        node.textContent = String(index + 1);
        node.title = stop.name;
        new kakao.maps.CustomOverlay({ position, content: node, yAnchor: 1.1, zIndex: 20 + index }).setMap(map);
      });
      if (path.length > 1) {
        new kakao.maps.Polyline({
          map,
          path,
          strokeWeight: 5,
          strokeColor: "#f0783c",
          strokeOpacity: 0.85,
          strokeStyle: "solid"
        });
      }
      if (stops.length + (origin ? 1 : 0) > 1) map.setBounds(bounds);
      window.setTimeout(() => { if (!cancelled && map) map.relayout(); }, 120);
    }).catch(() => {
      if (!cancelled && hostRef.current) hostRef.current.textContent = t(
        "Kakao Map could not be loaded. Check the JavaScript key and registered domain in Kakao Developers.",
        "카카오맵을 불러오지 못했습니다. 카카오 디벨로퍼스의 JavaScript 키와 등록 도메인을 확인하세요."
      );
    });
    return () => {
      cancelled = true;
      if (hostRef.current) hostRef.current.innerHTML = "";
    };
  }, [stops, origin, language]);

  return <div className="route-map-wrap">
    <div className="route-map-heading">
      <strong>{language === "ko" ? "전체 방문 경로" : "Full collection route"}</strong>
      <span>{language === "ko" ? "번호 순서대로 방문" : "Visit in numbered order"}</span>
    </div>
    <div ref={hostRef} className="collecta-map-canvas route-map-canvas" role="application" aria-label={language === "ko" ? "수거 경로 지도" : "Collection route map"} />
    <p className="route-map-disclaimer">{language === "ko" ? "지도 위 선은 방문 순서를 보여주는 직선 연결선이며 실제 도로 경로가 아닙니다." : "The line connects stops in visit order; it is not the actual road route."}</p>
  </div>;
}
