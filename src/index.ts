export { MapLibreProvider } from './MapLibreProvider';
export { MapLibreViewController } from './MapLibreViewController';
export { MapLibreMapView, MapLibreMapView2D } from './MapLibreView.web';
export { MapLibreDesign } from './MapLibreDesign';
export { MapLibreViewState, useMapLibreViewState } from './MapLibreViewState';
export type { MapLibreMapDesignType } from './MapLibreDesign';
export type { MapLibreViewStateInterface } from './MapLibreViewState';
export type { MapLibreConfig } from './MapLibreProvider';
export type { MapLibreMapViewProps } from './MapLibreView.web';
export { ZoomAltitudeConverter } from './zoom/ZoomAltitudeConverter';

// MapLibre GL JS v6 ships ESM-only and loads its Web Worker from a real URL, which
// no bundler can resolve on its own (see workerBootstrap.ts). The worker of the
// installed maplibre-gl is found and registered automatically when the first map
// is created, so no setup is required, and the worker always matches the version
// the app installed.
//
// This override remains for consumers who would rather serve the worker from their
// own URL — a shared CDN, or a setup where the automatic lookup fails and the
// console says so. Call it before creating the first map; once set, the lookup is
// skipped.
export { setWorkerUrl as setMapLibreWorkerUrl } from 'maplibre-gl';
