// ============================================================================
// TIER 1: BACKEND DATA CRUNCHER & SUITABILITY MASK GENERATOR
// Study Area: Nagpur District, Maharashtra, India
// Output: 4-Band Standardized GEE Asset (Heat_Score, Green_Need, Pop_Score, Suitability_Mask)
// ============================================================================

// 1. DEFINE AREA OF INTEREST (FAO GAUL Level-2)
var gaul = ee.FeatureCollection('FAO/GAUL/2015/level2');
var nagpur = gaul.filter(ee.Filter.eq('ADM2_NAME', 'Nagpur'));
var aoi = nagpur.geometry();

Map.centerObject(aoi, 9);
var boundaryOutline = ee.Image().byte().paint({
  featureCollection: nagpur,
  color: 1,
  width: 2
});
Map.addLayer(boundaryOutline, {palette: ['FF0000']}, 'Nagpur District Boundary');

// 2. LAND SURFACE TEMPERATURE (Landsat 9 Collection 2 Level-2, Pre-Monsoon 2025)
function maskLandsatClouds(image) {
  var qa = image.select('QA_PIXEL');
  var clearMask = qa.bitwiseAnd(parseInt('11111', 2)).eq(0);
  return image.updateMask(clearMask);
}

function computeLSTCelsius(image) {
  var kelvin = image.select('ST_B10').multiply(0.00341802).add(149.0);
  var celsius = kelvin.subtract(273.15).rename('LST_Celsius');
  return image.addBands(celsius);
}

var landsat9 = ee.ImageCollection('LANDSAT/LC09/C02/T1_L2')
  .filterBounds(aoi)
  .filterDate('2025-03-01', '2025-05-31')
  .filter(ee.Filter.lt('CLOUD_COVER', 30))
  .map(maskLandsatClouds)
  .map(computeLSTCelsius);

var lst2025 = landsat9.select('LST_Celsius').median().clip(aoi);

// 3. VEGETATION INDEX (Sentinel-2 SR Harmonized, Pre-Monsoon 2025)
function maskSentinelClouds(image) {
  var scl = image.select('SCL');
  // Exclude cloud shadows (3), medium/high clouds (8, 9), cirrus (10), snow/ice (11)
  // Retain urban dark pixels/asphalt for accurate city surface representation
  var validMask = scl.neq(3)
    .and(scl.neq(8))
    .and(scl.neq(9))
    .and(scl.neq(10))
    .and(scl.neq(11));
  return image.updateMask(validMask);
}

var s2Composite = ee.ImageCollection('COPERNICUS/S2_SR_HARMONIZED')
  .filterBounds(aoi)
  .filterDate('2025-03-01', '2025-05-31')
  .filter(ee.Filter.lt('CLOUDY_PIXEL_PERCENTAGE', 20))
  .map(maskSentinelClouds)
  .median()
  .clip(aoi);

var ndvi2025 = s2Composite.normalizedDifference(['B8', 'B4']).rename('NDVI');

// 4. POPULATION EXPOSURE (WorldPop 100m, 2020 Baseline)
var popData = ee.ImageCollection('WorldPop/GP/100m/pop')
  .filter(ee.Filter.eq('country', 'IND'))
  .filter(ee.Filter.eq('year', 2020))
  .first()
  .clip(aoi);

// 5. HYBRID CRITERIA NORMALIZATION (0 to 1 Scale)
function getPercentiles(image, bandName, geom, scale, lowPct, highPct) {
  var stats = image.select(bandName).reduceRegion({
    reducer: ee.Reducer.percentile([lowPct, highPct]),
    geometry: geom,
    scale: scale,
    maxPixels: 1e9
  });
  return {
    low: ee.Number(stats.get(bandName + '_p' + lowPct)),
    high: ee.Number(stats.get(bandName + '_p' + highPct))
  };
}

// 5a. Heat Score (5th–95th percentile clamping)
var lstBounds = getPercentiles(lst2025, 'LST_Celsius', aoi, 1000, 5, 95);
var heatScore = lst2025
  .clamp(lstBounds.low, lstBounds.high)
  .unitScale(lstBounds.low, lstBounds.high)
  .rename('Heat_Score');

// 5b. Green Need Score (Inverted normalized NDVI: 1 = complete canopy deficit)
var ndviBounds = getPercentiles(ndvi2025, 'NDVI', aoi, 100, 5, 95);
var ndviNorm = ndvi2025
  .clamp(ndviBounds.low, ndviBounds.high)
  .unitScale(ndviBounds.low, ndviBounds.high);
var greenNeed = ee.Image(1).subtract(ndviNorm).rename('Green_Need');

// 5c. Population Exposure Score (Fixed 100 persons/pixel cap to preserve urban core gradients)
var popScore = popData
  .clamp(0, 100)
  .unitScale(0, 100)
  .rename('Pop_Score');

// 6. PHYSICAL SUITABILITY MASK (Ground Open Space OR Rooftop Footprints)
// 6a. Ground Space: ESA WorldCover 2021 (20=Shrubland, 30=Grassland, 60=Bare/Sparse)
var worldCover = ee.ImageCollection('ESA/WorldCover/v200').first().clip(aoi);
var groundSpace = worldCover.eq(20)
  .or(worldCover.eq(30))
  .or(worldCover.eq(60));

// 6b. Roof Space: Google Open Buildings v3 (Confidence > 0.70)
var buildings = ee.FeatureCollection('GOOGLE/Research/open-buildings/v3/polygons')
  .filterBounds(aoi)
  .filter(ee.Filter.gt('confidence', 0.70));

var roofSpace = ee.Image().byte()
  .paint(buildings, 1)
  .unmask(0)
  .clip(aoi)
  .gt(0);

// Combine actionable ground and rooftop zones
var suitabilityMask = groundSpace.or(roofSpace).rename('Suitability_Mask');

// 7. STACK BANDS & EXPORT AS PRE-COMPUTED EARTH ENGINE ASSET
var assetStack = heatScore
  .addBands(greenNeed)
  .addBands(popScore)
  .addBands(suitabilityMask)
  .toFloat();

Map.addLayer(suitabilityMask.selfMask(), {palette: ['2ecc71']}, 'Actionable Ground + Roof Mask', false);

Export.image.toAsset({
  image: assetStack,
  description: 'Nagpur_District_Afforestation_BaseData',
  assetId: 'Nagpur_District_BaseData', // Update with your GEE asset folder path
  region: aoi,
  scale: 10,
  maxPixels: 1e10
});
