"""
NutriTech — XGBoost Crop Health ML Model
════════════════════════════════════════════════════════════════
Trains an XGBoost regressor to predict plant health from raw
sensor readings + per-tub soil configuration.

Features used:
  From public.sensor_data (per reading):
    Soil    : soil_ph, nitrogen, phosphorus, potassium,
              soil_moisture, soil_ec, soil_temp
    Atmos.  : air_temp, humidity, co2, light_intensity

  From experiment.tub_config (per tub — joined by tub_id):
    Soil config : field_capacity, wilting_point, bulk_density_gcm3
    Climate     : t_opt, theta_opt, vpd_max_kpa
    NPK targets : npk_n_ratio, npk_p_ratio, npk_k_ratio

Target (Y):
  ml.computed_scores.health_t per sensor reading (formula-derived).
  If no computed_score row exists for a sensor row, that row is
  skipped from training.

OUTPUT:
  ML predictions are written ONLY to ml.ml_predictions.
  sensor_data.health is NEVER modified by this module.
════════════════════════════════════════════════════════════════
"""

import os, sys, json, logging, argparse
from datetime import datetime, timezone, timedelta
from typing import Optional, List

import numpy as np
import pandas as pd
import joblib
from dotenv import load_dotenv
from supabase import create_client, Client

from xgboost import XGBRegressor
from sklearn.model_selection import train_test_split, cross_val_score
from sklearn.metrics import mean_squared_error, r2_score, mean_absolute_error

load_dotenv()
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(message)s"
)
log = logging.getLogger("nutritech-ml")

# ─────────────────────────────────────────────
# Config
# ─────────────────────────────────────────────

MODEL_PATH = os.path.join(os.path.dirname(__file__), "ml_model.joblib")
META_PATH  = os.path.join(os.path.dirname(__file__), "ml_model_meta.json")

SUPABASE_URL = os.environ["SUPABASE_URL"]
SUPABASE_KEY = os.environ["SUPABASE_KEY"]
sb: Client = create_client(SUPABASE_URL, SUPABASE_KEY)

# ── Raw sensor feature columns (from public.sensor_data) ──
SENSOR_FEATURE_COLS = [
    "soil_ph",
    "nitrogen",
    "phosphorus",
    "potassium",
    "soil_moisture",
    "soil_ec",
    "soil_temp",
    "air_temp",
    "humidity",
    "co2",
    "light_intensity",
]

# ── Tub config columns (from experiment.tub_config, joined by tub_id) ──
TUB_CONFIG_COLS = [
    "field_capacity",
    "wilting_point",
    "bulk_density_gcm3",
    "t_opt",
    "theta_opt",
    "vpd_max_kpa",
    "npk_n_ratio",
    "npk_p_ratio",
    "npk_k_ratio",
]

# South Indian defaults used when tub_config row is missing
TUB_CONFIG_DEFAULTS = {
    "field_capacity":    0.38,
    "wilting_point":     0.18,
    "bulk_density_gcm3": 1.45,
    "t_opt":             28.0,
    "theta_opt":         0.70,
    "vpd_max_kpa":       2.0,
    "npk_n_ratio":       1.0,
    "npk_p_ratio":       0.4,
    "npk_k_ratio":       1.4,
}

# Target: ml.computed_scores.health_t — never sensor_data.health
TARGET_COL = "health_t"

# ─────────────────────────────────────────────
# Data fetch
# ─────────────────────────────────────────────

def fetch_tub_configs() -> pd.DataFrame:
    """
    Fetch all rows from experiment.tub_config.
    Returns DataFrame indexed by tub_id so it can be joined onto sensor data.
    """
    r = sb.schema("experiment").table("tub_config") \
        .select(", ".join(["tub_id"] + TUB_CONFIG_COLS)) \
        .execute()
    if not r.data:
        log.warning("No tub_config rows found — using South Indian defaults for all tubs")
        return pd.DataFrame(columns=["tub_id"] + TUB_CONFIG_COLS)
    df = pd.DataFrame(r.data)
    for col in TUB_CONFIG_COLS:
        if col in df.columns:
            df[col] = pd.to_numeric(df[col], errors="coerce")
    log.info(f"Fetched tub_config for {len(df)} tubs")
    return df


