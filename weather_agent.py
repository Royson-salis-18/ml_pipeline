"""
NutriTech Weather Agent
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Fetches real weather for South Indian locations
and writes to experiment.weather_data in Supabase.

Free APIs used (no API key needed):
  • Open-Meteo  — real-time + forecast
  • NASA POWER  — historical baseline

Run modes:
  python weather_agent.py --tub 1 --location mangalore
  python weather_agent.py --all       (all tubs with location)
  python weather_agent.py --serve     (run as scheduler every 30 min)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
"""

import os, json, time, logging, argparse
from datetime import datetime, timezone
from typing import Optional
import urllib.request
import urllib.parse
from dotenv import load_dotenv
from supabase import create_client, Client

load_dotenv()
log = logging.getLogger("weather-agent")
logging.basicConfig(level=logging.INFO, format="%(asctime)s | %(levelname)s | %(message)s")

sb: Client = create_client(os.environ["SUPABASE_URL"], os.environ["SUPABASE_KEY"])

# ─────────────────────────────────────────────
# Region coordinates (Coastal Karnataka + Malnad)
# ─────────────────────────────────────────────

LOCATIONS = {
    "mangalore":   {"lat": 12.8698, "lon": 74.8431, "name": "Mangalore, DK"},
    "udupi":       {"lat": 13.3409, "lon": 74.7421, "name": "Udupi"},
    "karkala":     {"lat": 13.2019, "lon": 74.9990, "name": "Karkala, DK"},
    "moodbidri":   {"lat": 13.0690, "lon": 74.9999, "name": "Moodbidri, DK"},
    "chikmagalur": {"lat": 13.3161, "lon": 75.7720, "name": "Chikmagalur"},
    "brahmavar":   {"lat": 13.4369, "lon": 74.7489, "name": "Brahmavar, Udupi"},
    "manipal":     {"lat": 13.3524, "lon": 74.7961, "name": "Manipal, Udupi"},
    "dharmasthala":{"lat": 12.9698, "lon": 75.3720, "name": "Dharmasthala"},
    "sakleshpur":  {"lat": 12.9427, "lon": 75.7837, "name": "Sakleshpur"},
}


def http_get(url: str) -> Optional[dict]:
    """Simple HTTP GET returning parsed JSON."""
    try:
        with urllib.request.urlopen(url, timeout=10) as resp:
            return json.loads(resp.read().decode())
    except Exception as e:
        log.error(f"HTTP error: {url[:80]}... → {e}")
        return None


def fetch_open_meteo(lat: float, lon: float) -> Optional[dict]:
    """
    Fetch current weather from Open-Meteo (free, no key).
    Returns parsed dict with all variables we need.
    """
    variables = ",".join([
        "temperature_2m",
        "relative_humidity_2m",
        "vapour_pressure_deficit",
        "shortwave_radiation",
        "precipitation",
        "wind_speed_10m",
        "cloud_cover",
    ])
    url = (
        f"https://api.open-meteo.com/v1/forecast"
        f"?latitude={lat}&longitude={lon}"
        f"&hourly={variables}"
        f"&timezone=Asia%2FKolkata"
        f"&forecast_days=1"
    )
    data = http_get(url)
    if not data:
        return None

    # Get the most recent hour's values
    hourly = data.get("hourly", {})
    times  = hourly.get("time", [])
    if not times:
        return None

    # Find current hour index
    now_str = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:00")
    # fallback to last available
    idx = len(times) - 1
    for i, t in enumerate(times):
        if t >= now_str[:13]:  # match up to hour
            idx = i
            break

    def val(key):
        arr = hourly.get(key, [])
        return float(arr[idx]) if idx < len(arr) and arr[idx] is not None else None

    return {
        "air_temp":     val("temperature_2m"),
        "air_humidity": val("relative_humidity_2m"),
        "vpd":          val("vapour_pressure_deficit"),
        "light":        val("shortwave_radiation"),
        "rainfall":     val("precipitation"),
        "wind_speed":   val("wind_speed_10m"),
        "cloud_cover":  val("cloud_cover"),
        "source":       "open-meteo",
    }


