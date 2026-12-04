import * as maplibregl from 'maplibre-gl';
import {
  CircleManager,
  MapProjection,
  MapProvider,
  MarkerManager,
  MarkerTilingOptions, PolylineTiler, PolylineTilingOptions, CircleTiler, CircleTilingOptions,
  PolygonTiler,
  PolygonTilingOptions,
  PolygonManager,
  PolylineManager,
  type GeoRectBounds,
  type MapConfig,
  type MapViewControllerInterface,
  withRasterHeaderTransform,
} from '@mapconductor/js-sdk-core';
import { MapLibreViewController } from './MapLibreViewController';
import { ZoomAltitudeConverter } from './zoom/ZoomAltitudeConverter';
import { toCameraPosition } from './MapCameraPosition';
import { MapLibreMapViewHolder } from './MapLibreMapViewHolder';
import { MapLibreMarkerController } from './marker/MapLibreMarkerController';
import { MapLibreMarkerEventController } from './marker/MapLibreMarkerEventController';
import { MapLibreMarkerOverlayRenderer } from './marker/MapLibreMarkerOverlayRenderer';
import { MarkerLayer, type MapLibreActualMarker } from './marker/MarkerLayer';
import { MarkerDragLayer } from './marker/MarkerDragLayer';
import { MapLibreCircleController } from './circle/MapLibreCircleController';
import { MapLibreCircleLayer, type MapLibreActualCircle } from './circle/MapLibreCircleLayer';
import { MapLibreCircleOverlayRenderer } from './circle/MapLibreCircleOverlayRenderer';
import { MapLibrePolylineController } from './polyline/MapLibrePolylineController';
import { MapLibrePolylineLayer, type MapLibreActualPolyline } from './polyline/MapLibrePolylineLayer';
import { MapLibrePolylineOverlayRenderer } from './polyline/MapLibrePolylineOverlayRenderer';
import { MapLibrePolygonController } from './polygon/MapLibrePolygonController';
import { MapLibrePolygonLayer, type MapLibreActualPolygon } from './polygon/MapLibrePolygonLayer';
import { MapLibrePolygonOverlayRenderer } from './polygon/MapLibrePolygonOverlayRenderer';
import { MapLibreGroundImageController } from './groundimage/MapLibreGroundImageController';
import { MapLibreGroundImageOverlayRenderer } from './groundimage/MapLibreGroundImageOverlayRenderer';
import { MapLibreRasterLayerController } from './raster/MapLibreRasterLayerController';
import { MapLibreRasterLayerOverlayRenderer } from './raster/MapLibreRasterLayerOverlayRenderer';
import { ensureMapLibreWorker } from './workerBootstrap';

export interface MapLibreConfig extends MapConfig {
  style?: string | maplibregl.StyleSpecification;
  maxZoom?: number;
  minZoom?: number;
  /** Restricts panning/zooming so the viewport cannot leave this rectangle. */
  restrictBounds?: GeoRectBounds;
  projection?: MapProjection;
  markerTilingOptions?: MarkerTilingOptions;
  /**
   * When to draw polylines as raster tiles; {@link PolylineTilingOptions.Default} if omitted.
   * The controller's `setPolylineTilingOptions` replaces it later.
   */
  polylineTilingOptions?: PolylineTilingOptions;
  /**
   * When to draw circles as raster tiles; {@link CircleTilingOptions.Default} if omitted.
   * The controller's `setCircleTilingOptions` replaces it later.
   */
  circleTilingOptions?: CircleTilingOptions;
  /** When to draw polygons as raster tiles; {@link PolygonTilingOptions.Default} if omitted. */
  polygonTilingOptions?: PolygonTilingOptions;
}

function toLngLatBounds(bounds: GeoRectBounds | undefined): maplibregl.LngLatBoundsLike | undefined {
  if (!bounds?.southWest || !bounds.northEast) return undefined;
  return [
    [bounds.southWest.longitude, bounds.southWest.latitude],
    [bounds.northEast.longitude, bounds.northEast.latitude],
  ];
}

// Sentinel used to silently cancel initialization when destroy() is called before load.
// Distinct from real errors so callers can ignore it without swallowing actual failures.
const DESTROYED_BEFORE_LOAD = Symbol('DESTROYED_BEFORE_LOAD');

