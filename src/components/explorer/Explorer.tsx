import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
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
import { ClockCard } from "./ClockCard";
import { SavedList } from "./SavedList";
import { PlaceDetails } from "./PlaceDetails";
import { SearchBox } from "./SearchBox";
import { WorldMap, type MapFocus } from "./WorldMap";

const isWide = () => window.matchMedia("(min-width: 1024px)").matches;

type Selection =
  | { kind: "saved"; id: string }
  | { kind: "draft"; place: Place; resolving: boolean }
  | null;

function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let timer = 0;
    const schedule = () => {
      // Tick right after each wall-clock second so every clock flips together.
      timer = window.setTimeout(() => {
        setNow(new Date());
        schedule();
      }, 1000 - (Date.now() % 1000) + 5);
    };
    schedule();
    return () => window.clearTimeout(timer);
  }, []);
  return now;
}

export default function Explorer() {
  const [initial] = useState(loadState);
  const [locations, setLocations] = useState(initial.locations);
  const [hour12, setHour12] = useState(initial.preferences.hour12);
  const [showPlaceNames, setShowPlaceNames] = useState(initial.preferences.showPlaceNames);
  // Desktop remembers the sidebar; on a phone it is a drawer that starts closed.
  const [wide] = useState(isWide);
  const [sidebarOpen, setSidebarOpen] = useState(wide && initial.preferences.sidebarOpen);
  const [sidebarPref, setSidebarPref] = useState(initial.preferences.sidebarOpen);
  const [selection, setSelection] = useState<Selection>(null);
  const [focus, setFocus] = useState<MapFocus | null>(null);
  const now = useNow();
  const lookup = useRef(0);

  useEffect(() => {
    saveState({ locations, preferences: { hour12, showPlaceNames, sidebarOpen: sidebarPref } });
  }, [locations, hour12, showPlaceNames, sidebarPref]);

  const toggleSidebar = (open: boolean) => {
    setSidebarOpen(open);
    if (isWide()) setSidebarPref(open);
  };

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

  const ToggleIcon = sidebarOpen ? PanelLeftClose : PanelLeftOpen;

  return (
    <div className="flex h-dvh flex-col bg-background text-foreground">
      <header className="relative z-40 grid shrink-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2.5 border-b border-border bg-panel px-3 py-2.5 lg:grid-cols-[auto_auto_minmax(0,1fr)_auto] lg:px-4">
        <button
          type="button"
          onClick={() => toggleSidebar(!sidebarOpen)}
          aria-expanded={sidebarOpen}
          aria-controls="saved-locations"
          aria-label={sidebarOpen ? "Hide saved locations" : "Show saved locations"}
          title={sidebarOpen ? "Hide saved locations" : "Show saved locations"}
          className="grid size-9 shrink-0 place-items-center rounded-lg border border-border text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
        >
          <ToggleIcon className="size-4.5" aria-hidden />
        </button>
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
        <div className="order-last col-span-3 lg:order-none lg:col-span-1 lg:w-full lg:max-w-md lg:justify-self-end">
          <SearchBox saved={locations} now={now} hour12={hour12} onPick={(place) => add(place, true)} />
        </div>
        <div
          role="group"
          aria-label="Clock format"
          className="flex shrink-0 rounded-lg border border-border bg-background/60 p-0.5 text-xs font-medium"
        >
          {[false, true].map((value) => (
            <button
              key={String(value)}
              type="button"
              aria-pressed={hour12 === value}
              onClick={() => setHour12(value)}
              className={`rounded-md px-2 py-1 transition-colors ${
                hour12 === value ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {value ? "12h" : "24h"}
            </button>
          ))}
        </div>
      </header>

      <div className="relative flex min-h-0 flex-1">
        {sidebarOpen ? (
          <button
            type="button"
            aria-label="Close saved locations"
            onClick={() => toggleSidebar(false)}
            className="absolute inset-0 z-20 bg-background/60 backdrop-blur-[2px] lg:hidden"
          />
        ) : null}
        <aside
          id="saved-locations"
          aria-label="Saved locations"
          inert={!sidebarOpen}
          className={`absolute inset-y-0 left-0 z-30 w-[min(19rem,86vw)] overflow-hidden bg-panel transition-[translate,width] duration-300 ease-out motion-reduce:transition-none lg:static lg:z-auto lg:shrink-0 lg:translate-x-0 ${
            sidebarOpen ? "translate-x-0 border-r border-border lg:w-72" : "-translate-x-full lg:w-0"
          }`}
        >
          <div className="h-full w-[min(19rem,86vw)] overflow-y-auto px-3 pb-4 pt-3 lg:w-72">
            <div className="mb-2 flex items-baseline justify-between px-1">
              <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                Saved locations
              </h2>
              <span className="font-mono text-xs text-muted-foreground">{locations.length}</span>
            </div>
            {locations.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
                Nothing saved yet. Search for a city or country, or tap the map.
              </p>
            ) : (
              <SavedList
                locations={locations}
                now={now}
                hour12={hour12}
                selectedId={selectedId}
                onSelect={(place) => {
                  select(place);
                  if (!isWide()) setSidebarOpen(false);
                }}
                onRemove={remove}
                onReorder={setLocations}
              />
            )}
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <main className="relative min-h-0 flex-1">
            <WorldMap
              locations={locations}
              selectedId={selectedId}
              pin={selection?.kind === "draft" && !savedMatch ? selection.place : null}
              popupAt={selectedPlace ? { lat: (savedMatch ?? selectedPlace).lat, lon: (savedMatch ?? selectedPlace).lon } : null}
              popup={
                selectedPlace ? (
                  <PlaceDetails
                    place={savedMatch ?? selectedPlace}
                    now={now}
                    hour12={hour12}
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
              showPlaceNames={showPlaceNames}
              onShowPlaceNamesChange={setShowPlaceNames}
              onMapClick={handleMapClick}
              onMarkerClick={handleMarkerClick}
            />
          </main>

          <section aria-label="My clocks" className="shrink-0 border-t border-border bg-panel">
            {locations.length === 0 ? (
              <p className="px-4 py-5 text-center text-sm text-muted-foreground">
                <span className="font-display font-semibold text-foreground">No clocks yet.</span> Search for a city or
                country, or tap anywhere on the map to add your first one.
              </p>
            ) : (
              <ul className="flex snap-x gap-2 overflow-x-auto px-3 py-3 [scrollbar-width:thin]">
                {locations.map((place) => (
                  <ClockCard
                    key={place.id}
                    place={place}
                    now={now}
                    hour12={hour12}
                    selected={selectedId === place.id}
                    onSelect={() => select(place)}
                    onRemove={() => remove(place)}
                  />
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
