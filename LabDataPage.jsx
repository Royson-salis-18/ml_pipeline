/**
 * NutriTech — Lab Data Entry + Pipeline Dashboard
 * ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 * Merged: Lab entry + Pipeline monitor + Live ML results
 *
 * Tabs:
 *   Dashboard   — all tubs, latest health scores, quick trigger
 *   Tub Config  — formula params → writes to experiment.tub_config
 *   Soil        — BD, FC, WP physical calculators
 *   Health Label— visual scoring → writes to ml.plant_health_labels
 *   Pipeline    — manual trigger + live realtime ML output
 *   ML Results  — computed_scores history table + live stream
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

const sb = createClient(SUPABASE_URL, SUPABASE_KEY);

// ─────────────────────────────────────────────
// Crop profiles — Coastal Karnataka calibrated
// ─────────────────────────────────────────────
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

// ─────────────────────────────────────────────
// Design tokens
// ─────────────────────────────────────────────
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
const pct = v => v != null ? `${(v*100).toFixed(1)}%` : "—";
const fmt = v => v != null ? (typeof v==="number" ? v.toFixed(3) : v) : "—";
const ts  = () => new Date().toLocaleTimeString("en-IN",{hour:"2-digit",minute:"2-digit",second:"2-digit"});

// ─────────────────────────────────────────────
// Small components
// ─────────────────────────────────────────────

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
        {pct != null ? pct+"%" : "—"}
      </span>
    </div>
  );
}

// ─────────────────────────────────────────────
// Physical calculators
// ─────────────────────────────────────────────

function BDCalc({ onResult }) {
  const [dry, setDry] = useState(""); const [vol, setVol] = useState("");
  const bd = dry && vol ? r4(parseFloat(dry)/parseFloat(vol)) : null;
  return (
    <Card title="Bulk Density — Core Method" accent={C.amber}>
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}>
        <Fld label="Dry mass after 105°C oven-dry (g)" hint="24h oven drying"><input style={IS} type="number" step="0.01" value={dry} onChange={e=>setDry(e.target.value)} placeholder="e.g. 145.20" /></Fld>
        <Fld label="Initial core volume (cm³)" hint="Known-volume cylinder"><input style={IS} type="number" step="0.1" value={vol} onChange={e=>setVol(e.target.value)} placeholder="e.g. 100.0" /></Fld>
      </div>
      {bd !== null && (
        <div style={{background:C.bg3,border:`1px solid ${C.amber}44`,borderRadius:6,padding:12,marginTop:8}}>
          <div style={{color:C.amber,fontFamily:C.mono,fontSize:13}}>BD = {dry}g ÷ {vol}cm³ = <strong>{bd} g/cm³</strong></div>
          <div style={{color:C.text3,fontSize:11,marginTop:4}}>{bd<1.2?"Low — loose soil":bd<1.5?"Moderate — typical laterite":"High — compacted, restrict root growth"}</div>
          <button style={{...btn(C.amber),marginTop:10}} onClick={()=>onResult(bd)}>Use this value →</button>
        </div>
      )}
      <div style={{marginTop:10,color:C.text3,fontSize:9,fontFamily:C.mono}}>
        Blake & Hartge (1986) · Typical Mangalore laterite: 1.40–1.65 g/cm³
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
        FC: saturate → drain 48h → weigh wet → oven-dry → weigh dry → (wet−dry)/dry<br/>
        WP: pressure plate at 15 bar · OR estimate WP ≈ FC × 0.45 for laterite
      </div>
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:20}}>
        <div>
          <div style={{color:C.blue,fontSize:10,fontFamily:C.mono,marginBottom:8}}>FIELD CAPACITY</div>
          <Fld label="Wet weight after drainage (g)"><input style={IS} type="number" step="0.01" value={fcW} onChange={e=>setFcW(e.target.value)} placeholder="e.g. 182.5" /></Fld>
          <Fld label="Oven-dry weight (g)"><input style={IS} type="number" step="0.01" value={fcD} onChange={e=>setFcD(e.target.value)} placeholder="e.g. 145.2" /></Fld>
          {fc!==null&&<div style={{background:C.bg3,border:`1px solid ${C.blue}44`,borderRadius:6,padding:10}}><div style={{color:C.blue,fontFamily:C.mono}}>FC = {fc}</div><button style={{...btn(C.blue),marginTop:8,fontSize:10}} onClick={()=>onFC(fc)}>Use FC →</button></div>}
        </div>
        <div>
          <div style={{color:C.purple,fontSize:10,fontFamily:C.mono,marginBottom:8}}>WILTING POINT</div>
          <Fld label="Wet weight at WP (g)"><input style={IS} type="number" step="0.01" value={wpW} onChange={e=>setWpW(e.target.value)} placeholder="e.g. 166.8" /></Fld>
          <Fld label="Oven-dry weight (g)"><input style={IS} type="number" step="0.01" value={wpD} onChange={e=>setWpD(e.target.value)} placeholder="e.g. 145.2" /></Fld>
          {wp!==null&&<div style={{background:C.bg3,border:`1px solid ${C.purple}44`,borderRadius:6,padding:10}}><div style={{color:C.purple,fontFamily:C.mono}}>WP = {wp}</div><button style={{...btn(C.purple),marginTop:8,fontSize:10}} onClick={()=>onWP(wp)}>Use WP →</button></div>}
        </div>
      </div>
    </Card>
  );
}

// ─────────────────────────────────────────────
// Main component
// ─────────────────────────────────────────────

// ─────────────────────────────────────────────
// Field Measurement Instructions data
// ─────────────────────────────────────────────
const FIELD_INSTRUCTIONS = [
  {
    id: "fc", title: "Field Capacity (FC)", color: C.blue, unit: "cm³/cm³ · 0.30–0.52",
    steps: [
      "Collect a soil core (ring sampler) from 5–15 cm depth — avoid surface crust.",
      "Saturate the soil: pour water slowly until the soil surface glistens and no more is absorbed (≈ 30 min).",
      "Cover with plastic wrap and let drain for exactly 48 hours on a mesh stand.",
      "Immediately weigh the wet core (M_wet).",
      "Oven-dry at 105 °C for 24 hours, then weigh again (M_dry).",
      "FC = (M_wet − M_dry) / M_dry   ← enter this value in the Tub Config field.",
    ],
    refs: "Klute (1986) · FAO Paper 56 · USDA-NRCS Field Methods",
    typical: "Laterite: 0.32–0.42 · Loam: 0.30–0.45 · Clay: 0.40–0.52",
  },
  {
    id: "wp", title: "Wilting Point (WP)", color: C.purple, unit: "cm³/cm³ · 0.10–0.25",
    steps: [
      "Best method: pressure plate apparatus — saturate soil slurry → apply 1500 kPa (15 bar) pressure → equilibrate 5–7 days → weigh wet then oven-dry.",
      "WP = (M_wet_at_1500kPa − M_dry) / M_dry",
      "Field estimate (quick method): WP ≈ FC × 0.45 for laterite soils.",
      "Alternative estimate: WP ≈ FC × 0.50 for clay-loam soils.",
      "If you don't have pressure plate equipment, use the formula above as a starting point and refine from plant observation.",
    ],
    refs: "Richards & Weaver (1944) · Blake & Hartge (1986) · ICAR Soil Physics Manual",
    typical: "Laterite: 0.15–0.20 · Sandy loam: 0.10–0.15 · Clay loam: 0.18–0.25",
  },
  {
    id: "bd", title: "Bulk Density (BD)", color: C.amber, unit: "g/cm³ · 1.20–1.70",
    steps: [
      "Use a steel cylinder (core) of known volume (V, cm³) — e.g. 7.3 cm diameter × 7.5 cm long = ~315 cm³.",
      "Drive cylinder into moist soil using a hammer block — cut flush at both ends.",
      "Oven-dry at 105 °C for 24 hours.",
      "Weigh the dry soil inside (M_dry, grams).",
      "BD = M_dry / V (g/cm³)",
      "Use the Soil Calc tab above to compute this automatically.",
    ],
    refs: "Blake & Hartge (1986) · USDA-NRCS Bulk Density Core Method",
    typical: "Loose topsoil: 1.1–1.3 · Laterite: 1.40–1.65 · Compacted/hardpan: >1.65",
  },
  {
    id: "t_opt", title: "Optimal Temperature T_opt (°C)", color: C.amber, unit: "°C · 22–32",
    steps: [
      "This is the temperature at which the specific plant species grows best — look it up from ICAR / UAS Dharwad crop guides.",
      "Examples: Areca nut = 28 °C · Coconut = 27 °C · Rice = 30 °C · Tomato = 24 °C · Coffee = 24 °C · Banana = 27 °C.",
      "If unsure, use 28 °C as the default for coastal Karnataka tropical crops.",
      "Measure from local weather station or the sensor's air_temp column.",
    ],
    refs: "ICAR Crop Production Guide · CPCRI Kasaragod (Coconut) · UAS Dharwad (Areca)",
    typical: "Tropical crops: 24–30 °C. Use weather station or Open-Meteo API data.",
  },
  {
    id: "theta_opt", title: "Optimal Water Content θ_opt", color: C.teal, unit: "0–1 (relative) · 0.60–0.85",
    steps: [
      "θ_opt is the relative available water level at which the crop grows best. It is expressed as a fraction from 0 (bone dry) to 1 (field capacity).",
      "For most crops: θ_opt = 0.70–0.80 (i.e. 70–80% of available water should be present).",
      "Rice (paddy): θ_opt ≈ 0.90 (near-saturation).",
      "Calculate: θ_opt = (M_opt − WP) / (FC − WP) where M_opt is the measured moisture at optimal yield.",
      "If you don't have this, use crop-profile quick-fill buttons above — values are ICAR-calibrated.",
    ],
    refs: "FAO Irrigation and Drainage Paper 56 · ICAR Crop Water Requirements",
    typical: "Paddy: 0.90 · Banana/Areca: 0.70–0.75 · Tomato/Pepper: 0.75–0.80",
  },
  {
    id: "npk", title: "NPK Ratios (N : P : K)", color: C.green, unit: "Relative ratios",
    steps: [
      "These represent the ideal fertiliser ratio for the crop — usually given as 100:X:Y in agronomist guides.",
      "Example Areca nut: ICAR recommends 100g N : 40g P₂O₅ : 140g K₂O per plant per year → ratio 1.0 : 0.4 : 1.4",
      "Enter each as a relative number. The system computes R_opt = N / (P + K) internally.",
      "Source: Check the 'Crop Quick-Fill' buttons — they auto-fill ICAR-calibrated NPK ratios.",
      "Or look up the crop's recommended fertilisation schedule from state agriculture dept. guides.",
    ],
    refs: "ICAR Package of Practices · KAU Crop Production Guide · UAS Dharwad Areca Nutrition Manual",
    typical: "Areca: 1:0.4:1.4 · Rice: 1:0.5:0.5 · Banana: 1:0.15:1.5 · Tomato: 1:0.5:0.5",
  },
  {
    id: "vpd", title: "VPD Max (kPa)", color: C.red, unit: "kPa · 1.5–2.5",
    steps: [
      "VPD (Vapour Pressure Deficit) is the difference between the moisture in the air and how much moisture the air can hold.",
      "This value is the stress threshold above which the crop starts suffering.",
      "Use Open-Meteo API (Fetch Weather button) to get live VPD for your location.",
      "Coastal Karnataka average: 0.5–1.5 kPa (low due to high humidity).",
      "Set VPD Max to 2.0 kPa for coastal crops — anything above this value is flagged as high stress.",
    ],
    refs: "Allen et al. FAO 56 · Open-Meteo API docs · CPCRI Coconut Physiology Guide",
    typical: "Coastal (Mangalore/Udupi): 0.5–2.0 kPa · Inland (Chikmagalur): 0.5–2.5 kPa",
  },
];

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
  const [allHealth,setAllHealth]= useState({});  // tub_id → latest health_t
  const [wxData,   setWxData]   = useState(null);
  const [wxLoc,    setWxLoc]    = useState("moodbidri");
  const [svrOk,    setSvrOk]    = useState(null);
  const logRef = useRef(null);

  // ── ML Model state ──
  const [mlStatus,     setMlStatus]     = useState(null);  // model metadata
  const [mlTrainBusy,  setMlTrainBusy]  = useState(false);
  const [mlPredBusy,   setMlPredBusy]   = useState(false);
  const [mlPredResult, setMlPredResult] = useState(null);
  const [mlExpandedInstr, setMlExpandedInstr] = useState(null); // open instruction accordion id
  const [mlHyper, setMlHyper] = useState({
    since_hours:       720,
    blend_visual:      true,
    n_estimators:      300,
    max_depth:         5,
    learning_rate:     0.05,
    subsample:         0.8,
    colsample_bytree:  0.8,
    min_child_weight:  3,
    gamma:             0.10,
    reg_alpha:         0.05,
    reg_lambda:        1.0,
  });
  const [instrExpanded, setInstrExpanded] = useState(null); // config tab instructions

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

  // ── Boot ──
  useEffect(() => {
    sb.schema("experiment").table("tubs").select("id,label,plant_name,experiment_id,soil_type")
      .then(r => setTubs(r.data || []));
    sb.schema("experiment").table("experiments").select("id,title,status")
      .then(r => setExps(r.data || []));
    checkServer();
    loadAllLatestHealth();
  }, []);

  // ── Load tub_config when tub changes ──
  useEffect(() => {
    if (!selTub) return;
    sb.schema("experiment").table("tub_config")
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
          addLog(`No config yet for tub #${selTub} — using defaults`, "warn");
        }
      });
    // Load recent ml scores for this tub
    loadMlScores(selTub);
  }, [selTub]);

  // ── Supabase Realtime: subscribe to ml.computed_scores ──
  useEffect(() => {
    const channel = sb
      .channel("ml-scores-live")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "ml", table: "computed_scores" },
        payload => {
          const row = payload.new;
          addLog(`New ML score → tub #${row.tub_id} health=${fmt(row.health_t)} stress=${fmt(row.stress_t)} risk=${fmt(row.risk_t)}`, "ok");
          setMlScores(prev => [row, ...prev.slice(0, 99)]);
          setAllHealth(prev => ({ ...prev, [row.tub_id]: row.health_t }));
          // If this matches selected tub, update pipeline result display
          if (String(row.tub_id) === String(selTub)) {
            setPipeRes(row);
          }
        }
      )
      .subscribe(status => {
        if (status === "SUBSCRIBED") addLog("Realtime connected — watching ml.computed_scores", "ok");
        if (status === "CLOSED")     addLog("Realtime disconnected", "warn");
        if (status === "CHANNEL_ERROR") addLog("Realtime error — check Supabase RLS policies", "err");
      });

    return () => sb.removeChannel(channel);
  }, [selTub]);

  // ── Helpers ──
  async function checkServer() {
    try {
      const r = await fetch(`${PIPELINE_URL}/health`);
      const d = await r.json();
      setSvrOk(d.status === "ok");
      addLog(`Pipeline server OK — ${PIPELINE_URL}`, "ok");
    } catch {
      setSvrOk(false);
      addLog(`Pipeline offline — ${PIPELINE_URL}`, "err");
    }
  }

  async function loadAllLatestHealth() {
    // Get latest health_t per tub from ml.computed_scores
    const r = await sb.schema("ml").table("computed_scores")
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
    const r = await sb.schema("ml").table("computed_scores")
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
      const existing = await sb.schema("experiment").table("tub_config")
        .select("id").eq("tub_id", parseInt(selTub)).limit(1);
      if (existing.data?.[0]) {
        await sb.schema("experiment").table("tub_config").update(row).eq("tub_id", parseInt(selTub));
        addLog(`Updated experiment.tub_config for tub #${selTub}`, "ok");
      } else {
        await sb.schema("experiment").table("tub_config").insert(row);
        addLog(`Inserted experiment.tub_config for tub #${selTub}`, "ok");
      }
      notify("Tub config saved to experiment.tub_config ✓", "success");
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
      await sb.schema("ml").table("plant_health_labels").insert({
        tub_id:          parseInt(selTub),
        experiment_id:   parseInt(selExp),
        labeled_at:      new Date().toISOString(),
        health_score:    parseFloat(lbl.health_score),
        health_category: lbl.health_category,
        visual_notes:    lbl.visual_notes,
      });
      addLog(`Health label saved → ml.plant_health_labels tub #${selTub}`, "ok");
      notify("Health label saved to ml.plant_health_labels ✓", "success");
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
        addLog(`Pipeline OK → health=${fmt(d.health_t||d.health)} stress=${fmt(d.stress_t||d.stress)} risk=${fmt(d.risk_t||d.risk)}`, "ok");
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
      addLog(`Weather OK: ${wxLoc} T=${wx.temp}°C VPD=${wx.vpd}kPa light=${wx.light}W/m²`, "ok");
    } catch(e) {
      addLog(`Weather error: ${e.message}`, "err");
    }
  }

  // ─────────────────────────────────────────────
  // Tab definitions
  // ─────────────────────────────────────────────
  // ── ML API helpers ──
  async function mlFetchStatus() {
    try {
      const r = await fetch(`${PIPELINE_URL}/ml/status`);
      const d = await r.json();
      setMlStatus(d);
      addLog(`ML status: model_exists=${d.model_exists} R²=${d.metrics?.r2?.toFixed(3)||"—"}`, d.model_exists ? "ok" : "warn");
    } catch(e) {
      addLog(`ML status error: ${e.message}`, "err");
    }
  }

  async function mlTrain() {
    setMlTrainBusy(true);
    addLog(`Starting XGBoost training — window=${mlHyper.since_hours}h n_est=${mlHyper.n_estimators} depth=${mlHyper.max_depth} lr=${mlHyper.learning_rate}...`, "info");
    try {
      const body = {
        tub_ids:          selTub ? [parseInt(selTub)] : null,
        since_hours:      mlHyper.since_hours,
        blend_visual:     mlHyper.blend_visual,
        n_estimators:     mlHyper.n_estimators,
        max_depth:        mlHyper.max_depth,
        learning_rate:    mlHyper.learning_rate,
        subsample:        mlHyper.subsample,
        colsample_bytree: mlHyper.colsample_bytree,
        min_child_weight: mlHyper.min_child_weight,
        gamma:            mlHyper.gamma,
        reg_alpha:        mlHyper.reg_alpha,
        reg_lambda:       mlHyper.reg_lambda,
      };
      const r = await fetch(`${PIPELINE_URL}/ml/train`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const d = await r.json();
      if (d.error || d.detail) throw new Error(d.error || d.detail);
      setMlStatus({ model_exists: true, ...d });
      addLog(`Training complete! R²=${d.metrics?.r2?.toFixed(3)} RMSE=${d.metrics?.rmse?.toFixed(4)} n=${d.n_samples}`, "ok");
      notify(`Model trained! R²=${d.metrics?.r2?.toFixed(3)} on ${d.n_samples} samples`, "success");
    } catch(e) {
      addLog(`Training failed: ${e.message}`, "err");
      notify(`Training failed: ${e.message}`, "error");
    }
    setMlTrainBusy(false);
  }

  async function mlPredict(tubId) {
    const id = tubId || selTub;
    if (!id) return notify("Select a tub first", "error");
    setMlPredBusy(true);
    addLog(`ML predict → tub #${id}...`, "info");
    try {
      const r = await fetch(`${PIPELINE_URL}/ml/predict/${id}`, { method: "POST" });
      const d = await r.json();
      if (d.error || d.detail) throw new Error(d.error || d.detail);
      setMlPredResult(d);
      addLog(`ML prediction → tub #${id} health=${d.predicted_health} (${d.health_category})`, "ok");
      notify(`Predicted health: ${(d.predicted_health*100).toFixed(1)}% — ${d.health_category}`, "success");
    } catch(e) {
      addLog(`ML predict error: ${e.message}`, "err");
      notify(`Prediction failed: ${e.message}`, "error");
    }
    setMlPredBusy(false);
  }

  async function mlPredictBatch() {
    setMlPredBusy(true);
    addLog(`ML batch predict → all tubs (last 24h)...`, "info");
    try {
      const r = await fetch(`${PIPELINE_URL}/ml/predict-batch`, { method: "POST" });
      const d = await r.json();
      if (d.detail) throw new Error(d.detail);
      const preds = d.predictions || [];
      addLog(`Batch predict done: ${preds.length} predictions`, "ok");
      notify(`${preds.length} ML predictions written`, "success");
    } catch(e) {
      addLog(`Batch predict error: ${e.message}`, "err");
      notify(`Batch predict failed: ${e.message}`, "error");
    }
    setMlPredBusy(false);
  }

  const TABS = [
    { id:"dashboard", label:"Dashboard",    col:C.green  },
    { id:"config",    label:"Tub Config",   col:C.blue   },
    { id:"soil",      label:"Soil Calc",    col:C.amber  },
    { id:"label",     label:"Health Label", col:C.purple },
    { id:"pipeline",  label:"Pipeline",     col:C.teal   },
    { id:"ml",        label:"ML Results",   col:C.green  },
    { id:"mlmodel",   label:"🤖 ML Model",  col:C.purple },
  ];

  // ─────────────────────────────────────────────
  // Render
  // ─────────────────────────────────────────────
  return (
    <div style={{ minHeight:"100vh", background:C.bg, color:C.text, fontFamily:C.sans, padding:24 }}>

      {/* ── Header ── */}
      <div style={{ display:"flex", alignItems:"center", gap:16, marginBottom:24, flexWrap:"wrap" }}>
        <div style={{ display:"flex", alignItems:"center", gap:8 }}>
          <div style={{ width:8, height:8, borderRadius:"50%", background: svrOk===true?C.green:svrOk===false?C.red:C.text3, boxShadow: svrOk===true?`0 0 8px ${C.green}`:undefined }} />
          <span style={{ color:C.green, fontFamily:C.mono, fontSize:10, letterSpacing:3 }}>NUTRITECH</span>
          <span style={{ color:C.text3, fontFamily:C.mono, fontSize:10 }}>/ Lab + Pipeline</span>
        </div>
        <span style={{ color:C.text3, fontFamily:C.mono, fontSize:9, marginLeft:"auto" }}>
          {PIPELINE_URL} · {SUPABASE_URL.split("//")[1]?.split(".")[0]}
        </span>
        <button style={btn(C.text3, true)} onClick={checkServer}>ping</button>
      </div>

      {/* ── Context selector ── */}
      <Card title="Context" accent={C.green} style={{marginBottom:16}}>
        <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:12 }}>
          <Fld label="Tub">
            <select style={SEL} value={selTub} onChange={e=>setSelTub(e.target.value)}>
              <option value="">— select tub —</option>
              {tubs.map(t=>(
                <option key={t.id} value={t.id}>
                  #{t.id} {t.label||""} {t.plant_name?`(${t.plant_name})`:""}
                </option>
              ))}
            </select>
          </Fld>
          <Fld label="Experiment">
            <select style={SEL} value={selExp} onChange={e=>setSelExp(e.target.value)}>
              <option value="">— select experiment —</option>
              {exps.map(e=>(
                <option key={e.id} value={e.id}>#{e.id} {e.title} [{e.status}]</option>
              ))}
            </select>
          </Fld>
        </div>
      </Card>

      {/* ── Tabs ── */}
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

      {/* ══════════════════════════════════
          TAB: DASHBOARD
      ══════════════════════════════════ */}
      {tab==="dashboard" && (
        <>
          {/* Stat row */}
          <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit,minmax(120px,1fr))", gap:10, marginBottom:16 }}>
            <StatChip label="Tubs" value={tubs.length} color={C.green} />
            <StatChip label="Experiments" value={exps.length} color={C.blue} />
            <StatChip label="Pipeline" value={svrOk===true?"Online":svrOk===false?"Offline":"—"} color={svrOk===true?C.green:svrOk===false?C.red:C.text3} />
            <StatChip label="Live updates" value="Active" color={C.teal} />
          </div>

          {/* Tub health overview */}
          <Card title="All Tubs — Latest Health" accent={C.green}>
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
                    <div style={{fontSize:10,fontFamily:C.mono,color:C.text3,marginTop:2}}>{t.soil_type||""}{t.experiment_id?` · exp #${t.experiment_id}`:""}</div>
                  </div>
                  <div style={{width:120}}>
                    <HealthBar value={allHealth[t.id]} />
                  </div>
                  <button style={{...btn(C.green),fontSize:10}} onClick={()=>triggerPipeline(t.id)} disabled={busy}>▶</button>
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

      {/* ══════════════════════════════════
          TAB: TUB CONFIG
      ══════════════════════════════════ */}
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
              Source: ICAR / UAS Dharwad / CPCRI Kasaragod · Calibrated for Coastal Karnataka
            </div>
          </Card>

          <Card title="Soil Water Parameters" accent={C.blue}>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:12}}>
              <Fld label="Field Capacity (FC)" hint="cm³/cm³ · Laterite: 0.32–0.42">
                <input style={IS} type="number" step="0.001" value={cfg.field_capacity} onChange={e=>setCfg(p=>({...p,field_capacity:e.target.value}))} />
              </Fld>
              <Fld label="Wilting Point (WP)" hint="cm³/cm³ · Laterite: 0.15–0.20">
                <input style={IS} type="number" step="0.001" value={cfg.wilting_point} onChange={e=>setCfg(p=>({...p,wilting_point:e.target.value}))} />
              </Fld>
              <Fld label="Bulk Density (g/cm³)" hint="Laterite: 1.40–1.65">
                <input style={IS} type="number" step="0.001" value={cfg.bulk_density_gcm3} onChange={e=>setCfg(p=>({...p,bulk_density_gcm3:e.target.value}))} />
              </Fld>
            </div>
          </Card>

          <Card title="Climate Parameters" accent={C.amber}>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:12}}>
              <Fld label="Optimal Temp T_opt (°C)" hint="Tropical: 24–30°C">
                <input style={IS} type="number" step="0.5" value={cfg.t_opt} onChange={e=>setCfg(p=>({...p,t_opt:e.target.value}))} />
              </Fld>
              <Fld label="Optimal θ (theta_opt)" hint="Relative soil water 0–1">
                <input style={IS} type="number" step="0.01" value={cfg.theta_opt} onChange={e=>setCfg(p=>({...p,theta_opt:e.target.value}))} />
              </Fld>
              <Fld label="VPD Max (kPa)" hint="Stress threshold. Coastal: 2.0">
                <input style={IS} type="number" step="0.1" value={cfg.vpd_max_kpa} onChange={e=>setCfg(p=>({...p,vpd_max_kpa:e.target.value}))} />
              </Fld>
            </div>
          </Card>

          <Card title="NPK Ratios" accent={C.purple}>
            <div style={{color:C.text3,fontSize:9,fontFamily:C.mono,marginBottom:12}}>
              ICAR: Areca N:P:K = 100:40:140 · Rice = 100:50:50 · Banana = 200:30:300
            </div>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr 1fr",gap:12}}>
              <Fld label="N ratio"><input style={IS} type="number" step="0.1" value={cfg.npk_n_ratio} onChange={e=>setCfg(p=>({...p,npk_n_ratio:e.target.value}))} /></Fld>
              <Fld label="P ratio"><input style={IS} type="number" step="0.1" value={cfg.npk_p_ratio} onChange={e=>setCfg(p=>({...p,npk_p_ratio:e.target.value}))} /></Fld>
              <Fld label="K ratio"><input style={IS} type="number" step="0.1" value={cfg.npk_k_ratio} onChange={e=>setCfg(p=>({...p,npk_k_ratio:e.target.value}))} /></Fld>
              <Fld label="R_opt = N/(P+K)">
                <div style={{...IS,paddingTop:10,color:C.purple,display:"block"}}>
                  {(parseFloat(cfg.npk_p_ratio)||0)+(parseFloat(cfg.npk_k_ratio)||0)>0
                    ? r4((parseFloat(cfg.npk_n_ratio)||0)/((parseFloat(cfg.npk_p_ratio)||0)+(parseFloat(cfg.npk_k_ratio)||0)))
                    : "—"}
                </div>
              </Fld>
            </div>
          </Card>

          <Card title="Physical Dimensions" accent={C.amber}>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}>
              <Fld label="Volume (liters)"><input style={IS} type="number" step="0.1" value={cfg.volume_liters} onChange={e=>setCfg(p=>({...p,volume_liters:e.target.value}))} placeholder="e.g. 50" /></Fld>
              <Fld label="Surface area (m²)"><input style={IS} type="number" step="0.01" value={cfg.surface_area_m2} onChange={e=>setCfg(p=>({...p,surface_area_m2:e.target.value}))} placeholder="e.g. 0.25" /></Fld>
            </div>
          </Card>

          <div style={{display:"flex",gap:10,alignItems:"center"}}>
            <button style={{...btn(C.green),opacity:busy?0.6:1}} onClick={saveTubConfig} disabled={busy}>
              {busy?"Saving...":"💾 Save to experiment.tub_config →"}
            </button>
            {selTub && <span style={{fontSize:10,fontFamily:C.mono,color:C.text3}}>tub_id = {selTub}</span>}
          </div>

          {/* ── Field Measurement Instructions accordion ── */}
          <Card title="📐 How to Measure These Values" accent={C.teal} style={{marginTop:8}}>
            <div style={{color:C.text3,fontSize:10,fontFamily:C.mono,marginBottom:12,lineHeight:1.6}}>
              Expand each parameter to see the exact physical measurement procedure for your lab / field conditions.
            </div>
            {FIELD_INSTRUCTIONS.map(fi => {
              const open = instrExpanded === fi.id;
              return (
                <div key={fi.id} style={{marginBottom:6,borderRadius:6,border:`1px solid ${open ? fi.color+"66" : C.border}`,overflow:"hidden",transition:"border-color 0.2s"}}>
                  <button
                    onClick={() => setInstrExpanded(open ? null : fi.id)}
                    style={{
                      width:"100%",display:"flex",alignItems:"center",gap:12,
                      background: open ? fi.color+"18" : C.bg3,
                      border:"none",cursor:"pointer",padding:"10px 14px",
                      transition:"background 0.2s",
                    }}
                  >
                    <span style={{fontFamily:C.mono,fontSize:11,fontWeight:700,color:fi.color,minWidth:200,textAlign:"left"}}>{fi.title}</span>
                    <span style={{fontFamily:C.mono,fontSize:9,color:C.text3,flex:1,textAlign:"left"}}>{fi.unit}</span>
                    <span style={{color:fi.color,fontSize:14,transition:"transform 0.2s",transform:open?"rotate(90deg)":"rotate(0deg)"}}>{"›"}</span>
                  </button>
                  {open && (
                    <div style={{padding:"14px 16px",background:C.bg2,borderTop:`1px solid ${fi.color}33`}}>
                      <ol style={{margin:0,paddingLeft:20,color:C.text2,fontSize:11,fontFamily:C.mono,lineHeight:2}}>
                        {fi.steps.map((s,i) => <li key={i} style={{marginBottom:4}}>{s}</li>)}
                      </ol>
                      <div style={{marginTop:12,display:"flex",gap:16,flexWrap:"wrap"}}>
                        <div style={{flex:1,minWidth:200}}>
                          <div style={{fontSize:9,color:C.text3,letterSpacing:1.5,fontFamily:C.mono,marginBottom:4}}>TYPICAL VALUES</div>
                          <div style={{fontSize:10,color:fi.color,fontFamily:C.mono}}>{fi.typical}</div>
                        </div>
                        <div style={{flex:1,minWidth:200}}>
                          <div style={{fontSize:9,color:C.text3,letterSpacing:1.5,fontFamily:C.mono,marginBottom:4}}>REFERENCES</div>
                          <div style={{fontSize:10,color:C.text3,fontFamily:C.mono}}>{fi.refs}</div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </Card>
        </>
      )}

      {/* ══════════════════════════════════
          TAB: SOIL CALC
      ══════════════════════════════════ */}
      {tab==="soil" && (
        <>
          <BDCalc onResult={bd=>{setCfg(p=>({...p,bulk_density_gcm3:bd}));notify(`BD = ${bd} g/cm³ applied to config`,"success");setTab("config");}} />
          <FCWPCalc
            onFC={fc=>{setCfg(p=>({...p,field_capacity:fc}));notify(`FC = ${fc} applied`,"success");}}
            onWP={wp=>{setCfg(p=>({...p,wilting_point:wp}));notify(`WP = ${wp} applied`,"success");}}
          />
          <Card title="Method Reference" accent={C.teal}>
            <div style={{color:C.text3,fontSize:10,fontFamily:C.mono,lineHeight:2}}>
              <span style={{color:C.amber}}>Bulk Density (Core):</span> push cylinder into soil → trim → oven 105°C 24h → BD = dry_mass/volume<br/>
              <span style={{color:C.blue}}>Field Capacity:</span> saturate → drain 48h → weigh → oven-dry → FC = (wet−dry)/dry<br/>
              <span style={{color:C.purple}}>Wilting Point:</span> pressure plate at 15 bar (1500 kPa) · OR WP ≈ FC × 0.45 for laterite<br/>
              <span style={{color:C.text3}}>Refs:</span> Blake & Hartge (1986) · Klute (1986) · FAO 56 · NBSS&LUP Nagpur
            </div>
          </Card>
        </>
      )}

      {/* ══════════════════════════════════
          TAB: HEALTH LABEL
      ══════════════════════════════════ */}
      {tab==="label" && (
        <Card title="Visual Health Label → ml.plant_health_labels" accent={C.purple}>
          <div style={{color:C.text3,fontSize:10,fontFamily:C.mono,marginBottom:16}}>
            Ground truth for ML training. Requires tub + experiment to be selected.
          </div>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:16,marginBottom:16}}>
            <Fld label="Health Score (0.0–1.0)" hint="1.0 = perfect, 0.0 = dead">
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
            {busy?"Saving...":"💾 Save Health Label →"}
          </button>
          <div style={{marginTop:12,color:C.text3,fontSize:9,fontFamily:C.mono}}>
            CPCRI Kasaragod Visual Diagnosis Guide · ICAR Plant Health Monitoring Manual
          </div>
        </Card>
      )}

      {/* ══════════════════════════════════
          TAB: PIPELINE
      ══════════════════════════════════ */}
      {tab==="pipeline" && (
        <>
          <Card title="Run Pipeline" accent={C.teal}>
            <div style={{color:C.text3,fontSize:10,fontFamily:C.mono,marginBottom:16}}>
              POST {PIPELINE_URL}/manual/trigger/{"{tub_id}"} → runs all formulas → writes to ml.computed_scores + ml.processed_readings
            </div>
            <div style={{display:"flex",gap:10,flexWrap:"wrap"}}>
              <button style={{...btn(C.teal),opacity:busy?0.6:1}} onClick={()=>triggerPipeline()} disabled={busy}>
                {busy?"Running...":"▶ Run Pipeline Now"}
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
            <Card title={`Weather — ${wxLoc} @ ${wxData.at}`} accent={C.blue}>
              <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(90px,1fr))",gap:10}}>
                {[{l:"Temp",v:wxData.temp+"°C",c:C.amber},{l:"Humidity",v:wxData.hum+"%",c:C.blue},{l:"VPD",v:wxData.vpd+"kPa",c:C.red},{l:"Light",v:wxData.light+"W",c:C.amber},{l:"Rainfall",v:wxData.rain+"mm",c:C.blue},{l:"Wind",v:wxData.wind+"km/h",c:C.text2}]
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

      {/* ══════════════════════════════════
          TAB: ML RESULTS (formula scores)
      ══════════════════════════════════ */}
      {tab==="ml" && (
        <>
          <Card title={`ml.computed_scores — Tub #${selTub||"(select tub above)"}`} accent={C.green}>
            <div style={{display:"flex",gap:10,marginBottom:16,alignItems:"center",flexWrap:"wrap"}}>
              <span style={{fontSize:10,fontFamily:C.mono,color:C.text3}}>Realtime stream active — new rows appear instantly</span>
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
                              {s.created_at ? s.created_at.replace("T"," ").slice(0,16) : "—"}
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
          <Card title="Realtime Stream — ml.computed_scores (all tubs)" accent={C.teal}>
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

      {/* ══════════════════════════════════
          TAB: ML MODEL (XGBoost)
      ══════════════════════════════════ */}
      {tab==="mlmodel" && (
        <>
          {/* ── Model Status Banner ── */}
          <Card title="XGBoost Model Status" accent={C.purple}>
            <div style={{display:"flex",gap:10,alignItems:"center",flexWrap:"wrap",marginBottom:14}}>
              <div style={{
                padding:"6px 14px", borderRadius:20, fontSize:11, fontFamily:C.mono, fontWeight:700,
                background: mlStatus?.model_exists ? C.green+"22" : C.red+"22",
                color:      mlStatus?.model_exists ? C.green      : C.red,
                border:`1px solid ${mlStatus?.model_exists ? C.green+"44" : C.red+"44"}`,
              }}>
                {mlStatus === null ? "⚡ Not checked" : mlStatus.model_exists ? "✓ Model Ready" : "✗ Not Trained Yet"}
              </div>
              <button style={{...btn(C.purple,true),fontSize:10}} onClick={mlFetchStatus}>Check Status</button>
            </div>

            {mlStatus?.model_exists && mlStatus.metrics && (
              <>
                <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(110px,1fr))",gap:8,marginBottom:14}}>
                  {[
                    {l:"R²",    v: mlStatus.metrics.r2?.toFixed(4),    c:C.green},
                    {l:"CV R²", v: mlStatus.metrics.cv_r2?.toFixed(4), c:C.teal},
                    {l:"RMSE",  v: mlStatus.metrics.rmse?.toFixed(5),  c:C.amber},
                    {l:"MAE",   v: mlStatus.metrics.mae?.toFixed(5),   c:C.blue},
                    {l:"Samples",v: mlStatus.n_samples,                c:C.purple},
                    {l:"Train", v: mlStatus.n_train,                   c:C.text2},
                    {l:"Test",  v: mlStatus.n_test,                    c:C.text2},
                    {l:"Window",v: mlStatus.since_hours ? mlStatus.since_hours+"h" : "—", c:C.text3},
                  ].map(m => <StatChip key={m.l} label={m.l} value={m.v ?? "—"} color={m.c} />)}
                </div>

                {/* Feature importance bar chart */}
                {mlStatus.feature_importance && (
                  <div>
                    <div style={{fontFamily:C.mono,fontSize:9,color:C.text3,letterSpacing:1.5,marginBottom:8}}>FEATURE IMPORTANCE (TOP 8)</div>
                    {Object.entries(mlStatus.feature_importance)
                      .sort((a,b) => b[1]-a[1])
                      .slice(0,8)
                      .map(([feat, imp]) => {
                        const pctW = `${(imp*100).toFixed(1)}%`;
                        const col = imp > 0.15 ? C.green : imp > 0.08 ? C.teal : C.text3;
                        return (
                          <div key={feat} style={{display:"flex",alignItems:"center",gap:8,marginBottom:5}}>
                            <div style={{fontFamily:C.mono,fontSize:10,color:C.text2,minWidth:140,flexShrink:0}}>{feat}</div>
                            <div style={{flex:1,height:6,background:C.bg4,borderRadius:3,overflow:"hidden"}}>
                              <div style={{width:pctW,height:"100%",background:col,borderRadius:3,transition:"width 0.6s"}} />
                            </div>
                            <div style={{fontFamily:C.mono,fontSize:10,color:col,minWidth:36,textAlign:"right"}}>{pctW}</div>
                          </div>
                        );
                      })
                    }
                  </div>
                )}

                <div style={{marginTop:12,fontSize:9,fontFamily:C.mono,color:C.text3}}>
                  Trained: {mlStatus.trained_at ? new Date(mlStatus.trained_at).toLocaleString("en-IN") : "—"}
                  {mlStatus.xgb_params && ` · n_est=${mlStatus.xgb_params.n_estimators} depth=${mlStatus.xgb_params.max_depth} lr=${mlStatus.xgb_params.learning_rate}`}
                </div>
              </>
            )}

            {!mlStatus?.model_exists && (
              <div style={{color:C.amber,fontFamily:C.mono,fontSize:11,padding:"12px 0"}}>
                ⚠ No model file found. Configure hyperparameters below and click Train.
              </div>
            )}
          </Card>

          {/* ── Training Configuration ── */}
          <Card title="Training Configuration" accent={C.blue}>
            <div style={{color:C.text3,fontSize:10,fontFamily:C.mono,marginBottom:14,lineHeight:1.7}}>
              Inputs: <span style={{color:C.blue}}>sensor_data</span> (soil_ph, nitrogen, phosphorus, potassium, soil_moisture, soil_ec, air_temp, humidity, co2, light_intensity)
              &nbsp;→&nbsp; Target: <span style={{color:C.green}}>health</span> (formula-calculated, written by pipeline)
              <br/>
              Only rows where <code style={{color:C.teal}}>sensor_data.health IS NOT NULL</code> are used. Run the formula pipeline first to populate health.
            </div>

            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12,marginBottom:16}}>
              <Fld label="Training window (hours lookback)" hint="720h = 30 days · 2160h = 90 days">
                <input style={IS} type="number" min="24" max="8760" step="24"
                  value={mlHyper.since_hours}
                  onChange={e=>setMlHyper(p=>({...p,since_hours:parseInt(e.target.value)||720}))}
                />
              </Fld>
              <Fld label="Training tub scope">
                <div style={{fontSize:11,fontFamily:C.mono,color:C.text2,padding:"8px 0"}}>
                  {selTub ? `Tub #${selTub} only (change Context above)` : "All tubs (no tub selected)"}
                </div>
              </Fld>
            </div>

            <div style={{display:"flex",gap:10,alignItems:"center",marginBottom:16}}>
              <label style={{display:"flex",alignItems:"center",gap:8,cursor:"pointer",fontFamily:C.mono,fontSize:11,color:C.text2}}>
                <input type="checkbox" checked={mlHyper.blend_visual}
                  onChange={e=>setMlHyper(p=>({...p,blend_visual:e.target.checked}))}
                  style={{accentColor:C.purple}}
                />
                Blend visual health labels (15% visual + 85% calculated)
              </label>
            </div>

            <div style={{fontFamily:C.mono,fontSize:10,color:C.text3,letterSpacing:1.5,marginBottom:10,marginTop:4}}>XGBOOST HYPERPARAMETERS</div>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:12}}>
              <Fld label="n_estimators (trees)" hint="More trees = better but slower · 100–1000">
                <input style={IS} type="number" min="50" max="2000" step="50"
                  value={mlHyper.n_estimators}
                  onChange={e=>setMlHyper(p=>({...p,n_estimators:parseInt(e.target.value)||300}))}
                />
              </Fld>
              <Fld label="max_depth" hint="Depth of each tree · 3–8 · deeper = overfit risk">
                <input style={IS} type="number" min="2" max="12" step="1"
                  value={mlHyper.max_depth}
                  onChange={e=>setMlHyper(p=>({...p,max_depth:parseInt(e.target.value)||5}))}
                />
              </Fld>
              <Fld label="learning_rate (eta)" hint="Step size · 0.01–0.3 · lower = more stable">
                <input style={IS} type="number" min="0.005" max="0.5" step="0.005"
                  value={mlHyper.learning_rate}
                  onChange={e=>setMlHyper(p=>({...p,learning_rate:parseFloat(e.target.value)||0.05}))}
                />
              </Fld>
              <Fld label="subsample" hint="Fraction of rows per tree · 0.5–1.0">
                <input style={IS} type="number" min="0.3" max="1.0" step="0.05"
                  value={mlHyper.subsample}
                  onChange={e=>setMlHyper(p=>({...p,subsample:parseFloat(e.target.value)||0.8}))}
                />
              </Fld>
              <Fld label="colsample_bytree" hint="Fraction of features per tree · 0.5–1.0">
                <input style={IS} type="number" min="0.3" max="1.0" step="0.05"
                  value={mlHyper.colsample_bytree}
                  onChange={e=>setMlHyper(p=>({...p,colsample_bytree:parseFloat(e.target.value)||0.8}))}
                />
              </Fld>
              <Fld label="min_child_weight" hint="Min samples per leaf · 1–10 · higher = less overfit">
                <input style={IS} type="number" min="1" max="20" step="1"
                  value={mlHyper.min_child_weight}
                  onChange={e=>setMlHyper(p=>({...p,min_child_weight:parseInt(e.target.value)||3}))}
                />
              </Fld>
              <Fld label="gamma (min split loss)" hint="0 = no pruning · 0.1–1.0 = conservative">
                <input style={IS} type="number" min="0" max="5" step="0.05"
                  value={mlHyper.gamma}
                  onChange={e=>setMlHyper(p=>({...p,gamma:parseFloat(e.target.value)||0.1}))}
                />
              </Fld>
              <Fld label="reg_alpha (L1)" hint="Lasso regularisation · 0–1.0">
                <input style={IS} type="number" min="0" max="5" step="0.01"
                  value={mlHyper.reg_alpha}
                  onChange={e=>setMlHyper(p=>({...p,reg_alpha:parseFloat(e.target.value)||0.05}))}
                />
              </Fld>
              <Fld label="reg_lambda (L2)" hint="Ridge regularisation · 1.0 typical">
                <input style={IS} type="number" min="0" max="10" step="0.1"
                  value={mlHyper.reg_lambda}
                  onChange={e=>setMlHyper(p=>({...p,reg_lambda:parseFloat(e.target.value)||1.0}))}
                />
              </Fld>
            </div>

            <div style={{display:"flex",gap:12,marginTop:16,flexWrap:"wrap",alignItems:"center"}}>
              <button
                style={{...btn(C.purple),opacity:mlTrainBusy?0.6:1,fontSize:13,padding:"10px 24px"}}
                onClick={mlTrain}
                disabled={mlTrainBusy}
              >
                {mlTrainBusy ? "⏳ Training..." : "🚀 Train XGBoost Model"}
              </button>
              <div style={{fontSize:10,fontFamily:C.mono,color:C.text3}}>
                {selTub ? `Trains on tub #${selTub} only` : "Trains on ALL tubs"} · last {mlHyper.since_hours}h data
              </div>
              <button
                style={{...btn(C.text3,true),fontSize:10,marginLeft:"auto"}}
                onClick={()=>setMlHyper({
                  since_hours:720, blend_visual:true, n_estimators:300, max_depth:5,
                  learning_rate:0.05, subsample:0.8, colsample_bytree:0.8,
                  min_child_weight:3, gamma:0.10, reg_alpha:0.05, reg_lambda:1.0
                })}
              >
                Reset defaults
              </button>
            </div>

            {/* Presets */}
            <div style={{marginTop:14,borderTop:`1px solid ${C.border}`,paddingTop:12}}>
              <div style={{fontFamily:C.mono,fontSize:9,color:C.text3,letterSpacing:1.5,marginBottom:8}}>QUICK PRESETS</div>
              <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
                {[
                  {label:"Fast (dev)",     p:{n_estimators:100, max_depth:3, learning_rate:0.1,  subsample:0.9, colsample_bytree:0.9, min_child_weight:1, gamma:0, reg_alpha:0, reg_lambda:1}},
                  {label:"Balanced",       p:{n_estimators:300, max_depth:5, learning_rate:0.05, subsample:0.8, colsample_bytree:0.8, min_child_weight:3, gamma:0.1, reg_alpha:0.05, reg_lambda:1}},
                  {label:"High accuracy",  p:{n_estimators:800, max_depth:6, learning_rate:0.02, subsample:0.75, colsample_bytree:0.75, min_child_weight:5, gamma:0.2, reg_alpha:0.1, reg_lambda:1.5}},
                  {label:"Anti-overfit",   p:{n_estimators:500, max_depth:4, learning_rate:0.03, subsample:0.6, colsample_bytree:0.6, min_child_weight:8, gamma:0.5, reg_alpha:0.3, reg_lambda:2.0}},
                ].map(preset=>(
                  <button key={preset.label}
                    style={{...btn(C.blue,true),fontSize:10}}
                    onClick={()=>setMlHyper(p=>({...p,...preset.p}))}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          </Card>

          {/* ── Prediction ── */}
          <Card title="ML Prediction" accent={C.teal}>
            <div style={{color:C.text3,fontSize:10,fontFamily:C.mono,marginBottom:14,lineHeight:1.7}}>
              Runs the trained model on the <strong style={{color:C.teal}}>latest sensor reading</strong> for the selected tub.
              This uses only soil + atmospheric sensor data — no formula parameters needed.
            </div>

            <div style={{display:"flex",gap:10,flexWrap:"wrap",alignItems:"center",marginBottom:14}}>
              <button
                style={{...btn(C.teal),opacity:mlPredBusy?0.6:1}}
                onClick={()=>mlPredict()}
                disabled={mlPredBusy || !selTub}
              >
                {mlPredBusy ? "⏳ Predicting..." : "🔮 Predict Health (Selected Tub)"}
              </button>
              <button
                style={{...btn(C.blue,true),opacity:mlPredBusy?0.6:1,fontSize:10}}
                onClick={mlPredictBatch}
                disabled={mlPredBusy}
              >
                {mlPredBusy ? "⏳ Running..." : "📦 Batch Predict All Tubs"}
              </button>
              {!selTub && <span style={{fontSize:10,fontFamily:C.mono,color:C.amber}}>⚠ Select a tub above for single prediction</span>}
            </div>

            {mlPredResult && (
              <div style={{background:C.bg3,border:`1px solid ${C.teal}44`,borderRadius:8,padding:16,marginTop:8}}>
                <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(110px,1fr))",gap:8,marginBottom:12}}>
                  {(() => {
                    const h = mlPredResult.predicted_health;
                    const hCol = h>0.7?C.green:h>0.4?C.amber:C.red;
                    return [
                      {l:"Predicted Health", v:(h*100).toFixed(1)+"%", c:hCol},
                      {l:"Category",         v:mlPredResult.health_category, c:hCol},
                      {l:"Tub",              v:`#${mlPredResult.tub_id}`,   c:C.text2},
                      {l:"Model R²",         v:mlPredResult.model_r2?.toFixed(3)||"—", c:C.purple},
                    ].map(m=><StatChip key={m.l} label={m.l} value={m.v} color={m.c} />);
                  })()}
                </div>
                <div style={{marginBottom:10}}>
                  <div style={{fontFamily:C.mono,fontSize:9,color:C.text3,letterSpacing:1.5,marginBottom:6}}>FEATURE VALUES USED</div>
                  <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(160px,1fr))",gap:4}}>
                    {mlPredResult.features_used && Object.entries(mlPredResult.features_used).map(([k,v])=>(
                      <div key={k} style={{background:C.bg4,borderRadius:4,padding:"4px 10px",fontFamily:C.mono,fontSize:10}}>
                        <span style={{color:C.text3}}>{k}: </span>
                        <span style={{color:C.text2}}>{v != null ? v.toFixed(3) : "—"}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div style={{fontSize:9,fontFamily:C.mono,color:C.text3}}>
                  Sensor: #{mlPredResult.sensor_id} · {mlPredResult.sensor_timestamp?.replace("T"," ").slice(0,16)} ·
                  Model trained: {mlPredResult.model_trained_at ? new Date(mlPredResult.model_trained_at).toLocaleString("en-IN") : "—"}
                </div>
              </div>
            )}
          </Card>

          {/* ── How the ML model works ── */}
          <Card title="How This ML Model Works" accent={C.text3}>
            <div style={{fontFamily:C.mono,fontSize:10,color:C.text2,lineHeight:1.9}}>
              <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:20}}>
                <div>
                  <div style={{color:C.green,marginBottom:6,fontSize:9,letterSpacing:1.5}}>INPUTS (X) — RAW SENSOR FEATURES</div>
                  {["soil_ph","nitrogen","phosphorus","potassium","soil_moisture","soil_ec","soil_temp","air_temp","humidity","co2","light_intensity"].map(f=>(
                    <div key={f} style={{color:C.text3,paddingLeft:8}}>• {f}</div>
                  ))}
                  <div style={{color:C.blue,marginTop:10,marginBottom:4,fontSize:9,letterSpacing:1.5}}>INPUTS (X) — SOIL CONFIG (experiment.tub_config)</div>
                  {["field_capacity","wilting_point","bulk_density_gcm3","t_opt","theta_opt","vpd_max_kpa","npk_n_ratio","npk_p_ratio","npk_k_ratio"].map(f=>(
                    <div key={f} style={{color:C.text3,paddingLeft:8}}>• {f}</div>
                  ))}
                  <div style={{color:C.teal,marginTop:10,marginBottom:4,fontSize:9,letterSpacing:1.5}}>DERIVED FEATURES (auto-computed)</div>
                  {["npk_sum","npk_ratio","pk_balance","moisture_sq","ec_ph","vpd_proxy","temp_dev","theta_t","moist_vs_opt","npk_deviation","vpd_stress_flag","temp_quality","bd_anomaly"].map(f=>(
                    <div key={f} style={{color:C.text3,paddingLeft:8}}>• {f}</div>
                  ))}
                </div>
                <div>
                  <div style={{color:C.purple,marginBottom:6,fontSize:9,letterSpacing:1.5}}>OUTPUT (Y) — TARGET</div>
                  <div style={{color:C.text3,paddingLeft:8}}>• <strong style={{color:C.green}}>ml.computed_scores.health_t</strong></div>
                  <div style={{color:C.text3,paddingLeft:8,fontSize:9,marginBottom:12}}>Formula-calculated health score from pipeline.py. Written to sensor_data.health too (for display).</div>

                  <div style={{color:C.amber,marginBottom:4,fontSize:9,letterSpacing:1.5}}>TRAINING PIPELINE</div>
                  {[
                    "1. Pull ml.computed_scores rows (Y targets)",
                    "2. Pull matching sensor_data rows (X inputs)",
                    "3. Join experiment.tub_config per tub (soil config X)",
                    "4. Fill missing config with South Indian defaults",
                    "5. Engineer 13 derived features",
                    "6. 80% train / 20% test split",
                    "7. Fit XGBRegressor (reg:squarederror)",
                    "8. Evaluate: RMSE, MAE, R², 3-fold CV-R²",
                    "9. Save model + metadata to disk",
                  ].map((s,i)=>(
                    <div key={i} style={{color:C.text3,paddingLeft:8}}>{s}</div>
                  ))}

                  <div style={{color:C.red,marginTop:12,marginBottom:4,fontSize:9,letterSpacing:1.5}}>NOT USED AS INPUTS</div>
                  {["✗ experiment / tub metadata (name, label)","✗ weather_data table","✗ ml.plant_health_labels","✗ Yield or harvest data"].map((s,i)=>(
                    <div key={i} style={{color:C.text3,paddingLeft:8}}>{s}</div>
                  ))}

                  <div style={{marginTop:14,background:C.bg3,borderRadius:6,padding:"10px 12px",border:`1px solid ${C.border}`}}>
                    <div style={{fontSize:9,color:C.amber,fontFamily:C.mono,marginBottom:4}}>⚠ PREREQUISITE</div>
                    <div style={{fontSize:10,color:C.text3,lineHeight:1.7}}>
                      The formula pipeline must be run first to populate
                      <code style={{color:C.green,background:C.bg4,padding:"1px 5px",borderRadius:3,marginLeft:4}}>ml.computed_scores</code>.
                      Without computed scores, there is no Y to train on.
                      Use the <strong style={{color:C.teal}}>Pipeline tab</strong> → Run Pipeline to generate them.
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </Card>

          {/* ── Field Measurement Instructions for tub_config parameters ── */}
          <Card title="📐 Field Measurement Instructions (for Tub Config Parameters)" accent={C.blue}>
            <div style={{color:C.text3,fontSize:10,fontFamily:C.mono,marginBottom:14,lineHeight:1.7}}>
              The ML model uses soil config values from <code style={{color:C.blue}}>experiment.tub_config</code>.
              Expand each parameter below to see how to physically measure or find the correct value.
              Use the <strong style={{color:C.blue}}>Tub Config</strong> tab to save these values.
            </div>
            {FIELD_INSTRUCTIONS.map(fi => {
              const open = mlExpandedInstr === fi.id;
              return (
                <div key={fi.id} style={{marginBottom:6,borderRadius:6,border:`1px solid ${open ? fi.color+"66" : C.border}`,overflow:"hidden",transition:"border-color 0.2s"}}>
                  <button
                    onClick={() => setMlExpandedInstr(open ? null : fi.id)}
                    style={{
                      width:"100%",display:"flex",alignItems:"center",gap:12,
                      background: open ? fi.color+"18" : C.bg3,
                      border:"none",cursor:"pointer",padding:"11px 14px",
                      transition:"background 0.2s",
                    }}
                  >
                    <span style={{fontFamily:C.mono,fontSize:11,fontWeight:700,color:fi.color,minWidth:220,textAlign:"left"}}>{fi.title}</span>
                    <span style={{fontFamily:C.mono,fontSize:9,color:C.text3,flex:1,textAlign:"left"}}>Range: {fi.unit}</span>
                    <span style={{color:fi.color,fontSize:14,transition:"transform 0.2s",transform:open?"rotate(90deg)":"rotate(0deg)"}}>{"›"}</span>
                  </button>
                  {open && (
                    <div style={{padding:"14px 18px",background:C.bg2,borderTop:`1px solid ${fi.color}33`}}>
                      <div style={{display:"grid",gridTemplateColumns:"1fr auto",gap:20,alignItems:"start"}}>
                        <div>
                          <div style={{fontSize:9,color:fi.color,letterSpacing:1.5,fontFamily:C.mono,marginBottom:8}}>MEASUREMENT STEPS</div>
                          <ol style={{margin:0,paddingLeft:20,color:C.text2,fontSize:11,fontFamily:C.mono,lineHeight:2.1}}>
                            {fi.steps.map((s,i) => <li key={i} style={{marginBottom:3}}>{s}</li>)}
                          </ol>
                          <div style={{marginTop:10,fontSize:9,color:C.text3}}>{fi.refs}</div>
                        </div>
                        <div style={{minWidth:180,background:C.bg3,borderRadius:6,padding:"12px 14px",border:`1px solid ${fi.color}33`}}>
                          <div style={{fontSize:9,color:fi.color,letterSpacing:1.5,fontFamily:C.mono,marginBottom:6}}>TYPICAL VALUES</div>
                          <div style={{fontSize:10,color:C.text2,fontFamily:C.mono,lineHeight:1.8}}>{fi.typical}</div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </Card>

          {/* Activity log */}
          <Card title="Activity Log" accent={C.text3}>
            <div style={{fontFamily:C.mono,fontSize:10,height:180,overflowY:"auto"}}>
              {liveLog.filter(l=>l.msg.includes("ML")||l.msg.includes("train")||l.msg.includes("predict")).length===0
                ? <div style={{color:C.text3,padding:20,textAlign:"center"}}>No ML activity yet.</div>
                : liveLog.filter(l=>l.msg.includes("ML")||l.msg.includes("train")||l.msg.includes("predict")).map((l,i)=>(
                  <div key={i} style={{padding:"3px 0",borderBottom:`1px solid ${C.bg3}`,color:l.type==="ok"?C.green:l.type==="err"?C.red:l.type==="warn"?C.amber:C.blue}}>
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
