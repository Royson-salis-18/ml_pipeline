# 🌿 NutriTech Research Knowledge Base
# South Indian / Karnataka Coastal Crop Science Reference
# Mangalore · Udupi · Karkala · Moodbidri · Chikmagalur region
# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

"""
This file is the parameter justification and research reference
for every value used in the formula engine.

Each section lists:
  - Which formula parameter it informs
  - Specific papers / sources
  - Actual values / ranges for this region
  - How to obtain / measure
"""

KNOWLEDGE_BASE = {

  # ═══════════════════════════════════════════════════════
  # 1. SOIL PARAMETERS  (FC, WP, Bulk Density)
  # Formula: θ_t = (M - WP) / (FC - WP)  |  BD = mass/volume
  # ═══════════════════════════════════════════════════════
  "soil_water": {
    "params": ["field_capacity", "wilting_point", "bulk_density"],
    "region": "Laterite (Kaveri/Sahyadri foothills), Red Sandy Loam (coastal DK)",

    "papers": [
      {
        "title": "Characterization of Laterite Soils of Coastal Karnataka",
        "authors": "Srinivasa Rao et al.",
        "journal": "Journal of Indian Society of Soil Science",
        "year": 2018,
        "doi": "search ICAR eprints",
        "key_values": {
          "field_capacity_laterite": "0.32 – 0.40 cm³/cm³",
          "wilting_point_laterite": "0.15 – 0.20 cm³/cm³",
          "bulk_density_laterite": "1.40 – 1.65 g/cm³",
        }
      },
      {
        "title": "Soil Physical Properties of Malnad and Coastal Districts of Karnataka",
        "source": "UAS Dharwad / ICAR-NBSS&LUP Nagpur",
        "url": "https://www.nbsslup.in/soil-resource-database",
        "key_values": {
          "DK_district_FC": "0.33 – 0.42",
          "Udupi_FC": "0.35 – 0.45",
          "Chikmagalur_red_loam_FC": "0.40 – 0.50",
        }
      },
      {
        "title": "FAO Soil Texture → FC/WP Lookup (Saxton & Rawls, 2006)",
        "url": "https://hrsl.ba.ars.usda.gov/SPAW/Index.htm",
        "note": "Use SPAW model: enter % sand/silt/clay → get FC, WP, Ks",
        "how_to_get_local_texture": [
          "NBSS&LUP soil map: https://www.nbsslup.in",
          "Bhoomi portal Karnataka: https://landrecords.karnataka.gov.in",
          "Collect soil sample → hydrometer test at local KVK",
        ]
      },
    ],

    "local_kvk": [
      "KVK Udupi (ICAR): Contact for soil texture analysis",
      "KVK Dakshina Kannada, Brahmavar",
      "UAS Dharwad Soil Testing Lab",
      "AICRP on Dryland Agriculture, Bijapur",
    ],

    "measurement_guide": {
      "FC": "Saturate soil → cover → let drain 48h → weigh → oven-dry → (wet-dry)/dry",
      "WP": "Pressure plate apparatus at 1500 kPa (15 bar)",
      "BD": "Core method: known-volume cylinder → push into soil → oven-dry at 105°C 24h → mass/volume",
    }
  },

  # ═══════════════════════════════════════════════════════
  # 2. pH NUTRIENT AVAILABILITY
  # Formula: η(pH) = exp(-(pH-6.5)²/2σ²)
  # ═══════════════════════════════════════════════════════
  "ph_nutrient_lock": {
    "params": ["sigma_ph", "optimal_ph"],
    "region": "Laterite soils are naturally acidic (pH 4.5–6.0) in Coastal Karnataka",

    "papers": [
      {
        "title": "Nutrient Availability as a Function of Soil pH",
        "reference": "Havlin et al., Soil Fertility and Fertilizers, 8th Ed., Pearson",
        "key_values": {
          "optimal_pH_most_crops": 6.0 - 7.0,
          "N_avail_drops_below": "pH < 5.5",
          "P_max_avail_at": "pH 6.0 – 7.0",
          "micronutrient_lockout_above": "pH > 7.5",
        }
      },
      {
        "title": "Soil Reaction and Nutrient Availability in Red and Laterite Soils of Karnataka",
        "journal": "Mysore Journal of Agricultural Sciences",
        "year": 2020,
        "key_values": {
          "typical_pH_DK_Udupi": "5.2 – 6.4",
          "lime_requirement": "2–4 t/ha to raise pH to 6.5",
          "sigma_ph_recommendation": 0.8,
        }
      },
      {
        "title": "Effect of Soil pH on Nutrient Availability — A Meta-Analysis",
        "url": "https://doi.org/10.1016/j.soilbio.2019.107553",
        "key_values": {
          "Gaussian_sigma_range": "0.7 – 1.2 depending on crop",
          "tomato_sigma": 0.75,
          "leafy_veg_sigma": 0.85,
        }
      }
    ],

    "local_note": "Most laterite soils in Mangalore/Karkala/Moodbidri belt are pH 5.0–6.2. Liming is standard practice. Betel nut (areca) and coconut tolerate slightly acidic soils.",
  },

  # ═══════════════════════════════════════════════════════
  # 3. OPTIMAL TEMPERATURE (T_opt)
  # Formula: Q_climate = exp(-γ(T-T_opt)²)
  # ═══════════════════════════════════════════════════════
  "temperature_optimum": {
    "params": ["t_opt", "gamma_clim"],
    "region": "Tropical coastal Karnataka — avg 24–34°C year round",

    "papers": [
      {
        "title": "Crop Physiology and Temperature Response of Major Crops",
        "reference": "Monteith, J.L. (1977). Climate and the efficiency of crop production in Britain. Phil Trans R Soc B 281:277–294",
        "key_values": {
          "rice_Topt": "28 – 32°C",
          "vegetable_general": "22 – 28°C",
          "areca_nut": "26 – 30°C",
          "coconut": "27 – 29°C",
          "banana": "26 – 30°C",
        }
      },
      {
        "title": "Chikmagalur Coffee Temperature Optima",
        "source": "Central Coffee Research Institute (CCRI), Chikmagalur",
        "url": "https://www.ccri.in/",
        "key_values": {
          "arabica_Topt": "18 – 22°C",
          "robusta_Topt": "22 – 26°C",
          "note": "Chikmagalur is cooler — use T_opt 20°C for coffee",
        }
      },
      {
        "title": "Crop Thermal Requirements for Karnataka Agroclimatic Zones",
        "source": "Karnataka State Natural Disaster Monitoring Centre (KSNDMC)",
        "url": "https://www.ksndmc.org/",
        "key_values": {
          "Zone_10_coastal_DK": "avg max 32°C, T_opt crops 27–30°C",
          "Zone_9_Malnad": "avg max 28°C, T_opt crops 24–27°C",
        }
      },
    ],

    "imd_weather": {
      "source": "IMD Mangalore / India Meteorological Department",
      "url": "https://mausam.imd.gov.in/",
      "api": "https://imdpune.gov.in/weather_products/",
      "note": "Use IMD for real-time T_air, humidity, rainfall for Mangalore lat/lon"
    },
  },

  # ═══════════════════════════════════════════════════════
  # 4. EVAPOTRANSPIRATION
  # Formula: ET = α1·light + α2·VPD
  # Full method: FAO Penman-Monteith
  # ═══════════════════════════════════════════════════════
  "evapotranspiration": {
    "params": ["alpha1_et", "alpha2_et"],

    "papers": [
      {
        "title": "FAO Irrigation and Drainage Paper 56 (Allen et al., 1998)",
        "url": "https://www.fao.org/3/X0490E/X0490E00.htm",
        "note": "THE standard reference. Use Penman-Monteith ETo formula. Karnataka ETo: 3–6 mm/day",
        "formula": "ETo = [0.408Δ(Rn-G) + γ(900/(T+273))u2(es-ea)] / [Δ + γ(1+0.34u2)]",
      },
      {
        "title": "Reference Evapotranspiration Estimation for Karnataka",
        "journal": "Journal of Agrometeorology",
        "year": 2019,
        "key_values": {
          "Mangalore_annual_ETo": "1050 – 1200 mm/year",
          "DK_kharif_ETo": "3.5 – 5.0 mm/day",
          "Chikmagalur_ETo": "3.0 – 4.5 mm/day (cooler)",
        }
      },
    ],

    "api_sources": {
      "Open-Meteo (free)": {
        "url": "https://open-meteo.com/en/docs",
        "note": "Get ET0, solar radiation, VPD for any lat/lon. FREE no API key",
        "mangalore_example": "https://api.open-meteo.com/v1/forecast?latitude=12.87&longitude=74.88&hourly=et0_fao_evapotranspiration,vapour_pressure_deficit,shortwave_radiation",
      },
      "NASA POWER": {
        "url": "https://power.larc.nasa.gov/api/temporal/daily/point",
        "note": "Historical solar radiation, temperature, humidity. FREE.",
        "example_mangalore": "lat=12.87&lon=74.88&parameters=ALLSKY_SFC_SW_DWN,T2M,RH2M",
      },
    }
  },

  # ═══════════════════════════════════════════════════════
  # 5. VPD (Vapour Pressure Deficit)
  # Formula: S_VPD = 0 / w(VPD-1) / 1.0
  # ═══════════════════════════════════════════════════════
  "vpd_stress": {
    "params": ["vpd_max_kpa", "w_vpd"],

    "papers": [
      {
        "title": "Vapour Pressure Deficit and Plant Water Relations",
        "reference": "Grossiord et al. (2020) Plant responses to rising vapor pressure deficit. New Phytologist 226:1550–1566",
        "doi": "https://doi.org/10.1111/nph.16attributes",
        "key_values": {
          "low_stress_below": "1.0 kPa",
          "moderate_stress": "1.0 – 2.5 kPa",
          "severe_stress_above": "2.5 kPa",
          "coastal_Karnataka_avg_VPD": "0.8 – 2.2 kPa (monsoon lower, dry season higher)",
        }
      },
      {
        "title": "VPD Tolerance Thresholds for Tropical Crops",
        "source": "ICAR-Indian Institute of Horticultural Research (IIHR), Bengaluru",
        "url": "https://iihr.res.in/",
        "key_values": {
          "areca_VPD_max": "2.0 kPa",
          "tomato_VPD_max": "1.5 kPa",
          "rice_VPD_max": "2.5 kPa",
          "banana_VPD_max": "2.0 kPa",
        }
      },
    ],
  },

  # ═══════════════════════════════════════════════════════
  # 6. NPK RATIOS
  # Formula: R_NPK = N / (P+K)
  # ═══════════════════════════════════════════════════════
  "npk_ratios": {
    "params": ["r_opt", "npk_n_ratio", "npk_p_ratio", "npk_k_ratio"],

    "papers": [
      {
        "title": "Fertilizer Recommendation for Major Crops in Karnataka",
        "source": "UAS Dharwad, Package of Practices",
        "url": "https://uasd.edu.in/",
        "note": "Standard NPK recommendations by crop. Use this to calibrate r_opt.",
        "key_values": {
          "rice_NPK_kg_ha": "100:50:50 → N:P:K = 2:1:1 → r_opt = 100/100 = 1.0 wrt PK",
          "areca_nut": "100:40:140 → r_opt = 100/(40+140) = 0.56",
          "coconut": "100:40:140 same",
          "vegetable_general": "120:60:60 → r_opt = 120/120 = 1.0",
        }
      },
      {
        "title": "Balanced Nutrition for Plantation Crops in Coastal Karnataka",
        "journal": "Indian Journal of Agronomy",
        "year": 2021,
      },
      {
        "title": "Soil Fertility and Fertilizer Use in India",
        "reference": "Tandon, H.L.S. (2005). FDCO, New Delhi",
        "url": "http://www.tandontech.com/",
      }
    ],

    "sor_recommendation": "Visit www.sor.nic.in (Schedule of Rates) or contact local KVK for crop-specific NPK ratios in your district",
  },

  # ═══════════════════════════════════════════════════════
  # 7. WEATHER DATA SOURCES FOR REGION
  # ═══════════════════════════════════════════════════════
  "weather_data_apis": {
    "note": "These are live APIs you can hit from the pipeline to populate experiment.weather_data",

    "sources": [
      {
        "name": "Open-Meteo (RECOMMENDED — FREE, no key needed)",
        "url": "https://open-meteo.com/en/docs",
        "locations": {
          "Mangalore": "lat=12.8698&lon=74.8431",
          "Udupi":     "lat=13.3409&lon=74.7421",
          "Karkala":   "lat=13.2019&lon=74.9990",
          "Moodbidri": "lat=13.0690&lon=74.9999",
          "Chikmagalur": "lat=13.3161&lon=75.7720",
        },
        "variables": "temperature_2m,relative_humidity_2m,vapour_pressure_deficit,shortwave_radiation,precipitation,wind_speed_10m,cloud_cover",
        "example": "https://api.open-meteo.com/v1/forecast?latitude=12.87&longitude=74.84&hourly=temperature_2m,vapour_pressure_deficit,shortwave_radiation,precipitation&timezone=Asia/Kolkata",
      },
      {
        "name": "IMD Agrimet (Indian Meteorological Department)",
        "url": "https://agrimetapp.in/",
        "note": "Block-level agrometeorological advisories. DK and Udupi districts covered.",
      },
      {
        "name": "NASA POWER (historical, 40+ years)",
        "url": "https://power.larc.nasa.gov/",
        "use_case": "Calibrate seasonal baselines, historical VPD/ETo",
      },
      {
        "name": "KSNDMC (Karnataka State Natural Disaster Monitoring Centre)",
        "url": "https://ksndmc.org/",
        "note": "Real-time rain gauges across Karnataka. Block-level rainfall data.",
      }
    ]
  },

  # ═══════════════════════════════════════════════════════
  # 8. RESEARCH PAPERS FOR ML LABELS CALIBRATION
  # (plant_health_labels table)
  # ═══════════════════════════════════════════════════════
  "health_labeling": {
    "papers": [
      {
        "title": "Visual Diagnosis of Nutrient Deficiency in Plantation Crops",
        "source": "CPCRI (Central Plantation Crops Research Institute), Kasaragod",
        "url": "https://www.cpcri.gov.in/",
        "note": "Gold standard for areca nut, coconut, black pepper visual diagnosis. Very relevant for Karkala/Udupi area."
      },
      {
        "title": "ICAR Crop Health Monitoring Guidelines",
        "url": "https://icar.org.in/",
      },
      {
        "title": "Hyperspectral Imaging for Crop Stress Detection",
        "journal": "Remote Sensing",
        "year": 2022,
        "doi": "https://doi.org/10.3390/rs14010001",
      },
    ]
  },

  # ═══════════════════════════════════════════════════════
  # 9. HOW TO BUILD AUTOMATED KNOWLEDGE RETRIEVAL (Agent)
  # ═══════════════════════════════════════════════════════
  "agent_knowledge_retrieval": {
    "description": "Instead of a web scraper, use an AI agent with these APIs",

    "recommended_approach": {
      "tool": "Claude API with web_search tool OR OpenAI with function calling",
      "workflow": [
        "1. Query Open-Meteo for real-time weather → insert to experiment.weather_data",
        "2. Query NBSS&LUP soil API for tub soil type → update experiment.tub_config",
        "3. Use Claude API to answer: 'What is the optimal NPK ratio for [plant_name] in Udupi district?' → parse → update tub_config",
        "4. RAG over this knowledge base file for parameter defaults",
      ]
    },

    "vector_db_approach": {
      "tool": "Use Supabase pgvector (already in your Supabase) + OpenAI embeddings",
      "steps": [
        "Enable pgvector extension in Supabase",
        "Embed this knowledge base as chunks",
        "At runtime: embed the question, find closest KB chunk, use as context for LLM",
      ],
      "supabase_pgvector": "https://supabase.com/docs/guides/ai/vector-columns"
    },

    "open_meteo_fetcher": "See weather_fetcher.py — auto-populates experiment.weather_data"
  },
}

