/**
 * NutriTech â€” Lab Data Entry + Pipeline Dashboard
 * â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”â”
 * Merged: Lab entry + Pipeline monitor + Live ML results
 *
 * Tabs:
 *   Dashboard   â€” all tubs, latest health scores, quick trigger
 *   Tub Config  â€” formula params â†’ writes to experiment.tub_config
 *   Soil        â€” BD, FC, WP physical calculators
 *   Health Labelâ€” visual scoring â†’ writes to ml.plant_health_labels
 *   Pipeline    â€” manual trigger + live realtime ML output
 *   ML Results  â€” computed_scores history table + live stream
 *
 * Add to router:
 *   import LabDataPage from './LabDataPage'
 *   <Route path="/lab" element={<LabDataPage />} />
 *
 * .env vars:
 *   VITE_SUPABASE_URL=https://ciosgjvbflsnrkhbriqh.supabase.co
 *   VITE_SUPABASE_ANON_KEY=your_anon_key
 *   VITE_PIPELINE_URL=https://your-service.onrender.com
 */

import { useState, useEffect, useCallback, useRef } from "react";
import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || "https://ciosgjvbflsnrkhbriqh.supabase.co";
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || "";
const PIPELINE_URL = import.meta.env.VITE_PIPELINE_URL || "http://localhost:8000";

// Guard: if key is missing, use a no-op stub so App.jsx can show the setup screen cleanly
function makeStub() {
  const empty = async () => ({ data: [], error: null });
  const q = () => ({ eq: q, gte: q, order: q, limit: q, execute: empty, select: q, insert: q, update: q, then: (fn) => fn({ data: [], error: null }) });
  const t = () => q();
  return {
    schema: () => ({ from: t }),
    from: t,
    channel: () => ({ on: () => ({ subscribe: () => {} }) }),
    removeChannel: () => {},
  };
}

const sb = (SUPABASE_KEY && SUPABASE_KEY !== "your_anon_key_here")
  ? createClient(SUPABASE_URL, SUPABASE_KEY)
  : makeStub();


// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// Crop profiles â€” Coastal Karnataka calibrated
// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
const CROP_PROFILES = {
  areca_nut:        { field_capacity:0.38, wilting_point:0.17, bulk_density_gcm3:1.45, t_opt:28, theta_opt:0.70, vpd_max_kpa:2.0, npk_n_ratio:1.0, npk_p_ratio:0.4, npk_k_ratio:1.4 },
  coconut:          { field_capacity:0.36, wilting_point:0.16, bulk_density_gcm3:1.48, t_opt:27, theta_opt:0.68, vpd_max_kpa:2.0, npk_n_ratio:1.0, npk_p_ratio:0.4, npk_k_ratio:1.4 },
  rice_kharif:      { field_capacity:0.45, wilting_point:0.20, bulk_density_gcm3:1.30, t_opt:30, theta_opt:0.90, vpd_max_kpa:2.5, npk_n_ratio:1.0, npk_p_ratio:0.5, npk_k_ratio:0.5 },
  banana:           { field_capacity:0.40, wilting_point:0.18, bulk_density_gcm3:1.35, t_opt:27, theta_opt:0.75, vpd_max_kpa:2.0, npk_n_ratio:1.0, npk_p_ratio:0.15, npk_k_ratio:1.5 },
  black_pepper:     { field_capacity:0.42, wilting_point:0.19, bulk_density_gcm3:1.40, t_opt:26, theta_opt:0.72, vpd_max_kpa:1.8, npk_n_ratio:1.0, npk_p_ratio:0.4, npk_k_ratio:1.5 },
  coffee_robusta:   { field_capacity:0.50, wilting_point:0.22, bulk_density_gcm3:1.28, t_opt:24, theta_opt:0.70, vpd_max_kpa:1.5, npk_n_ratio:1.0, npk_p_ratio:0.3, npk_k_ratio:1.0 },
  tomato:           { field_capacity:0.38, wilting_point:0.16, bulk_density_gcm3:1.38, t_opt:24, theta_opt:0.78, vpd_max_kpa:1.5, npk_n_ratio:1.0, npk_p_ratio:0.5, npk_k_ratio:0.5 },
  leafy_vegetables: { field_capacity:0.40, wilting_point:0.18, bulk_density_gcm3:1.35, t_opt:25, theta_opt:0.80, vpd_max_kpa:1.5, npk_n_ratio:1.0, npk_p_ratio:0.5, npk_k_ratio:0.5 },
  custom: {},
};

const HEALTH_CATS = ["Excellent","Good","Fair","Poor","Critical"];
const SOIL_TYPES  = ["Laterite","Red Sandy Loam","Coastal Alluvial","Black Cotton","Red Loam","Sandy Loam","Clay Loam"];

const LOCATIONS = {
  mangalore:  {lat:12.8698,lon:74.8431},
  udupi:      {lat:13.3409,lon:74.7421},
  karkala:    {lat:13.2019,lon:74.9990},
  moodbidri:  {lat:13.0690,lon:74.9999},
  chikmagalur:{lat:13.3161,lon:75.7720},
  brahmavar:  {lat:13.4369,lon:74.7489},
  manipal:    {lat:13.3524,lon:74.7961},
};

// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// Design tokens
// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
const C = {
  bg:      "#0a0f0a",
  bg2:     "#111811",
  bg3:     "#172017",
  bg4:     "#1e2a1e",
  border:  "#2a3d2a",
  border2: "#3a5a3a",
  text:    "#e8f0e8",
  text2:   "#9ab89a",
  text3:   "#5a7a5a",
  green:   "#7ec87e",
  green2:  "#4a9a4a",
  amber:   "#e8b450",
  amber2:  "#c4922a",
  red:     "#e05050",
  blue:    "#5090d0",
  teal:    "#40c0a0",
  purple:  "#a080d0",
  mono:    "'Space Mono', 'Fira Mono', monospace",
  sans:    "'DM Sans', system-ui, sans-serif",
};

const IS = {
  width:"100%", padding:"8px 10px", background:C.bg3,
  border:`1px solid ${C.border2}`, borderRadius:6, color:C.text,
  fontSize:12, fontFamily:C.mono, boxSizing:"border-box",
};
const SEL = { ...IS, cursor:"pointer" };

