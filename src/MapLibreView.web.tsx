import React, { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  MapContext,
  MapViewScope,
  MapServiceRegistryProvider,
  MapViewScopeProvider,
  InfoBubbleOverlay,
  MarkerAnimationLayer,
  MapAttributionOverlay,
  type InfoBubbleEntry,
  createMapContextValue,
} from '@mapconductor/js-sdk-react';
import {
  useMapViewStyle,
  useCameraRestriction,
  useMapUISettings, usePolylineTilingOptions, useCircleTilingOptions,
  useMarkerRenderingSupport,
  useVectorStyleMutationSupport,
} from '@mapconductor/js-sdk-react/internal';
import {
  MapViewBaseProps,
  OverlayCollector,
  MarkerTilingOptions, PolylineTilingOptions, CircleTilingOptions,
  PolygonTilingOptions,
  MapProjection,
  type GeoRectBounds,
  type MapCameraPosition,
  type GeoPoint,
  type MarkerAnimationOverlayEntry,
  type MapViewControllerInterface,
  mapViewStateInternal, BLANK_MAP_STYLE,
  markerIconExtentPx,
} from '@mapconductor/js-sdk-core';
import { VectorStyleAsDesign, VectorStyleSupportKey } from '@mapconductor/js-sdk-core';
import {
  MapLibreDesign,
  MapLibreProvider,
  type MapLibreConfig,
  type MapLibreViewController,
  type MapLibreViewStateInterface,
} from '@mapconductor/js-for-maplibre';
import type { StyleSpecification } from 'maplibre-gl';

