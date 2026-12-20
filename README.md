# 🌳 Strategic Afforestation Decision Support System (Nagpur District)

An interactive Decision Support System built on Google Earth Engine (GEE) to prioritize urban and peri-urban afforestation and rooftop greening across Nagpur District's 14 tehsils.

By fusing satellite-derived thermal stress, vegetation deficit, and population exposure into a weighted overlay dashboard, the tool helps planners rank sub-districts for targeted sapling allocation and heat mitigation.

---

## Key Features

* **Multi-Criteria Decision Analysis (MCDA):** Interactive sliders (`0–10`) let users dynamically weight Land Surface Temperature (LST), canopy deficit (NDVI), and population density, automatically normalized to sum to 1.
* **Intelligent Space Masking:** Evaluates priority strictly on actionable zones—combining bare ground, grassland, and shrubland (ESA WorldCover) with building rooftops (Google Open Buildings v3, `confidence > 0.70`) while ignoring water bodies and existing dense forests.
* **Interactive Policy Dashboard:** Generates a real-time, clickable bar chart ranking all 14 tehsils by relative critical need (`Priority Score > 0.60`). Clicking any bar zooms and highlights that tehsil on the map.
* **Two-Tier ETL Architecture:** Decouples heavy satellite preprocessing from the UI via a pre-computed GEE Asset, cutting average recalculation time from **2.61s** to **~1.03s** (~60% speedup).

---

## 🛠️ Tech Stack & Datasets

* **Platform:** Google Earth Engine (JavaScript API)
* **Thermal Stress (`Heat_Score`):** Landsat 9 Collection 2 Level-2 (`ST_B10`, 30m) — cloud-masked, converted to °C, 5th–95th percentile clamped
* **Vegetation Deficit (`Green_Need`):** Sentinel-2 SR Harmonized (`B8`, `B4`, `SCL`, 10m) — normalized and inverted (`1 - NDVI_norm`)
* **Population Exposure (`Pop_Score`):** WorldPop 100m (`2020`, India) — capped at 100 persons/pixel to prevent rural skew in the urban core
* **Land Cover & Rooftops (`Suitability_Mask`):** ESA WorldCover 2021 (`10m`) + Google Open Buildings v3
* **Boundaries:** FAO GAUL Level-2 (District) & Maharashtra Sub-Districts (14 Tehsils)

Composite scoring formula (baseline weights `5:3:2`, critical cutoff `S > 0.60`):

```text
S = w1 * Heat_Score + w2 * Green_Need + w3 * Pop_Score
```

---

## Project Structure

```text
nagpur-urban-heat-afforestation-dss/
├── README.md
├── src/
│   ├── 01_backend_data_cruncher.js
│   └── 02_frontend_interactive_dss.js
├── results/
│   └── tehsil_priority_rankings.csv
└── docs/
    └── architecture_and_methodology.md
```

* **`01_backend_data_cruncher.js` (ETL Pipeline):** Processes Pre-Monsoon 2025 imagery (Mar 1 – May 31), normalizes all criteria to `0–1`, builds the ground + rooftop suitability mask, and exports the 4-band GEE Asset.
* **`02_frontend_interactive_dss.js` (Dashboard UI):** Loads the pre-computed asset and sub-district boundaries to run real-time MCDA math, render the priority heatmap, and power the clickable tehsil ranking chart.

---

## 💡 Key Data Insight (Pre-Monsoon 2025)

District baseline diagnostics show a mean LST of **48.87°C** (range `26.95°C–58.02°C`), mean NDVI of **0.25**, and ~**4.51 million** residents covered.

Testing revealed a sharp **rural and peri-urban heat exposure gap**. While urban cores draw the most attention, western tehsils like **Katol (74.85% critical)**, **Narkhed (56.18%)**, and **Kalameshwar (52.96%)** have the highest share of heat-stressed open land suitable for large-scale plantation. Meanwhile, **Nagpur Urban's** critical zone (**11.72 km²**) is tightly packed in dense wards where rooftop greening and street-corridor planting are the only viable options.

*(Full 14-tehsil breakdown is available in `results/tehsil_priority_rankings.csv`.)*

---

## How to Run

1. Open the [Google Earth Engine Code Editor](https://code.earthengine.google.com/).
2. Run `src/01_backend_data_cruncher.js` and execute the export task in the **Tasks** tab to generate `Nagpur_District_BaseData`.
3. Upload the Maharashtra sub-district boundary shapefile (`MAHARASHTRA_SUBDISTRICTS`) to your GEE Assets.
4. Open `src/02_frontend_interactive_dss.js` and replace `YOUR_USERNAME` in the two asset paths at the top with your GEE asset IDs.
5. Hit **Run**, adjust the sliders, and click **Calculate Priority Map**.

---