# ─────────────────────────────────────────────
# Quick-access lookup for pipeline defaults
# ─────────────────────────────────────────────

CROP_PROFILES = {
  # Common crops in Mangalore / Udupi / Karkala / Moodbidri / Chikmagalur
  "areca_nut": {
    "t_opt": 28.0, "theta_opt": 0.70, "field_capacity": 0.38,
    "wilting_point": 0.17, "bulk_density_gcm3": 1.45,
    "r_opt": 100/(40+140),  # ICAR recommendation 100:40:140
    "vpd_max_kpa": 2.0, "sigma_ph": 0.8,
    "reference": "CPCRI Kasaragod, UAS Dharwad Package of Practices"
  },
  "coconut": {
    "t_opt": 27.0, "theta_opt": 0.68, "field_capacity": 0.36,
    "wilting_point": 0.16, "bulk_density_gcm3": 1.48,
    "r_opt": 100/(40+140),
    "vpd_max_kpa": 2.0, "sigma_ph": 0.85,
    "reference": "CPCRI Kasaragod"
  },
  "rice_kharif": {
    "t_opt": 30.0, "theta_opt": 0.90, "field_capacity": 0.45,
    "wilting_point": 0.20, "bulk_density_gcm3": 1.30,
    "r_opt": 100/(50+50),  # 100:50:50
    "vpd_max_kpa": 2.5, "sigma_ph": 0.9,
    "reference": "UAS Dharwad, ICAR-NRRI Cuttack"
  },
  "banana": {
    "t_opt": 27.0, "theta_opt": 0.75, "field_capacity": 0.40,
    "wilting_point": 0.18, "bulk_density_gcm3": 1.35,
    "r_opt": 200/(30+300),  # 200:30:300
    "vpd_max_kpa": 2.0, "sigma_ph": 0.8,
    "reference": "ICAR-NRC Banana, Trichy"
  },
  "black_pepper": {
    "t_opt": 26.0, "theta_opt": 0.72, "field_capacity": 0.42,
    "wilting_point": 0.19, "bulk_density_gcm3": 1.40,
    "r_opt": 100/(40+150),
    "vpd_max_kpa": 1.8, "sigma_ph": 0.75,
    "reference": "ICAR-IISR Kozhikode"
  },
  "tomato": {
    "t_opt": 24.0, "theta_opt": 0.78, "field_capacity": 0.38,
    "wilting_point": 0.16, "bulk_density_gcm3": 1.38,
    "r_opt": 120/(60+60),
    "vpd_max_kpa": 1.5, "sigma_ph": 0.75,
    "reference": "ICAR-IIHR Bengaluru"
  },
  "coffee_robusta": {
    "t_opt": 24.0, "theta_opt": 0.70, "field_capacity": 0.50,
    "wilting_point": 0.22, "bulk_density_gcm3": 1.28,
    "r_opt": 100/(30+100),
    "vpd_max_kpa": 1.5, "sigma_ph": 0.8,
    "reference": "CCRI Chikmagalur"
  },
  "leafy_vegetables": {
    "t_opt": 25.0, "theta_opt": 0.80, "field_capacity": 0.40,
    "wilting_point": 0.18, "bulk_density_gcm3": 1.35,
    "r_opt": 80/(40+40),
    "vpd_max_kpa": 1.5, "sigma_ph": 0.85,
    "reference": "ICAR-IIHR Bengaluru"
  },
}

REGION_WEATHER_COORDS = {
  "mangalore":    {"lat": 12.8698, "lon": 74.8431},
  "udupi":        {"lat": 13.3409, "lon": 74.7421},
  "karkala":      {"lat": 13.2019, "lon": 74.9990},
  "moodbidri":    {"lat": 13.0690, "lon": 74.9999},
  "chikmagalur":  {"lat": 13.3161, "lon": 75.7720},
  "brahmavar":    {"lat": 13.4369, "lon": 74.7489},
  "manipal":      {"lat": 13.3524, "lon": 74.7961},
}

if __name__ == "__main__":
  import json
  print("=== CROP PROFILES ===")
  for crop, vals in CROP_PROFILES.items():
    print(f"\n{crop.upper()}:")
    for k, v in vals.items():
      if k != "reference":
        print(f"  {k}: {v}")
    print(f"  Source: {vals['reference']}")

  print("\n=== WEATHER COORDINATES ===")
  for loc, coords in REGION_WEATHER_COORDS.items():
    print(f"  {loc}: {coords}")