def fetch_training_data(
    tub_ids: Optional[List[int]] = None,
    since_hours: int = 720,
) -> pd.DataFrame:
    """
    Fetch ml.computed_scores joined with sensor_data + tub_config.

    Strategy:
      1. Pull ml.computed_scores rows (these have health_t = target Y)
      2. Pull matching sensor_data rows (these have sensor features X)
      3. Join tub_config onto both by tub_id
    """
    cutoff = (datetime.now(timezone.utc) - timedelta(hours=since_hours)).isoformat()

    # 1. computed_scores — the target Y
    cs_query = sb.schema("ml").table("computed_scores") \
        .select("tub_id, sensor_data_id, health_t, timestamp") \
        .gte("timestamp", cutoff) \
        .not_.is_("health_t", "null") \
        .order("timestamp", desc=False)
    if tub_ids:
        cs_query = cs_query.in_("tub_id", tub_ids)
    cs_r = cs_query.execute()

    if not cs_r.data:
        log.warning("No ml.computed_scores rows found in window.")
        return pd.DataFrame()

    cs_df = pd.DataFrame(cs_r.data)
    log.info(f"Fetched {len(cs_df)} computed_scores rows")

    # 2. Pull sensor_data rows for those sensor_data_ids
    sensor_ids = [int(x) for x in cs_df["sensor_data_id"].dropna().unique().tolist()]
    if not sensor_ids:
        log.warning("No sensor_data_id references in computed_scores rows.")
        return pd.DataFrame()

    # Supabase in_ works with up to 1000 IDs; chunk if needed
    sensor_rows = []
    for i in range(0, len(sensor_ids), 500):
        chunk = sensor_ids[i:i+500]
        sr = sb.table("sensor_data") \
            .select(", ".join(["id", "tub_id"] + SENSOR_FEATURE_COLS)) \
            .in_("id", chunk).execute()
        sensor_rows.extend(sr.data or [])

    if not sensor_rows:
        log.warning("No matching sensor_data rows found.")
        return pd.DataFrame()

    sd_df = pd.DataFrame(sensor_rows).rename(columns={"id": "sensor_data_id"})
    sd_df["sensor_data_id"] = sd_df["sensor_data_id"].astype(int)
    log.info(f"Fetched {len(sd_df)} sensor_data rows")

    # 3. Join computed_scores ← sensor_data on sensor_data_id
    cs_df["sensor_data_id"] = cs_df["sensor_data_id"].astype(int)
    merged = cs_df.merge(sd_df, on="sensor_data_id", how="inner",
                         suffixes=("", "_sd"))
    # Prefer tub_id from computed_scores
    if "tub_id_sd" in merged.columns:
        merged["tub_id"] = merged["tub_id"].fillna(merged["tub_id_sd"])
        merged.drop(columns=["tub_id_sd"], inplace=True)
    log.info(f"After sensor join: {len(merged)} rows")

    # 4. Fetch and join tub_config
    cfg_df = fetch_tub_configs()
    if not cfg_df.empty:
        merged = merged.merge(cfg_df, on="tub_id", how="left")
        log.info(f"Joined tub_config — rows: {len(merged)}")

    # 5. Fill missing tub_config values with South Indian defaults
    for col, default in TUB_CONFIG_DEFAULTS.items():
        if col in merged.columns:
            merged[col] = merged[col].fillna(default)
        else:
            merged[col] = default

    return merged


def fetch_visual_labels() -> pd.DataFrame:
    """
    Optionally blend in visual health labels from ml.plant_health_labels.
    Returns DataFrame with tub_id + health_score for merging.
    """
    r = sb.schema("ml").table("plant_health_labels") \
        .select("tub_id, health_score, labeled_at") \
        .order("labeled_at", desc=True) \
        .limit(500) \
        .execute()
    if not r.data:
        return pd.DataFrame(columns=["tub_id", "health_score"])
    return pd.DataFrame(r.data)


# ─────────────────────────────────────────────
# Default XGBoost hyperparameters
# ─────────────────────────────────────────────

