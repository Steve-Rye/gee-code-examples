/**
 * Landsat 5 Collection 2 Level-2 NDVI 30 m 最简示例。
 *
 * 输入：GEE Code Editor 中手绘并命名为 geometry 的研究区，以及下方五个配置变量。
 * 输出：地图中的单波段 NDVI 预览，以及 Tasks 面板中的 30 m 单波段 GeoTIFF 导出任务。
 * 配置：修改研究区、日期、单景云量上限或合成方式后，在 GEE Code Editor 点击 Run。
 *
 * GEE Code Editor：打开 https://code.earthengine.google.com/，新建脚本，粘贴本文件并点击 Run。
 * 本地语法检查（仓库根目录）：node --check landsat-ndvi-30m/landsat5_ndvi_30m.js
 */

var roi = geometry; // 在地图中手绘研究区，保持对象名称为 geometry
var startDate = '2024-05-01'; // 起始日期，格式 YYYY-MM-DD
var endDate = '2024-10-01'; // 结束日期，格式 YYYY-MM-DD
var maxSceneCloud = 100; // 单景元数据云量上限，0-100；100 表示不按此条件筛选
var compositeMethod = 'median'; // 合成方式：'mean'、'median'、'max'、'min'

var endDateExclusive = ee.Date(endDate).advance(1, 'day');

function maskAndAddNdvi(image) {
  var qa = image.select('QA_PIXEL');
  var validPixels = qa.bitwiseAnd(1 << 0).eq(0)
    .and(qa.bitwiseAnd(1 << 1).eq(0))
    .and(qa.bitwiseAnd(1 << 2).eq(0))
    .and(qa.bitwiseAnd(1 << 3).eq(0))
    .and(qa.bitwiseAnd(1 << 4).eq(0))
    .and(qa.bitwiseAnd(1 << 5).eq(0));
  var surfaceReflectance = image.select(['SR_B3', 'SR_B4'])
    .multiply(0.0000275)
    .add(-0.2);
  var ndvi = surfaceReflectance.normalizedDifference(['SR_B4', 'SR_B3'])
    .rename('NDVI');
  return ndvi.updateMask(validPixels).copyProperties(image, image.propertyNames());
}

var collection = ee.ImageCollection('LANDSAT/LT05/C02/T1_L2')
  .filterBounds(roi)
  .filterDate(startDate, endDateExclusive);

if (maxSceneCloud < 100) {
  collection = collection.filter(ee.Filter.lte('CLOUD_COVER', maxSceneCloud));
}

var ndviCollection = collection.map(maskAndAddNdvi);
var composite;

if (compositeMethod === 'mean') {
  composite = ndviCollection.mean();
} else if (compositeMethod === 'median') {
  composite = ndviCollection.median();
} else if (compositeMethod === 'max') {
  composite = ndviCollection.max();
} else if (compositeMethod === 'min') {
  composite = ndviCollection.min();
} else {
  throw new Error("compositeMethod 仅支持 'mean'、'median'、'max'、'min'");
}

var ndviComposite = composite.clip(roi).rename('NDVI');

print('筛选后的影像数量：', collection.size());
Map.centerObject(roi, 9);
Map.addLayer(ndviComposite, {
  min: -0.2,
  max: 0.8,
  palette: ['#8c510a', '#f6e8c3', '#c7eae5', '#01665e']
}, 'Landsat 5 NDVI');

Export.image.toDrive({
  image: ndviComposite,
  description: 'landsat5_ndvi_30m',
  fileNamePrefix: 'landsat5_ndvi_30m',
  region: roi,
  scale: 30,
  maxPixels: 1e13,
  fileFormat: 'GeoTIFF'
});
