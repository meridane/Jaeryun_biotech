"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";

type Company = { id:string; name_ko:string|null; name_en:string|null; address:string; latitude:number|null; longitude:number|null };
type Point = { latitude:number; longitude:number };
type SavedGrapeRoute = { id:string; name:string; company_ids:string[]; ordered_company_ids:string[]; start_location:Point|null; created_at:string };
declare global { interface Window { kakao?: any } }

const UNLOAD_ADDRESS = "경북 김천시 개령면 남전리 905";

function loadKakao(appKey:string):Promise<any> {
  if (window.kakao?.maps?.services?.Geocoder) return Promise.resolve(window.kakao);
  return new Promise((resolve,reject) => {
    const done = () => {
      if (!window.kakao?.maps?.load) { reject(new Error("Kakao Maps SDK failed to initialize.")); return; }
      window.kakao.maps.load(() => window.kakao?.maps?.services?.Geocoder ? resolve(window.kakao) : reject(new Error("Kakao Maps services library is unavailable.")));
    };
    const existing = document.querySelector<HTMLScriptElement>('script[data-collecta-kakao]');
    if (existing) {
      existing.addEventListener("load", done, {once:true});
      existing.addEventListener("error", () => reject(new Error("Kakao Maps SDK could not be loaded.")), {once:true});
      if (window.kakao?.maps?.services?.Geocoder) done();
      return;
    }
    const script = document.createElement("script");
    script.src = "https://dapi.kakao.com/v2/maps/sdk.js?appkey=" + encodeURIComponent(appKey) + "&autoload=false&libraries=services";
    script.async = true; script.dataset.collectaKakao = "true"; script.onload = done;
    script.onerror = () => reject(new Error("Kakao Maps SDK could not be loaded."));
    document.head.appendChild(script);
  });
}

function distance(a:Point,b:Point) {
  const rad=(n:number)=>n*Math.PI/180, dLat=rad(b.latitude-a.latitude), dLng=rad(b.longitude-a.longitude);
  const h=Math.sin(dLat/2)**2+Math.cos(rad(a.latitude))*Math.cos(rad(b.latitude))*Math.sin(dLng/2)**2;
  return 6371000*2*Math.atan2(Math.sqrt(h),Math.sqrt(1-h));
}

