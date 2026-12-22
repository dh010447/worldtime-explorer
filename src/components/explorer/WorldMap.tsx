import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import {
  AttributionControl,
  Map as MapLibreMap,
  Marker,
  NavigationControl,
  Popup,
  setWorkerUrl,
  type ExpressionSpecification,
  type GeoJSONSource,
  type LayerSpecification,
  type StyleSpecification,
} from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import "maplibre-gl/dist/maplibre-gl.css";
import { Globe2 } from "lucide-react";
import type { Place, TemperatureUnit } from "@/lib/locations";
import { formatTemperature } from "@/lib/weather";
import { DATE_LINE } from "@/lib/date-line";
import { isDaylight, nightRegion, subsolarPoint, tropicLatitude, HORIZON_ALTITUDE, terminatorStepMs } from "@/lib/sun";
import { formatShortTime, offsetLabel, relativeDay, viewerZone, zonesByOffset } from "@/lib/timezone";
import { toast } from "sonner";

setWorkerUrl(workerUrl);

const STYLE_URL = "https://tiles.openfreemap.org/styles/dark";

// Map paint colours (MapLibre needs plain colour strings, not CSS variables).
const MAP = {
  land: "#2e4267",
  water: "#17253f",
  green: "#2f4a66",
  ice: "#465a7d",
  road: "#3d5279",
  border: "#6a7fa9",
  label: "#b9c5dc",
  waterLabel: "#607599",
  halo: "rgba(9,14,27,0.85)",
  night: "#02040d",
  terminator: "#f5b942",
  equator: "#7fd6e8",
  tropic: "#9fb4d8",
  dateLine: "#f08c8c",
  // Time zones: neighbouring whole-hour bands cycle through these tints.
  zoneTints: ["#5b8def", "#35c2a8", "#b98cf0", "#f0a04b"],
  // Zones that are not a whole number of hours from UTC.
  zoneOdd: "#f06a94",
  zoneLine: "#a9bbe0",
  zoneLabel: "#e6edfb",
};

/** Time zone outlines by IANA zone id, with a label point (`lx`, `ly`) inside each. */
const TIME_ZONES_URL = "/data/timezones.geojson";
const ZONE_LAYERS = ["timezones-fill", "timezones-line", "timezone-labels"];

type ZoneGeometry =
  { type: "Polygon"; coordinates: number[][][] } | { type: "MultiPolygon"; coordinates: number[][][][] };

interface ZoneCollection {
  type: "FeatureCollection";
  features: { type: "Feature"; properties: { tzid: string; lx: number; ly: number }; geometry: ZoneGeometry }[];
}

function zoneTint(minutes: number): string {
  if (minutes % 60 !== 0) return MAP.zoneOdd;
  const tints = MAP.zoneTints;
  return tints[(((minutes / 60) % tints.length) + tints.length) % tints.length] ?? MAP.zoneLine;
}

/** Sun altitudes at which each darkening band starts: horizon, then through twilight to full night. */
const NIGHT_BANDS = [HORIZON_ALTITUDE, -3, -6, -9, -12, -15, -18];
const BAND_OPACITY = [0.38, 0.14, 0.14, 0.14, 0.14, 0.14, 0.14];

function restyle(style: StyleSpecification): StyleSpecification {
  const layers = style.layers.map((layer): LayerSpecification => {
    const id = layer.id;
    if (layer.type === "background") {
      return { ...layer, paint: { ...layer.paint, "background-color": MAP.land } };
    }
    if (layer.type === "fill") {
      const { "fill-pattern": _pattern, ...paint } = layer.paint ?? {};
      let color: string | null = null;
      if (id === "water") color = MAP.water;
      else if (id.includes("ice") || id.includes("glacier")) color = MAP.ice;
      else if (id.includes("wood") || id.includes("park")) color = MAP.green;
      else if (id === "building") color = MAP.road;
      return color ? { ...layer, paint: { ...paint, "fill-color": color } } : layer;
    }
    if (layer.type === "line") {
      let color: string | null = null;
      if (id === "waterway") color = MAP.water;
      else if (id.startsWith("boundary")) color = MAP.border;
      else if (id.startsWith("highway") || id.startsWith("railway")) color = MAP.road;
      return color ? { ...layer, paint: { ...layer.paint, "line-color": color } } : layer;
    }
    if (layer.type === "symbol") {
      const water = id === "water_name";
      return {
        ...layer,
        paint: {
          ...layer.paint,
          "text-color": water ? MAP.waterLabel : MAP.label,
          "text-halo-color": MAP.halo,
        },
      };
    }
    return layer;
  });
  return { ...style, layers };
}

