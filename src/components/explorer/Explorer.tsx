import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { placeFromCoords, reverseGeocode } from "@/lib/geocode";
import {
  addPlace,
  findDuplicate,
  loadState,
  placeLabel,
  saveState,
  type Place,
} from "@/lib/locations";
import { formatClock } from "@/lib/timezone";
import { useTemperatures } from "@/lib/weather";
import { ClockStrip } from "./ClockStrip";
import { PlaceDetails } from "./PlaceDetails";
import { SearchBox } from "./SearchBox";
import { TimeBar } from "./TimeBar";
import { WorldMap, type MapFocus } from "./WorldMap";

type Selection =
  { kind: "saved"; id: string } | { kind: "draft"; place: Place; resolving: boolean } | null;

function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let timer = 0;
    const schedule = () => {
      // Tick right after each wall-clock second so every clock flips together.
      timer = window.setTimeout(
        () => {
          setNow(new Date());
          schedule();
        },
        1000 - (Date.now() % 1000) + 5,
      );
    };
    schedule();
    return () => window.clearTimeout(timer);
  }, []);
  return now;
}

function Segmented<T extends string>(props: {
  label: string;
  value: T;
  options: { value: T; text: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div
      role="group"
      aria-label={props.label}
      className="flex shrink-0 rounded-lg border border-border bg-background/60 p-0.5 text-xs font-medium"
    >
      {props.options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={props.value === option.value}
          onClick={() => props.onChange(option.value)}
          className={`rounded-md px-2 py-1 transition-colors ${
            props.value === option.value
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          {option.text}
        </button>
      ))}
    </div>
  );
}

export default function Explorer() {
  const [initial] = useState(loadState);
  const [locations, setLocations] = useState(initial.locations);
  const [hour12, setHour12] = useState(initial.preferences.hour12);
  const [showPlaceNames, setShowPlaceNames] = useState(initial.preferences.showPlaceNames);
  const [showLatitudeLines, setShowLatitudeLines] = useState(initial.preferences.showLatitudeLines);
  const [showTimeZones, setShowTimeZones] = useState(initial.preferences.showTimeZones);
  const [temperatureUnit, setTemperatureUnit] = useState(initial.preferences.temperatureUnit);
  const [selection, setSelection] = useState<Selection>(null);
  const [focus, setFocus] = useState<MapFocus | null>(null);
  const liveNow = useNow();
  // The timeline can hold the whole app at a chosen instant; null follows the real clock.
  const [chosen, setChosen] = useState<number | null>(null);
  const now = useMemo(() => (chosen === null ? liveNow : new Date(chosen)), [chosen, liveNow]);
  const lookup = useRef(0);
  const temperatures = useTemperatures(locations);

  useEffect(() => {
    saveState({ locations, preferences: { hour12, showPlaceNames, showLatitudeLines, showTimeZones, temperatureUnit } });
  }, [locations, hour12, showPlaceNames, showLatitudeLines, showTimeZones, temperatureUnit]);

  const flyTo = useCallback((place: Place) => {
    setFocus((prev) => ({ lat: place.lat, lon: place.lon, nonce: (prev?.nonce ?? 0) + 1 }));
  }, []);

  const selectedPlace = useMemo(() => {
    if (!selection) return null;
    if (selection.kind === "draft") return selection.place;
    return locations.find((p) => p.id === selection.id) ?? null;
  }, [selection, locations]);

  const savedMatch = selectedPlace ? findDuplicate(locations, selectedPlace) : undefined;

  const add = useCallback(
    (place: Place, fly: boolean) => {
      const result = addPlace(locations, place);
      const target = result.duplicate ?? place;
      if (result.duplicate) {
        toast.info(`${placeLabel(result.duplicate)} is already in your clocks`);
      } else {
        setLocations(result.list);
        toast.success(`${placeLabel(place)} added to your clocks`);
      }
      lookup.current++;
      setSelection({ kind: "saved", id: target.id });
      if (fly) flyTo(target);
    },
    [locations, flyTo],
  );

  const remove = useCallback((place: Place) => {
    setLocations((list) => list.filter((p) => p.id !== place.id));
    setSelection((sel) => (sel?.kind === "saved" && sel.id === place.id ? null : sel));
    toast(`${placeLabel(place)} removed`);
  }, []);

  const handleMapClick = useCallback((lat: number, lon: number) => {
    const request = ++lookup.current;
    const draft = placeFromCoords(lat, lon);
    setSelection({ kind: "draft", place: draft, resolving: true });
    reverseGeocode(lat, lon)
      .catch(() => draft)
      .then((place) => {
        if (lookup.current !== request) return;
        setSelection({ kind: "draft", place, resolving: false });
      });
  }, []);

  const handleMarkerClick = useCallback((id: string) => {
    lookup.current++;
    setSelection({ kind: "saved", id });
  }, []);

  const select = (place: Place) => {
    lookup.current++;
    setSelection({ kind: "saved", id: place.id });
    flyTo(place);
  };

  const utc = formatClock(now, "UTC", false);
  const selectedId = selection?.kind === "saved" ? selection.id : (savedMatch?.id ?? null);

  return (
    <div className="flex h-dvh flex-col bg-background text-foreground">
      <header className="relative z-40 grid shrink-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2.5 border-b border-border bg-panel px-3 py-2.5 lg:grid-cols-[auto_minmax(0,1fr)_auto] lg:px-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <img src="/favicon.svg" alt="" className="size-8 shrink-0 rounded-lg" />
          <div className="min-w-0">
            <h1 className="truncate font-display text-lg font-semibold leading-tight tracking-tight">
              WorldTime Explorer
            </h1>
            <p className="font-mono text-[11px] text-muted-foreground">
              UTC {utc.time}:{utc.seconds}
            </p>
          </div>
        </div>
        <div className="order-last col-span-2 lg:order-none lg:col-span-1 lg:w-full lg:max-w-md lg:justify-self-end">
          <SearchBox
            saved={locations}
            now={now}
            hour12={hour12}
            onPick={(place) => add(place, true)}
          />
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Segmented
            label="Temperature unit"
            value={temperatureUnit}
            options={[
              { value: "C", text: "°C" },
              { value: "F", text: "°F" },
            ]}
            onChange={setTemperatureUnit}
          />
          <Segmented
            label="Clock format"
            value={hour12 ? "12" : "24"}
            options={[
              { value: "24", text: "24h" },
              { value: "12", text: "12h" },
            ]}
            onChange={(value) => setHour12(value === "12")}
          />
        </div>
      </header>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <main className="relative min-h-0 flex-1">
          <WorldMap
            locations={locations}
            selectedId={selectedId}
            pin={selection?.kind === "draft" && !savedMatch ? selection.place : null}
            popupAt={
              selectedPlace
                ? { lat: (savedMatch ?? selectedPlace).lat, lon: (savedMatch ?? selectedPlace).lon }
                : null
            }
            popup={
              selectedPlace ? (
                <PlaceDetails
                  place={savedMatch ?? selectedPlace}
                  now={now}
                  hour12={hour12}
                  temperatureUnit={temperatureUnit}
                  saved={!!savedMatch}
                  resolving={selection?.kind === "draft" && selection.resolving}
                  onAdd={() => add(selectedPlace, false)}
                  onClose={() => {
                    lookup.current++;
                    setSelection(null);
                  }}
                />
              ) : null
            }
            focus={focus}
            now={now.getTime()}
            hour12={hour12}
            temperatures={temperatures}
            temperatureUnit={temperatureUnit}
            showPlaceNames={showPlaceNames}
            onShowPlaceNamesChange={setShowPlaceNames}
            showLatitudeLines={showLatitudeLines}
            onShowLatitudeLinesChange={setShowLatitudeLines}
            showTimeZones={showTimeZones}
            onShowTimeZonesChange={setShowTimeZones}
            onMapClick={handleMapClick}
            onMarkerClick={handleMarkerClick}
          />
        </main>

        <TimeBar
          now={now}
          live={chosen === null}
          hour12={hour12}
          onChange={(date) => setChosen(date.getTime())}
          onNow={() => setChosen(null)}
        />

        <section aria-label="My clocks" className="shrink-0 border-t border-border bg-panel">
          {locations.length === 0 ? (
            <p className="px-4 py-5 text-center text-sm text-muted-foreground">
              <span className="font-display font-semibold text-foreground">No clocks yet.</span>{" "}
              Search for a city or country, or tap anywhere on the map to add your first one.
            </p>
          ) : (
            <ClockStrip
              locations={locations}
              now={now}
              hour12={hour12}
              selectedId={selectedId}
              onSelect={select}
              onRemove={remove}
              onReorder={setLocations}
            />
          )}
        </section>
      </div>
    </div>
  );
}
