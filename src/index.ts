// The map logic (controller, renderers, designs, view state, worker bootstrap)
// is @mapconductor/js-for-maplibre, shared with vue-for-maplibre. This package
// adds the React map view and the useMapLibreViewState hook.
export {
  MapLibreProvider,
  MapLibreViewController,
  MapLibreDesign,
  ZoomAltitudeConverter,
} from '@mapconductor/js-for-maplibre';
export type { MapLibreMapDesignType, MapLibreConfig } from '@mapconductor/js-for-maplibre';
export { MapLibreMapView, MapLibreMapView2D } from './MapLibreView.web';
export { MapLibreViewState, useMapLibreViewState } from './MapLibreViewState';
export type { MapLibreViewStateInterface } from './MapLibreViewState';
export type { MapLibreMapViewProps } from './MapLibreView.web';

// MapLibre GL JS v6 ships ESM-only and loads its Web Worker from a real URL, which
// no bundler can resolve on its own (see js-for-maplibre's workerBootstrap.ts). The worker of the
// installed maplibre-gl is found and registered automatically when the first map
// is created, so no setup is required, and the worker always matches the version
// the app installed.
//
// This override remains for consumers who would rather serve the worker from their
// own URL — a shared CDN, or a setup where the automatic lookup fails and the
// console says so. Call it before creating the first map; once set, the lookup is
// skipped.
export { setWorkerUrl as setMapLibreWorkerUrl } from 'maplibre-gl';
