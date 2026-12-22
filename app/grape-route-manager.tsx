"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";

type Company = { id:string; name_ko:string|null; name_en:string|null; address:string; phone:string|null; latitude:number|null; longitude:number|null };
type Point = { latitude:number; longitude:number };
type SavedGrapeRoute = { id:string; name:string; company_ids:string[]; ordered_company_ids:string[]; start_location:Point|null; created_at:string };
declare global { interface Window { kakao?: any } }

const UNLOAD_ADDRESS = "경북 김천시 개령면 남전리 905";
const JAERYUN_ADDRESS = "경북 김천시 오송길 125-36";
const JAERYUN_POINT:Point = { latitude:36.145374, longitude:128.149872 };

function loadKakao(appKey:string):Promise<any> {
  if (window.kakao?.maps?.services?.Geocoder) return Promise.resolve(window.kakao);
  return new Promise((resolve,reject) => {
    const done = () => {
      if (!window.kakao?.maps?.load) { reject(new Error("Kakao Maps SDK failed to initialize.")); return; }
      window.kakao.maps.load(() => window.kakao?.maps?.services?.Geocoder ? resolve(window.kakao) : reject(new Error("Kakao Maps services library is unavailable.")));
    };
    const existing = document.querySelector<HTMLScriptElement>('script[data-collecta-kakao]');
    if (existing) { existing.addEventListener("load",done,{once:true}); existing.addEventListener("error",()=>reject(new Error("Kakao Maps SDK could not be loaded.")),{once:true}); if(window.kakao?.maps?.services?.Geocoder)done(); return; }
    const script=document.createElement("script"); script.src="https://dapi.kakao.com/v2/maps/sdk.js?appkey="+encodeURIComponent(appKey)+"&autoload=false&libraries=services"; script.async=true; script.dataset.collectaKakao="true"; script.onload=done; script.onerror=()=>reject(new Error("Kakao Maps SDK could not be loaded.")); document.head.appendChild(script);
  });
}
function geocode(kakao:any,address:string):Promise<Point> {
  return new Promise((resolve,reject)=>new kakao.maps.services.Geocoder().addressSearch(address,(results:any,status:string)=>{
    if(status==="OK"&&results[0])resolve({latitude:Number(results[0].y),longitude:Number(results[0].x)});
    else reject(new Error("Could not locate this address on Kakao Maps: "+address));
  }));
}
function distance(a:Point,b:Point) {
  const rad=(n:number)=>n*Math.PI/180,dLat=rad(b.latitude-a.latitude),dLng=rad(b.longitude-a.longitude);
  const h=Math.sin(dLat/2)**2+Math.cos(rad(a.latitude))*Math.cos(rad(b.latitude))*Math.sin(dLng/2)**2;
  return 6371000*2*Math.atan2(Math.sqrt(h),Math.sqrt(1-h));
}