const btn = (col=C.green, ghost=false) => ({
  padding:"8px 16px", background: ghost ? "transparent" : col+"22",
  color: col, border:`1px solid ${col}44`,
  borderRadius:6, cursor:"pointer",
  fontFamily:C.mono, fontSize:11, fontWeight:700,
  letterSpacing:1, transition:"all 0.15s",
  display:"inline-flex", alignItems:"center", gap:6,
});

const r4 = v => Math.round(v * 10000) / 10000;
const pct = v => v != null ? `${(v*100).toFixed(1)}%` : "â€”";
const fmt = v => v != null ? (typeof v==="number" ? v.toFixed(3) : v) : "â€”";
const ts  = () => new Date().toLocaleTimeString("en-IN",{hour:"2-digit",minute:"2-digit",second:"2-digit"});

// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// Small components
// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

function Toast({ msg, type }) {
  if (!msg) return null;
  const cols = { success:C.green2, error:C.red, info:C.blue, warn:C.amber };
  return (
    <div style={{
      position:"fixed", bottom:24, right:24, zIndex:9999,
      background:C.bg2, border:`1px solid ${cols[type]||C.blue}`,
      color:cols[type]||C.blue, padding:"12px 20px",
      borderRadius:8, fontSize:12, fontFamily:C.mono,
      boxShadow:"0 8px 32px rgba(0,0,0,0.5)", maxWidth:380,
    }}>
      {msg}
    </div>
  );
}

function Card({ title, accent=C.green, children, style={} }) {
  return (
    <div style={{
      background:C.bg2, border:`1px solid ${C.border}`,
      borderLeft:`3px solid ${accent}`,
      borderRadius:8, padding:20, marginBottom:16, ...style,
    }}>
      {title && (
        <div style={{color:accent,fontFamily:C.mono,fontSize:10,letterSpacing:2,marginBottom:14,textTransform:"uppercase"}}>
          {title}
        </div>
      )}
      {children}
    </div>
  );
}

function Fld({ label, hint, children }) {
  return (
    <div style={{marginBottom:14}}>
      <label style={{display:"block",color:C.text3,fontSize:10,marginBottom:4,fontFamily:C.mono}}>{label}</label>
      {children}
      {hint && <div style={{color:C.text3,fontSize:9,marginTop:3}}>{hint}</div>}
    </div>
  );
}

function StatChip({ label, value, color=C.text2 }) {
  return (
    <div style={{background:C.bg3,border:`1px solid ${C.border}`,borderRadius:6,padding:"10px 14px",textAlign:"center"}}>
      <div style={{fontSize:9,fontFamily:C.mono,color:C.text3,letterSpacing:1.5,marginBottom:4,textTransform:"uppercase"}}>{label}</div>
      <div style={{fontSize:18,fontFamily:C.mono,fontWeight:700,color}}>{value}</div>
    </div>
  );
}

function HealthBar({ value }) {
  const pct = value != null ? Math.round(value * 100) : null;
  const col = pct == null ? C.text3 : pct > 70 ? C.green : pct > 40 ? C.amber : C.red;
  return (
    <div style={{display:"flex",alignItems:"center",gap:8}}>
      <div style={{flex:1,height:4,background:C.border,borderRadius:2,overflow:"hidden"}}>
        <div style={{width:`${pct||0}%`,height:"100%",background:col,transition:"width 0.6s",borderRadius:2}} />
      </div>
      <span style={{fontSize:11,fontFamily:C.mono,color:col,minWidth:36,textAlign:"right"}}>
        {pct != null ? pct+"%" : "â€”"}
      </span>
    </div>
  );
}

// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// Physical calculators
// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

function BDCalc({ onResult }) {
  const [dry, setDry] = useState(""); const [vol, setVol] = useState("");
  const bd = dry && vol ? r4(parseFloat(dry)/parseFloat(vol)) : null;
  return (
    <Card title="Bulk Density â€” Core Method" accent={C.amber}>
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}>
        <Fld label="Dry mass after 105Â°C oven-dry (g)" hint="24h oven drying"><input style={IS} type="number" step="0.01" value={dry} onChange={e=>setDry(e.target.value)} placeholder="e.g. 145.20" /></Fld>
        <Fld label="Initial core volume (cmÂ³)" hint="Known-volume cylinder"><input style={IS} type="number" step="0.1" value={vol} onChange={e=>setVol(e.target.value)} placeholder="e.g. 100.0" /></Fld>
      </div>
      {bd !== null && (
        <div style={{background:C.bg3,border:`1px solid ${C.amber}44`,borderRadius:6,padding:12,marginTop:8}}>
          <div style={{color:C.amber,fontFamily:C.mono,fontSize:13}}>BD = {dry}g Ã· {vol}cmÂ³ = <strong>{bd} g/cmÂ³</strong></div>
          <div style={{color:C.text3,fontSize:11,marginTop:4}}>{bd<1.2?"Low â€” loose soil":bd<1.5?"Moderate â€” typical laterite":"High â€” compacted, restrict root growth"}</div>
          <button style={{...btn(C.amber),marginTop:10}} onClick={()=>onResult(bd)}>Use this value â†’</button>
        </div>
      )}
      <div style={{marginTop:10,color:C.text3,fontSize:9,fontFamily:C.mono}}>
        Blake & Hartge (1986) Â· Typical Mangalore laterite: 1.40â€“1.65 g/cmÂ³
      </div>
    </Card>
  );
}

