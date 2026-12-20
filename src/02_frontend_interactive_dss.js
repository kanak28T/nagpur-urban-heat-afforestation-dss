// ============================================================================
// TIER 2: INTERACTIVE MULTI-CRITERIA DECISION SUPPORT SYSTEM (DSS)
// ============================================================================

// 1. LOAD PRE-COMPUTED ASSET & ADMINISTRATIVE BOUNDARIES
// Replace asset paths below with your own GEE Asset IDs
var baseData = ee.Image('users/YOUR_USERNAME/Nagpur_District_BaseData');
var mahaTehsils = ee.FeatureCollection('users/YOUR_USERNAME/MAHARASHTRA_SUBDISTRICTS');
var nagpurTehsils = mahaTehsils.filter(ee.Filter.eq('dtname', 'Nagpur'));

var heatScore = baseData.select('Heat_Score');
var greenNeed = baseData.select('Green_Need');
var popScore  = baseData.select('Pop_Score');
var plantMask = baseData.select('Suitability_Mask');

// 2. SPLIT-SCREEN UI LAYOUT
ui.root.clear();

var mainMap = ui.Map();
mainMap.setCenter(79.0882, 21.1458, 9);
ui.root.add(mainMap);

var tehsilOutline = ee.Image().byte().paint({
  featureCollection: nagpurTehsils,
  color: 0,
  width: 2
});
mainMap.addLayer(tehsilOutline, {palette: ['#000000']}, 'Tehsil Boundaries', true, 1.0);

var leftPane = ui.Panel({
  style: {width: '460px', padding: '15px', backgroundColor: '#ffffff'}
});
leftPane.add(ui.Label('District Policy Priority: Tehsil Rankings', {
  fontWeight: 'bold', fontSize: '18px', color: '#1a1a1a'
}));
leftPane.add(ui.Label(
  'Ranks sub-districts by relative critical afforestation need (% of actionable plantable space).',
  {color: '#555555', fontSize: '12px'}
));
leftPane.add(ui.Label('Set MCDA weights on the right and click "Calculate Priority Map".', {
  color: '#8b0000', fontSize: '12px'
}));
ui.root.insert(0, leftPane);

// Floating Weight Control Panel
var controlPanel = ui.Panel({
  style: {width: '320px', position: 'bottom-right', padding: '15px'}
});
controlPanel.add(ui.Label('Interactive MCDA Weightings', {
  fontWeight: 'bold', fontSize: '15px', color: '#1b5e20'
}));

function buildWeightSlider(labelText, defaultVal) {
  var label = ui.Label(labelText, {fontWeight: 'bold', fontSize: '12px'});
  var slider = ui.Slider({
    min: 0, max: 10, value: defaultVal, step: 1,
    style: {width: '90%', margin: '0 0 10px 10px'}
  });
  return {panel: ui.Panel([label, slider]), slider: slider};
}

var wHeat  = buildWeightSlider('1. Land Surface Temperature (LST) Weight', 5);
var wGreen = buildWeightSlider('2. Canopy Deficit (Inverted NDVI) Weight', 3);
var wPop   = buildWeightSlider('3. Population Exposure Weight', 2);
controlPanel.add(wHeat.panel).add(wGreen.panel).add(wPop.panel);

// Colorbar Legend
controlPanel.add(ui.Thumbnail({
  image: ee.Image.pixelLonLat().select(0),
  params: {
    bbox: [0, 0, 1, 0.1], dimensions: '100x10', format: 'png',
    min: 0, max: 1, palette: ['#4575b4', '#ffffbf', '#d73027']
  },
  style: {stretch: 'horizontal', margin: '10px 8px 0px 8px', maxHeight: '14px'}
}));
controlPanel.add(ui.Panel({
  widgets: [
    ui.Label('Low (0.2)', {fontSize: '10px', color: 'gray'}),
    ui.Label('', {stretch: 'horizontal'}),
    ui.Label('Critical (> 0.6)', {fontSize: '10px', color: '#d73027', fontWeight: 'bold'})
  ],
  layout: ui.Panel.Layout.flow('horizontal'),
  style: {margin: '0px 8px'}
}));

// 3. MCDA COMPUTATION & ZONAL RANKING ENGINE
var runButton = ui.Button({
  label: 'Calculate Priority Map',
  style: {stretch: 'horizontal', color: 'darkgreen'}
});

