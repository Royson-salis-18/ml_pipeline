"""
NutriTech Crop Health Pipeline
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Reads from:  public.sensor_data + experiment.weather_data
             experiment.tub_config (formula params per tub)
Writes to:   ml.processed_readings + ml.computed_scores
             public.sensor_data.health (live update)

Triggers:    Supabase webhook on INSERT to public.sensor_data
Also runs:   standalone batch mode (python pipeline.py --batch)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
"""

import os, sys, logging, argparse
from datetime import datetime, timezone, timedelta
from typing import Optional
from dotenv import load_dotenv
from supabase import create_client, Client
from calculations import (
    water_storage_window, ph_nutrient_lock, effective_nutrients,
    nutrient_imbalance, moisture_quality, climate_quality,
    plant_health, vpd_stress, total_stress, risk, growth,
    evapotranspiration, drainage, moisture_update, nutrient_quality,
    npk_ratio, nutrient_deviation, sigmoid
)

load_dotenv()

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(message)s"
)
log = logging.getLogger("nutritech-pipeline")

# ─────────────────────────────────────────────
# Supabase init
# ─────────────────────────────────────────────

SUPABASE_URL = os.environ["SUPABASE_URL"]
SUPABASE_KEY = os.environ["SUPABASE_KEY"]  # use service_role key
sb: Client = create_client(SUPABASE_URL, SUPABASE_KEY)

# ─────────────────────────────────────────────
# Fetch helpers — all queries match real schema
# ─────────────────────────────────────────────

def get_tub_config(tub_id: int) -> Optional[dict]:
    """experiment.tub_config — has FC, WP, BD, t_opt, theta_opt etc."""
    r = sb.schema("experiment").table("tub_config") \
        .select("*").eq("tub_id", tub_id).limit(1).execute()
    return r.data[0] if r.data else None


def get_tub(tub_id: int) -> Optional[dict]:
    """experiment.tubs — plant_name, soil_type etc."""
    r = sb.schema("experiment").table("tubs") \
        .select("*").eq("id", tub_id).limit(1).execute()
    return r.data[0] if r.data else None


def get_experiment_for_tub(tub_id: int) -> Optional[int]:
    """Get active experiment_id for a tub via mapping table."""
    r = sb.schema("experiment").table("mapping") \
        .select("experiment_id").eq("tub_id", tub_id).limit(1).execute()
    return r.data[0]["experiment_id"] if r.data else None


def get_latest_weather(tub_id: int, within_minutes: int = 60) -> Optional[dict]:
    """experiment.weather_data — get closest recent weather reading."""
    cutoff = (datetime.now(timezone.utc) - timedelta(minutes=within_minutes)).isoformat()
    r = sb.schema("experiment").table("weather_data") \
        .select("*").eq("tub_id", tub_id) \
        .gte("recorded_at", cutoff) \
        .order("recorded_at", desc=True).limit(1).execute()
    return r.data[0] if r.data else None


def get_prev_health(tub_id: int) -> float:
    """Get last computed health score for delta calculation."""
    r = sb.schema("ml").table("computed_scores") \
        .select("health_t").eq("tub_id", tub_id) \
        .order("created_at", desc=True).limit(1).execute()
    return float(r.data[0]["health_t"]) if r.data else 0.7


def get_recent_sensor_data(tub_id: int, since_hours: int = 24) -> list:
    """Batch mode: get unprocessed sensor readings."""
    cutoff = (datetime.now(timezone.utc) - timedelta(hours=since_hours)).isoformat()
    r = sb.table("sensor_data") \
        .select("*").eq("tub_id", tub_id) \
        .gte("created_at", cutoff) \
        .order("created_at", desc=False).execute()
    return r.data


def get_all_active_tubs() -> list:
    """Get all tub_ids that have active sensors."""
    r = sb.table("sensor_status").select("tub_id").eq("is_active", True).execute()
    return list(set(row["tub_id"] for row in r.data if row.get("tub_id")))