/**
 * MapLibre provider implementation
 */
export class MapLibreProvider extends MapProvider {
  // Track map separately from controller so destroy() works even during async init
  private map: maplibregl.Map | null = null;
  // Bumped by destroy(), so an initialize() still waiting for the worker can tell
  // that it was cancelled. A boolean would not do: StrictMode destroys the
  // provider and initializes the same instance again.
  private generation = 0;

  async initialize(config: MapLibreConfig): Promise<MapViewControllerInterface> {
    if (this.controller) {
      return this.controller;
    }

    // worker の登録。maplibre は最初の地図を作った時点でワーカープールを
    // 立ち上げるので、それより前に URL が入っている必要がある。import 時の副作用に
    // していないのは、SSR 時に評価される位置を避けるため。
    const generation = this.generation;
    await ensureMapLibreWorker();
    // 待っているあいだに destroy() されていたら、地図を作らずに抜ける。
    if (generation !== this.generation) {
      throw DESTROYED_BEFORE_LOAD;
    }

    const container =
      typeof config.container === 'string'
        ? document.getElementById(config.container)
        : config.container;

    if (!container) {
      throw new Error('Container element not found');
    }

    const initialCamera = config.initCameraPosition ? toCameraPosition(config.initCameraPosition) : null;
    const map = new maplibregl.Map({
      container,
      style: config.style || 'https://demotiles.maplibre.org/style.json',
      center: initialCamera?.center ?? [0, 0],
      zoom: initialCamera?.zoom ?? ZoomAltitudeConverter.googleZoomToMaplibreZoom(10),
      bearing: initialCamera?.bearing ?? 0,
      pitch: initialCamera?.tilt ?? 0,
      maxZoom: config.maxZoom !== undefined ? ZoomAltitudeConverter.googleZoomToMaplibreZoom(config.maxZoom) : undefined,
      minZoom: config.minZoom !== undefined ? ZoomAltitudeConverter.googleZoomToMaplibreZoom(config.minZoom) : undefined,
      maxBounds: toLngLatBounds(config.restrictBounds),
      ...config.options,
      // RasterLayer の extraHeaders をタイル要求に載せる唯一の口。maplibre-gl は
      // transformRequest を生成時にしか受け取らないので、地図を作る側で必ず差しておく
      // （あとから setTransformRequest で入れ替えると、利用者が渡したものを消してしまう）。
      // spread のあとに置いているのは、利用者指定を上書きするためではなく包むため。
      transformRequest: withRasterHeaderTransform(config.options?.transformRequest),
    } as maplibregl.MapOptions);
    // paddings are applied by the controller (camera-centre shift) on its first move, not as MapLibre padding.

    // Track map immediately so destroy() can remove it even before load fires
    this.map = map;

    await new Promise<void>((resolve, reject) => {
      map.once('load', () => {
        map.setProjection({
          type: config.projection === MapProjection.Globe ? 'globe' : 'mercator',
        });
        resolve();
      });
      // If destroy() is called before load fires, reject with the sentinel so the
      // caller can distinguish an intentional cleanup from an unexpected error.
      map.once('remove', () => reject(DESTROYED_BEFORE_LOAD));
    });

    // If destroy() was called during initialization, bail out silently
    if (!this.map) {
      throw DESTROYED_BEFORE_LOAD;
    }

    const holder = new MapLibreMapViewHolder(map.getContainer(), map);
    // Rely solely on styleReady rather than also calling isStyleLoaded() here.
    // isStyleLoaded() can return false transiently while MapLibre processes an
    // addLayer/addSource call, which would incorrectly block overlay resync.
    const styleReadyRef = { current: true };
    const canEditStyle = () => styleReadyRef.current;
    const markerController = getMarkerController(holder, canEditStyle, config);
    const markerEventController = new MapLibreMarkerEventController(markerController);
    const circleController = getCircleController(holder, canEditStyle);
    const polylineController = getPolylineController(holder, canEditStyle);
    // Many polylines are drawn as tiles by the tile service worker and shown as one raster
    // layer (the view controller mounts it); taps still resolve against the original paths.
    polylineController.tiler = new PolylineTiler(config.polylineTilingOptions ?? PolylineTilingOptions.Default);
    // Many circles are drawn as tiles too, shown as one raster layer at the bottom of the circle
    // band (the view controller mounts it); taps still resolve against the original circles.
    circleController.tiler = new CircleTiler(config.circleTilingOptions ?? CircleTilingOptions.Default);
    const polygonController = getPolygonController(holder, canEditStyle);
    // Many polygons are drawn as tiles by the tile service worker and shown as one raster
    // layer (the view controller mounts it); taps still resolve against the original shapes.
    polygonController.tiler = new PolygonTiler(config.polygonTilingOptions ?? PolygonTilingOptions.Default);
    const groundImageController = getGroundImageController(holder, canEditStyle);
    const rasterLayerController = getRasterLayerController(holder, canEditStyle);

    this.controller = new MapLibreViewController(
      holder,
      markerController,
      markerEventController,
      circleController,
      polylineController,
      polygonController,
      groundImageController,
      rasterLayerController,
      styleReadyRef,
      config.initCameraPosition?.tilt ?? null,
      config.projection ?? MapProjection.Mercator,
    );
    return this.controller;
  }