def write_weather_to_db(tub_id: int, weather: dict) -> Optional[int]:
    """Insert into experiment.weather_data."""
    row = {
        "tub_id":       tub_id,
        "recorded_at":  datetime.now(timezone.utc).isoformat(),
        "air_temp":     weather.get("air_temp"),
        "air_humidity": weather.get("air_humidity"),
        "vpd":          weather.get("vpd"),
        "light":        weather.get("light"),
        "rainfall":     weather.get("rainfall"),
        "wind_speed":   weather.get("wind_speed"),
        "cloud_cover":  weather.get("cloud_cover"),
        "source":       weather.get("source", "open-meteo"),
    }
    r = sb.schema("experiment").table("weather_data").insert(row).execute()
    return r.data[0]["id"] if r.data else None


def get_tub_location(tub_id: int) -> Optional[str]:
    """
    Try to find location for tub:
    1. Check experiment.tubs label for location keywords
    2. Check related experiment title via experiment.mapping
    3. Fallback to mangalore
    """
    tub = sb.schema("experiment").table("tubs") \
        .select("label").eq("id", tub_id).limit(1).execute()
    if not tub.data:
        return "mangalore"

    label = (tub.data[0].get("label") or "").lower()
    for loc in LOCATIONS:
        if loc in label:
            return loc

    # Check experiment title via mapping table
    mapping = sb.schema("experiment").table("mapping") \
        .select("experiment_id").eq("tub_id", tub_id).limit(1).execute()
    if mapping.data:
        exp_id = mapping.data[0].get("experiment_id")
        if exp_id:
            exp = sb.schema("experiment").table("experiments") \
                .select("title, description").eq("id", exp_id).limit(1).execute()
            if exp.data:
                text = ((exp.data[0].get("title") or "") + " " + (exp.data[0].get("description") or "")).lower()
                for loc in LOCATIONS:
                    if loc in text:
                        return loc

    return "mangalore"  # default for NutriTechOrg base location



def fetch_for_tub(tub_id: int, location: Optional[str] = None) -> Optional[dict]:
    """Fetch weather for a tub and write to DB."""
    loc_key = location or get_tub_location(tub_id)
    coords  = LOCATIONS.get(loc_key, LOCATIONS["mangalore"])

    log.info(f"Fetching weather for tub={tub_id} location={loc_key} ({coords})")
    weather = fetch_open_meteo(coords["lat"], coords["lon"])

    if weather:
        wid = write_weather_to_db(tub_id, weather)
        log.info(f"  Inserted weather_data id={wid}: T={weather.get('air_temp')}°C VPD={weather.get('vpd')}kPa")
        return {"weather_id": wid, "location": loc_key, **weather}
    else:
        log.warning(f"  No weather data fetched for tub={tub_id}")
        return None


def fetch_all_tubs(location: Optional[str] = None):
    """Fetch weather for all active tubs."""
    r = sb.table("sensor_status").select("tub_id").eq("is_active", True).execute()
    tub_ids = list(set(row["tub_id"] for row in r.data if row.get("tub_id")))
    log.info(f"Fetching weather for {len(tub_ids)} active tubs")
    for tub_id in tub_ids:
        fetch_for_tub(tub_id, location)
        time.sleep(1)  # rate limit


def run_scheduler(interval_minutes: int = 30):
    """Run weather fetch on a schedule (for server deployment)."""
    log.info(f"Weather scheduler starting — interval: {interval_minutes} min")
    while True:
        try:
            fetch_all_tubs()
        except Exception as e:
            log.error(f"Scheduler error: {e}", exc_info=True)
        log.info(f"Next fetch in {interval_minutes} min...")
        time.sleep(interval_minutes * 60)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="NutriTech Weather Agent")
    parser.add_argument("--tub",      type=int,   help="Fetch for specific tub_id")
    parser.add_argument("--location", type=str,   help="Location key (mangalore/udupi/karkala/...)")
    parser.add_argument("--all",      action="store_true", help="Fetch for all active tubs")
    parser.add_argument("--serve",    action="store_true", help="Run as scheduler")
    parser.add_argument("--interval", type=int,   default=30, help="Scheduler interval (minutes)")
    parser.add_argument("--list-locations", action="store_true", help="Show available locations")
    args = parser.parse_args()

    if args.list_locations:
        print("Available locations:")
        for k, v in LOCATIONS.items():
            print(f"  {k:15s} {v['name']:25s} lat={v['lat']} lon={v['lon']}")
    elif args.serve:
        run_scheduler(args.interval)
    elif args.tub:
        result = fetch_for_tub(args.tub, args.location)
        print(json.dumps(result, indent=2))
    elif args.all:
        fetch_all_tubs(args.location)
    else:
        parser.print_help()