export interface MapLibreMapViewProps extends MapViewBaseProps<MapLibreViewStateInterface> {
  // Web-specific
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

interface InternalMapLibreMapViewProps extends MapLibreMapViewProps {
  projection: MapProjection;
}

/**
 * MapLibre React component
 *
 * Note: You must import the MapLibre CSS separately:
 * import '@mapconductor/maplibre/style.css';
 */
function InternalMapLibreMapView({
  state,
  mapStyle,
  onStyleDiagnostics,
  onMapLoaded,
  onMapClick,
  onMapLongClick,
  onCameraMoveStart,
  onCameraMove,
  onCameraMoveEnd,
  maxZoom,
  minZoom,
  restrictBounds,
  cameraRestriction,
  projection,
  className,
  containerStyle,
  onError,
  children,
  markerTilingOptions,
  polylineTilingOptions,
  circleTilingOptions,
  polygonTilingOptions,
}: InternalMapLibreMapViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [provider] = useState(() => new MapLibreProvider());
  const [scope] = useState(() => new MapViewScope());
  const [controller, setController] = useState<MapViewControllerInterface | null>(null);

  // 地図の見た目。何が起きるかはこのバックエンドが宣言した能力で決まるので、
  // ここにプロバイダ固有の分岐は無い。android-sdk の `MapViewStyleEffect`、
  // ios-sdk の `MapViewStyleHost` と同じ役目。
  useMapViewStyle(state, controller, mapStyle, onStyleDiagnostics);
  const [isReady, setIsReady] = useState(false);
  // `onMapLoaded` と同じ瞬間を「値」として持つ。イベントを取り逃した後から
  // マウントした子（examples の Three.js overlay 等）も読めるようにするため。
  const [isLoaded, setIsLoaded] = useState(false);
  const bridgeUnsubs = useRef<(() => void)[]>([]);
  const typedControllerRef = useRef<MapLibreViewController | null>(null);
  const [bubbleEntries, setBubbleEntries] = useState<InfoBubbleEntry[]>([]);
  const [animationEntries, setAnimationEntries] = useState<MarkerAnimationOverlayEntry[]>([]);
  const [cameraTick, setCameraTick] = useState(0);

  // Keep latest callbacks in refs to avoid stale closures without re-running the effect
  const onMapLoadedRef = useRef(onMapLoaded);
  const onMapClickRef = useRef(onMapClick);
  const onMapLongClickRef = useRef(onMapLongClick);
  const onCameraMoveStartRef = useRef(onCameraMoveStart);
  const onCameraMoveRef = useRef(onCameraMove);
  const onCameraMoveEndRef = useRef(onCameraMoveEnd);
  onMapLoadedRef.current = onMapLoaded;
  onMapClickRef.current = onMapClick;
  onMapLongClickRef.current = onMapLongClick;
  onCameraMoveStartRef.current = onCameraMoveStart;
  onCameraMoveRef.current = onCameraMove;
  onCameraMoveEndRef.current = onCameraMoveEnd;

  // Initialize map
  useEffect(() => {
    if (!containerRef.current) return;

    // The design the map is created with. One set while the map loads --
    // a vector style handed over the moment a layer mounts -- has no
    // controller to go to yet, and is applied once there is one.
    const createdWith = state.mapDesignType;

    // `None` is handed over as the style object: mapbox-gl rejects a `data:`
    // style URL (it goes through its own request path, not fetch).
    const style =
      state.mapDesignType.id === MapLibreDesign.None.id
        ? (BLANK_MAP_STYLE as StyleSpecification)
        : (state.mapDesignType.styleJsonURL as string | StyleSpecification);

    const config: MapLibreConfig = {
      container: containerRef.current,
      style,
      maxZoom,
      minZoom,
      restrictBounds,
      projection,
      initCameraPosition: state.cameraPosition,
      markerTilingOptions,
      polylineTilingOptions,
      circleTilingOptions,
      polygonTilingOptions,
    };

    provider
      .initialize(config)
      .then((ctrl) => {
        mapViewStateInternal(state).setController(ctrl);
        mapViewStateInternal(state).setCameraPositionChangeListener(() => {
          setCameraTick(t => t + 1);
        });
        setController(ctrl);
        if (state.mapDesignType !== createdWith) {
          (ctrl as unknown as { setMapDesignType(design: typeof createdWith): void }).setMapDesignType(
            state.mapDesignType,
          );
        }
        typedControllerRef.current = ctrl as MapLibreViewController;

        ctrl.setCameraMoveStartListener((camera: MapCameraPosition) => {
          mapViewStateInternal(state).updateCameraPosition(camera);
          onCameraMoveStartRef.current?.(camera);
        });
        ctrl.setCameraMoveListener((camera: MapCameraPosition) => {
          mapViewStateInternal(state).updateCameraPosition(camera);
          onCameraMoveRef.current?.(camera);
          setCameraTick(t => t + 1);
        });
        ctrl.setCameraMoveEndListener((camera: MapCameraPosition) => {
          mapViewStateInternal(state).updateCameraPosition(camera);
          onCameraMoveEndRef.current?.(camera);
          setCameraTick(t => t + 1);
        });
        ctrl.setMapClickListener((point: GeoPoint) => onMapClickRef.current?.(point));
        ctrl.setMapLongClickListener((point: GeoPoint) => onMapLongClickRef.current?.(point));
        ctrl.setMapInitializedListener(() => {
          // 地図が出来た時点の実カメラ（visibleRegion 込み）を state へ流し込む。
          // これで `mapViewState.cameraPosition` が最初から権威ある値になり、
          // 拡張モジュールが `cameraPosition.visibleRegion.bounds` を初回から読める。
          const initial = typedControllerRef.current?.getCameraPosition() ?? null;
          if (initial) mapViewStateInternal(state).updateCameraPosition(initial);
          setIsLoaded(true);
          onMapLoadedRef.current?.(state);
        });

        const registry = scope.buildRegistry();
        for (const overlay of registry.getAll()) {
          const unsub = overlay.subscribe((data) => {
            overlay.render(data, ctrl).catch(console.error);
          });
          bridgeUnsubs.current.push(unsub);
        }

        // Subscribe to InfoBubble entries; re-render bubbles on change.
        // Mirrors the bubbles.forEach block in Android's MapViewBase.kt.
        const bubbleUnsub = scope.bubbleCollector.subscribe((map) => {
          setBubbleEntries(Array.from(map.values()));
        });
        bridgeUnsubs.current.push(bubbleUnsub);

        // Route Drop/Bounce animations to the screen-space overlay instead of
        // interpolating geo coordinates. Mirrors Android's
        // setMarkerAnimationOverlayHost wiring in MapViewBase.kt.
        typedControllerRef.current.setMarkerAnimationOverlayHost(scope.markerAnimationStore.start);
        bridgeUnsubs.current.push(() => typedControllerRef.current?.setMarkerAnimationOverlayHost(null));
        const animationUnsub = scope.markerAnimationStore.subscribe(setAnimationEntries);
        bridgeUnsubs.current.push(animationUnsub);

        // Mirrors Android's MapViewBase.kt DisposableEffect(controller) block.
        // Each collector subscribes to per-state observables (asObservable / asFlow).
        // When a fingerprint changes, the targeted update*() is called instead of
        // triggering a full composition() over all entities.
        const c = ctrl as unknown as Record<string, (s: never) => unknown>;
        const setupUpdateHandler = <S extends { id: string }>(
          collector: OverlayCollector<S>,
          hasMethod: string,
          updateMethod: string,
          onUpdated?: () => void,
        ) => {
          collector.setUpdateHandler((state) => {
            if ((c[hasMethod] as (s: S) => boolean)?.(state)) {
              void (c[updateMethod] as (s: S) => Promise<void>)?.(state);
              onUpdated?.();
            }
          });
          bridgeUnsubs.current.push(() => collector.setUpdateHandler(null));
        };

        // Marker position changes during a drag also need to re-project any
        // open InfoBubble anchored to that marker.
        setupUpdateHandler(scope.markerCollector, 'hasMarker', 'updateMarker', () => setCameraTick(t => t + 1));
        setupUpdateHandler(scope.circleCollector, 'hasCircle', 'updateCircle');
        setupUpdateHandler(scope.polylineCollector, 'hasPolyline', 'updatePolyline');
        setupUpdateHandler(scope.polygonCollector, 'hasPolygon', 'updatePolygon');
        setupUpdateHandler(scope.groundImageCollector, 'hasGroundImage', 'updateGroundImage');
        setupUpdateHandler(scope.rasterLayerCollector, 'hasRasterLayer', 'updateRasterLayer');

        setIsReady(true);
      })
      .catch((error) => {
        // Intentional cleanup by destroy() before load — happens in React Strict Mode.
        // The second effect invocation will re-initialize successfully.
        if (MapLibreProvider.isDestroyedBeforeLoad(error)) return;
        console.error('Failed to initialize MapLibre:', error);
        onError?.(error);
      });

    return () => {
      mapViewStateInternal(state).setCameraPositionChangeListener(null);
      mapViewStateInternal(state).setController(null);
      typedControllerRef.current = null;
      bridgeUnsubs.current.forEach((unsub) => unsub());
      bridgeUnsubs.current = [];
      provider.destroy();
    };
    // Design changes are applied live via the controller (see the state's
    // mapDesignType setter -> controller.setMapDesignType), so the map is not
    // torn down and re-initialized when only the design changes.
  }, []);

  useMapUISettings(state, controller);
  usePolylineTilingOptions(controller, polylineTilingOptions);
  useCircleTilingOptions(controller, circleTilingOptions);
  // マップ生成時 config だけでなく、prop の変化にも追随させる（android-sdk 相当）。
  useCameraRestriction(controller, { cameraRestriction, restrictBounds, minZoom, maxZoom });

  // 投影法も同様に prop の変化へ追随させる。コントローラ側が同値なら何もしないので、
  // 生成時 config と同じ値で初回に呼ばれても再適用にはならない。
  useEffect(() => {
    typedControllerRef.current?.setProjection(projection);
  }, [controller, projection]);

  // cameraTick is read here only to force a re-render when the camera moves,
  // so that toScreenOffset() recalculates bubble positions.
  void cameraTick;


  // MapLibre draws vector styles natively: a layer with a style to show hands
  // it over instead of rasterising it. Registered on mount, before the map
  // is ready, so a layer reading the registry on the ready re-render finds it.
  useEffect(() => {
    state.serviceRegistry.put(
      VectorStyleSupportKey,
      new VectorStyleAsDesign(state, (style, key, rules) => new MapLibreDesign(key, style, rules)),
    );
    return () => state.serviceRegistry.remove(VectorStyleSupportKey);
  }, [state]);

  // マーカー描画 capability をこのマップのサービスレジストリへ登録する。
  // marker-clustering などの拡張がここから解決する
  // （android-sdk の *MapView.kt / ios-sdk の *MapView.swift が
  //  MarkerRenderingSupportKey を put するのと同じ位置づけ）。
  useMarkerRenderingSupport(state, scope, controller);

  // This renderer can be told to change a loaded style in place, so adjusting
  // one need not hand it a new document -- which would drop its tiles and
  // rebuild every overlay the app added. `VectorStyle` looks this up and
  // takes the cheap road when it is here.
  useVectorStyleMutationSupport(state, typedControllerRef.current?.getMap() ?? null, typedControllerRef.current);

  return (
    <MapContext.Provider value={createMapContextValue({ controller, isReady, isLoaded, state })}>
      <div
        style={{
          position: 'relative',
          width: '100%',
          height: '100%',
          ...containerStyle,
        }}
      >
        <div
          ref={containerRef}
          className={className}
          style={{ width: '100%', height: '100%' }}
        />
        <MapAttributionOverlay
          scope={scope}
          camera={state.cameraPosition}
          designAttributionRules={state.mapDesignType.attributionRules}
        />
        {animationEntries.length > 0 && typedControllerRef.current && (
          <MarkerAnimationLayer
            entries={animationEntries}
            resolveScreenOffset={(entry) => typedControllerRef.current!.holder.toScreenOffset(entry.state.position)}
          />
        )}
        {bubbleEntries.length > 0 && typedControllerRef.current && (
          <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'hidden' }}>
            {bubbleEntries.map(entry => {
              const holder = typedControllerRef.current!.holder;
              const pos = entry.positionProvider();
              const screenOffset = holder.toScreenOffset(pos);
              const icon = entry.icon;
              const iconPixelSize = markerIconExtentPx(icon);
              return (
                <InfoBubbleOverlay
                  key={entry.id}
                  positionOffset={screenOffset}
                  iconSize={iconPixelSize}
                  iconOffset={icon ? icon.anchor : { x: 0.5, y: 0.5 }}
                  infoAnchorOffset={icon ? icon.infoAnchor : { x: 0.5, y: 0.5 }}
                  tailOffset={entry.tailOffset}
                  style={{ pointerEvents: 'auto' }}
                >
                  {entry.content as ReactNode}
                </InfoBubbleOverlay>
              );
            })}
          </div>
        )}
      </div>
      <MapServiceRegistryProvider registry={state.serviceRegistry}>
        <MapViewScopeProvider scope={scope}>
          {children}
        </MapViewScopeProvider>
      </MapServiceRegistryProvider>
    </MapContext.Provider>
  );
}

export function MapLibreMapView(props: MapLibreMapViewProps) {
  return <InternalMapLibreMapView {...props} projection={props.projection ?? MapProjection.Globe} />;
}

export function MapLibreMapView2D(props: MapLibreMapViewProps) {
  return <InternalMapLibreMapView {...props} projection={props.projection ?? MapProjection.Mercator} />;
}