  destroy(): void {
    this.generation += 1;
    if (this.controller) {
      this.controller.destroy();
      this.controller = null;
    } else if (this.map) {
      // Map was created but controller hasn't been set yet (load not fired)
      this.map.remove();
    }
    this.map = null;
  }

  /** Returns true if the rejection was caused by an intentional destroy() call. */
  static isDestroyedBeforeLoad(error: unknown): boolean {
    return error === DESTROYED_BEFORE_LOAD;
  }
}

function getMarkerController(
  holder: MapLibreMapViewHolder,
  canEditStyle: () => boolean,
  config: MapLibreConfig,
): MapLibreMarkerController {
  const markerManager = MarkerManager.defaultManager<MapLibreActualMarker>();
  const markerLayer = new MarkerLayer({
    holder,
    canEditStyle,
    sourceId: 'mc-markers',
    layerId: 'mc-marker-layer',
  });
  const dragLayer = new MarkerDragLayer({
    holder,
    canEditStyle,
    sourceId: 'mc-marker-drag',
    layerId: 'mc-marker-drag-layer',
  });
  const renderer = new MapLibreMarkerOverlayRenderer({
    holder,
    markerManager,
    markerLayer,
    dragLayer,
  });
  return new MapLibreMarkerController(holder, renderer, config.markerTilingOptions);
}

function getCircleController(
  holder: MapLibreMapViewHolder,
  canEditStyle: () => boolean,
): MapLibreCircleController {
  const circleManager = new CircleManager<MapLibreActualCircle>();
  const layer = new MapLibreCircleLayer({ holder, canEditStyle });
  const renderer = new MapLibreCircleOverlayRenderer({ layer, circleManager, holder });
  return new MapLibreCircleController(renderer);
}

function getPolylineController(
  holder: MapLibreMapViewHolder,
  canEditStyle: () => boolean,
): MapLibrePolylineController {
  const polylineManager = new PolylineManager<MapLibreActualPolyline>();
  const layer = new MapLibrePolylineLayer({ holder, canEditStyle });
  const renderer = new MapLibrePolylineOverlayRenderer({ layer, polylineManager, holder });
  return new MapLibrePolylineController(renderer);
}

function getPolygonController(
  holder: MapLibreMapViewHolder,
  canEditStyle: () => boolean,
): MapLibrePolygonController {
  const polygonManager = new PolygonManager<MapLibreActualPolygon>();
  const layer = new MapLibrePolygonLayer({ holder, canEditStyle });
  const renderer = new MapLibrePolygonOverlayRenderer({ layer, polygonManager, holder });
  return new MapLibrePolygonController(renderer);
}

function getGroundImageController(
  holder: MapLibreMapViewHolder,
  canEditStyle: () => boolean,
): MapLibreGroundImageController {
  const renderer = new MapLibreGroundImageOverlayRenderer({ holder, canEditStyle });
  return new MapLibreGroundImageController(renderer);
}

function getRasterLayerController(
  holder: MapLibreMapViewHolder,
  canEditStyle: () => boolean,
): MapLibreRasterLayerController {
  const renderer = new MapLibreRasterLayerOverlayRenderer(holder, canEditStyle);
  return new MapLibreRasterLayerController(renderer);
}
