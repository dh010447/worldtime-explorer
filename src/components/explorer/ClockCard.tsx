import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, Moon, Sun, Sunrise, Sunset, X } from "lucide-react";
import type { Place } from "@/lib/locations";
import { clockInfo } from "@/lib/clock-info";
import { AnalogClock } from "./AnalogClock";

interface ClockCardProps {
  place: Place;
  now: Date;
  hour12: boolean;
  selected: boolean;
  onSelect: () => void;
  onRemove: () => void;
}

export function ClockCard({ place, now, hour12, selected, onSelect, onRemove }: ClockCardProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: place.id });
  const info = clockInfo(place, now, hour12);
  const sub = [place.region, place.country].filter((s) => s && s !== place.name).join(", ");
  const digital = `${info.clock.time}${info.clock.period ? ` ${info.clock.period}` : ""}`;

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      data-phase={info.daylight ? "day" : "night"}
      className={`group relative flex w-[21rem] max-w-[88vw] shrink-0 snap-start animate-rise items-stretch overflow-hidden rounded-xl border bg-card transition-[border-color,box-shadow] ${
        selected
          ? info.daylight
            ? "border-day/70"
            : "border-night/70"
          : "border-border hover:border-input"
      } ${isDragging ? "z-10 shadow-float" : ""}`}
    >
      <button
        type="button"
        onClick={onSelect}
        aria-label={`Show ${place.name} on the map`}
        aria-pressed={selected}
        className="grid min-w-0 flex-1 grid-cols-[auto_minmax(0,1fr)] items-center gap-3 py-2.5 pl-3 pr-1 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
      >
        <AnalogClock
          hands={info.hands}
          daylight={info.daylight}
          weekday={info.faceDate.weekday}
          dayMonth={info.faceDate.dayMonth}
          label={`Clock showing ${digital}, ${info.faceDate.weekday} ${info.faceDate.dayMonth}`}
          className="size-24 shrink-0"
        />

        <div className="min-w-0">
          <p className="truncate font-display text-[15px] font-semibold leading-tight text-foreground">
            {place.name}
          </p>
          <p className="truncate text-xs text-muted-foreground">{sub || "Open sea"}</p>

          <p className="mt-1.5 font-mono text-base font-medium leading-none tracking-tight text-foreground">
            {info.clock.time}
            <span className="text-xs text-muted-foreground">:{info.clock.seconds}</span>
            {info.clock.period ? (
              <span className="ml-1 text-[10px] text-muted-foreground">{info.clock.period}</span>
            ) : null}
          </p>

          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted-foreground">
            <span
              className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 font-medium ${
                info.daylight ? "bg-day-soft text-day" : "bg-night-soft text-night"
              }`}
            >
              {info.daylight ? (
                <Sun className="size-3" aria-hidden />
              ) : (
                <Moon className="size-3" aria-hidden />
              )}
              {info.daylight ? "Day" : "Night"}
            </span>
            <span className="whitespace-nowrap">
              <span className="font-medium text-foreground">{info.abbreviation}</span> ·{" "}
              {info.offset}
            </span>
          </div>

          <div className="mt-1 text-[11px] text-muted-foreground">
            {info.polar ? (
              <span>{info.polar}</span>
            ) : (
              <span className="flex items-center gap-2.5 font-mono">
                <span className="flex items-center gap-1" title="Sunrise">
                  <Sunrise className="size-3 text-day" aria-label="Sunrise" />
                  {info.sunrise}
                </span>
                <span className="flex items-center gap-1" title="Sunset">
                  <Sunset className="size-3 text-night" aria-label="Sunset" />
                  {info.sunset}
                </span>
              </span>
            )}
          </div>
        </div>
      </button>

      <div className="flex w-8 shrink-0 flex-col justify-between">
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove ${place.name}`}
          className="grid h-9 place-items-center text-muted-foreground/60 transition-colors hover:text-destructive focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
        >
          <X className="size-4" aria-hidden />
        </button>
        <button
          type="button"
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          aria-label={`Reorder ${place.name}`}
          title="Drag to reorder"
          className="grid h-9 cursor-grab touch-none place-items-center text-muted-foreground/60 transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring active:cursor-grabbing"
        >
          <GripVertical className="size-4" aria-hidden />
        </button>
      </div>
    </li>
  );
}