function FCWPCalc({ onFC, onWP }) {
  const [fcW,setFcW]=useState(""); const [fcD,setFcD]=useState("");
  const [wpW,setWpW]=useState(""); const [wpD,setWpD]=useState("");
  const fc = fcW&&fcD ? r4((parseFloat(fcW)-parseFloat(fcD))/parseFloat(fcD)) : null;
  const wp = wpW&&wpD ? r4((parseFloat(wpW)-parseFloat(wpD))/parseFloat(wpD)) : null;
  return (
    <Card title="Field Capacity & Wilting Point" accent={C.blue}>
      <div style={{color:C.text3,fontSize:10,marginBottom:12,fontFamily:C.mono,lineHeight:1.7}}>
        FC: saturate â†’ drain 48h â†’ weigh wet â†’ oven-dry â†’ weigh dry â†’ (wetâˆ’dry)/dry<br/>
        WP: pressure plate at 15 bar Â· OR estimate WP â‰ˆ FC Ã— 0.45 for laterite
      </div>
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:20}}>
        <div>
          <div style={{color:C.blue,fontSize:10,fontFamily:C.mono,marginBottom:8}}>FIELD CAPACITY</div>
          <Fld label="Wet weight after drainage (g)"><input style={IS} type="number" step="0.01" value={fcW} onChange={e=>setFcW(e.target.value)} placeholder="e.g. 182.5" /></Fld>
          <Fld label="Oven-dry weight (g)"><input style={IS} type="number" step="0.01" value={fcD} onChange={e=>setFcD(e.target.value)} placeholder="e.g. 145.2" /></Fld>
          {fc!==null&&<div style={{background:C.bg3,border:`1px solid ${C.blue}44`,borderRadius:6,padding:10}}><div style={{color:C.blue,fontFamily:C.mono}}>FC = {fc}</div><button style={{...btn(C.blue),marginTop:8,fontSize:10}} onClick={()=>onFC(fc)}>Use FC â†’</button></div>}
        </div>
        <div>
          <div style={{color:C.purple,fontSize:10,fontFamily:C.mono,marginBottom:8}}>WILTING POINT</div>
          <Fld label="Wet weight at WP (g)"><input style={IS} type="number" step="0.01" value={wpW} onChange={e=>setWpW(e.target.value)} placeholder="e.g. 166.8" /></Fld>
          <Fld label="Oven-dry weight (g)"><input style={IS} type="number" step="0.01" value={wpD} onChange={e=>setWpD(e.target.value)} placeholder="e.g. 145.2" /></Fld>
          {wp!==null&&<div style={{background:C.bg3,border:`1px solid ${C.purple}44`,borderRadius:6,padding:10}}><div style={{color:C.purple,fontFamily:C.mono}}>WP = {wp}</div><button style={{...btn(C.purple),marginTop:8,fontSize:10}} onClick={()=>onWP(wp)}>Use WP â†’</button></div>}
        </div>
      </div>
    </Card>
  );
}

// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// Main component
// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

