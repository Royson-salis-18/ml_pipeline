"""
Crop Health Calculation Engine
Based on formulas from soil/crop monitoring system
"""

import numpy as np
from typing import Optional


# ─────────────────────────────────────────────
# PAGE 1: SOIL PROPERTIES
# ─────────────────────────────────────────────

def bulk_density(dry_mass_g: float, volume_cm3: float) -> float:
    """
    BD = Dry Mass (g) / Volume (cm³)
    Note: Volume is the INITIAL volume (before drying)
    """
    if volume_cm3 <= 0:
        raise ValueError("Volume must be > 0")
    return dry_mass_g / volume_cm3


def water_storage_window(moisture_t: float, wp: float, fc: float) -> float:
    """
    θ_t = (M_t - WP) / (FC - WP)
    Water storage window (relative available water, 0 to 1)
    M_t  = current moisture
    WP   = wilting point
    FC   = field capacity
    """
    denominator = fc - wp
    if denominator <= 0:
        raise ValueError("FC must be > WP")
    return (moisture_t - wp) / denominator


def ph_nutrient_lock(ph: float, sigma_ph: float = 0.8) -> float:
    """
    η(pH) = exp( -(pH - 6.5)² / (2 * σ_pH²) )
    pH efficiency factor (Gaussian centered at 6.5)
    σ_pH ≈ 0.8 for general crops (range 0.7–1.0)
    """
    return float(np.exp(-((ph - 6.5) ** 2) / (2 * sigma_ph ** 2)))


def effective_nutrients(
    n_sensor: float, p_sensor: float, k_sensor: float,
    ph: float, theta_t: float,
    sigma_ph: float = 0.8
) -> dict:
    """
    N_eff,t = [N, P, K]_sensor · η(pH) · θ_t
    Returns dict of effective N, P, K
    """
    eta_ph = ph_nutrient_lock(ph, sigma_ph)
    factor = eta_ph * theta_t
    return {
        "N_eff": n_sensor * factor,
        "P_eff": p_sensor * factor,
        "K_eff": k_sensor * factor,
        "eta_ph": eta_ph,
        "theta_t": theta_t,
    }


def nutrient_imbalance(n_eff: float, p_eff: float, k_eff: float) -> float:
    """
    CV_t = σ(N_eff, P_eff, K_eff) / μ(N_eff, P_eff, K_eff)
    Coefficient of variation of effective nutrients
    """
    values = np.array([n_eff, p_eff, k_eff])
    mean = np.mean(values)
    if mean == 0:
        return 0.0
    return float(np.std(values) / mean)


# ─────────────────────────────────────────────
# PAGE 2: QUALITY & HEALTH METRICS
# ─────────────────────────────────────────────

def moisture_quality(theta_t: float, theta_opt: float, beta: float = 10.0) -> float:
    """
    Q_moist,t = exp[-β(θ_t - θ_opt)²]
    Gaussian penalty around optimal moisture
    """
    return float(np.exp(-beta * (theta_t - theta_opt) ** 2))


def climate_quality(t_air: float, t_opt: float, gamma: float = 0.05) -> float:
    """
    Q_climate,t = exp[-γ(T_air,t - T_opt)²]
    Gaussian penalty around optimal temperature
    """
    return float(np.exp(-gamma * (t_air - t_opt) ** 2))


def plant_health(
    q_moist: float, q_nutri: float, q_clim: float, h_mineral: float,
    w1: float = 0.3, w2: float = 0.3, w3: float = 0.2, w4: float = 0.2
) -> float:
    """
    H_t = w1·Q_moist + w2·Q_nutri + w3·Q_clim + w4·H_mineral
    Weighted health index (0 to 1)
    """
    return w1 * q_moist + w2 * q_nutri + w3 * q_clim + w4 * h_mineral


def vpd_stress(vpd: float, w: float = 0.5) -> float:
    """
    S_VPD,t = 0            if VPD < 1.0
              w(VPD - 1.0) if 1.0 ≤ VPD ≤ 2.5
              1.0           if VPD > 2.5
    """
    if vpd < 1.0:
        return 0.0
    elif vpd <= 2.5:
        return float(w * (vpd - 1.0))
    else:
        return 1.0


