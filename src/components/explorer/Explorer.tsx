import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { toast } from "sonner";
import { placeFromCoords, reverseGeocode } from "@/lib/geocode";
import {
  addPlace,
  findDuplicate,
  loadState,
  movePlace,
  placeLabel,
  saveState,
  type Place,
} from "@/lib/locations";
import { formatClock } from "@/lib/timezone";
import { ClockCard } from "./ClockCard";
import { PlaceDetails } from "./PlaceDetails";
import { SearchBox } from "./SearchBox";
import { WorldMap, type MapFocus } from "./WorldMap";

// Stable sensor options: the clock re-renders every second and must not reset a drag in progress.
const POINTER_SENSOR = { activationConstraint: { distance: 4 } };
const KEYBOARD_SENSOR = { coordinateGetter: sortableKeyboardCoordinates };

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
  const [selection, setSelection] = useState<Selection>(null);
  const [focus, setFocus] = useState<MapFocus | null>(null);
  const now = useNow();
  const lookup = useRef(0);

  useEffect(() => {
    saveState({ locations, preferences: { hour12 } });
  }, [locations, hour12]);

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

  const sensors = useSensors(
    useSensor(PointerSensor, POINTER_SENSOR),
    useSensor(KeyboardSensor, KEYBOARD_SENSOR),
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    setLocations((list) =>
      movePlace(
        list,
        list.findIndex((p) => p.id === active.id),
        list.findIndex((p) => p.id === over.id),
      ),
    );
  };

  const utc = formatClock(now, "UTC", false);
  const selectedId = selection?.kind === "saved" ? selection.id : (savedMatch?.id ?? null);

  return (
    <div className="grid h-dvh grid-rows-[auto_44dvh_minmax(0,1fr)] bg-background text-foreground lg:grid-cols-[400px_minmax(0,1fr)] lg:grid-rows-[auto_minmax(0,1fr)]">
      <header className="relative z-30 border-b border-border bg-panel px-4 pb-3 pt-3 lg:col-start-1 lg:row-start-1 lg:border-r lg:pt-5">
        <div className="mb-3 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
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
        </div>
        <SearchBox saved={locations} now={now} hour12={hour12} onPick={(place) => add(place, true)} />
      </header>

      <main className="relative min-h-0 lg:col-start-2 lg:row-span-2 lg:row-start-1">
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
          onMapClick={handleMapClick}
          onMarkerClick={handleMarkerClick}
        />
      </main>

      <section
        aria-label="My clocks"
        className="min-h-0 overflow-y-auto bg-panel px-3 pb-4 pt-3 lg:col-start-1 lg:row-start-2 lg:border-r lg:border-border"
      >
        <div className="mb-2 flex items-baseline justify-between px-1">
          <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">My clocks</h2>
          <span className="font-mono text-xs text-muted-foreground">{locations.length}</span>
        </div>

        {locations.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border px-4 py-8 text-center">
            <p className="font-display text-base font-semibold">No clocks yet</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Search for a city or country, or tap anywhere on the map to add your first one.
            </p>
          </div>
        ) : (
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
            <SortableContext items={locations.map((p) => p.id)} strategy={verticalListSortingStrategy}>
              <ul className="flex flex-col gap-2">
                {locations.map((place) => (
                  <ClockCard
                    key={place.id}
                    place={place}
                    now={now}
                    hour12={hour12}
                    selected={selectedId === place.id}
                    onSelect={() => {
                      lookup.current++;
                      setSelection({ kind: "saved", id: place.id });
                      flyTo(place);
                    }}
                    onRemove={() => remove(place)}
                  />
                ))}
              </ul>
            </SortableContext>
          </DndContext>
        )}
      </section>
    </div>
  );
}