DEFAULT_PARAMS = {
    "n_estimators":     300,
    "max_depth":        5,
    "learning_rate":    0.05,
    "subsample":        0.8,
    "colsample_bytree": 0.8,
    "min_child_weight": 3,
    "gamma":            0.1,
    "reg_alpha":        0.05,
    "reg_lambda":       1.0,
    "objective":        "reg:squarederror",
    "tree_method":      "hist",
    "random_state":     42,
    "n_jobs":           -1,
}


# ─────────────────────────────────────────────
# Feature engineering
# ─────────────────────────────────────────────

def engineer_features(df: pd.DataFrame) -> pd.DataFrame:
    """
    Add derived features from raw sensor columns + tub_config columns.
    Works on both training data and single-row prediction DataFrames.
    """
    df = df.copy()

    # Safe coerce all sensor feature cols to float
    for col in SENSOR_FEATURE_COLS:
        if col in df.columns:
            df[col] = pd.to_numeric(df[col], errors="coerce")
        else:
            df[col] = np.nan

    # Safe coerce tub_config cols, fill with defaults
    for col, default in TUB_CONFIG_DEFAULTS.items():
        if col in df.columns:
            df[col] = pd.to_numeric(df[col], errors="coerce").fillna(default)
        else:
            df[col] = default

    # ── Derived features from sensor data ──

    n = df["nitrogen"].fillna(0)
    p = df["phosphorus"].fillna(0)
    k = df["potassium"].fillna(0)

    # NPK sum and ratios (raw sensor vs tub_config target)
    df["npk_sum"]         = n + p + k
    df["npk_ratio"]       = n / (p + k + 1e-6)
    df["pk_balance"]      = (p - k).abs() / (p + k + 1e-6)
    df["moisture_sq"]     = df["soil_moisture"].fillna(0) ** 2
    df["ec_ph"]           = df["soil_ec"].fillna(0) * df["soil_ph"].fillna(7.0)

    # VPD proxy from air_temp + humidity
    T  = df["air_temp"].fillna(28.0)
    RH = df["humidity"].fillna(70.0)
    df["vpd_proxy"]       = 0.6108 * np.exp(17.27 * T / (T + 237.3)) * (1 - RH / 100)
    df["temp_dev"]        = (T - df["t_opt"]).abs()

    # ── Derived features from tub_config ──

    fc = df["field_capacity"]
    wp = df["wilting_point"]
    bd = df["bulk_density_gcm3"]
    moist = df["soil_moisture"].fillna(0)

    # Relative available water (theta_t) — formula-like feature
    denom = (fc - wp).replace(0, np.nan)
    df["theta_t"]         = ((moist - wp) / denom).clip(0, 1)

    # Moisture quality proxy (how close to optimal relative moisture)
    df["moist_vs_opt"]    = (df["theta_t"] - df["theta_opt"]).abs()

    # NPK imbalance vs target ratios
    r_opt = df["npk_n_ratio"] / (df["npk_p_ratio"] + df["npk_k_ratio"] + 1e-6)
    df["npk_deviation"]   = (df["npk_ratio"] - r_opt).abs()

    # VPD stress flag vs configured vpd_max
    df["vpd_stress_flag"] = (df["vpd_proxy"] / (df["vpd_max_kpa"] + 1e-6)).clip(0, 1)

    # Temp quality (how close to t_opt)
    df["temp_quality"]    = np.exp(-0.04 * (T - df["t_opt"]) ** 2)

    # Bulk density anomaly
    df["bd_anomaly"]      = (bd - 1.45).abs()  # deviation from typical laterite BD

    return df


def get_all_feature_names() -> List[str]:
    """Return the full list of feature column names used by the model."""
    sensor_feats = SENSOR_FEATURE_COLS
    config_feats = TUB_CONFIG_COLS
    derived_feats = [
        "npk_sum", "npk_ratio", "pk_balance", "moisture_sq",
        "ec_ph", "vpd_proxy", "temp_dev",
        "theta_t", "moist_vs_opt", "npk_deviation",
        "vpd_stress_flag", "temp_quality", "bd_anomaly",
    ]
    return sensor_feats + config_feats + derived_feats