function nightData(ms: number) {
  const features = NIGHT_BANDS.map((altitude, band) => ({
    type: "Feature" as const,
    properties: { band },
    geometry: { type: "Polygon" as const, coordinates: [nightRegion(ms, altitude).ring] },
  }));
  return { type: "FeatureCollection" as const, features };
}

function terminatorData(ms: number) {
  return {
    type: "Feature" as const,
    properties: {},
    geometry: { type: "LineString" as const, coordinates: nightRegion(ms).boundary },
  };
}

/** The equator, the two tropics and the International Date Line. */
function latitudeLines(ms: number) {
  const tropic = tropicLatitude(ms);
  const lines = [
    { name: "Tropic of Cancer", kind: "tropic", lat: tropic },
    { name: "Equator", kind: "equator", lat: 0 },
    { name: "Tropic of Capricorn", kind: "tropic", lat: -tropic },
  ];
  return {
    type: "FeatureCollection" as const,
    features: [
      ...lines.map(({ lat, ...properties }) => ({
        type: "Feature" as const,
        properties,
        geometry: {
          type: "LineString" as const,
          coordinates: Array.from({ length: 73 }, (_, i) => [-180 + i * 5, lat]),
        },
      })),
      {
        type: "Feature" as const,
        properties: { name: "International Date Line", kind: "dateline" },
        geometry: { type: "LineString" as const, coordinates: DATE_LINE },
      },
    ],
  };
}

/** How far below centre (px) a selected point should sit so its popup isn't cut off. */
function popupLift(map: MapLibreMap): number {
  const height = map.getContainer().clientHeight;
  return height < 560 ? Math.round(height * 0.3) : 0;
}

export interface MapFocus {
  lat: number;
  lon: number;
  /** Change to re-trigger the fly animation. */
  nonce: number;
}

interface WorldMapProps {
  locations: Place[];
  selectedId: string | null;
  /** Unsaved point the user picked on the map. */
  pin: { lat: number; lon: number } | null;
  popupAt: { lat: number; lon: number } | null;
  popup: ReactNode;
  focus: MapFocus | null;
  now: number;
  hour12: boolean;
  /** Current temperature in °C by place id; places without a reading show none. */
  temperatures: Record<string, number>;
  temperatureUnit: TemperatureUnit;
  /** Show the base map's own names; saved locations always keep theirs. */
  showPlaceNames: boolean;
  onShowPlaceNamesChange: (show: boolean) => void;
  /** Show the equator and the tropics. */
  showLatitudeLines: boolean;
  onShowLatitudeLinesChange: (show: boolean) => void;
  /** Show the world's time zones, tinted and labelled by their offset from UTC. */
  showTimeZones: boolean;
  onShowTimeZonesChange: (show: boolean) => void;
  onMapClick: (lat: number, lon: number) => void;
  onMarkerClick: (id: string) => void;
}

