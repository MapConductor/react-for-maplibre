import { useState } from 'react';
import { useObservedMapViewState } from '@mapconductor/js-sdk-react/internal';
import {
  MapLibreViewState,
  type MapLibreViewStateInterface,
  type MapLibreViewStateParams,
} from '@mapconductor/js-for-maplibre/state';

// The view state itself lives in @mapconductor/js-for-maplibre, shared with
// vue-for-maplibre. Only the React hook stays here.
export { MapLibreViewState };
export type { MapLibreViewStateInterface, MapLibreViewStateParams };

export function useMapLibreViewState(params: MapLibreViewStateParams = {}): MapLibreViewStateInterface {
  const [state] = useState(() => new MapLibreViewState(params));
  useObservedMapViewState(state);
  return state;
}