def total_stress(
    delta_theta: float,
    heat_stress: float,
    ec_t: float,
    cv_t: float,
    eta_ph: float,
    s_vpd: float,
    lambdas: Optional[list] = None
) -> float:
    """
    δ_t = λ1|Δθ_t| + λ2·Heat_t + λ3·EC_t + λ4·CV_t + λ5·(1-η(pH)) + λ6·S_VPD,t
    Total stress index
    """
    if lambdas is None:
        lambdas = [0.2, 0.15, 0.15, 0.2, 0.15, 0.15]  # default equal-ish weights

    l1, l2, l3, l4, l5, l6 = lambdas
    stress = (
        l1 * abs(delta_theta) +
        l2 * heat_stress +
        l3 * ec_t +
        l4 * cv_t +
        l5 * (1 - eta_ph) +
        l6 * s_vpd
    )
    return float(np.clip(stress, 0, 1))


def risk(
    stress: float, health: float, dh_dt: float,
    a1: float = 0.4, a2: float = 0.4, a3: float = 0.2
) -> float:
    """
    R_t = σ(a1·S_t + a2·(1-H_t) + a3·dH/dt)
    Risk score using sigmoid activation
    """
    raw = a1 * stress + a2 * (1 - health) + a3 * dh_dt
    return float(sigmoid(raw))


def growth(t: float, t0: float, n: float, health: float) -> float:
    """
    G_t = (1 / (1 + e^(-n(t-t0)))) · H_t
    Logistic growth modulated by health
    """
    logistic = 1.0 / (1.0 + np.exp(-n * (t - t0)))
    return float(logistic * health)


# ─────────────────────────────────────────────
# PAGE 3: WATER BALANCE
# ─────────────────────────────────────────────

def evapotranspiration(light: float, vpd: float,
                       alpha1: float = 0.4, alpha2: float = 0.3) -> float:
    """
    ET_t = α1·light_t + α2·VPD_t
    """
    return alpha1 * light + alpha2 * vpd


def moisture_update(
    m_t: float, irrigation: float, et: float, drainage: float
) -> float:
    """
    M_{t+1} = M_t + I_t - ET_t - Drain_t
    """
    return m_t + irrigation - et - drainage


def drainage(
    bd: float, bd_opt: float, m_t: float, fc: float,
    kappa: float = 1.0
) -> float:
    """
    Drain = κ(BD - BD_opt) · (1/BD) · (M_t - FC)
    Only drains when M_t > FC
    """
    excess = m_t - fc
    if excess <= 0:
        return 0.0
    return float(kappa * (bd - bd_opt) * (1.0 / bd) * excess)


def nutrient_quality(cv_t: float) -> float:
    """
    Q_nutri,t = 1 - CV_t
    """
    return float(np.clip(1.0 - cv_t, 0.0, 1.0))


# ─────────────────────────────────────────────
# PAGE 4: NPK RATIO
# ─────────────────────────────────────────────

def npk_ratio(n_t: float, p_t: float, k_t: float) -> float:
    """
    R_NPK,t = N_t / (P_t + K_t)
    """
    denominator = p_t + k_t
    if denominator == 0:
        return 0.0
    return float(n_t / denominator)


def nutrient_deviation(r_npk: float, r_opt: float) -> float:
    """
    CU_t = |R_NPK,t - R_opt|
    """
    return float(abs(r_npk - r_opt))


def q_nutrient_full(ph: float, cu_t: float,
                    sigma_ph: float = 0.8, beta_cu: float = 2.0) -> float:
    """
    Q_nutrient = η(pH) · (1 - β·CU_t)
    Combined pH and balance quality
    """
    eta = ph_nutrient_lock(ph, sigma_ph)
    balance = float(np.clip(1.0 - beta_cu * cu_t, 0.0, 1.0))
    return float(eta * balance)


# ─────────────────────────────────────────────
# HELPERS
# ─────────────────────────────────────────────

def sigmoid(x: float) -> float:
    return float(1.0 / (1.0 + np.exp(-x)))


# ─────────────────────────────────────────────
# MASTER PIPELINE: runs all calculations for one row
# ─────────────────────────────────────────────