def get_feature_matrix(df: pd.DataFrame) -> tuple:
    """Return X (features NumPy array), y (target), feature_names."""
    df = engineer_features(df)
    feature_names = get_all_feature_names()
    # Only keep columns that exist
    feature_names = [f for f in feature_names if f in df.columns]
    X = df[feature_names].fillna(df[feature_names].median())
    y = df[TARGET_COL].clip(0, 1)
    return X, y, feature_names


# ─────────────────────────────────────────────
# Training
# ─────────────────────────────────────────────

def train_model(
    tub_ids: Optional[List[int]] = None,
    since_hours: int = 720,
    xgb_params: Optional[dict] = None,
    blend_visual: bool = True,
    test_size: float = 0.2,
) -> dict:
    """
    Full training pipeline.
    Returns metadata dict with metrics.
    """
    params = {**DEFAULT_PARAMS, **(xgb_params or {})}

    log.info("=== NutriTech XGBoost Training ===")
    log.info(f"Tubs: {tub_ids or 'ALL'} | Window: {since_hours}h | Blend visual: {blend_visual}")

    # 1. Fetch data: computed_scores + sensor_data + tub_config (all joined)
    df = fetch_training_data(tub_ids=tub_ids, since_hours=since_hours)
    if df.empty or len(df) < 10:
        return {"error": f"Not enough training data — only {len(df)} rows with health_t. "
                         "Run the formula pipeline on sensor data first."}

    # 2. Optionally blend visual labels (soft blending: 15% visual, 85% calculated)
    if blend_visual:
        labels = fetch_visual_labels()
        if not labels.empty and "tub_id" in df.columns:
            avg_labels = labels.groupby("tub_id")["health_score"].mean().reset_index()
            df = df.merge(avg_labels.rename(columns={"health_score": "visual_health"}),
                          on="tub_id", how="left")
            df[TARGET_COL] = (
                df[TARGET_COL] * 0.85 +
                df["visual_health"].fillna(df[TARGET_COL]) * 0.15
            ).clip(0, 1)
            log.info(f"  Blended visual labels for {df['visual_health'].notna().sum()} rows")

    # 3. Feature matrix
    X, y, feature_names = get_feature_matrix(df)
    log.info(f"Training on {len(X)} samples, {len(feature_names)} features")
    log.info(f"Health stats — min={y.min():.3f} mean={y.mean():.3f} max={y.max():.3f}")

    # 4. Train/test split
    if len(X) < 20:
        X_train, X_test, y_train, y_test = X, X, y, y
    else:
        X_train, X_test, y_train, y_test = train_test_split(
            X, y, test_size=test_size, random_state=42
        )

    # 5. Fit XGBoost
    model = XGBRegressor(**params)
    model.fit(
        X_train, y_train,
        eval_set=[(X_test, y_test)],
        verbose=False,
    )

    # 6. Evaluate
    y_pred = model.predict(X_test).clip(0, 1)
    rmse  = float(np.sqrt(mean_squared_error(y_test, y_pred)))
    mae   = float(mean_absolute_error(y_test, y_pred))
    r2    = float(r2_score(y_test, y_pred))

    cv_scores = cross_val_score(
        XGBRegressor(**params), X, y,
        cv=min(3, len(X) // 3) if len(X) >= 9 else 2,
        scoring="r2"
    )
    cv_r2 = float(cv_scores.mean())

    importance = dict(zip(feature_names, model.feature_importances_.tolist()))
    top_features = sorted(importance.items(), key=lambda x: -x[1])[:8]

    log.info(f"  RMSE={rmse:.4f}  MAE={mae:.4f}  R²={r2:.4f}  CV-R²={cv_r2:.4f}")
    log.info(f"  Top features: {[f for f,_ in top_features[:5]]}")

    # 7. Save model
    joblib.dump(model, MODEL_PATH)

    meta = {
        "trained_at":      datetime.now(timezone.utc).isoformat(),
        "n_samples":       int(len(X)),
        "n_train":         int(len(X_train)),
        "n_test":          int(len(X_test)),
        "feature_names":   feature_names,
        "tub_ids":         tub_ids or "ALL",
        "since_hours":     since_hours,
        "blend_visual":    blend_visual,
        "xgb_params":      params,
        "metrics": {
            "rmse":  rmse,
            "mae":   mae,
            "r2":    r2,
            "cv_r2": cv_r2,
        },
        "feature_importance": dict(top_features),
        "health_range": {
            "min":  float(y.min()),
            "mean": float(y.mean()),
            "max":  float(y.max()),
            "std":  float(y.std()),
        },
        "data_source": "ml.computed_scores JOIN public.sensor_data JOIN experiment.tub_config",
    }
    with open(META_PATH, "w") as f:
        json.dump(meta, f, indent=2)

    log.info(f"Model saved → {MODEL_PATH}")
    return meta


# ─────────────────────────────────────────────
# Prediction
# ─────────────────────────────────────────────

def load_model():
    """Load saved XGBoost model. Raises FileNotFoundError if not trained yet."""
    if not os.path.exists(MODEL_PATH):
        raise FileNotFoundError(
            f"No model found at {MODEL_PATH}. "
            "Run training first: python ml_model.py --train"
        )
    return joblib.load(MODEL_PATH)


def load_meta() -> dict:
    if os.path.exists(META_PATH):
        with open(META_PATH) as f:
            return json.load(f)
    return {}


def predict_for_tub(tub_id: int, sensor_row: Optional[dict] = None) -> dict:
    """
    Predict health for a tub.
    Fetches latest sensor_data row + matching tub_config, runs model.
    Writes result ONLY to ml.ml_predictions — never to sensor_data.health.
    """
    model = load_model()
    meta  = load_meta()
    feature_names = meta.get("feature_names", get_all_feature_names())

    # 1. Get latest sensor row
    if sensor_row is None:
        r = sb.table("sensor_data") \
            .select(", ".join(["id", "tub_id"] + SENSOR_FEATURE_COLS)) \
            .eq("tub_id", tub_id) \
            .order("created_at", desc=True).limit(1).execute()
        if not r.data:
            return {"error": f"No sensor data for tub {tub_id}"}
        sensor_row = r.data[0]

    # 2. Get tub_config for this tub
    cfg_r = sb.schema("experiment").table("tub_config") \
        .select(", ".join(TUB_CONFIG_COLS)) \
        .eq("tub_id", tub_id).limit(1).execute()
    cfg = cfg_r.data[0] if cfg_r.data else {}
    # Fill missing config fields with defaults
    for col, default in TUB_CONFIG_DEFAULTS.items():
        if cfg.get(col) is None:
            cfg[col] = default

    # 3. Merge sensor row + config into one dict
    row_dict = {**sensor_row, **cfg}

    # 4. Build single-row DataFrame, engineer features
    df = pd.DataFrame([row_dict])
    df = engineer_features(df)

    # Align to training feature list
    for col in feature_names:
        if col not in df.columns:
            df[col] = 0.0
    X = df[feature_names].fillna(0)

    pred = float(model.predict(X)[0])
    pred = float(np.clip(pred, 0, 1))

    result = {
        "tub_id":            tub_id,
        "predicted_health":  round(pred, 4),
        "health_category":   _health_category(pred),
        "sensor_id":         sensor_row.get("id"),
        "sensor_timestamp":  sensor_row.get("created_at"),
        "model_trained_at":  meta.get("trained_at"),
        "model_r2":          meta.get("metrics", {}).get("r2"),
        "tub_config_used":   cfg,
        "features_used": {
            col: float(df[col].iloc[0])
            if col in df.columns and pd.notna(df[col].iloc[0]) else None
            for col in feature_names
        },
    }

    # Write to ml.ml_predictions only (never sensor_data.health)
    _write_prediction(tub_id, sensor_row.get("id"), pred, meta)

    return result


def _health_category(h: float) -> str:
    if h >= 0.85: return "Excellent"
    if h >= 0.70: return "Good"
    if h >= 0.50: return "Fair"
    if h >= 0.30: return "Poor"
    return "Critical"


def _write_prediction(tub_id: int, sensor_id, pred: float, meta: dict):
    """
    Write ML prediction to ml.ml_predictions ONLY.
    sensor_data.health is intentionally never touched here.
    """
    try:
        sb.schema("ml").table("ml_predictions").insert({
            "tub_id":           tub_id,
            "sensor_data_id":   sensor_id,
            "predicted_health": pred,
            "model_version":    meta.get("trained_at", "unknown"),
            "created_at":       datetime.now(timezone.utc).isoformat(),
        }).execute()
    except Exception as e:
        log.debug(f"ml_predictions write skipped: {e}")


def predict_batch(
    tub_ids: Optional[List[int]] = None,
    since_hours: int = 24,
) -> List[dict]:
    """Predict health for all recent sensor rows. Writes to ml.ml_predictions only."""
    model = load_model()
    meta  = load_meta()
    feature_names = meta.get("feature_names", get_all_feature_names())

    if not tub_ids:
        r = sb.table("sensor_status").select("tub_id").eq("is_active", True).execute()
        tub_ids = list(set(row["tub_id"] for row in (r.data or []) if row.get("tub_id")))

    cutoff = (datetime.now(timezone.utc) - timedelta(hours=since_hours)).isoformat()

    # Pre-fetch all tub configs
    cfg_df = fetch_tub_configs()
    cfg_map = {}  # tub_id -> config dict
    if not cfg_df.empty:
        for _, row in cfg_df.iterrows():
            cfg_map[int(row["tub_id"])] = {
                col: row[col] for col in TUB_CONFIG_COLS if col in row
            }

    results = []
    for tub_id in tub_ids:
        r = sb.table("sensor_data") \
            .select(", ".join(["id", "tub_id"] + SENSOR_FEATURE_COLS)) \
            .eq("tub_id", tub_id) \
            .gte("created_at", cutoff) \
            .order("created_at", desc=False).execute()

        rows = r.data or []
        if not rows:
            continue

        # Merge tub config into each row
        cfg = cfg_map.get(int(tub_id), {})
        for col, default in TUB_CONFIG_DEFAULTS.items():
            if col not in cfg or cfg[col] is None:
                cfg[col] = default
        merged_rows = [{**row, **cfg} for row in rows]

        df = pd.DataFrame(merged_rows)
        df = engineer_features(df)
        for col in feature_names:
            if col not in df.columns:
                df[col] = 0.0
        X = df[feature_names].fillna(0)
        preds = model.predict(X).clip(0, 1)

        for i, row in enumerate(rows):
            p = float(preds[i])
            results.append({
                "tub_id":           tub_id,
                "sensor_id":        row.get("id"),
                "predicted_health": round(p, 4),
                "category":         _health_category(p),
            })
            _write_prediction(tub_id, row.get("id"), p, meta)

    log.info(f"Batch predict: {len(results)} predictions for {len(tub_ids)} tubs")
    return results


# ─────────────────────────────────────────────
# FastAPI routes (added to pipeline.py's app)
# ─────────────────────────────────────────────

def register_ml_routes(app):
    """
    Called from pipeline.py to add ML endpoints.
    Adds:
      POST /ml/train
      POST /ml/predict/{tub_id}
      GET  /ml/status
      POST /ml/predict-batch
    """
    try:
        from fastapi import HTTPException
        from fastapi.responses import JSONResponse
        from pydantic import BaseModel
        from typing import Optional as Opt, List as Lst

        class TrainRequest(BaseModel):
            tub_ids:       Opt[Lst[int]] = None
            since_hours:   int           = 720
            blend_visual:  bool          = True
            n_estimators:  int           = 300
            max_depth:     int           = 5
            learning_rate: float         = 0.05
            subsample:     float         = 0.8
            colsample_bytree: float      = 0.8
            min_child_weight: int        = 3
            gamma:         float         = 0.1
            reg_alpha:     float         = 0.05
            reg_lambda:    float         = 1.0

        @app.post("/ml/train")
        def api_train(req: TrainRequest):
            """
            Train XGBoost model on sensor_data.
            Body params map directly to hyperparameters.
            """
            xgb_params = {
                "n_estimators":     req.n_estimators,
                "max_depth":        req.max_depth,
                "learning_rate":    req.learning_rate,
                "subsample":        req.subsample,
                "colsample_bytree": req.colsample_bytree,
                "min_child_weight": req.min_child_weight,
                "gamma":            req.gamma,
                "reg_alpha":        req.reg_alpha,
                "reg_lambda":       req.reg_lambda,
            }
            result = train_model(
                tub_ids=req.tub_ids,
                since_hours=req.since_hours,
                xgb_params=xgb_params,
                blend_visual=req.blend_visual,
            )
            if "error" in result:
                raise HTTPException(status_code=422, detail=result["error"])
            return result

        @app.post("/ml/predict/{tub_id}")
        def api_predict(tub_id: int):
            """Predict health for latest sensor row of a tub."""
            try:
                return predict_for_tub(tub_id)
            except FileNotFoundError as e:
                raise HTTPException(status_code=404, detail=str(e))
            except Exception as e:
                raise HTTPException(status_code=500, detail=str(e))

        @app.post("/ml/predict-batch")
        def api_predict_batch(tub_ids: Opt[Lst[int]] = None, since_hours: int = 24):
            """Predict health for all recent sensor rows."""
            try:
                return {"predictions": predict_batch(tub_ids, since_hours)}
            except FileNotFoundError as e:
                raise HTTPException(status_code=404, detail=str(e))

        @app.get("/ml/status")
        def api_ml_status():
            """Return model metadata and training status."""
            meta = load_meta()
            model_exists = os.path.exists(MODEL_PATH)
            return {
                "model_exists": model_exists,
                "model_path":   MODEL_PATH,
                **meta,
            }

        log.info("ML routes registered: /ml/train, /ml/predict/{tub_id}, /ml/status, /ml/predict-batch")

    except ImportError:
        log.warning("FastAPI not available — ML routes not registered")


# ─────────────────────────────────────────────
# CLI
# ─────────────────────────────────────────────

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="NutriTech XGBoost Model")
    parser.add_argument("--train",        action="store_true",  help="Train the model")
    parser.add_argument("--predict",      type=int,             help="Predict for tub_id N")
    parser.add_argument("--predict-batch",action="store_true",  help="Batch predict all tubs")
    parser.add_argument("--status",       action="store_true",  help="Show model metadata")
    parser.add_argument("--tub",          type=int,             help="Specific tub_id")
    parser.add_argument("--hours",        type=int, default=720,help="Training window hours (default 720 = 30d)")
    parser.add_argument("--no-visual",    action="store_true",  help="Skip visual label blending")
    # Hyperparameters
    parser.add_argument("--n-estimators",     type=int,   default=300)
    parser.add_argument("--max-depth",        type=int,   default=5)
    parser.add_argument("--learning-rate",    type=float, default=0.05)
    parser.add_argument("--subsample",        type=float, default=0.8)
    parser.add_argument("--colsample-bytree", type=float, default=0.8)
    parser.add_argument("--min-child-weight", type=int,   default=3)
    parser.add_argument("--gamma",            type=float, default=0.1)
    parser.add_argument("--reg-alpha",        type=float, default=0.05)
    parser.add_argument("--reg-lambda",       type=float, default=1.0)
    args = parser.parse_args()

    if args.train:
        xgb_params = {
            "n_estimators":     args.n_estimators,
            "max_depth":        args.max_depth,
            "learning_rate":    args.learning_rate,
            "subsample":        args.subsample,
            "colsample_bytree": args.colsample_bytree,
            "min_child_weight": args.min_child_weight,
            "gamma":            args.gamma,
            "reg_alpha":        args.reg_alpha,
            "reg_lambda":       args.reg_lambda,
        }
        tubs = [args.tub] if args.tub else None
        meta = train_model(
            tub_ids=tubs,
            since_hours=args.hours,
            xgb_params=xgb_params,
            blend_visual=not args.no_visual,
        )
        print(json.dumps(meta, indent=2))

    elif args.predict:
        result = predict_for_tub(args.predict)
        print(json.dumps(result, indent=2))

    elif args.predict_batch:
        tubs = [args.tub] if args.tub else None
        results = predict_batch(tubs, args.hours)
        print(json.dumps(results, indent=2))

    elif args.status:
        meta = load_meta()
        exists = os.path.exists(MODEL_PATH)
        print(f"Model file exists: {exists}")
        print(json.dumps(meta, indent=2))

    else:
        parser.print_help()
