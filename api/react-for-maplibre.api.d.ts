import { MapLibreViewStateInterface } from '@mapconductor/js-for-maplibre';
export { MapLibreConfig, MapLibreDesign, MapLibreMapDesignType, MapLibreProvider, MapLibreViewController, ZoomAltitudeConverter } from '@mapconductor/js-for-maplibre';
import React from 'react';
import { MapViewBaseProps, GeoRectBounds, MarkerTilingOptions, PolylineTilingOptions, CircleTilingOptions, PolygonTilingOptions, MapProjection } from '@mapconductor/js-sdk-core';
export { useMapLibreViewState } from './state.js';
export { setWorkerUrl as setMapLibreWorkerUrl } from 'maplibre-gl';
export { MapLibreViewState, MapLibreViewStateInterface } from '@mapconductor/js-for-maplibre/state';

interface MapLibreMapViewProps extends MapViewBaseProps<MapLibreViewStateInterface> {
    maxZoom?: number;
    minZoom?: number;
    /** Restricts panning/zooming so the viewport cannot leave this rectangle. */
    restrictBounds?: GeoRectBounds;
    containerStyle?: React.CSSProperties;
    onError?: (error: Error) => void;
    children?: React.ReactNode;
    markerTilingOptions?: MarkerTilingOptions;
    /**
     * When to draw polylines as raster tiles ({@link PolylineTilingOptions.Default} if omitted).
     * Read when the map is created; a later value applies from the next time the polylines are
     * handed to the map.
     */
    polylineTilingOptions?: PolylineTilingOptions;
    /**
     * When to draw circles as raster tiles ({@link CircleTilingOptions.Default} if omitted).
     * Read when the map is created; a later value applies from the next time the circles are
     * handed to the map.
     */
    circleTilingOptions?: CircleTilingOptions;
    /** When to draw polygons as raster tiles. Read once, when the map is created. */
    polygonTilingOptions?: PolygonTilingOptions;
    /**
     * 投影法。省略時は 3D 版が Globe、2D 版が Mercator。
     * android-sdk / ios-sdk の `projection: MapProjection` と同じ役割で、
     * 変更すると実行時に切り替わる。
     */
    projection?: MapProjection;
}
declare function MapLibreMapView(props: MapLibreMapViewProps): React.JSX.Element;
declare function MapLibreMapView2D(props: MapLibreMapViewProps): React.JSX.Element;

export { MapLibreMapView, MapLibreMapView2D };
export type { MapLibreMapViewProps };