def run_pipeline(raw: dict, params: dict) -> dict:
    """
    Takes a raw sensor row + config params, returns computed results dict.

    raw keys (sensor readings):
        ph, n_sensor, p_sensor, k_sensor, moisture, ec,
        temperature, light, vpd, irrigation, bd, prev_moisture, prev_health

    params keys (crop/soil config — from paper/agronomist):
        wp, fc, theta_opt, t_opt, bd_opt, r_opt,
        sigma_ph, beta_moist, gamma_clim, t0, n_growth,
        lambda_weights (list of 6), health_weights (list of 4),
        risk_weights (list of 3), w_vpd,
        alpha1_et, alpha2_et, kappa_drain
    """

    # ── Soil base ──
    theta_t = water_storage_window(raw["moisture"], params["wp"], params["fc"])
    eta_ph = ph_nutrient_lock(raw["ph"], params.get("sigma_ph", 0.8))

    # ── Nutrients ──
    eff = effective_nutrients(
        raw["n_sensor"], raw["p_sensor"], raw["k_sensor"],
        raw["ph"], theta_t, params.get("sigma_ph", 0.8)
    )
    cv_t = nutrient_imbalance(eff["N_eff"], eff["P_eff"], eff["K_eff"])
    q_nutri = nutrient_quality(cv_t)

    r_npk = npk_ratio(raw["n_sensor"], raw["p_sensor"], raw["k_sensor"])
    cu_t = nutrient_deviation(r_npk, params.get("r_opt", 2.0))
    q_nutrient_full_val = q_nutrient_full(raw["ph"], cu_t, params.get("sigma_ph", 0.8))

    # ── Quality metrics ──
    q_moist = moisture_quality(theta_t, params["theta_opt"], params.get("beta_moist", 10.0))
    q_clim = climate_quality(raw["temperature"], params["t_opt"], params.get("gamma_clim", 0.05))

    # ── Mineral health proxy (use nutrient quality) ──
    h_mineral = q_nutrient_full_val

    # ── Health ──
    hw = params.get("health_weights", [0.3, 0.3, 0.2, 0.2])
    health = plant_health(q_moist, q_nutri, q_clim, h_mineral, *hw)

    # ── Stress ──
    delta_theta = theta_t - params.get("theta_opt", 0.5)
    heat_stress = float(np.clip((raw["temperature"] - params["t_opt"]) / params["t_opt"], 0, 1))
    s_vpd = vpd_stress(raw["vpd"], params.get("w_vpd", 0.5))

    stress = total_stress(
        delta_theta, heat_stress, raw["ec"], cv_t, eta_ph, s_vpd,
        params.get("lambda_weights", None)
    )

    # ── Risk ──
    dh_dt = health - raw.get("prev_health", health)  # change in health
    rw = params.get("risk_weights", [0.4, 0.4, 0.2])
    risk_val = risk(stress, health, dh_dt, *rw)

    # ── ET & Water balance ──
    et = evapotranspiration(raw["light"], raw["vpd"],
                            params.get("alpha1_et", 0.4), params.get("alpha2_et", 0.3))
    drain = drainage(raw["bd"], params["bd_opt"], raw["moisture"], params["fc"],
                     params.get("kappa_drain", 1.0))
    m_next = moisture_update(raw["moisture"], raw.get("irrigation", 0.0), et, drain)

    # ── Growth ──
    t_val = raw.get("day", 1)
    growth_val = growth(t_val, params.get("t0", 0), params.get("n_growth", 0.1), health)

    return {
        # Soil
        "theta_t": round(theta_t, 4),
        "eta_ph": round(eta_ph, 4),
        # Nutrients
        "N_eff": round(eff["N_eff"], 4),
        "P_eff": round(eff["P_eff"], 4),
        "K_eff": round(eff["K_eff"], 4),
        "cv_t": round(cv_t, 4),
        "r_npk": round(r_npk, 4),
        "cu_t": round(cu_t, 4),
        # Quality
        "q_moist": round(q_moist, 4),
        "q_climate": round(q_clim, 4),
        "q_nutrient": round(q_nutri, 4),
        # Health & Growth
        "health": round(health, 4),
        "growth": round(growth_val, 4),
        # Stress & Risk
        "stress": round(stress, 4),
        "s_vpd": round(s_vpd, 4),
        "risk": round(risk_val, 4),
        # Water
        "et": round(et, 4),
        "drainage": round(drain, 4),
        "moisture_next": round(m_next, 4),
    }
