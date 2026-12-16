import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, X } from "lucide-react";
import { movePlace, type Place } from "@/lib/locations";
import { clockInfo } from "@/lib/clock-info";

// Stable sensor options: the clock re-renders every second and must not reset a drag in progress.
const POINTER_SENSOR = { activationConstraint: { distance: 4 } };
const KEYBOARD_SENSOR = { coordinateGetter: sortableKeyboardCoordinates };

interface SavedListProps {
  locations: Place[];
  now: Date;
  hour12: boolean;
  selectedId: string | null;
  onSelect: (place: Place) => void;
  onRemove: (place: Place) => void;
  onReorder: (update: (list: Place[]) => Place[]) => void;
}

/** Compact, reorderable list of the saved locations for the sidebar. */
export function SavedList({ locations, now, hour12, selectedId, onSelect, onRemove, onReorder }: SavedListProps) {
  const sensors = useSensors(useSensor(PointerSensor, POINTER_SENSOR), useSensor(KeyboardSensor, KEYBOARD_SENSOR));

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    onReorder((list) =>
      movePlace(
        list,
        list.findIndex((p) => p.id === active.id),
        list.findIndex((p) => p.id === over.id),
      ),
    );
  };

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
      <SortableContext items={locations.map((p) => p.id)} strategy={verticalListSortingStrategy}>
        <ul className="flex flex-col gap-1.5">
          {locations.map((place) => (
            <SavedRow
              key={place.id}
              place={place}
              now={now}
              hour12={hour12}
              selected={selectedId === place.id}
              onSelect={() => onSelect(place)}
              onRemove={() => onRemove(place)}
            />
          ))}
        </ul>
      </SortableContext>
    </DndContext>
  );
}

interface SavedRowProps {
  place: Place;
  now: Date;
  hour12: boolean;
  selected: boolean;
  onSelect: () => void;
  onRemove: () => void;
}

function SavedRow({ place, now, hour12, selected, onSelect, onRemove }: SavedRowProps) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ id: place.id });
  const info = clockInfo(place, now, hour12);
  const sub = [place.region, place.country].filter((s) => s && s !== place.name).join(", ");

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`relative flex items-stretch overflow-hidden rounded-lg border bg-card transition-[border-color,box-shadow] ${
        selected ? (info.daylight ? "border-day/70" : "border-night/70") : "border-border hover:border-input"
      } ${isDragging ? "z-10 shadow-float" : ""}`}
    >
      <button
        type="button"
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        aria-label={`Reorder ${place.name}`}
        className="grid w-7 shrink-0 cursor-grab touch-none place-items-center text-muted-foreground/60 transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring active:cursor-grabbing"
      >
        <GripVertical className="size-4" aria-hidden />
      </button>
      <button
        type="button"
        onClick={onSelect}
        aria-label={`Go to ${place.name}`}
        aria-pressed={selected}
        className="grid min-w-0 flex-1 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2 py-2 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
      >
        <span
          className={`size-2 shrink-0 rounded-full ${info.daylight ? "bg-day" : "bg-night"}`}
          role="img"
          aria-label={info.daylight ? "Day" : "Night"}
        />
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium leading-tight text-foreground">{place.name}</span>
          <span className="block truncate text-[11px] text-muted-foreground">{sub || "Open sea"}</span>
        </span>
        <span className="font-mono text-sm text-foreground">
          {info.clock.time}
          {info.clock.period ? (
            <span className="ml-0.5 text-[10px] text-muted-foreground">{info.clock.period}</span>
          ) : null}
        </span>
      </button>
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Remove ${place.name} from saved locations`}
        className="grid w-8 shrink-0 place-items-center text-muted-foreground/60 transition-colors hover:text-destructive focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
      >
        <X className="size-4" aria-hidden />
      </button>
    </li>
  );
}