# ─────────────────────────────────────────────
# Defaults when tub_config is missing
# South Indian / Karnataka region defaults
# Ref: ICAR laterite soil profiles, Mangalore region
# ─────────────────────────────────────────────

SOUTH_INDIA_DEFAULTS = {
    # Laterite soil (dominant in Mangalore/Udupi/Karkala belt)
    "field_capacity": 0.38,       # laterite FC lower than loam
    "wilting_point": 0.18,        # laterite WP
    "bulk_density_gcm3": 1.45,    # laterite BD (higher, compacted)
    "t_opt": 28.0,                # tropical optimum (not 25°C)
    "theta_opt": 0.70,
    "vpd_max_kpa": 2.0,           # coastal Karnataka VPD range
    "npk_n_ratio": 1.8,           # NPK ratios for typical crops here
    "npk_p_ratio": 1.0,
    "npk_k_ratio": 1.2,
    "sigma_ph": 0.8,
    "beta_moist": 10.0,
    "gamma_clim": 0.04,           # flatter curve — tropical crops more heat-tolerant
    "alpha1_et": 0.00003,
    "alpha2_et": 0.35,            # higher VPD contribution in coastal climate
    "kappa_drain": 1.2,           # laterite drains fast
    "w_vpd": 0.45,
    "t0": 25,
    "n_growth": 0.12,
    "lambda_weights": [0.2, 0.15, 0.15, 0.2, 0.15, 0.15],
    "health_weights": [0.3, 0.3, 0.2, 0.2],
    "risk_weights": [0.4, 0.4, 0.2],
    "r_opt": 2.0,
}


def build_params(cfg: Optional[dict]) -> dict:
    """Merge tub_config from DB with South Indian defaults."""
    p = SOUTH_INDIA_DEFAULTS.copy()
    if cfg:
        # Override defaults with actual tub config values
        mapping = {
            "field_capacity": "field_capacity",
            "wilting_point": "wilting_point",
            "bulk_density_gcm3": "bulk_density_gcm3",
            "t_opt": "t_opt",
            "theta_opt": "theta_opt",
            "vpd_max_kpa": "vpd_max_kpa",
        }
        for db_col, param_key in mapping.items():
            if cfg.get(db_col) is not None:
                p[param_key] = float(cfg[db_col])

        # NPK ratios from config
        n = float(cfg.get("npk_n_ratio") or 1.8)
        pp = float(cfg.get("npk_p_ratio") or 1.0)
        k = float(cfg.get("npk_k_ratio") or 1.2)
        total = n + pp + k
        p["r_opt"] = n / (pp + k) if (pp + k) > 0 else 2.0

    return p


# ─────────────────────────────────────────────
# Core computation
# ─────────────────────────────────────────────