runButton.onClick(function() {
  var rawHeat  = wHeat.slider.getValue();
  var rawGreen = wGreen.slider.getValue();
  var rawPop   = wPop.slider.getValue();
  var total    = rawHeat + rawGreen + rawPop;
  if (total === 0) return;

  // Dynamic Sum-to-1 Weight Normalization
  var w1 = rawHeat / total;
  var w2 = rawGreen / total;
  var w3 = rawPop / total;

  var compositePriority = heatScore.multiply(w1)
    .add(greenNeed.multiply(w2))
    .add(popScore.multiply(w3));

  var finalPriority = compositePriority.updateMask(plantMask).rename('Priority');

  mainMap.layers().forEach(function(layer) {
    if (layer.getName() === 'Target Afforestation Zones') mainMap.remove(layer);
  });
  mainMap.addLayer(
    finalPriority,
    {min: 0.2, max: 0.8, palette: ['#4575b4', '#ffffbf', '#d73027'], opacity: 0.65},
    'Target Afforestation Zones'
  );

  // Zonal Statistics (Critical Priority > 0.60)
  leftPane.widgets().set(2, ui.Label('Computing tehsil-level statistics...', {color: 'gray'}));

  var criticalLayer  = finalPriority.gt(0.60).rename('Critical_Need');
  var plantableLayer = plantMask.rename('Total_Plantable');
  var combinedLayers = criticalLayer.addBands(plantableLayer);

  var tehsilStats = combinedLayers.reduceRegions({
    collection: nagpurTehsils,
    reducer: ee.Reducer.sum(),
    scale: 10,
    tileScale: 4
  });

  var processedStats = tehsilStats.map(function(feature) {
    var criticalPixels = ee.Number(feature.get('Critical_Need'));
    var totalPixels    = ee.Number(feature.get('Total_Plantable'));
    var criticalSqKm   = criticalPixels.multiply(100).divide(1e6);
    var totalSqKm      = totalPixels.multiply(100).divide(1e6);
    var relativePct    = ee.Algorithms.If(
      totalPixels.gt(0),
      criticalPixels.divide(totalPixels).multiply(100),
      0
    );
    return feature.set('Area_SqKm', criticalSqKm)
                  .set('Total_Plantable_SqKm', totalSqKm)
                  .set('Relative_Critical_Pct', relativePct);
  }).sort('Relative_Critical_Pct', false);

  print('Tehsil Priority Summary:',
        processedStats.select(['sdtname', 'Area_SqKm', 'Total_Plantable_SqKm', 'Relative_Critical_Pct']));

  var priorityChart = ui.Chart.feature.byFeature({
    features: processedStats,
    xProperty: 'sdtname',
    yProperties: ['Relative_Critical_Pct']
  })
  .setChartType('BarChart')
  .setOptions({
    hAxis: {
      title: 'Relative Critical Need (% of Available Plantable Space)',
      minValue: 0,
      maxValue: 100,
      titleTextStyle: {fontSize: 12, italic: false, bold: true}
    },
    vAxis: {
      title: 'Tehsil (Sub-district)',
      textStyle: {fontSize: 11},
      titleTextStyle: {fontSize: 12, italic: false, bold: true}
    },
    colors: ['#d73027'],
    legend: {position: 'none'},
    height: 540,
    chartArea: {left: '30%', width: '65%', top: 20, height: '85%'}
  });

  leftPane.widgets().set(2, priorityChart);

  // Bi-Directional Chart-to-Map Navigation
  priorityChart.onClick(function(tehsilName) {
    if (!tehsilName) return;
    var selectedTehsil = nagpurTehsils.filter(ee.Filter.eq('sdtname', tehsilName));
    mainMap.centerObject(selectedTehsil, 11);

    mainMap.layers().forEach(function(layer) {
      if (layer.getName() === 'Selected Tehsil') mainMap.remove(layer);
    });
    var highlightLayer = ee.Image().byte().paint(selectedTehsil, 1, 4);
    mainMap.addLayer(highlightLayer, {palette: ['#00FFFF']}, 'Selected Tehsil');
  });
});

controlPanel.add(runButton);
mainMap.add(controlPanel);