export default function GrapeRouteManager({ companies, supabase, language }: { companies:Company[]; supabase:SupabaseClient|null; language:"en"|"ko" }) {
  const [selectedIds,setSelectedIds]=useState<string[]>([]);
  const [orderedIds,setOrderedIds]=useState<string[]>([]);
  const [start,setStart]=useState<Point|null>(null);
  const [gettingStart,setGettingStart]=useState(false);
  const [destination,setDestination]=useState<Point|null>(null);
  const [mapError,setMapError]=useState("");
  const [saved,setSaved]=useState<SavedGrapeRoute[]>([]);
  const [routeName,setRouteName]=useState("");
  const [saving,setSaving]=useState(false);
  const [message,setMessage]=useState("");
  const [error,setError]=useState("");
  const mapHost=useRef<HTMLDivElement>(null);
  const ko=language==="ko";
  const ordered=useMemo(()=>orderedIds.map(id=>companies.find(c=>c.id===id)).filter((c):c is Company=>!!c),[orderedIds,companies]);
  const chosen=useMemo(()=>selectedIds.map(id=>companies.find(c=>c.id===id)).filter((c):c is Company=>!!c),[selectedIds,companies]);

  useEffect(()=>{
    let cancelled=false;
    const key=process.env.NEXT_PUBLIC_KAKAO_MAP_KEY;
    if(!key){setMapError(ko?"Vercel에 카카오맵 JavaScript 키를 설정하세요.":"Add the Kakao Maps JavaScript key in Vercel.");return;}
    loadKakao(key).then(kakao=>{
      const geocoder=new kakao.maps.services.Geocoder();
      geocoder.addressSearch(UNLOAD_ADDRESS,(results:any,status:string)=>{
        if(cancelled)return;
        if(status==="OK"&&results[0])setDestination({latitude:Number(results[0].y),longitude:Number(results[0].x)});
        else setMapError(ko?"하차 장소 주소를 지도에서 찾을 수 없습니다.":"Could not locate the unloading address on Kakao Maps.");
      });
    }).catch(e=>{if(!cancelled)setMapError(e.message||"Kakao Maps error");});
    return()=>{cancelled=true;};
  },[ko]);

  useEffect(()=>{
    if(!supabase)return;
    let cancelled=false;
    supabase.from("saved_grape_routes").select("id,name,company_ids,ordered_company_ids,start_location,created_at").order("created_at",{ascending:false})
      .then(({data,error:loadError})=>{if(!cancelled){if(loadError)setError(loadError.message);else setSaved((data||[]) as SavedGrapeRoute[]);}});
    return()=>{cancelled=true;};
  },[supabase]);

  useEffect(()=>{
    if(!mapHost.current||!destination)return;
    const key=process.env.NEXT_PUBLIC_KAKAO_MAP_KEY;
    if(!key)return;
    let cancelled=false;
    loadKakao(key).then(kakao=>{
      if(cancelled||!mapHost.current)return;
      const stops=ordered.filter(c=>c.latitude!==null&&c.longitude!==null);
      const points=[...stops.map(c=>({name:c.name_ko||c.name_en||"Company",latitude:c.latitude!,longitude:c.longitude!})),{name:"Grape unloading",...destination}];
      const center=start||{latitude:points[0]?.latitude??destination.latitude,longitude:points[0]?.longitude??destination.longitude};
      const map=new kakao.maps.Map(mapHost.current,{center:new kakao.maps.LatLng(center.latitude,center.longitude),level:8});
      const bounds=new kakao.maps.LatLngBounds(); const path:any[]=[];
      if(start){const p=new kakao.maps.LatLng(start.latitude,start.longitude);bounds.extend(p);path.push(p);const n=document.createElement("div");n.className="route-map-origin";n.textContent=ko?"출발":"Start";new kakao.maps.CustomOverlay({position:p,content:n,yAnchor:1.5}).setMap(map);}
      points.forEach((stop,index)=>{
        const p=new kakao.maps.LatLng(stop.latitude,stop.longitude);bounds.extend(p);path.push(p);
        const n=document.createElement("div");n.className=index===points.length-1?"route-map-number route-map-unloading":"route-map-number";n.textContent=String(index+1);n.title=stop.name;
        new kakao.maps.CustomOverlay({position:p,content:n,yAnchor:1.1,zIndex:20+index}).setMap(map);
      });
      if(path.length>1)new kakao.maps.Polyline({map,path,strokeWeight:5,strokeColor:"#f0783c",strokeOpacity:.85});
      if(points.length+(start?1:0)>1)map.setBounds(bounds);
      window.setTimeout(()=>{if(!cancelled)map.relayout();},120);
    }).catch(()=>{if(!cancelled)setMapError(ko?"지도를 불러오지 못했습니다.":"Could not load the map.");});
    return()=>{cancelled=true;if(mapHost.current)mapHost.current.innerHTML="";};
  },[ordered,destination,start,ko]);

  function toggle(id:string){
    setSelectedIds(current=>current.includes(id)?current.filter(x=>x!==id):current.length>=2?current:[...current,id]);
    setOrderedIds([]);setMessage("");setError("");
  }
  function locateStart(){
    if(!navigator.geolocation){setError("Geolocation is not supported.");return;}
    setGettingStart(true);setError("");
    navigator.geolocation.getCurrentPosition(p=>{setStart({latitude:p.coords.latitude,longitude:p.coords.longitude});setGettingStart(false);},e=>{setGettingStart(false);setError(e.code===1?"Location permission denied.":"Could not get your location.");},{enableHighAccuracy:true,timeout:15000});
  }
  function optimize(){
    if(chosen.length!==2||chosen.some(c=>c.latitude===null||c.longitude===null)){setError(ko?"GPS 좌표가 있는 업체 두 곳을 선택하세요.":"Select exactly two companies with GPS coordinates.");return;}
    const items=[...chosen];
    if(start){items.sort((a,b)=>distance(start,{latitude:a.latitude!,longitude:a.longitude!})-distance(start,{latitude:b.latitude!,longitude:b.longitude!}));}
    setOrderedIds(items.map(c=>c.id));setError("");setMessage(ko?"포도 수거 경로가 생성되었습니다.":"Grape collection route generated.");
  }
  const routeUrl=useMemo(()=>{
    if(ordered.length!==2||!destination)return null;
    const origin=start||{latitude:ordered[0].latitude!,longitude:ordered[0].longitude!};
    const companyStops=start?ordered:ordered.slice(1);
    const points=[...companyStops.map(c=>({latitude:c.latitude!,longitude:c.longitude!})),destination];
    const params=new URLSearchParams({sp:`${origin.latitude},${origin.longitude}`,ep:`${destination.latitude},${destination.longitude}`,by:"car"});
    if(points.length>1){const waypoint=points.slice(0,-1);waypoint.forEach((p,i)=>params.set(i===0?"vp":`vp${i+1}`,`${p.latitude},${p.longitude}`));}
    return "https://m.map.kakao.com/scheme/route?"+params.toString();
  },[ordered,destination,start]);
  async function save(){
    if(!supabase||ordered.length!==2)return;
    setSaving(true);setError("");setMessage("");
    const {data:userData,error:userError}=await supabase.auth.getUser();
    if(userError||!userData.user){setError(ko?"로그인이 필요합니다.":"Sign in to save this route.");setSaving(false);return;}
    const name=routeName.trim()||(ko?`포도 수거 경로 ${new Date().toLocaleDateString("ko-KR")}`:`Grape route ${new Date().toLocaleDateString()}`);
    const {data,error:saveError}=await supabase.from("saved_grape_routes").insert({user_id:userData.user.id,name,company_ids:selectedIds,ordered_company_ids:orderedIds,start_location:start}).select("id,name,company_ids,ordered_company_ids,start_location,created_at").single();
    if(saveError)setError(saveError.message);else{setSaved(current=>[data as SavedGrapeRoute,...current]);setRouteName("");setMessage(ko?"경로가 저장되었습니다.":"Grape route saved.");}
    setSaving(false);
  }
  function load(route:SavedGrapeRoute){
    const ids=route.company_ids.filter(id=>companies.some(c=>c.id===id));
    setSelectedIds(ids);setOrderedIds(route.ordered_company_ids.filter(id=>companies.some(c=>c.id===id)));setStart(route.start_location);setMessage(ko?"저장된 경로를 불러왔습니다.":"Saved grape route loaded.");setError("");
  }
  async function remove(id:string){
    if(!supabase)return;
    const {error:deleteError}=await supabase.from("saved_grape_routes").delete().eq("id",id);
    if(deleteError)setError(deleteError.message);else setSaved(current=>current.filter(r=>r.id!==id));
  }

  return <section className="panel grape-route-panel">
    <div className="panel-heading"><div className="section-icon green-icon">🍇</div><div><h2>{ko?"포도 수거 경로":"Grape Collection Route"}</h2><p className="muted">{ko?"포도 수거 전용 페이지 · 두 업체를 방문한 후 지정 장소에 하차합니다.":"Dedicated grape collection: visit the two source companies, then unload at the fixed destination."}</p></div></div>
    <div className="grape-destination"><strong>{ko?"고정 하차 장소":"Fixed unloading destination"}</strong><span>{UNLOAD_ADDRESS}</span><small>{ko?"재륜바이오텍과 별도의 장소입니다.":"Separate from Jaeryun Biotech."}</small></div>
    <div className="route-toolbar"><button type="button" className="secondary-button" onClick={locateStart} disabled={gettingStart}>{gettingStart?(ko?"위치 확인 중…":"Getting location…"):(ko?"현재 위치에서 출발":"Start from my location")}</button><span className="small">{start?(ko?"현재 위치가 출발지입니다.":"Starting from your current location."):(ko?"출발 위치 미설정":"No start location; route begins at the first company.")}</span></div>
    <div className="grape-company-list">{companies.map(company=>{
      const hasGps=company.latitude!==null&&company.longitude!==null;
      return <label className="route-company-option" key={company.id}>
        <input type="checkbox" checked={selectedIds.includes(company.id)} onChange={()=>toggle(company.id)} disabled={!hasGps||(!selectedIds.includes(company.id)&&selectedIds.length>=2)}/>
        <span className="route-company-copy"><strong>{company.name_ko||company.name_en||"Company"}</strong><small>{company.address}</small></span>
        {!hasGps&&<em>{ko?"GPS 없음":"No GPS"}</em>}
      </label>;
    })}</div>
    <div className="route-actions"><span>{selectedIds.length}/2 {ko?"개 업체 선택":"source companies selected"}</span><button type="button" className="primary-button" onClick={optimize} disabled={selectedIds.length!==2}>{ko?"수거 순서 계산":"Build grape route"}</button></div>
    {error&&<p className="error-message">{error}</p>}{mapError&&<p className="error-message">{mapError}</p>}{message&&<p className="success-message">{message}</p>}
    {ordered.length===2&&destination&&<div className="route-result">
      <div className="route-result-heading"><div><h3>{ko?"방문 순서":"Visit order"}</h3><p className="muted">{ko?"두 업체 방문 후 고정 하차 장소로 이동합니다.":"Two source companies, followed by the fixed unloading destination."}</p></div><strong>{( (start?distance(start,{latitude:ordered[0].latitude!,longitude:ordered[0].longitude!}):0)+distance({latitude:ordered[0].latitude!,longitude:ordered[0].longitude!},{latitude:ordered[1].latitude!,longitude:ordered[1].longitude!})+distance({latitude:ordered[1].latitude!,longitude:ordered[1].longitude!},destination))/1000).toFixed(1)} km*</strong></div>
      <ol className="route-stop-list">{ordered.map((c,i)=><li key={c.id}><span className="route-stop-number">{i+1}</span><span className="route-stop-copy"><strong>{c.name_ko||c.name_en||"Company"}</strong><small>{c.address}</small></span><a className="route-map-link" target="_blank" rel="noreferrer" href={`https://map.kakao.com/link/to/${encodeURIComponent(c.name_ko||c.name_en||"Company")},${c.latitude},${c.longitude}`}>{ko?"지도":"Map"}</a></li>)}
        <li className="route-unloading-stop"><span className="route-stop-number">3</span><span className="route-stop-copy"><strong>{ko?"포도 하차 장소":"Grape unloading point"}</strong><small>{UNLOAD_ADDRESS}</small></span><a className="route-map-link" target="_blank" rel="noreferrer" href={`https://map.kakao.com/link/search/${encodeURIComponent(UNLOAD_ADDRESS)}`}>{ko?"지도":"Map"}</a></li></ol>
      <p className="small">* {ko?"직선거리 기준 추정이며 실제 도로 주행거리가 아닙니다.":"Straight-line estimate, not actual road distance."}</p>
      <div className="route-save-row"><input value={routeName} onChange={e=>setRouteName(e.target.value)} placeholder={ko?"경로 이름 (선택)":"Route name (optional)"} maxLength={80}/><button type="button" className="primary-button" onClick={save} disabled={saving}>{saving?(ko?"저장 중…":"Saving…"):(ko?"경로 저장":"Save route")}</button></div>
      {routeUrl&&<a className="primary-button route-kakao-button" href={routeUrl} target="_blank" rel="noreferrer">{ko?"전체 경로 카카오맵에서 열기":"Open grape route in KakaoMap"}</a>}
      <div className="route-map-wrap"><div className="route-map-heading"><strong>{ko?"포도 수거 경로 지도":"Grape collection map"}</strong><span>{ko?"번호 순서대로 방문":"Visit in numbered order"}</span></div><div ref={mapHost} className="collecta-map-canvas route-map-canvas" role="application"/></div>
    </div>}
    {saved.length>0&&<div className="saved-route-panel"><div className="saved-route-heading"><strong>{ko?"저장된 포도 경로":"Saved grape routes"}</strong><span>{saved.length}</span></div><div className="saved-route-list">{saved.map(r=><div className="saved-route-item" key={r.id}><div><strong>{r.name}</strong><small>{r.ordered_company_ids.length} {ko?"개 업체":"source companies"} · {new Date(r.created_at).toLocaleDateString()}</small></div><button type="button" className="secondary-button" onClick={()=>load(r)}>{ko?"불러오기":"Load"}</button><button type="button" className="saved-route-delete" onClick={()=>remove(r.id)}>×</button></div>)}</div></div>}
  </section>;
}