def compute(sensor: dict, weather: Optional[dict], params: dict,
            prev_health: float = 0.7, crop_day: int = 1) -> dict:
    """
    Run all formulas for one sensor reading.
    Maps real schema column names → calculations.py inputs.
    """

    # ── Soil inputs from sensor_data ──
    ph         = float(sensor.get("soil_ph") or 7.0)
    n          = float(sensor.get("nitrogen") or 0)
    p          = float(sensor.get("phosphorus") or 0)
    k          = float(sensor.get("potassium") or 0)
    moisture   = float(sensor.get("soil_moisture") or 0)
    ec         = float(sensor.get("soil_ec") or 0)
    bd         = float(params.get("bulk_density_gcm3", 1.45))

    # ── Climate: prefer weather_data, fall back to sensor air readings ──
    air_temp   = float((weather or {}).get("air_temp") or sensor.get("air_temp") or 28.0)
    vpd        = float((weather or {}).get("vpd") or 0)
    light      = float((weather or {}).get("light") or 0)
    rainfall   = float((weather or {}).get("rainfall") or 0)

    fc         = float(params["field_capacity"])
    wp         = float(params["wilting_point"])
    bd_opt     = float(params.get("bulk_density_gcm3", 1.45))
    t_opt      = float(params["t_opt"])
    theta_opt  = float(params["theta_opt"])

    # ── Formula chain ──
    theta_t    = water_storage_window(moisture, wp, fc)
    eta_ph     = ph_nutrient_lock(ph, params.get("sigma_ph", 0.8))
    eff        = effective_nutrients(n, p, k, ph, theta_t, params.get("sigma_ph", 0.8))
    cv_t       = nutrient_imbalance(eff["N_eff"], eff["P_eff"], eff["K_eff"])
    q_nutri    = nutrient_quality(cv_t)
    q_moist    = moisture_quality(theta_t, theta_opt, params.get("beta_moist", 10.0))
    q_clim     = climate_quality(air_temp, t_opt, params.get("gamma_clim", 0.04))

    # NPK ratio quality
    r_npk      = npk_ratio(n, p, k)
    cu_t       = nutrient_deviation(r_npk, params.get("r_opt", 2.0))
    h_mineral  = eta_ph * max(0, 1 - 2.0 * cu_t)

    # Health
    hw         = params.get("health_weights", [0.3, 0.3, 0.2, 0.2])
    health     = plant_health(q_moist, q_nutri, q_clim, h_mineral, *hw)

    # Stress
    delta_theta = theta_t - theta_opt
    heat_stress = min(1.0, max(0.0, (air_temp - t_opt) / t_opt))
    s_vpd       = vpd_stress(vpd, params.get("w_vpd", 0.45))
    lw          = params.get("lambda_weights", [0.2, 0.15, 0.15, 0.2, 0.15, 0.15])
    stress      = total_stress(delta_theta, heat_stress, ec, cv_t, eta_ph, s_vpd, lw)

    # Risk
    dh_dt      = health - prev_health
    rw         = params.get("risk_weights", [0.4, 0.4, 0.2])
    risk_val   = risk(stress, health, dh_dt, *rw)

    # ET & water
    et         = evapotranspiration(light, vpd, params.get("alpha1_et", 0.00003),
                                    params.get("alpha2_et", 0.35))
    drain      = drainage(bd, bd_opt, moisture, fc, params.get("kappa_drain", 1.2))

    # Growth
    growth_val = growth(crop_day, params.get("t0", 25), params.get("n_growth", 0.12), health)

    return {
        # for ml.processed_readings
        "q_moisture":  round(q_moist, 4),
        "q_climate":   round(q_clim, 4),
        "q_nutrient":  round(q_nutri, 4),
        "vpd_stress":  round(s_vpd, 4),
        # for ml.computed_scores
        "health_t":    round(health, 4),
        "stress_t":    round(stress, 4),
        "risk_t":      round(risk_val, 4),
        "growth_t":    round(growth_val, 4),
        # extra for context
        "theta_t":     round(theta_t, 4),
        "eta_ph":      round(eta_ph, 4),
        "et":          round(et, 4),
        "drain":       round(drain, 4),
        "N_eff":       round(eff["N_eff"], 3),
        "P_eff":       round(eff["P_eff"], 3),
        "K_eff":       round(eff["K_eff"], 3),
    }


# ─────────────────────────────────────────────
# Write results to ml schema
# ─────────────────────────────────────────────

def write_results(tub_id: int, experiment_id: int,
                  sensor_id: int, weather_id: Optional[int],
                  ts: str, results: dict) -> Optional[int]:
    """Write to ml.processed_readings and ml.computed_scores."""

    # 1. Insert processed_reading
    pr = sb.schema("ml").table("processed_readings").insert({
        "tub_id":         tub_id,
        "experiment_id":  experiment_id,
        "sensor_data_id": sensor_id,
        "weather_data_id": weather_id,
        "timestamp":      ts,
        "q_moisture":     results["q_moisture"],
        "q_climate":      results["q_climate"],
        "q_nutrient":     results["q_nutrient"],
        "vpd_stress":     results["vpd_stress"],
    }).execute()

    pr_id = pr.data[0]["id"] if pr.data else None

    # 2. Insert computed_scores
    sb.schema("ml").table("computed_scores").insert({
        "processed_reading_id": pr_id,
        "tub_id":               tub_id,
        "experiment_id":        experiment_id,
        "timestamp":            ts,
        "health_t":             results["health_t"],
        "stress_t":             results["stress_t"],
        "risk_t":               results["risk_t"],
        "growth_t":             results["growth_t"],
    }).execute()

    # 3. Update live health on sensor_data row
    sb.table("sensor_data").update({
        "health": results["health_t"]
    }).eq("id", sensor_id).execute()

    return pr_id


