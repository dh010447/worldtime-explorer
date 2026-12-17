import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { SortableContext, horizontalListSortingStrategy, sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { movePlace, type Place } from "@/lib/locations";
import { ClockCard } from "./ClockCard";

// Stable sensor options: the clock re-renders every second and must not reset a drag in progress.
const POINTER_SENSOR = { activationConstraint: { distance: 4 } };
const KEYBOARD_SENSOR = { coordinateGetter: sortableKeyboardCoordinates };

interface ClockStripProps {
  locations: Place[];
  now: Date;
  hour12: boolean;
  selectedId: string | null;
  onSelect: (place: Place) => void;
  onRemove: (place: Place) => void;
  onReorder: (update: (list: Place[]) => Place[]) => void;
}

/** The row of clock cards under the map; the one place saved locations are reordered. */
export function ClockStrip({ locations, now, hour12, selectedId, onSelect, onRemove, onReorder }: ClockStripProps) {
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
      <SortableContext items={locations.map((p) => p.id)} strategy={horizontalListSortingStrategy}>
        <ul className="flex snap-x gap-2 overflow-x-auto px-3 py-3 [scrollbar-width:thin]">
          {locations.map((place) => (
            <ClockCard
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