export default function LabDataPage() {
  const [tubs,     setTubs]     = useState([]);
  const [exps,     setExps]     = useState([]);
  const [selTub,   setSelTub]   = useState("");
  const [selExp,   setSelExp]   = useState("");
  const [tab,      setTab]      = useState("dashboard");
  const [toast,    setToast]    = useState({ msg:"", type:"info" });
  const [busy,     setBusy]     = useState(false);
  const [pipeRes,  setPipeRes]  = useState(null);
  const [liveLog,  setLiveLog]  = useState([]);
  const [mlScores, setMlScores] = useState([]);
  const [allHealth,setAllHealth]= useState({});  // tub_id â†’ latest health_t
  const [wxData,   setWxData]   = useState(null);
  const [wxLoc,    setWxLoc]    = useState("moodbidri");
  const [svrOk,    setSvrOk]    = useState(null);
  const logRef = useRef(null);

  const [cfg, setCfg] = useState({
    field_capacity:0.38, wilting_point:0.18, bulk_density_gcm3:1.45,
    t_opt:28.0, theta_opt:0.70, vpd_max_kpa:2.0,
    npk_n_ratio:1.0, npk_p_ratio:0.4, npk_k_ratio:1.4,
    volume_liters:"", surface_area_m2:"",
  });

  const [lbl, setLbl] = useState({
    health_score:"", health_category:"Good", visual_notes:"",
  });

  const notify = useCallback((msg, type="info") => {
    setToast({ msg, type });
    setTimeout(() => setToast({ msg:"", type:"info" }), 4000);
  }, []);

  const addLog = useCallback((msg, type="info") => {
    setLiveLog(prev => [{ t:ts(), msg, type }, ...prev.slice(0, 99)]);
  }, []);

  // â”€â”€ Boot â”€â”€
  useEffect(() => {
    sb.schema("experiment").from("tubs").select("id,label,plant_name,experiment_id,soil_type")
      .then(r => setTubs(r.data || []));
    sb.schema("experiment").from("experiments").select("id,title,status")
      .then(r => setExps(r.data || []));
    checkServer();
    loadAllLatestHealth();
  }, []);

  // â”€â”€ Load tub_config when tub changes â”€â”€
  useEffect(() => {
    if (!selTub) return;
    sb.schema("experiment").from("tub_config")
      .select("*").eq("tub_id", parseInt(selTub)).limit(1)
      .then(r => {
        if (r.data?.[0]) {
          const c = r.data[0];
          setCfg(prev => ({
            ...prev,
            field_capacity:    c.field_capacity    ?? prev.field_capacity,
            wilting_point:     c.wilting_point     ?? prev.wilting_point,
            bulk_density_gcm3: c.bulk_density_gcm3 ?? prev.bulk_density_gcm3,
            t_opt:             c.t_opt             ?? prev.t_opt,
            theta_opt:         c.theta_opt         ?? prev.theta_opt,
            vpd_max_kpa:       c.vpd_max_kpa       ?? prev.vpd_max_kpa,
            npk_n_ratio:       c.npk_n_ratio       ?? prev.npk_n_ratio,
            npk_p_ratio:       c.npk_p_ratio       ?? prev.npk_p_ratio,
            npk_k_ratio:       c.npk_k_ratio       ?? prev.npk_k_ratio,
            volume_liters:     c.volume_liters     ?? "",
            surface_area_m2:   c.surface_area_m2   ?? "",
          }));
          addLog(`Loaded config for tub #${selTub}`, "ok");
        } else {
          addLog(`No config yet for tub #${selTub} â€” using defaults`, "warn");
        }
      });
    // Load recent ml scores for this tub
    loadMlScores(selTub);
  }, [selTub]);

  // â”€â”€ Supabase Realtime: subscribe to ml.computed_scores â”€â”€
  useEffect(() => {
    const channel = sb
      .channel("ml-scores-live")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "ml", table: "computed_scores" },
        payload => {
          const row = payload.new;
          addLog(`New ML score â†’ tub #${row.tub_id} health=${fmt(row.health_t)} stress=${fmt(row.stress_t)} risk=${fmt(row.risk_t)}`, "ok");
          setMlScores(prev => [row, ...prev.slice(0, 99)]);
          setAllHealth(prev => ({ ...prev, [row.tub_id]: row.health_t }));
          // If this matches selected tub, update pipeline result display
          if (String(row.tub_id) === String(selTub)) {
            setPipeRes(row);
          }
        }
      )
      .subscribe(status => {
        if (status === "SUBSCRIBED") addLog("Realtime connected â€” watching ml.computed_scores", "ok");
        if (status === "CLOSED")     addLog("Realtime disconnected", "warn");
        if (status === "CHANNEL_ERROR") addLog("Realtime error â€” check Supabase RLS policies", "err");
      });

    return () => sb.removeChannel(channel);
  }, [selTub]);

  // â”€â”€ Helpers â”€â”€
  async function checkServer() {
    try {
      const r = await fetch(`${PIPELINE_URL}/health`);
      const d = await r.json();
      setSvrOk(d.status === "ok");
      addLog(`Pipeline server OK â€” ${PIPELINE_URL}`, "ok");
    } catch {
      setSvrOk(false);
      addLog(`Pipeline offline â€” ${PIPELINE_URL}`, "err");
    }
  }

  async function loadAllLatestHealth() {
    // Get latest health_t per tub from ml.computed_scores
    const r = await sb.schema("ml").from("computed_scores")
      .select("tub_id,health_t,created_at")
      .order("created_at", { ascending: false })
      .limit(200);
    if (r.data) {
      const map = {};
      r.data.forEach(row => {
        if (!map[row.tub_id]) map[row.tub_id] = row.health_t;
      });
      setAllHealth(map);
    }
  }

  async function loadMlScores(tubId) {
    const r = await sb.schema("ml").from("computed_scores")
      .select("*")
      .eq("tub_id", parseInt(tubId))
      .order("created_at", { ascending: false })
      .limit(50);
    setMlScores(r.data || []);
  }

  async function saveTubConfig() {
    if (!selTub) return notify("Select a tub first", "error");
    setBusy(true);
    try {
      const row = {
        tub_id: parseInt(selTub),
        ...cfg,
        field_capacity:    parseFloat(cfg.field_capacity),
        wilting_point:     parseFloat(cfg.wilting_point),
        bulk_density_gcm3: parseFloat(cfg.bulk_density_gcm3),
        t_opt:             parseFloat(cfg.t_opt),
        theta_opt:         parseFloat(cfg.theta_opt),
        vpd_max_kpa:       parseFloat(cfg.vpd_max_kpa),
        npk_n_ratio:       parseFloat(cfg.npk_n_ratio),
        npk_p_ratio:       parseFloat(cfg.npk_p_ratio),
        npk_k_ratio:       parseFloat(cfg.npk_k_ratio),
        updated_at:        new Date().toISOString(),
      };
      const existing = await sb.schema("experiment").from("tub_config")
        .select("id").eq("tub_id", parseInt(selTub)).limit(1);
      if (existing.data?.[0]) {
        await sb.schema("experiment").from("tub_config").update(row).eq("tub_id", parseInt(selTub));
        addLog(`Updated experiment.tub_config for tub #${selTub}`, "ok");
      } else {
        await sb.schema("experiment").from("tub_config").insert(row);
        addLog(`Inserted experiment.tub_config for tub #${selTub}`, "ok");
      }
      notify("Tub config saved to experiment.tub_config âœ“", "success");
    } catch (e) {
      notify(`Error: ${e.message}`, "error");
      addLog(`Save failed: ${e.message}`, "err");
    }
    setBusy(false);
  }

  async function saveHealthLabel() {
    if (!selTub || !selExp) return notify("Select tub and experiment", "error");
    if (!lbl.health_score)  return notify("Enter a health score", "error");
    setBusy(true);
    try {
      await sb.schema("ml").from("plant_health_labels").insert({
        tub_id:          parseInt(selTub),
        experiment_id:   parseInt(selExp),
        labeled_at:      new Date().toISOString(),
        health_score:    parseFloat(lbl.health_score),
        health_category: lbl.health_category,
        visual_notes:    lbl.visual_notes,
      });
      addLog(`Health label saved â†’ ml.plant_health_labels tub #${selTub}`, "ok");
      notify("Health label saved to ml.plant_health_labels âœ“", "success");
      setLbl({ health_score:"", health_category:"Good", visual_notes:"" });
    } catch (e) {
      notify(`Error: ${e.message}`, "error");
      addLog(`Label save failed: ${e.message}`, "err");
    }
    setBusy(false);
  }

  async function triggerPipeline(tubId) {
    const id = tubId || selTub;
    if (!id) return notify("Select a tub first", "error");
    setBusy(true);
    addLog(`Triggering pipeline for tub #${id}...`, "info");
    try {
      const r = await fetch(`${PIPELINE_URL}/manual/trigger/${id}`, { method:"POST" });
      const d = await r.json();
      if (d.success !== false) {
        setPipeRes(d);
        addLog(`Pipeline OK â†’ health=${fmt(d.health_t||d.health)} stress=${fmt(d.stress_t||d.stress)} risk=${fmt(d.risk_t||d.risk)}`, "ok");
        notify(`Pipeline ran! Health: ${fmt(d.health_t||d.health)}`, "success");
        loadMlScores(id);
        loadAllLatestHealth();
      } else {
        addLog(`Pipeline error: ${d.detail}`, "err");
        notify(`Pipeline error: ${d.detail}`, "error");
      }
    } catch (e) {
      addLog(`Cannot reach pipeline: ${e.message}`, "err");
      notify(`Cannot reach pipeline: ${e.message}`, "error");
    }
    setBusy(false);
  }

  async function fetchWeather() {
    const coords = LOCATIONS[wxLoc];
    if (!coords) return;
    addLog(`Fetching weather: ${wxLoc}...`, "info");
    try {
      const vars = "temperature_2m,relative_humidity_2m,vapour_pressure_deficit,shortwave_radiation,precipitation,wind_speed_10m";
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${coords.lat}&longitude=${coords.lon}&hourly=${vars}&timezone=Asia%2FKolkata&forecast_days=1`;
      const r = await fetch(url);
      const d = await r.json();
      const h = d.hourly; const times = h.time||[];
      const now = new Date().toISOString().slice(0,13);
      let idx = times.length-1;
      for (let i=0;i<times.length;i++) { if(times[i]>=now){idx=i;break;} }
      const g = k => h[k]?.[idx] != null ? parseFloat(h[k][idx]).toFixed(1) : null;
      const wx = { temp:g("temperature_2m"), hum:g("relative_humidity_2m"), vpd:g("vapour_pressure_deficit"), light:g("shortwave_radiation"), rain:g("precipitation"), wind:g("wind_speed_10m"), at:times[idx] };
      setWxData(wx);
      addLog(`Weather OK: ${wxLoc} T=${wx.temp}Â°C VPD=${wx.vpd}kPa light=${wx.light}W/mÂ²`, "ok");
    } catch(e) {
      addLog(`Weather error: ${e.message}`, "err");
    }
  }

  // â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  // Tab definitions
  // â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const TABS = [
    { id:"dashboard", label:"Dashboard",    col:C.green  },
    { id:"config",    label:"Tub Config",   col:C.blue   },
    { id:"soil",      label:"Soil Calc",    col:C.amber  },
    { id:"label",     label:"Health Label", col:C.purple },
    { id:"pipeline",  label:"Pipeline",     col:C.teal   },
    { id:"ml",        label:"ML Results",   col:C.green  },
  ];

  // â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  // Render
  // â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  return (
    <div style={{ minHeight:"100vh", background:C.bg, color:C.text, fontFamily:C.sans, padding:24 }}>

      {/* â”€â”€ Header â”€â”€ */}
      <div style={{ display:"flex", alignItems:"center", gap:16, marginBottom:24, flexWrap:"wrap" }}>
        <div style={{ display:"flex", alignItems:"center", gap:8 }}>
          <div style={{ width:8, height:8, borderRadius:"50%", background: svrOk===true?C.green:svrOk===false?C.red:C.text3, boxShadow: svrOk===true?`0 0 8px ${C.green}`:undefined }} />
          <span style={{ color:C.green, fontFamily:C.mono, fontSize:10, letterSpacing:3 }}>NUTRITECH</span>
          <span style={{ color:C.text3, fontFamily:C.mono, fontSize:10 }}>/ Lab + Pipeline</span>
        </div>
        <span style={{ color:C.text3, fontFamily:C.mono, fontSize:9, marginLeft:"auto" }}>
          {PIPELINE_URL} Â· {SUPABASE_URL.split("//")[1]?.split(".")[0]}
        </span>
        <button style={btn(C.text3, true)} onClick={checkServer}>ping</button>
      </div>

      {/* â”€â”€ Context selector â”€â”€ */}
      <Card title="Context" accent={C.green} style={{marginBottom:16}}>
        <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:12 }}>
          <Fld label="Tub">
            <select style={SEL} value={selTub} onChange={e=>setSelTub(e.target.value)}>
              <option value="">â€” select tub â€”</option>
              {tubs.map(t=>(
                <option key={t.id} value={t.id}>
                  #{t.id} {t.label||""} {t.plant_name?`(${t.plant_name})`:""}
                </option>
              ))}
            </select>
          </Fld>
          <Fld label="Experiment">
            <select style={SEL} value={selExp} onChange={e=>setSelExp(e.target.value)}>
              <option value="">â€” select experiment â€”</option>
              {exps.map(e=>(
                <option key={e.id} value={e.id}>#{e.id} {e.title} [{e.status}]</option>
              ))}
            </select>
          </Fld>
        </div>
      </Card>

      {/* â”€â”€ Tabs â”€â”€ */}
      <div style={{ display:"flex", gap:4, marginBottom:20, flexWrap:"wrap" }}>
        {TABS.map(t=>(
          <button key={t.id} onClick={()=>setTab(t.id)} style={{
            ...btn(tab===t.id?t.col:C.text3, tab!==t.id),
            fontSize:10,
            background: tab===t.id ? t.col+"33" : "transparent",
          }}>
            {t.label}
          </button>
        ))}
      </div>

      {/* â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
          TAB: DASHBOARD
      â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â• */}
      {tab==="dashboard" && (
        <>
          {/* Stat row */}
          <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit,minmax(120px,1fr))", gap:10, marginBottom:16 }}>
            <StatChip label="Tubs" value={tubs.length} color={C.green} />
            <StatChip label="Experiments" value={exps.length} color={C.blue} />
            <StatChip label="Pipeline" value={svrOk===true?"Online":svrOk===false?"Offline":"â€”"} color={svrOk===true?C.green:svrOk===false?C.red:C.text3} />
            <StatChip label="Live updates" value="Active" color={C.teal} />
          </div>

          {/* Tub health overview */}
          <Card title="All Tubs â€” Latest Health" accent={C.green}>
            {tubs.length===0
              ? <div style={{color:C.text3,fontFamily:C.mono,fontSize:11,padding:20,textAlign:"center"}}>No tubs found. Check Supabase connection.</div>
              : tubs.map(t=>(
                <div key={t.id} style={{
                  display:"flex", alignItems:"center", gap:12, padding:"12px 0",
                  borderBottom:`1px solid ${C.border}`,
                }}>
                  <div style={{
                    width:34,height:34,borderRadius:6,background:C.bg3,
                    border:`1px solid ${C.border2}`,display:"flex",alignItems:"center",justifyContent:"center",
                    fontFamily:C.mono,fontSize:11,fontWeight:700,color:C.green2,flexShrink:0,
                  }}>#{t.id}</div>
                  <div style={{flex:1}}>
                    <div style={{fontSize:13,fontWeight:500,color:C.text}}>{t.label||t.plant_name||`Tub ${t.id}`}</div>
                    <div style={{fontSize:10,fontFamily:C.mono,color:C.text3,marginTop:2}}>{t.soil_type||""}{t.experiment_id?` Â· exp #${t.experiment_id}`:""}</div>
                  </div>
                  <div style={{width:120}}>
                    <HealthBar value={allHealth[t.id]} />
                  </div>
                  <button style={{...btn(C.green),fontSize:10}} onClick={()=>triggerPipeline(t.id)} disabled={busy}>â–¶</button>
                </div>
              ))
            }
          </Card>

          {/* Live log strip */}
          <Card title="Live Activity" accent={C.teal}>
            <div ref={logRef} style={{fontFamily:C.mono,fontSize:11,height:180,overflowY:"auto"}}>
              {liveLog.length===0
                ? <div style={{color:C.text3,padding:20,textAlign:"center"}}>Waiting for activity...</div>
                : liveLog.map((l,i)=>(
                  <div key={i} style={{padding:"3px 0",borderBottom:`1px solid ${C.bg3}`,color:l.type==="ok"?C.green:l.type==="err"?C.red:l.type==="warn"?C.amber:C.blue}}>
                    <span style={{color:C.text3,marginRight:8}}>[{l.t}]</span>{l.msg}
                  </div>
                ))
              }
            </div>
          </Card>
        </>
      )}

      {/* â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
          TAB: TUB CONFIG
      â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â• */}
      {tab==="config" && (
        <>
          <Card title="Crop Quick-Fill" accent={C.green}>
            <div style={{display:"flex",flexWrap:"wrap",gap:8}}>
              {Object.keys(CROP_PROFILES).map(crop=>(
                <button key={crop} style={{...btn(C.green,true),fontSize:10}} onClick={()=>setCfg(p=>({...p,...CROP_PROFILES[crop]}))}>
                  {crop.replace(/_/g," ")}
                </button>
              ))}
            </div>
            <div style={{color:C.text3,fontSize:9,marginTop:8,fontFamily:C.mono}}>
              Source: ICAR / UAS Dharwad / CPCRI Kasaragod Â· Calibrated for Coastal Karnataka
            </div>
          </Card>

          <Card title="Soil Water Parameters" accent={C.blue}>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:12}}>
              <Fld label="Field Capacity (FC)" hint="cmÂ³/cmÂ³ Â· Laterite: 0.32â€“0.42">
                <input style={IS} type="number" step="0.001" value={cfg.field_capacity} onChange={e=>setCfg(p=>({...p,field_capacity:e.target.value}))} />
              </Fld>
              <Fld label="Wilting Point (WP)" hint="cmÂ³/cmÂ³ Â· Laterite: 0.15â€“0.20">
                <input style={IS} type="number" step="0.001" value={cfg.wilting_point} onChange={e=>setCfg(p=>({...p,wilting_point:e.target.value}))} />
              </Fld>
              <Fld label="Bulk Density (g/cmÂ³)" hint="Laterite: 1.40â€“1.65">
                <input style={IS} type="number" step="0.001" value={cfg.bulk_density_gcm3} onChange={e=>setCfg(p=>({...p,bulk_density_gcm3:e.target.value}))} />
              </Fld>
            </div>
          </Card>

          <Card title="Climate Parameters" accent={C.amber}>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:12}}>
              <Fld label="Optimal Temp T_opt (Â°C)" hint="Tropical: 24â€“30Â°C">
                <input style={IS} type="number" step="0.5" value={cfg.t_opt} onChange={e=>setCfg(p=>({...p,t_opt:e.target.value}))} />
              </Fld>
              <Fld label="Optimal Î¸ (theta_opt)" hint="Relative soil water 0â€“1">
                <input style={IS} type="number" step="0.01" value={cfg.theta_opt} onChange={e=>setCfg(p=>({...p,theta_opt:e.target.value}))} />
              </Fld>
              <Fld label="VPD Max (kPa)" hint="Stress threshold. Coastal: 2.0">
                <input style={IS} type="number" step="0.1" value={cfg.vpd_max_kpa} onChange={e=>setCfg(p=>({...p,vpd_max_kpa:e.target.value}))} />
              </Fld>
            </div>
          </Card>

          <Card title="NPK Ratios" accent={C.purple}>
            <div style={{color:C.text3,fontSize:9,fontFamily:C.mono,marginBottom:12}}>
              ICAR: Areca N:P:K = 100:40:140 Â· Rice = 100:50:50 Â· Banana = 200:30:300
            </div>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr 1fr",gap:12}}>
              <Fld label="N ratio"><input style={IS} type="number" step="0.1" value={cfg.npk_n_ratio} onChange={e=>setCfg(p=>({...p,npk_n_ratio:e.target.value}))} /></Fld>
              <Fld label="P ratio"><input style={IS} type="number" step="0.1" value={cfg.npk_p_ratio} onChange={e=>setCfg(p=>({...p,npk_p_ratio:e.target.value}))} /></Fld>
              <Fld label="K ratio"><input style={IS} type="number" step="0.1" value={cfg.npk_k_ratio} onChange={e=>setCfg(p=>({...p,npk_k_ratio:e.target.value}))} /></Fld>
              <Fld label="R_opt = N/(P+K)">
                <div style={{...IS,paddingTop:10,color:C.purple,display:"block"}}>
                  {(parseFloat(cfg.npk_p_ratio)||0)+(parseFloat(cfg.npk_k_ratio)||0)>0
                    ? r4((parseFloat(cfg.npk_n_ratio)||0)/((parseFloat(cfg.npk_p_ratio)||0)+(parseFloat(cfg.npk_k_ratio)||0)))
                    : "â€”"}
                </div>
              </Fld>
            </div>
          </Card>

          <Card title="Physical Dimensions" accent={C.amber}>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}>
              <Fld label="Volume (liters)"><input style={IS} type="number" step="0.1" value={cfg.volume_liters} onChange={e=>setCfg(p=>({...p,volume_liters:e.target.value}))} placeholder="e.g. 50" /></Fld>
              <Fld label="Surface area (mÂ²)"><input style={IS} type="number" step="0.01" value={cfg.surface_area_m2} onChange={e=>setCfg(p=>({...p,surface_area_m2:e.target.value}))} placeholder="e.g. 0.25" /></Fld>
            </div>
          </Card>

          <div style={{display:"flex",gap:10,alignItems:"center"}}>
            <button style={{...btn(C.green),opacity:busy?0.6:1}} onClick={saveTubConfig} disabled={busy}>
              {busy?"Saving...":"ðŸ’¾ Save to experiment.tub_config â†’"}
            </button>
            {selTub && <span style={{fontSize:10,fontFamily:C.mono,color:C.text3}}>tub_id = {selTub}</span>}
          </div>
        </>
      )}

      {/* â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
          TAB: SOIL CALC
      â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â• */}
      {tab==="soil" && (
        <>
          <BDCalc onResult={bd=>{setCfg(p=>({...p,bulk_density_gcm3:bd}));notify(`BD = ${bd} g/cmÂ³ applied to config`,"success");setTab("config");}} />
          <FCWPCalc
            onFC={fc=>{setCfg(p=>({...p,field_capacity:fc}));notify(`FC = ${fc} applied`,"success");}}
            onWP={wp=>{setCfg(p=>({...p,wilting_point:wp}));notify(`WP = ${wp} applied`,"success");}}
          />
          <Card title="Method Reference" accent={C.teal}>
            <div style={{color:C.text3,fontSize:10,fontFamily:C.mono,lineHeight:2}}>
              <span style={{color:C.amber}}>Bulk Density (Core):</span> push cylinder into soil â†’ trim â†’ oven 105Â°C 24h â†’ BD = dry_mass/volume<br/>
              <span style={{color:C.blue}}>Field Capacity:</span> saturate â†’ drain 48h â†’ weigh â†’ oven-dry â†’ FC = (wetâˆ’dry)/dry<br/>
              <span style={{color:C.purple}}>Wilting Point:</span> pressure plate at 15 bar (1500 kPa) Â· OR WP â‰ˆ FC Ã— 0.45 for laterite<br/>
              <span style={{color:C.text3}}>Refs:</span> Blake & Hartge (1986) Â· Klute (1986) Â· FAO 56 Â· NBSS&LUP Nagpur
            </div>
          </Card>
        </>
      )}

      {/* â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
          TAB: HEALTH LABEL
      â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â• */}
      {tab==="label" && (
        <Card title="Visual Health Label â†’ ml.plant_health_labels" accent={C.purple}>
          <div style={{color:C.text3,fontSize:10,fontFamily:C.mono,marginBottom:16}}>
            Ground truth for ML training. Requires tub + experiment to be selected.
          </div>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:16,marginBottom:16}}>
            <Fld label="Health Score (0.0â€“1.0)" hint="1.0 = perfect, 0.0 = dead">
              <input style={IS} type="number" min="0" max="1" step="0.01" value={lbl.health_score} onChange={e=>setLbl(p=>({...p,health_score:e.target.value}))} placeholder="e.g. 0.75" />
            </Fld>
            <Fld label="Category">
              <select style={SEL} value={lbl.health_category} onChange={e=>setLbl(p=>({...p,health_category:e.target.value}))}>
                {HEALTH_CATS.map(c=><option key={c}>{c}</option>)}
              </select>
            </Fld>
          </div>
          <div style={{display:"flex",gap:8,marginBottom:16,flexWrap:"wrap"}}>
            {[{s:0.95,c:"Excellent",col:C.green},{s:0.75,c:"Good",col:"#a3e635"},{s:0.55,c:"Fair",col:C.amber},{s:0.30,c:"Poor",col:"#f97316"},{s:0.10,c:"Critical",col:C.red}]
              .map(q=>(
                <button key={q.c} style={{...btn(q.col,true),fontSize:10}} onClick={()=>setLbl(p=>({...p,health_score:q.s,health_category:q.c}))}>
                  {q.c}
                </button>
              ))}
          </div>
          <Fld label="Visual Notes" hint="Leaf color, wilting, spots, pest signs...">
            <textarea style={{...IS,height:80,resize:"vertical"}} value={lbl.visual_notes} onChange={e=>setLbl(p=>({...p,visual_notes:e.target.value}))} placeholder="e.g. Mild yellowing on lower leaves, slight wilting at tips..." />
          </Fld>
          <button style={{...btn(C.purple),opacity:busy?0.6:1}} onClick={saveHealthLabel} disabled={busy}>
            {busy?"Saving...":"ðŸ’¾ Save Health Label â†’"}
          </button>
          <div style={{marginTop:12,color:C.text3,fontSize:9,fontFamily:C.mono}}>
            CPCRI Kasaragod Visual Diagnosis Guide Â· ICAR Plant Health Monitoring Manual
          </div>
        </Card>
      )}

      {/* â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
          TAB: PIPELINE
      â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â• */}
      {tab==="pipeline" && (
        <>
          <Card title="Run Pipeline" accent={C.teal}>
            <div style={{color:C.text3,fontSize:10,fontFamily:C.mono,marginBottom:16}}>
              POST {PIPELINE_URL}/manual/trigger/{"{tub_id}"} â†’ runs all formulas â†’ writes to ml.computed_scores + ml.processed_readings
            </div>
            <div style={{display:"flex",gap:10,flexWrap:"wrap"}}>
              <button style={{...btn(C.teal),opacity:busy?0.6:1}} onClick={()=>triggerPipeline()} disabled={busy}>
                {busy?"Running...":"â–¶ Run Pipeline Now"}
              </button>
              <div style={{display:"flex",alignItems:"center",gap:8}}>
                <select style={{...SEL,width:"auto"}} value={wxLoc} onChange={e=>setWxLoc(e.target.value)}>
                  {Object.keys(LOCATIONS).map(l=><option key={l} value={l}>{l.charAt(0).toUpperCase()+l.slice(1)}</option>)}
                </select>
                <button style={btn(C.blue,true)} onClick={fetchWeather}>Fetch Weather</button>
              </div>
            </div>
          </Card>

          {wxData && (
            <Card title={`Weather â€” ${wxLoc} @ ${wxData.at}`} accent={C.blue}>
              <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(90px,1fr))",gap:10}}>
                {[{l:"Temp",v:wxData.temp+"Â°C",c:C.amber},{l:"Humidity",v:wxData.hum+"%",c:C.blue},{l:"VPD",v:wxData.vpd+"kPa",c:C.red},{l:"Light",v:wxData.light+"W",c:C.amber},{l:"Rainfall",v:wxData.rain+"mm",c:C.blue},{l:"Wind",v:wxData.wind+"km/h",c:C.text2}]
                  .map(x=><StatChip key={x.l} label={x.l} value={x.v} color={x.c} />)}
              </div>
            </Card>
          )}

          {pipeRes && (
            <Card title="Latest Pipeline Output" accent={C.green}>
              <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(110px,1fr))",gap:8}}>
                {[
                  {k:"health_t",   l:"Health",   c:C.green},
                  {k:"stress_t",   l:"Stress",   c:C.amber},
                  {k:"risk_t",     l:"Risk",     c:C.red},
                  {k:"growth_t",   l:"Growth",   c:C.teal},
                  {k:"q_moisture", l:"Q Moist",  c:C.blue},
                  {k:"q_climate",  l:"Q Climate",c:C.blue},
                  {k:"q_nutrient", l:"Q Nutri",  c:C.purple},
                  {k:"vpd_stress", l:"VPD Str",  c:C.amber},
                ].map(m=>{
                  const v = pipeRes[m.k];
                  return v!=null ? <StatChip key={m.k} label={m.l} value={typeof v==="number"?v.toFixed(3):v} color={m.c} /> : null;
                })}
              </div>
              <details style={{marginTop:12}}>
                <summary style={{color:C.text3,fontSize:10,cursor:"pointer",fontFamily:C.mono}}>Full JSON</summary>
                <pre style={{color:C.text2,fontSize:9,background:C.bg,padding:12,borderRadius:6,overflow:"auto",marginTop:8}}>
                  {JSON.stringify(pipeRes,null,2)}
                </pre>
              </details>
            </Card>
          )}

          <Card title="Activity Log" accent={C.text3}>
            <div style={{fontFamily:C.mono,fontSize:10,height:200,overflowY:"auto"}}>
              {liveLog.map((l,i)=>(
                <div key={i} style={{padding:"3px 0",borderBottom:`1px solid ${C.bg3}`,color:l.type==="ok"?C.green:l.type==="err"?C.red:l.type==="warn"?C.amber:C.blue}}>
                  <span style={{color:C.text3,marginRight:8}}>[{l.t}]</span>{l.msg}
                </div>
              ))}
            </div>
          </Card>
        </>
      )}

      {/* â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
          TAB: ML RESULTS
      â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â• */}
      {tab==="ml" && (
        <>
          <Card title={`ml.computed_scores â€” Tub #${selTub||"(select tub above)"}`} accent={C.green}>
            <div style={{display:"flex",gap:10,marginBottom:16,alignItems:"center",flexWrap:"wrap"}}>
              <span style={{fontSize:10,fontFamily:C.mono,color:C.text3}}>Realtime stream active â€” new rows appear instantly</span>
              {selTub && (
                <button style={{...btn(C.green,true),fontSize:10,marginLeft:"auto"}} onClick={()=>loadMlScores(selTub)}>
                  Refresh
                </button>
              )}
            </div>

            {mlScores.length===0
              ? <div style={{color:C.text3,fontFamily:C.mono,fontSize:11,padding:20,textAlign:"center"}}>
                  {selTub ? "No scores yet. Trigger the pipeline first." : "Select a tub to see its ML results."}
                </div>
              : (
                <div style={{overflowX:"auto"}}>
                  <table style={{width:"100%",borderCollapse:"collapse",fontSize:11,fontFamily:C.mono}}>
                    <thead>
                      <tr>{["Time","health","stress","risk","growth","q_moist","q_clim","q_nutri","vpd_str"]
                        .map(h=>(
                          <th key={h} style={{padding:"6px 10px",borderBottom:`1px solid ${C.border}`,color:C.text3,textAlign:"left",fontSize:9,letterSpacing:1.5,whiteSpace:"nowrap"}}>
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {mlScores.map((s,i)=>{
                        const h = s.health_t;
                        const hcol = h>0.7?C.green:h>0.4?C.amber:C.red;
                        return (
                          <tr key={i} style={{borderBottom:`1px solid ${C.bg3}`}}>
                            <td style={{padding:"8px 10px",color:C.text3,whiteSpace:"nowrap"}}>
                              {s.created_at ? s.created_at.replace("T"," ").slice(0,16) : "â€”"}
                            </td>
                            <td style={{padding:"8px 10px",color:hcol,fontWeight:700}}>{fmt(s.health_t)}</td>
                            <td style={{padding:"8px 10px",color:C.amber}}>{fmt(s.stress_t)}</td>
                            <td style={{padding:"8px 10px",color:C.red}}>{fmt(s.risk_t)}</td>
                            <td style={{padding:"8px 10px",color:C.teal}}>{fmt(s.growth_t)}</td>
                            <td style={{padding:"8px 10px",color:C.blue}}>{fmt(s.q_moisture)}</td>
                            <td style={{padding:"8px 10px",color:C.blue}}>{fmt(s.q_climate)}</td>
                            <td style={{padding:"8px 10px",color:C.purple}}>{fmt(s.q_nutrient)}</td>
                            <td style={{padding:"8px 10px",color:C.amber}}>{fmt(s.vpd_stress)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )
            }
          </Card>

          {/* Live stream indicator */}
          <Card title="Realtime Stream â€” ml.computed_scores (all tubs)" accent={C.teal}>
            <div style={{fontFamily:C.mono,fontSize:10,height:200,overflowY:"auto"}}>
              {liveLog.filter(l=>l.msg.includes("ML score")).length===0
                ? <div style={{color:C.text3,padding:20,textAlign:"center"}}>Waiting for pipeline to write scores... (trigger a run above)</div>
                : liveLog.filter(l=>l.msg.includes("ML score")).map((l,i)=>(
                  <div key={i} style={{padding:"4px 0",borderBottom:`1px solid ${C.bg3}`,color:C.green}}>
                    <span style={{color:C.text3,marginRight:8}}>[{l.t}]</span>{l.msg}
                  </div>
                ))
              }
            </div>
          </Card>
        </>
      )}

      <Toast {...toast} />
    </div>
  );
}