# ─────────────────────────────────────────────
# Process single sensor row
# ─────────────────────────────────────────────

def process_sensor_row(sensor_row: dict) -> dict:
    """Full pipeline for one sensor_data row."""
    tub_id     = sensor_row.get("tub_id")
    sensor_id  = sensor_row.get("id")
    ts         = sensor_row.get("created_at", datetime.now(timezone.utc).isoformat())

    log.info(f"Processing sensor_id={sensor_id} tub_id={tub_id}")

    # Fetch supporting data
    cfg        = get_tub_config(tub_id)
    tub        = get_tub(tub_id)
    exp_id     = get_experiment_for_tub(tub_id)
    weather    = get_latest_weather(tub_id)
    prev_h     = get_prev_health(tub_id)
    params     = build_params(cfg)

    # Estimate crop_day from experiment start
    crop_day = 1
    if exp_id:
        exp = sb.schema("experiment").table("experiments") \
            .select("started_at").eq("id", exp_id).limit(1).execute()
        if exp.data and exp.data[0].get("started_at"):
            from datetime import datetime
            try:
                start = datetime.fromisoformat(exp.data[0]["started_at"].replace("Z", "+00:00"))
                now   = datetime.fromisoformat(ts.replace("Z", "+00:00")) if isinstance(ts, str) else datetime.now(timezone.utc)
                crop_day = max(1, (now - start).days)
            except Exception:
                crop_day = 1

    # Run formulas
    results = compute(sensor_row, weather, params, prev_h, crop_day)

    # Write to DB
    weather_id = weather["id"] if weather else None
    if exp_id:
        pr_id = write_results(tub_id, exp_id, sensor_id, weather_id, ts, results)
        log.info(f"Written: health={results['health_t']} stress={results['stress_t']} risk={results['risk_t']} pr_id={pr_id}")
    else:
        log.warning(f"No experiment found for tub_id={tub_id}, skipping DB write")

    return {
        "tub_id": tub_id,
        "sensor_id": sensor_id,
        "plant": tub.get("plant_name") if tub else "unknown",
        **results
    }


# ─────────────────────────────────────────────
# FastAPI webhook + batch mode
# ─────────────────────────────────────────────