export function WorldMap(props: WorldMapProps) {
  const { locations, selectedId, pin, popupAt, popup, focus, now, hour12, temperatures, temperatureUnit, showPlaceNames, showLatitudeLines, showTimeZones } = props;
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const callbacks = useRef(props);
  callbacks.current = props;

  const markers = useRef(new Map<string, { marker: Marker; el: HTMLButtonElement }>());
  const pinMarker = useRef<Marker | null>(null);
  const sunMarker = useRef<Marker | null>(null);
  const popupRef = useRef<Popup | null>(null);
  const labelLayers = useRef<string[]>([]);
  const [popupNode] = useState(() => document.createElement("div"));

  // Marker times refresh every 30 seconds; the sun moves 1° every 4 minutes.
  const tick = Math.floor(now / 30_000) * 30_000;
  // The day/night edge redraws more often the closer the view, so it creeps instead of jumping.
  const [sunStep, setSunStep] = useState(30_000);
  const sunTick = Math.floor(now / sunStep) * sunStep;

  const worldView = (animate: boolean) => {
    const map = mapRef.current;
    const el = containerRef.current;
    if (!map || !el) return;
    const zoom = Math.log2(Math.max(el.clientWidth, el.clientHeight) / 512);
    const camera = { center: [10, 20] as [number, number], zoom, bearing: 0, pitch: 0 };
    if (animate) map.flyTo({ ...camera, duration: 900 });
    else map.jumpTo(camera);
  };

  // Create the map once.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let cancelled = false;
    let map: MapLibreMap | null = null;

    const start = (style: StyleSpecification | string) => {
      if (cancelled) return;
      map = new MapLibreMap({
        container,
        style,
        center: [10, 20],
        zoom: Math.log2(Math.max(container.clientWidth, container.clientHeight) / 512),
        attributionControl: false,
        dragRotate: false,
        pitchWithRotate: false,
        maxPitch: 0,
        renderWorldCopies: true,
      });
      mapRef.current = map;
      map.touchZoomRotate.disableRotation();
      map.keyboard.disableRotation();
      map.addControl(new NavigationControl({ showCompass: false }), "top-right");
      map.addControl(new AttributionControl({ compact: true }), "bottom-right");

      map.on("load", () => {
        if (!map || cancelled) return;
        labelLayers.current = map
          .getStyle()
          .layers.filter((l) => l.type === "symbol")
          .map((l) => l.id);
        const firstLabel = labelLayers.current[0];
        const nowMs = callbacks.current.now;
        map.addSource("night", { type: "geojson", data: nightData(nowMs) });
        map.addSource("terminator", { type: "geojson", data: terminatorData(nowMs) });
        NIGHT_BANDS.forEach((_, band) => {
          map?.addLayer(
            {
              id: `night-${band}`,
              type: "fill",
              source: "night",
              filter: ["==", ["get", "band"], band],
              paint: {
                "fill-color": MAP.night,
                "fill-opacity": BAND_OPACITY[band] ?? 0.1,
                "fill-antialias": false,
              },
            },
            firstLabel,
          );
        });
        map.addLayer(
          {
            id: "terminator-glow",
            type: "line",
            source: "terminator",
            paint: { "line-color": MAP.terminator, "line-width": 7, "line-opacity": 0.14, "line-blur": 5 },
          },
          firstLabel,
        );
        map.addLayer(
          {
            id: "terminator",
            type: "line",
            source: "terminator",
            layout: { "line-join": "round" },
            paint: { "line-color": MAP.terminator, "line-width": 1.4, "line-opacity": 0.85 },
          },
          firstLabel,
        );
        // Equator and tropics sit above the night shading so they stay readable on the dark side.
        const isEquator = ["==", ["get", "kind"], "equator"] as ["==", ["get", string], string];
        const isDateLine = ["==", ["get", "kind"], "dateline"] as ["==", ["get", string], string];
        map.addSource("latitudes", { type: "geojson", data: latitudeLines(nowMs) });
        map.addLayer(
          {
            id: "latitudes",
            type: "line",
            source: "latitudes",
            paint: {
              "line-color": ["case", isEquator, MAP.equator, isDateLine, MAP.dateLine, MAP.tropic],
              "line-width": ["case", isEquator, 1.3, isDateLine, 1.3, 1],
              "line-opacity": ["case", isEquator, 0.8, isDateLine, 0.85, 0.65],
              "line-dasharray": [4, 3],
            },
          },
          firstLabel,
        );
        const labelFont = map
          .getStyle()
          .layers.flatMap((l) => (l.type === "symbol" ? [l.layout?.["text-font"]] : []))
          .find((font): font is string[] => Array.isArray(font) && font.every((f) => typeof f === "string"));
        map.addLayer({
          id: "latitude-names",
          type: "symbol",
          source: "latitudes",
          layout: {
            "symbol-placement": "line",
            "symbol-spacing": 420,
            "text-field": ["get", "name"],
            "text-font": labelFont ?? ["Noto Sans Regular"],
            "text-size": 11,
            "text-letter-spacing": 0.08,
            "text-offset": [0, -0.8],
            "text-keep-upright": true,
          },
          paint: {
            "text-color": ["case", isEquator, MAP.equator, isDateLine, MAP.dateLine, MAP.tropic],
            "text-halo-color": MAP.halo,
            "text-halo-width": 1.2,
          },
        });
        // Fold the credit behind its (i) button on small maps so it never covers the legend.
        if (container.clientWidth < 640) {
          const credit = container.querySelector(".maplibregl-ctrl-attrib");
          credit?.classList.remove("maplibregl-compact-show");
          credit?.removeAttribute("open");
        }
        setReady(true);
      });

      map.on("click", (e) => {
        const p = e.lngLat.wrap();
        callbacks.current.onMapClick(p.lat, p.lng);
      });
      map.on("error", (e) => {
        if (!map?.isStyleLoaded() && !map?.getSource("openmaptiles")) {
          console.error("Map failed to load", e.error);
          setFailed(true);
        }
      });
    };

    fetch(STYLE_URL)
      .then((r) => {
        if (!r.ok) throw new Error(`style ${r.status}`);
        return r.json() as Promise<StyleSpecification>;
      })
      .then((style) => start(restyle(style)))
      .catch(() => start(STYLE_URL));

    const observer = new ResizeObserver(() => map?.resize());
    observer.observe(container);

    const markerMap = markers.current;
    return () => {
      cancelled = true;
      observer.disconnect();
      markerMap.clear();
      pinMarker.current = null;
      sunMarker.current = null;
      popupRef.current = null;
      mapRef.current = null;
      map?.remove();
      setReady(false);
    };
  }, []);

  // Day/night overlay, terminator and the sun follow the clock.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    (map.getSource("night") as GeoJSONSource | undefined)?.setData(nightData(sunTick));
    (map.getSource("terminator") as GeoJSONSource | undefined)?.setData(terminatorData(sunTick));
    const sun = subsolarPoint(sunTick);
    if (!sunMarker.current) {
      const el = document.createElement("div");
      el.className = "wt-sun";
      el.setAttribute("role", "img");
      el.setAttribute("aria-label", "Where the sun is directly overhead");
      el.title = "The sun is directly overhead here";
      sunMarker.current = new Marker({ element: el }).setLngLat([sun.lon, sun.lat]).addTo(map);
    } else {
      sunMarker.current.setLngLat([sun.lon, sun.lat]);
    }
  }, [ready, sunTick]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const update = () => setSunStep(terminatorStepMs(map.getZoom()));
    update();
    map.on("zoom", update);
    return () => {
      map.off("zoom", update);
    };
  }, [ready]);

  // The tropics drift far too slowly to need more than the slow tick.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    (map.getSource("latitudes") as GeoJSONSource | undefined)?.setData(latitudeLines(tick));
  }, [ready, tick]);

  // The base map's place names can be hidden; saved-location markers carry their own names.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    for (const id of labelLayers.current) {
      if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", showPlaceNames ? "visible" : "none");
    }
  }, [ready, showPlaceNames]);

  // The equator, tropics and date line, lines and names together.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    for (const id of ["latitudes", "latitude-names"]) {
      if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", showLatitudeLines ? "visible" : "none");
    }
  }, [ready, showLatitudeLines]);

  // Time zones load the first time they are shown.
  const [zoneIds, setZoneIds] = useState<string[] | null>(null);
  const zonesRequested = useRef(false);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || !showTimeZones || zonesRequested.current) return;
    zonesRequested.current = true;
    fetch(TIME_ZONES_URL)
      .then((r) => {
        if (!r.ok) throw new Error(`time zones ${r.status}`);
        return r.json() as Promise<ZoneCollection>;
      })
      .then((zones) => {
        if (mapRef.current !== map) return;
        const visibility = callbacks.current.showTimeZones ? "visible" : "none";
        map.addSource("timezones", {
          type: "geojson",
          data: zones,
          attribution: "Time zones © OpenStreetMap contributors",
        });
        map.addSource("timezone-labels", {
          type: "geojson",
          data: {
            type: "FeatureCollection",
            features: zones.features.map((f) => ({
              type: "Feature",
              properties: { tzid: f.properties.tzid },
              geometry: { type: "Point", coordinates: [f.properties.lx, f.properties.ly] },
            })),
          },
        });
        // Tints sit under the night shading so day and night still read; lines and labels sit above it.
        map.addLayer(
          {
            id: "timezones-fill",
            type: "fill",
            source: "timezones",
            layout: { visibility },
            paint: { "fill-color": MAP.zoneLine, "fill-opacity": 0.2, "fill-antialias": false },
          },
          map.getLayer("night-0") ? "night-0" : undefined,
        );
        map.addLayer(
          {
            id: "timezones-line",
            type: "line",
            source: "timezones",
            layout: { visibility, "line-join": "round" },
            paint: { "line-color": MAP.zoneLine, "line-width": 0.7, "line-opacity": 0.55 },
          },
          map.getLayer("latitudes") ? "latitudes" : undefined,
        );
        const font = map.getLayer("latitude-names")
          ? (map.getLayoutProperty("latitude-names", "text-font") as string[] | undefined)
          : undefined;
        // Below the map's own names, so place names win where the two would overlap.
        const firstLabel = labelLayers.current[0];
        map.addLayer(
          {
            id: "timezone-labels",
            type: "symbol",
            source: "timezone-labels",
            layout: {
              visibility,
              "text-field": "",
              "text-font": font ?? ["Noto Sans Regular"],
              "text-size": ["interpolate", ["linear"], ["zoom"], 1, 10, 5, 13],
              "text-padding": 4,
            },
            paint: { "text-color": MAP.zoneLabel, "text-halo-color": MAP.halo, "text-halo-width": 1.4 },
          },
          firstLabel && map.getLayer(firstLabel) ? firstLabel : undefined,
        );
        setZoneIds(zones.features.map((f) => f.properties.tzid));
      })
      .catch((error: unknown) => {
        console.error("Time zones failed to load", error);
        zonesRequested.current = false;
        toast.error("The time zones couldn’t load. Untick and tick the box to try again.");
      });
  }, [ready, showTimeZones]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || !zoneIds) return;
    for (const id of ZONE_LAYERS) {
      if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", showTimeZones ? "visible" : "none");
    }
  }, [ready, zoneIds, showTimeZones]);

  // Each zone's offset is read for the displayed moment, so tints and labels follow daylight saving.
  const zoneGroups = useMemo(
    () => (zoneIds && showTimeZones ? JSON.stringify(zonesByOffset(new Date(tick), zoneIds)) : null),
    [zoneIds, showTimeZones, tick],
  );
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || !zoneGroups || !map.getLayer("timezones-fill")) return;
    const groups = JSON.parse(zoneGroups) as ReturnType<typeof zonesByOffset>;
    const match = (value: (minutes: number) => string, fallback: string) =>
      [
        "match",
        ["get", "tzid"],
        ...groups.flatMap((group) => [group.zones, value(group.minutes)]),
        fallback,
      ] as unknown as ExpressionSpecification;
    map.setPaintProperty("timezones-fill", "fill-color", match(zoneTint, MAP.zoneLine));
    map.setLayoutProperty("timezone-labels", "text-field", match(offsetLabel, ""));
  }, [ready, zoneGroups]);

  // One marker per saved location.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const current = markers.current;
    const wanted = new Set(locations.map((p) => p.id));
    for (const [id, entry] of current) {
      if (!wanted.has(id)) {
        entry.marker.remove();
        current.delete(id);
      }
    }
    const date = new Date(tick);
    const home = viewerZone();
    for (const place of locations) {
      let entry = current.get(place.id);
      if (!entry) {
        const el = document.createElement("button");
        el.type = "button";
        el.className = "wt-marker";
        el.append(
          Object.assign(document.createElement("span"), { className: "wt-marker-dot" }),
          Object.assign(document.createElement("span"), { className: "wt-marker-name" }),
          Object.assign(document.createElement("span"), { className: "wt-marker-time" }),
          Object.assign(document.createElement("span"), { className: "wt-marker-temp" }),
          Object.assign(document.createElement("span"), { className: "wt-marker-day" }),
        );
        const id = place.id;
        el.addEventListener("click", (event) => {
          event.stopPropagation();
          callbacks.current.onMarkerClick(id);
        });
        const marker = new Marker({ element: el, anchor: "left", offset: [-10, 0] })
          .setLngLat([place.lon, place.lat])
          .addTo(map);
        entry = { marker, el };
        current.set(place.id, entry);
      }
      const time = formatShortTime(date, place.timeZone, hour12);
      const day = isDaylight(date, place.lat, place.lon);
      const when = relativeDay(date, place.timeZone, home);
      const { el } = entry;
      el.dataset["phase"] = day ? "day" : "night";
      el.dataset["selected"] = String(place.id === selectedId);
      const celsius = temperatures[place.id];
      const temp = celsius === undefined ? "" : formatTemperature(celsius, temperatureUnit);
      el.setAttribute(
        "aria-label",
        `${place.name} marker, ${time} ${when.toLowerCase()}, ${day ? "day" : "night"}${temp ? `, ${temp}` : ""}`,
      );
      el.dataset["day"] = when.toLowerCase();
      const [, nameEl, timeEl, tempEl, dayEl] = Array.from(el.children);
      if (tempEl) tempEl.textContent = temp;
      if (dayEl) dayEl.textContent = when;
      if (nameEl) nameEl.textContent = place.name;
      if (timeEl) timeEl.textContent = time;
    }
  }, [ready, locations, tick, hour12, selectedId, temperatures, temperatureUnit]);

  // Pin for an unsaved point.
  const pinLat = pin?.lat;
  const pinLon = pin?.lon;
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    if (pinLat === undefined || pinLon === undefined) {
      pinMarker.current?.remove();
      pinMarker.current = null;
      return;
    }
    if (!pinMarker.current) {
      const el = document.createElement("div");
      el.className = "wt-pin";
      pinMarker.current = new Marker({ element: el }).setLngLat([pinLon, pinLat]).addTo(map);
    } else {
      pinMarker.current.setLngLat([pinLon, pinLat]);
    }
  }, [ready, pinLat, pinLon]);

  // Popup with the details React renders into `popupNode`.
  const popupLat = popupAt?.lat;
  const popupLon = popupAt?.lon;
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    if (popupLat === undefined || popupLon === undefined) {
      popupRef.current?.remove();
      return;
    }
    if (!popupRef.current) {
      popupRef.current = new Popup({
        closeButton: false,
        closeOnClick: false,
        closeOnMove: false,
        focusAfterOpen: false,
        offset: 16,
        maxWidth: "280px",
      }).setDOMContent(popupNode);
    }
    popupRef.current.setLngLat([popupLon, popupLat]).addTo(map);
    // On short maps (phones) slide the point low enough for the details to fit above it.
    const lift = popupLift(map);
    if (lift) map.easeTo({ center: [popupLon, popupLat], offset: [0, lift], duration: 500 });
  }, [ready, popupLat, popupLon, popupNode]);

  // Fly to a place chosen from the list or search.
  const focusNonce = focus?.nonce;
  useEffect(() => {
    const map = mapRef.current;
    const target = callbacks.current.focus;
    if (!map || !ready || !target) return;
    map.flyTo({
      center: [target.lon, target.lat],
      zoom: Math.max(map.getZoom(), 3.2),
      offset: [0, popupLift(map)],
      duration: 1100,
    });
  }, [ready, focusNonce]);

  return (
    <div className="relative h-full w-full overflow-hidden bg-background">
      <div ref={containerRef} className="h-full w-full" data-testid="world-map" />
      {popupAt ? createPortal(popup, popupNode) : null}

      <div className="absolute left-3 top-3 z-10 flex max-w-[calc(100%-4.5rem)] flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => worldView(true)}
          className="inline-flex items-center gap-1.5 rounded-full border border-border bg-popover/90 px-3 py-1.5 text-xs font-medium text-foreground shadow-float backdrop-blur-sm transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
        >
          <Globe2 className="size-3.5 text-primary" aria-hidden />
          World view
        </button>
        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-border bg-popover/90 px-3 py-1.5 text-xs font-medium text-foreground shadow-float backdrop-blur-sm transition-colors hover:bg-accent has-focus-visible:outline-2 has-focus-visible:outline-ring">
          <input
            type="checkbox"
            checked={showPlaceNames}
            onChange={(e) => callbacks.current.onShowPlaceNamesChange(e.target.checked)}
            className="size-3.5 accent-primary"
          />
          Other place names
        </label>
        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-border bg-popover/90 px-3 py-1.5 text-xs font-medium text-foreground shadow-float backdrop-blur-sm transition-colors hover:bg-accent has-focus-visible:outline-2 has-focus-visible:outline-ring">
          <input
            type="checkbox"
            checked={showLatitudeLines}
            onChange={(e) => callbacks.current.onShowLatitudeLinesChange(e.target.checked)}
            className="size-3.5 accent-primary"
          />
          Equator, tropics and date line
        </label>
        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-border bg-popover/90 px-3 py-1.5 text-xs font-medium text-foreground shadow-float backdrop-blur-sm transition-colors hover:bg-accent has-focus-visible:outline-2 has-focus-visible:outline-ring">
          <input
            type="checkbox"
            checked={showTimeZones}
            onChange={(e) => callbacks.current.onShowTimeZonesChange(e.target.checked)}
            className="size-3.5 accent-primary"
          />
          Time zones
        </label>
      </div>

      <div className="pointer-events-none absolute bottom-3 left-3 z-10 flex items-center gap-3 rounded-full border border-border bg-popover/85 px-3 py-1.5 text-[11px] text-muted-foreground shadow-float backdrop-blur-sm">
        <span className="flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-day" /> Day
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-night" /> Night
        </span>
        <span className="hidden items-center gap-1.5 sm:flex">
          <span className="h-px w-4 bg-primary" /> Sunrise / sunset line
        </span>
        {showLatitudeLines ? (
          <>
            <span className="hidden items-center gap-1.5 md:flex">
              <span className="w-4 border-t border-dashed border-map-equator" /> Equator
            </span>
            <span className="hidden items-center gap-1.5 md:flex">
              <span className="w-4 border-t border-dashed border-map-tropic" /> Tropics
            </span>
            <span className="hidden items-center gap-1.5 md:flex">
              <span className="w-4 border-t border-dashed border-map-date-line" /> Date line
            </span>
          </>
        ) : null}
        {showTimeZones ? (
          <span className="hidden items-center gap-1.5 lg:flex">
            <span className="font-mono text-foreground">+1</span> Hours from UTC
          </span>
        ) : null}
      </div>

      {!ready && !failed ? (
        <div className="absolute inset-0 grid place-items-center text-sm text-muted-foreground">
          Loading the map…
        </div>
      ) : null}
      {failed ? (
        <div className="absolute inset-0 grid place-items-center px-6 text-center text-sm text-muted-foreground">
          The map couldn’t load. Check your connection and reload — your clocks still work.
        </div>
      ) : null}
    </div>
  );
}