export default function GrapeRouteManager({ companies, supabase, language, canManage }: { companies:Company[]; supabase:SupabaseClient|null; language:"en"|"ko"; canManage:boolean }) {
  const [selectedId,setSelectedId]=useState("");
  const [resolvedPoints,setResolvedPoints]=useState<Record<string,Point>>({});
  const [start,setStart]=useState<Point|null>(null);
  const [gettingStart,setGettingStart]=useState(false);
  const [unloadPoint,setUnloadPoint]=useState<Point|null>(null);
  const [jaeryunPoint,setJaeryunPoint]=useState<Point>(JAERYUN_POINT);
  const [mapError,setMapError]=useState("");
  const [saved,setSaved]=useState<SavedGrapeRoute[]>([]);
  const [routeName,setRouteName]=useState("");
  const [saving,setSaving]=useState(false);
  const [message,setMessage]=useState("");
  const [error,setError]=useState("");
  const [showAdd,setShowAdd]=useState(false);
  const [adding,setAdding]=useState(false);
  const [newCompany,setNewCompany]=useState({name_ko:"",name_en:"",address:"",phone:""});
  const mapHost=useRef<HTMLDivElement>(null);
  const ko=language==="ko";
  const selected=companies.find(c=>c.id===selectedId)||null;
  const selectedPoint=selected?(selected.latitude!==null&&selected.longitude!==null?{latitude:selected.latitude,longitude:selected.longitude}:resolvedPoints[selected.id]||null):null;

  useEffect(()=>{
    if(!selected||selectedPoint||!selected.address)return;
    const key=process.env.NEXT_PUBLIC_KAKAO_MAP_KEY;if(!key)return;
    let cancelled=false;
    loadKakao(key).then(kakao=>geocode(kakao,selected.address)).then(point=>{if(!cancelled)setResolvedPoints(current=>({...current,[selected.id]:point}));}).catch(e=>{if(!cancelled)setMapError(e instanceof Error?e.message:"Could not locate the selected company.");});
    return()=>{cancelled=true;};
  },[selected?.id,selected?.address,selectedPoint?.latitude,selectedPoint?.longitude]);

  useEffect(()=>{
    let cancelled=false;
    const key=process.env.NEXT_PUBLIC_KAKAO_MAP_KEY;
    if(!key){setMapError(ko?"Vercel에 카카오맵 JavaScript 키를 설정하세요.":"Add the Kakao Maps JavaScript key in Vercel.");return;}
    loadKakao(key).then(async kakao=>{
      try {
        const [unload,jaeryun]=await Promise.all([geocode(kakao,UNLOAD_ADDRESS),geocode(kakao,JAERYUN_ADDRESS)]);
        if(!cancelled){setUnloadPoint(unload);setJaeryunPoint(jaeryun);}
      } catch(e) {if(!cancelled)setMapError(e instanceof Error?e.message:"Kakao Maps geocoding failed.");}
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
    if(!mapHost.current||!unloadPoint||!selectedPoint)return;
    const key=process.env.NEXT_PUBLIC_KAKAO_MAP_KEY;if(!key)return;
    let cancelled=false;
    loadKakao(key).then(kakao=>{
      if(cancelled||!mapHost.current)return;
      const stops=[
        ...(start?[{name:ko?"현재 위치":"Current location",point:start}]:[]),
        {name:selected?.name_ko||selected?.name_en||"Grape source",point:selectedPoint},
        {name:ko?"포도 하차 장소":"Grape unloading point",point:unloadPoint},
        {name:"Jaeryun Biotech",point:jaeryunPoint}
      ];
      const center=start||selectedPoint;
      const map=new kakao.maps.Map(mapHost.current,{center:new kakao.maps.LatLng(center.latitude,center.longitude),level:8});
      const bounds=new kakao.maps.LatLngBounds();const path:any[]=[];
      stops.forEach((stop,index)=>{
        const p=new kakao.maps.LatLng(stop.point.latitude,stop.point.longitude);bounds.extend(p);path.push(p);
        const node=document.createElement("div");node.className=index===stops.length-1?"route-map-number route-map-unloading":"route-map-number";node.textContent=String(index+1);node.title=stop.name;
        new kakao.maps.CustomOverlay({position:p,content:node,yAnchor:1.1,zIndex:20+index}).setMap(map);
      });
      if(path.length>1)new kakao.maps.Polyline({map,path,strokeWeight:5,strokeColor:"#f0783c",strokeOpacity:.85});
      map.setBounds(bounds);window.setTimeout(()=>{if(!cancelled)map.relayout();},120);
    }).catch(()=>{if(!cancelled)setMapError(ko?"지도를 불러오지 못했습니다.":"Could not load the map.");});
    return()=>{cancelled=true;if(mapHost.current)mapHost.current.innerHTML="";};
  },[selectedPoint?.latitude,selectedPoint?.longitude,unloadPoint,jaeryunPoint,start,ko,selected?.name_ko,selected?.name_en]);

  function locateStart(){
    if(!navigator.geolocation){setError("Geolocation is not supported.");return;}
    setGettingStart(true);setError("");
    navigator.geolocation.getCurrentPosition(p=>{setStart({latitude:p.coords.latitude,longitude:p.coords.longitude});setGettingStart(false);},e=>{setGettingStart(false);setError(e.code===1?"Location permission denied.":"Could not get your location.");},{enableHighAccuracy:true,timeout:15000});
  }

  async function addCompany(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault();if(!supabase||!canManage)return;
    if(!newCompany.name_ko.trim()&&!newCompany.name_en.trim()){setError(ko?"업체명을 입력하세요.":"Enter a company name.");return;}
    if(!newCompany.address.trim()){setError(ko?"주소를 입력하세요.":"Enter the company address.");return;}
    setAdding(true);setError("");setMessage("");
    try{
      const key=process.env.NEXT_PUBLIC_KAKAO_MAP_KEY;if(!key)throw new Error("Kakao Maps key is not configured.");
      const kakao=await loadKakao(key);const point=await geocode(kakao,newCompany.address.trim());
      const {data:sessionData}=await supabase.auth.getUser();if(!sessionData.user)throw new Error("Sign in again to add a company.");
      const {error:insertError}=await supabase.from("companies").insert({
        name_ko:newCompany.name_ko.trim()||null,name_en:newCompany.name_en.trim()||null,address:newCompany.address.trim(),
        phone:newCompany.phone.trim()||null,latitude:point.latitude,longitude:point.longitude,
        category:"other",is_active:true,is_grape_source:true,created_by:sessionData.user.id,updated_by:sessionData.user.id
      });
      if(insertError)throw insertError;
      setNewCompany({name_ko:"",name_en:"",address:"",phone:""});setShowAdd(false);setMessage(ko?"포도 수거 업체가 등록되었습니다.":"Grape company added.");window.location.reload();
    }catch(e){setError(e instanceof Error?e.message:"Could not add this company.");}
    finally{setAdding(false);}
  }

  const routeUrl=useMemo(()=>{
    if(!selectedPoint||!unloadPoint)return null;
    const origin=start||selectedPoint;
    const stops=[...(start?[{point:selectedPoint}]:[]),{point:unloadPoint},{point:jaeryunPoint}];
    const params=new URLSearchParams({sp:`${origin.latitude},${origin.longitude}`,ep:`${jaeryunPoint.latitude},${jaeryunPoint.longitude}`,by:"car"});
    stops.slice(0,-1).forEach((stop,index)=>params.set(index===0?"vp":`vp${index+1}`,`${stop.point.latitude},${stop.point.longitude}`));
    return "https://m.map.kakao.com/scheme/route?"+params.toString();
  },[selectedPoint?.latitude,selectedPoint?.longitude,unloadPoint,jaeryunPoint,start]);

  const totalDistance=selectedPoint&&unloadPoint?((start?distance(start,selectedPoint):0)+distance(selectedPoint,unloadPoint)+distance(unloadPoint,jaeryunPoint))/1000:0;
  async function save(){
    if(!supabase||!selected)return;
    setSaving(true);setError("");setMessage("");
    const {data:userData,error:userError}=await supabase.auth.getUser();
    if(userError||!userData.user){setError(ko?"로그인이 필요합니다.":"Sign in to save this route.");setSaving(false);return;}
    const name=routeName.trim()||(ko?`포도 수거 경로 ${new Date().toLocaleDateString("ko-KR")}`:`Grape route ${new Date().toLocaleDateString()}`);
    const {data,error:saveError}=await supabase.from("saved_grape_routes").insert({user_id:userData.user.id,name,company_ids:[selected.id],ordered_company_ids:[selected.id],start_location:start}).select("id,name,company_ids,ordered_company_ids,start_location,created_at").single();
    if(saveError)setError(saveError.message);else{setSaved(current=>[data as SavedGrapeRoute,...current]);setRouteName("");setMessage(ko?"경로가 저장되었습니다.":"Grape route saved.");}
    setSaving(false);
  }
  function load(route:SavedGrapeRoute){
    const id=route.company_ids.find(value=>companies.some(c=>c.id===value))||"";
    setSelectedId(id);setStart(route.start_location);setMessage(ko?"저장된 경로를 불러왔습니다.":"Saved grape route loaded.");setError("");
  }
  async function remove(id:string){
    if(!supabase)return;const {error:deleteError}=await supabase.from("saved_grape_routes").delete().eq("id",id);
    if(deleteError)setError(deleteError.message);else setSaved(current=>current.filter(r=>r.id!==id));
  }

  return <section className="panel grape-route-panel">
    <div className="panel-heading"><div className="section-icon green-icon">🍇</div><div><h2>{ko?"포도 수거 경로":"Grape Collection Route"}</h2><p className="muted">{ko?"포도 수거 업체 한 곳을 선택한 후 지정 장소에 하차하고 재륜바이오텍으로 이동합니다.":"Choose one grape source, unload at the designated site, then continue to Jaeryun Biotech."}</p></div></div>
    <div className="grape-destination"><strong>{ko?"고정 하차 장소":"Fixed grape unloading destination"}</strong><span>{UNLOAD_ADDRESS}</span><small>{ko?"하차 후 재륜바이오텍으로 이동합니다.":"After unloading, continue to Jaeryun Biotech."}</small></div>
    <div className="route-toolbar"><button type="button" className="secondary-button" onClick={locateStart} disabled={gettingStart}>{gettingStart?(ko?"위치 확인 중…":"Getting location…"):(ko?"현재 위치에서 출발":"Start from my location")}</button><span className="small">{start?(ko?"현재 위치가 출발지입니다.":"Starting from your current location."):(ko?"현재 위치를 설정하지 않으면 업체에서 출발합니다.":"Without GPS, the route starts at the selected company.")}</span></div>
    <div className="grape-company-list">{companies.map(company=><label className="route-company-option" key={company.id}><input type="radio" name="grape-source-company" checked={selectedId===company.id} onChange={()=>{setSelectedId(company.id);setMessage("");setError("");}}/><span className="route-company-copy"><strong>{company.name_ko||company.name_en||"Company"}</strong><small>{company.address}</small></span></label>)}
      {companies.length===0&&<p className="muted">{ko?"아직 등록된 포도 수거 업체가 없습니다.":"No grape companies registered yet."}</p>}
    </div>
    {canManage&&<div className="grape-add-company"><button type="button" className="secondary-button" onClick={()=>setShowAdd(v=>!v)}>{showAdd?(ko?"닫기":"Close"):(ko?"＋ 업체 추가":"＋ Add company")}</button>
      {showAdd&&<form className="grape-add-form" onSubmit={addCompany}><label>{ko?"업체명 (한국어)":"Company name (Korean)"}<input value={newCompany.name_ko} onChange={e=>setNewCompany(v=>({...v,name_ko:e.target.value}))} placeholder="업체명"/></label><label>{ko?"업체명 (영어, 선택)":"Company name (English, optional)"}<input value={newCompany.name_en} onChange={e=>setNewCompany(v=>({...v,name_en:e.target.value}))} placeholder="Company name"/></label><label>{ko?"주소":"Address"}<input value={newCompany.address} onChange={e=>setNewCompany(v=>({...v,address:e.target.value}))} placeholder={ko?"도로명 또는 지번 주소":"Street or lot address"} required/></label><label>{ko?"전화번호 (선택)":"Phone (optional)"}<input value={newCompany.phone} onChange={e=>setNewCompany(v=>({...v,phone:e.target.value}))} placeholder=""/></label><button type="submit" className="primary-button" disabled={adding}>{adding?(ko?"저장 중…":"Saving…"):(ko?"업체 저장":"Save company")}</button></form>}
    </div>}
    {error&&<p className="error-message">{error}</p>}{mapError&&<p className="error-message">{mapError}</p>}{message&&<p className="success-message">{message}</p>}
    {selected&&selectedPoint&&unloadPoint&&<div className="route-result"><div className="route-result-heading"><div><h3>{ko?"방문 순서":"Route sequence"}</h3><p className="muted">{ko?"GPS → 수거 업체 → 포도 하차 장소 → 재륜바이오텍":"GPS → source company → grape unloading point → Jaeryun Biotech"}</p></div><strong>{totalDistance.toFixed(1)} km*</strong></div>
      <ol className="route-stop-list">{start&&<li><span className="route-stop-number">1</span><span className="route-stop-copy"><strong>{ko?"현재 위치":"Current GPS location"}</strong></span></li>}<li><span className="route-stop-number">{start?2:1}</span><span className="route-stop-copy"><strong>{selected.name_ko||selected.name_en||"Company"}</strong><small>{selected.address}</small></span><a className="route-map-link" target="_blank" rel="noreferrer" href={`https://map.kakao.com/link/to/${encodeURIComponent(selected.name_ko||selected.name_en||"Company")},${selectedPoint.latitude},${selectedPoint.longitude}`}>{ko?"지도":"Map"}</a></li><li className="route-unloading-stop"><span className="route-stop-number">{start?3:2}</span><span className="route-stop-copy"><strong>{ko?"포도 하차 장소":"Grape unloading point"}</strong><small>{UNLOAD_ADDRESS}</small></span><a className="route-map-link" target="_blank" rel="noreferrer" href={`https://map.kakao.com/link/search/${encodeURIComponent(UNLOAD_ADDRESS)}`}>{ko?"지도":"Map"}</a></li><li><span className="route-stop-number">{start?4:3}</span><span className="route-stop-copy"><strong>Jaeryun Biotech</strong><small>{JAERYUN_ADDRESS}</small></span><a className="route-map-link" target="_blank" rel="noreferrer" href={`https://map.kakao.com/link/search/${encodeURIComponent("재륜바이오텍 "+JAERYUN_ADDRESS)}`}>{ko?"지도":"Map"}</a></li></ol>
      <p className="small">* {ko?"직선거리 기준 추정이며 실제 도로 주행거리가 아닙니다.":"Straight-line estimate, not actual road distance."}</p>
      <div className="route-save-row"><input value={routeName} onChange={e=>setRouteName(e.target.value)} placeholder={ko?"경로 이름 (선택)":"Route name (optional)"} maxLength={80}/><button type="button" className="primary-button" onClick={save} disabled={saving}>{saving?(ko?"저장 중…":"Saving…"):(ko?"경로 저장":"Save route")}</button></div>
      {routeUrl&&<a className="primary-button route-kakao-button" href={routeUrl} target="_blank" rel="noreferrer">{ko?"전체 경로 카카오맵에서 열기":"Open full route in KakaoMap"}</a>}
      <div className="route-map-wrap"><div className="route-map-heading"><strong>{ko?"포도 수거 경로 지도":"Grape collection map"}</strong><span>{ko?"순서대로 방문":"Visit in numbered order"}</span></div><div ref={mapHost} className="collecta-map-canvas route-map-canvas" role="application"/></div>
    </div>}
    {saved.length>0&&<div className="saved-route-panel"><div className="saved-route-heading"><strong>{ko?"저장된 포도 경로":"Saved grape routes"}</strong><span>{saved.length}</span></div><div className="saved-route-list">{saved.map(r=><div className="saved-route-item" key={r.id}><div><strong>{r.name}</strong><small>{r.ordered_company_ids.length} {ko?"개 업체":"source company"} · {new Date(r.created_at).toLocaleDateString()}</small></div><button type="button" className="secondary-button" onClick={()=>load(r)}>{ko?"불러오기":"Load"}</button><button type="button" className="saved-route-delete" onClick={()=>remove(r.id)}>×</button></div>)}</div></div>}
  </section>;
}