# ── Try to import FastAPI (for webhook server mode) ──
try:
    from fastapi import FastAPI, Request, HTTPException, Header
    from fastapi.middleware.cors import CORSMiddleware
    from fastapi.responses import JSONResponse

    app = FastAPI(
        title="NutriTech Pipeline",
        description="Crop health computation pipeline for NutriTechOrg",
        version="1.0.0",
        docs_url="/docs",
        redoc_url="/redoc",
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    WEBHOOK_SECRET = os.environ.get("WEBHOOK_SECRET", "")

    @app.get("/")
    def root():
        return {
            "service": "NutriTech Crop Health Pipeline",
            "version": "1.0.0",
            "org": "NutriTechOrg",
            "region": "Mangalore / Udupi / Karkala / Chikmagalur",
            "docs": "/docs",
        }

    @app.get("/health")
    def health_check():
        return {"status": "ok", "time": datetime.now(timezone.utc).isoformat()}

    @app.post("/webhook/sensor-data")
    async def on_new_sensor_data(
        request: Request,
        x_webhook_secret: str = Header(default="")
    ):
        """
        Called by Supabase on INSERT to public.sensor_data.
        Set up: Database → Webhooks → Table: sensor_data, Event: INSERT
        URL: https://your-server/webhook/sensor-data
        Header: x-webhook-secret = WEBHOOK_SECRET
        """
        if WEBHOOK_SECRET and x_webhook_secret != WEBHOOK_SECRET:
            raise HTTPException(status_code=401, detail="Invalid secret")

        body = await request.json()
        if body.get("type") not in ("INSERT", "UPDATE"):
            return {"skipped": True}

        sensor_row = body.get("record", {})
        if not sensor_row:
            raise HTTPException(status_code=400, detail="Empty record")

        try:
            result = process_sensor_row(sensor_row)
            return {"success": True, **result}
        except Exception as e:
            log.error(f"Pipeline error: {e}", exc_info=True)
            raise HTTPException(status_code=500, detail=str(e))

    @app.post("/manual/trigger/{tub_id}")
    def manual_trigger(tub_id: int):
        """Manually trigger pipeline for latest sensor reading of a tub."""
        r = sb.table("sensor_data") \
            .select("*").eq("tub_id", tub_id) \
            .order("created_at", desc=True).limit(1).execute()
        if not r.data:
            raise HTTPException(status_code=404, detail=f"No sensor data for tub {tub_id}")
        result = process_sensor_row(r.data[0])
        return {"success": True, **result}

    @app.get("/results/{tub_id}")
    def get_results(tub_id: int, limit: int = 50):
        """Fetch computed scores for a tub — use in dashboards."""
        scores = sb.schema("ml").table("computed_scores") \
            .select("*").eq("tub_id", tub_id) \
            .order("created_at", desc=True).limit(limit).execute()
        labels = sb.schema("ml").table("plant_health_labels") \
            .select("*").eq("tub_id", tub_id) \
            .order("labeled_at", desc=True).limit(10).execute()
        return {
            "tub_id": tub_id,
            "scores": scores.data,
            "labels": labels.data,
        }

    @app.get("/tubs")
    def list_tubs():
        """List all tubs with config and latest health."""
        tubs = sb.schema("experiment").table("tubs").select("*").execute()
        return {"tubs": tubs.data}

    # ── Register ML model routes ──────────────────────────────
    try:
        from ml_model import register_ml_routes
        register_ml_routes(app)
    except Exception as _ml_e:
        log.warning(f"ML routes not loaded: {_ml_e}")

    FASTAPI_AVAILABLE = True

except ImportError:
    FASTAPI_AVAILABLE = False
    log.info("FastAPI not installed — running in script-only mode")


# ─────────────────────────────────────────────
# Batch / standalone mode
# ─────────────────────────────────────────────

def run_batch(tub_ids: Optional[list] = None, since_hours: int = 24):
    """Process all recent unprocessed sensor readings."""
    if not tub_ids:
        tub_ids = get_all_active_tubs()

    log.info(f"Batch mode: processing {len(tub_ids)} tubs, last {since_hours}h")
    all_results = []

    for tub_id in tub_ids:
        rows = get_recent_sensor_data(tub_id, since_hours)
        log.info(f"  tub_id={tub_id}: {len(rows)} rows")
        for row in rows:
            try:
                r = process_sensor_row(row)
                all_results.append(r)
            except Exception as e:
                log.error(f"  Error tub={tub_id} sensor={row.get('id')}: {e}")

    log.info(f"Batch complete: {len(all_results)} rows processed")
    return all_results


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="NutriTech Pipeline")
    parser.add_argument("--batch", action="store_true", help="Run batch mode")
    parser.add_argument("--tub", type=int, help="Specific tub_id (batch mode)")
    parser.add_argument("--hours", type=int, default=24, help="Look-back hours")
    parser.add_argument("--serve", action="store_true", help="Run webhook server")
    parser.add_argument("--port", type=int, default=8000)
    args = parser.parse_args()

    if args.serve:
        if FASTAPI_AVAILABLE:
            import uvicorn
            uvicorn.run("pipeline:app", host="0.0.0.0", port=args.port, reload=False)
        else:
            print("FastAPI not installed. Run: pip install fastapi uvicorn")
            sys.exit(1)
    elif args.batch:
        tubs = [args.tub] if args.tub else None
        results = run_batch(tubs, args.hours)
        import json
        print(json.dumps(results, indent=2))
    else:
        parser.print_help()
