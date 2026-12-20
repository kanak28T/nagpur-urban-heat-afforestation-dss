# Nagpur Urban Heat & Afforestation Decision Support System

A Google Earth Engine (GEE) tool built to rank afforestation and rooftop-greening priority zones across Nagpur District's 14 tehsils. It combines pre-monsoon Land Surface Temperature (LST), vegetation deficit (NDVI), and population density into a weighted overlay dashboard, masked strictly to open land and building rooftops.

## Why two scripts?

Running Landsat-9 thermal processing, Sentinel-2 cloud masking, and Open Buildings rasterization on the fly makes the GEE UI laggy—averaging **2.61s** per slider update with spikes past **6s**.

Splitting the workflow into two tiers solves that:
1. **`01_backend_data_cruncher.js`**: Runs once to preprocess all satellite layers, apply normalization, build the ground + rooftop mask, and export a 4-band GEE Asset.
2. **`02_frontend_interactive_dss.js`**: Reads that pre-computed asset so municipal planners can drag weight sliders, recalculate priority maps in **~1.03s**, and click tehsil bars to zoom directly to problem areas.

---

## Methodology & Data

All satellite composites cover the pre-monsoon peak (**March 1 – May 31, 2025**) across Nagpur District (`FAO/GAUL/2015/level2`).

| Indicator | Dataset | Resolution | Processing Notes |
| :--- | :--- | :--- | :--- |
| **Thermal Stress (`Heat_Score`)** | Landsat 9 Collection 2 Level-2 (`ST_B10`) | 30m | Cloud-masked via `QA_PIXEL`, converted to °C, 5th–95th percentile clamped, scaled `0–1` |
| **Canopy Deficit (`Green_Need`)** | Sentinel-2 SR Harmonized (`B8`, `B4`, `SCL`) | 10m | Masked via `SCL` (retains urban asphalt), normalized `0–1`, inverted (`1 - NDVI_norm`) |
| **Population Exposure (`Pop_Score`)** | WorldPop 100m (`2020`, India) | 100m | Fixed cap of **100 persons/pixel** to avoid rural skew saturating the urban core |
| **Actionable Space (`Suitability_Mask`)** | ESA WorldCover 2021 + Google Open Buildings v3 | 10m | Boolean `OR` of shrubland (`20`), grassland (`30`), bare soil (`60`), and roofs (`confidence > 0.70`) |

The composite priority score is calculated dynamically as:

```text
S = w1 * H + w2 * G + w3 * P
```

Where:
* `H` = Thermal stress (`Heat_Score`)
* `G` = Vegetation deficit (`Green_Need`)
* `P` = Population exposure (`Pop_Score`)

User slider inputs (`0–10`) are automatically normalized so `w1 + w2 + w3 = 1`.

---

## Pre-Monsoon 2025 Findings

### District Baseline
* **Mean LST:** 48.87°C (Min: 26.95°C, Max: 58.02°C)
* **Mean NDVI:** 0.25 (Min: -1.00, Max: 0.90)
* **Population Covered:** ~4.51 million

### Tehsil Rankings (Default Weights `5:3:2`, Threshold `S > 0.60`)
Testing thresholds at `0.50`, `0.60`, and `0.70` showed `S > 0.60` best isolates areas where extreme heat (`>46°C`), low canopy (`NDVI < 0.20`), and human exposure overlap. Ranking by **relative critical share** (% of a tehsil's plantable/rooftop space exceeding `0.60`) avoids penalizing smaller tehsils:

| Tehsil | Total Area (km²) | Plantable / Roof Space (km²) | Critical Area `S > 0.60` (km²) | Relative Critical Need |
| :--- | :---: | :---: | :---: | :---: |
| **Katol** | 812.10 | 312.77 | 234.11 | **74.85%** |
| **Narkhed** | 715.60 | 122.21 | 68.66 | **56.18%** |
| **Kalameshwar** | 498.20 | 141.16 | 74.76 | **52.96%** |
| **Hingna** | 682.40 | 234.47 | 102.16 | **43.57%** |
| **Umred** | 825.00 | 259.95 | 100.08 | **38.50%** |
| **Nagpur (Rural)** | 542.30 | 222.93 | 83.22 | **37.33%** |
| **Savner** | 592.10 | 122.72 | 41.27 | **33.63%** |
| **Kuhi** | 785.40 | 108.88 | 16.30 | **14.97%** |
| **Kamptee** | 398.70 | 84.18 | 11.12 | **13.21%** |
| **Bhiwapur** | 610.20 | 103.31 | 11.25 | **10.89%** |
| **Mauda** | 612.30 | 95.25 | 8.42 | **8.84%** |
| **Nagpur (Urban)** | 217.50 | 140.36 | 11.72 | **8.35%** |
| **Parseoni** | 589.60 | 99.72 | 7.08 | **7.10%** |
| **Ramtek** | 645.80 | 1055.88* | 7.18 | **0.68%** |

*\*Note: Ramtek's reported plantable/opportunity area exceeds its listed administrative area due to boundary shapefile geometry/projection differences and requires verification of shapefiles.*

---

## Setup & Usage

1. Open the [Google Earth Engine Code Editor](https://code.earthengine.google.com/).
2. Run `src/01_backend_data_cruncher.js` and execute the export task from the **Tasks** tab to save `Nagpur_District_BaseData` to your GEE Assets.
3. Upload the Maharashtra sub-district boundary shapefile (`MAHARASHTRA_SUBDISTRICTS`) to your GEE Assets.
4. Update the two asset paths at the top of `src/02_frontend_interactive_dss.js` with your GEE username, hit **Run**, adjust the sliders, and click **Calculate Priority Map**.

---

## Repo Structure

```text
nagpur-urban-heat-afforestation-dss/
├── README.md
├── LICENSE
├── src/
│   ├── 01_backend_data_cruncher.js
│   └── 02_frontend_interactive_dss.js
├── results/
│   └── tehsil_priority_rankings.csv
└── docs/
    └── architecture_and_methodology.md
```

---

## Limitations

* The analysis covers a single pre-monsoon window (2025) rather than multi-year thermal trends.
* WorldPop 2020 data may not fully reflect 2025 population shifts.
* The suitability mask identifies *potential* greening surfaces, not verified land ownership or ecological suitability.
* Building footprints do not guarantee structural capacity for rooftop gardens.
* Final rankings depend on user-defined weights and the `0.60` threshold.

This tool is meant for preliminary spatial screening; field validation is required before planning interventions.
