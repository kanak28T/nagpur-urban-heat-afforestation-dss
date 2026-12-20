# Architecture & Methodology

## 1. Two-Tier Decoupled Architecture

Running heavy satellite preprocessing on the fly during interactive MCDA slider updates caused unacceptable latency in Google Earth Engine (average **2.61s**, with spikes exceeding **6.0s**).

To make the dashboard responsive for planning workflows, the system is split into two independent tiers:

* **Tier 1 (`01_backend_data_cruncher.js`)**: Executes cloud masking, thermal conversion, NDVI inversion, hybrid normalization, and physical suitability masking once. Exports a standardized 4-band Float asset (`Nagpur_District_BaseData`) at 10m resolution.
* **Tier 2 (`02_frontend_interactive_dss.js`)**: Loads the pre-computed asset directly. Slider changes only trigger lightweight raster map algebra and zonal reductions, bringing average recalculation latency down to **~1.03s** (~60% speedup).

## 2. Hybrid Normalization Rationale

All three input indicators are scaled to `[0, 1]` before weighted overlay, using different strategies based on their spatial distributions:

* **LST (`Heat_Score`)**: 5th–95th percentile clamping removes extreme thermal outliers (e.g., isolated industrial roofs or residual cloud edges) before linear scaling.
* **NDVI (`Green_Need`)**: 5th–95th percentile clamping followed by inversion (`1 - NDVI_norm`) so barren surfaces map to `1.0` and dense canopy maps to `0.0`.
* **Population (`Pop_Score`)**: Fixed saturation cap of **100 persons per 100m pixel**. Percentile-based scaling fails here because Nagpur District is heavily rural; the 95th percentile falls well below urban densities and saturates almost the entire Nagpur Urban core at `1.0`.

## 3. Physical Suitability Masking

Priority scores are only evaluated on actionable surfaces using a Boolean `OR` mask:

* **Ground space**: ESA WorldCover v200 (10m) classes for Shrubland (`20`), Grassland (`30`), and Bare/Sparse Vegetation (`60`).
* **Rooftop space**: Google Open Buildings v3 polygons filtered to `confidence > 0.70` and rasterized to `10m`.

## 4. Threshold Sensitivity (`S > 0.60`)

Under baseline weights `5:3:2` (Heat:Canopy:Population), sensitivity testing across cutoffs (`0.50`, `0.60`, and `0.70`) showed that **`S > 0.60`** best isolates the convergence of extreme heat (`LST > 46°C`), low vegetation (`NDVI < 0.20`), and elevated human exposure without over-fragmenting urban wards or over-classifying rural fallow land.
