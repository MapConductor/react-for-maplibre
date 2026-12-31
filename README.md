English | [日本語](https://github.com/MapConductor/react-for-maplibre/blob/main/README.ja.md) | [Español (Latinoamérica)](https://github.com/MapConductor/react-for-maplibre/blob/main/README.es-419.md)

# @mapconductor/react-for-maplibre

MapLibre GL JS provider for the MapConductor React SDK. Renders a MapLibre map
through MapConductor's provider-independent camera, marker, and overlay API, so
the same application code can also run on Google Maps, Mapbox, Leaflet,
OpenLayers, ArcGIS, Cesium, or HERE.

## Demo

[![Store map sample on MapLibre](https://raw.githubusercontent.com/MapConductor/react-for-maplibre/main/docs/images/demo.jpg)](https://demo-react.mapconductor.com/maplibre/map/en)

Open it in the [live demo](https://demo-react.mapconductor.com/maplibre/map/en): the same store map runs on every provider, and the page switches between them. The code, cut down to three stores:

```tsx
import { useMemo, useState } from 'react';
import {
  createGeoPoint,
  createMapCameraPosition,
  createMarkerState,
  type MarkerState,
} from '@mapconductor/js-sdk-core';
import { InfoBubble, Markers } from '@mapconductor/js-sdk-react';
import { MapLibreDesign, MapLibreMapView2D, useMapLibreViewState } from '@mapconductor/react-for-maplibre';
import '@mapconductor/react-for-maplibre/style.css';

const STORES = [
  { id: 'waikiki', name: 'Waikiki', latitude: 21.2793, longitude: -157.8292 },
  { id: 'kailua', name: 'Kailua', latitude: 21.3972, longitude: -157.7394 },
  { id: 'haleiwa', name: 'Haleiwa', latitude: 21.5928, longitude: -158.1034 },
];

const INITIAL_CAMERA = createMapCameraPosition({
  position: createGeoPoint({ latitude: 21.38, longitude: -157.93 }),
  zoom: 10,
});

export default function App() {
  const mapViewState = useMapLibreViewState({
    mapDesignType: MapLibreDesign.OsmBrightJa,
    cameraPosition: INITIAL_CAMERA,
  });
  const [selected, setSelected] = useState<MarkerState | null>(null);
  const markers = useMemo(
    () =>
      STORES.map(store =>
        createMarkerState({
          id: store.id,
          position: createGeoPoint({ latitude: store.latitude, longitude: store.longitude }),
          extra: store,
          onClick: marker => setSelected(marker),
        }),
      ),
    [],
  );

  return (
    <div style={{ width: '100%', height: '100vh' }}>
      <MapLibreMapView2D state={mapViewState} onMapClick={() => setSelected(null)}>
        <Markers states={markers} />
        {selected && (
          <InfoBubble marker={selected}>
            <strong>{(selected.extra as (typeof STORES)[number]).name}</strong>
          </InfoBubble>
        )}
      </MapLibreMapView2D>
    </div>
  );
}
```

## Installation

```shell
npm install @mapconductor/react-for-maplibre
```

`@mapconductor/js-sdk-core` and `@mapconductor/js-sdk-react` (used for markers and
other shared components) are installed automatically as dependencies. Your
code imports from both directly, so with pnpm's strict (isolated)
`node_modules` — or whenever you prefer to declare everything you import —
install them explicitly instead:

```shell
npm install @mapconductor/react-for-maplibre @mapconductor/js-sdk-core @mapconductor/js-sdk-react
```

`maplibre-gl` (v6.17 or later) is a peer dependency: npm 7+ installs it for
you, and you can pin whichever 6.x version your app needs. No API key is
required for the built-in OpenStreetMap Japan styles.

## Web Worker (MapLibre GL JS v6)

Nothing to set up. MapLibre's Web Worker must be the same version as MapLibre
itself — they exchange tile data in an internal format that changes between
minor releases — and it is loaded from a URL that no bundler can resolve on its
own. When the first map is created, this package finds the worker inside the
`maplibre-gl` you installed and registers it, so the two always match, whichever
version you pin.

Checked with Vite, webpack, Rspack and Next.js (Turbopack and webpack), in dev
and in production builds.

If that lookup fails, the package falls back to a worker bundled at its own
build time and says so in the console, because a worker of another version can
stop the map from drawing. **To serve the worker from your own URL** — a shared
CDN, or a setup where the lookup fails — call `setMapLibreWorkerUrl(url)` with
the URL of `maplibre-gl/dist/maplibre-gl-worker.mjs` before the first map; the
lookup is then skipped.

If the worker fails to load, MapLibre does not raise an error — the map renders
its background and no tiles ever arrive. A network panel with zero `.pbf`
requests is the symptom to look for.

![](https://raw.githubusercontent.com/MapConductor/react-for-maplibre/main/docs/images/hello-map.jpg)

## Hello Map tutorial

The simplest possible map app, built with MapConductor + MapLibre: click the
marker and a "Hello, MapConductor" bubble pops up. You can build it in the 5
steps below. It uses MapLibre, which needs no API key, so you can copy-paste and
it just works.

### Step 1: Create a React project

Create a React + TypeScript project with Vite.

```shell
npm create vite@latest hello-map -- --template react-ts
cd hello-map
npm install
npm run dev
```

### Step 2: Install MapConductor (MapLibre)

Install the package needed to show a map. We use MapLibre here, but you can use
other map modules too.

```shell
npm install @mapconductor/react-for-maplibre
```

- `@mapconductor/react-for-maplibre` — components / hooks for MapLibre
- `@mapconductor/js-sdk-react` / `@mapconductor/js-sdk-core` are installed
  automatically as dependencies.

### Step 3: Show the map

Create the map state with `useMapLibreViewState` and render it with
`<MapLibreMapView>`. Don't forget the style CSS import. Give the outer element a
height to make it full-screen.

```tsx
import {
  MapLibreDesign,
  MapLibreMapView,
  useMapLibreViewState,
} from '@mapconductor/react-for-maplibre';
import '@mapconductor/react-for-maplibre/style.css';
import { createGeoPoint, createMapCameraPosition } from '@mapconductor/js-sdk-core';

const TOKYO = createGeoPoint({ latitude: 35.6812, longitude: 139.7671 });
const INITIAL_CAMERA = createMapCameraPosition({ position: TOKYO, zoom: 14 });

export default function App() {
  const mapViewState = useMapLibreViewState({
    mapDesignType: MapLibreDesign.OsmBright,
    cameraPosition: INITIAL_CAMERA,
  });

  return (
    <div style={{ width: '100vw', height: '100vh' }}>
      <MapLibreMapView state={mapViewState} />
    </div>
  );
}
```

### Step 4: Place a marker

Create the marker state with `createMarkerState` and register it with
`<Marker>`. Write overlays as **child elements** of the map component.

```tsx
import { useMemo } from 'react';
import { createMarkerState } from '@mapconductor/js-sdk-core';
import { Marker } from '@mapconductor/js-sdk-react';

// ...inside App...
const marker = useMemo(
  () => createMarkerState({ id: 'hello', position: TOKYO }),
  [],
);

// ...inside return...
<MapLibreMapView state={mapViewState}>
  <Marker state={marker} />
</MapLibreMapView>
```

### Step 5: Show an InfoBubble on click

Track the selected state with `useState`, set it to true in the marker's
`onClick`, and render `<InfoBubble>` only while selected. This is the finished
app.

```tsx
import { useMemo, useState } from 'react';
import {
  MapLibreDesign,
  MapLibreMapView,
  useMapLibreViewState,
} from '@mapconductor/react-for-maplibre';
import '@mapconductor/react-for-maplibre/style.css';
import {
  createGeoPoint,
  createMapCameraPosition,
  createMarkerState,
} from '@mapconductor/js-sdk-core';
import { InfoBubble, Marker } from '@mapconductor/js-sdk-react';

const TOKYO = createGeoPoint({ latitude: 35.6812, longitude: 139.7671 });
const INITIAL_CAMERA = createMapCameraPosition({ position: TOKYO, zoom: 14 });

export default function App() {
  const mapViewState = useMapLibreViewState({
    mapDesignType: MapLibreDesign.OsmBright,
    cameraPosition: INITIAL_CAMERA,
  });

  const [selected, setSelected] = useState(false);

  const marker = useMemo(
    () => createMarkerState({
      id: 'hello',
      position: TOKYO,
      onClick: () => setSelected(true),
    }),
    [],
  );

  return (
    <div style={{ width: '100vw', height: '100vh' }}>
      <MapLibreMapView state={mapViewState} onMapClick={() => setSelected(false)}>
        <Marker state={marker} />
        {selected && (
          <InfoBubble marker={marker}>
            <div style={{ padding: '8px 12px', fontWeight: 600 }}>
              Hello, MapConductor
            </div>
          </InfoBubble>
        )}
      </MapLibreMapView>
    </div>
  );
}
```

### Key points

- Coordinates, cameras and markers are created with `js-sdk-core` functions
  (**provider-independent**).
- The map component and hooks come from `react-for-maplibre`
  (**provider-specific**).
- Write overlays as **child elements** of the map component.
- Control show / hide with React `useState`.

## Related packages

- [`@mapconductor/js-sdk-core`](https://github.com/mapconductor/js-sdk-core) — geometry, camera, and state primitives
- [`@mapconductor/js-sdk-react`](https://github.com/mapconductor/js-sdk-react) — shared `Marker`, `Markers`, shapes, and info bubbles
