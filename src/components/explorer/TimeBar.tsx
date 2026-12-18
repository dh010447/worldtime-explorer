import { useState } from "react";
import * as SliderPrimitive from "@radix-ui/react-slider";
import { CalendarIcon, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, RotateCcw } from "lucide-react";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { MINUTES_PER_DAY, minuteOfDay, shiftDays, shiftHours, withLocalDate, withMinuteOfDay } from "@/lib/timeline";
import { formatDate, formatShortTime, viewerZone, wallClock } from "@/lib/timezone";

interface TimeBarProps {
  /** The instant the whole app is showing. */
  now: Date;
  /** True while following the real clock. */
  live: boolean;
  hour12: boolean;
  onChange: (date: Date) => void;
  onNow: () => void;
}

const STEP =
  "grid size-7 shrink-0 place-items-center rounded-md border border-border bg-background/60 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring";

const FIRST_MONTH = new Date(1900, 0);
const LAST_MONTH = new Date(2100, 11);

export function TimeBar({ now, live, hour12, onChange, onNow }: TimeBarProps) {
  const [open, setOpen] = useState(false);
  const zone = viewerZone();
  const w = wallClock(now, zone);
  const selectedDay = new Date(w.year, w.month - 1, w.day);
  const ticks = hour12 ? ["12 am", "6 am", "12 pm", "6 pm", "12 am"] : ["00:00", "06:00", "12:00", "18:00", "24:00"];

  return (
    <section aria-label="Timeline" className="shrink-0 border-t border-border bg-panel px-3 py-2 lg:px-4">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 lg:grid-cols-[auto_minmax(0,1fr)_auto]">
        <div className="flex min-w-0 items-center gap-2.5">
          <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
              <button
                type="button"
                aria-label={`Choose a date, showing ${formatDate(now, zone)}`}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-border bg-background/60 px-2.5 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
              >
                <CalendarIcon className="size-3.5 text-primary" aria-hidden />
                {formatDate(now, zone)}
              </button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="start" side="top">
              <Calendar
                mode="single"
                selected={selectedDay}
                defaultMonth={selectedDay}
                captionLayout="dropdown"
                startMonth={FIRST_MONTH}
                endMonth={LAST_MONTH}
                onSelect={(day) => {
                  if (!day) return;
                  onChange(withLocalDate(now, zone, day.getFullYear(), day.getMonth() + 1, day.getDate()));
                  setOpen(false);
                }}
                className="pointer-events-auto p-3"
              />
            </PopoverContent>
          </Popover>
          <p className="min-w-0 truncate text-xs text-muted-foreground">
            <span data-testid="timeline-time" className="font-mono text-sm font-medium text-foreground">
              {formatShortTime(now, zone, hour12)}
            </span>{" "}
            your time
          </p>
        </div>

        <div className="order-last col-span-2 flex min-w-0 items-start gap-1.5 lg:order-none lg:col-span-1">
          <button type="button" aria-label="Back one day" onClick={() => onChange(shiftDays(now, zone, -1))} className={STEP}>
            <ChevronsLeft className="size-4" aria-hidden />
          </button>
          <button type="button" aria-label="Back one hour" onClick={() => onChange(shiftHours(now, -1))} className={STEP}>
            <ChevronLeft className="size-4" aria-hidden />
          </button>
          <div className="min-w-0 flex-1 px-2">
            <SliderPrimitive.Root
              min={0}
              max={MINUTES_PER_DAY - 1}
              step={5}
              value={[minuteOfDay(now, zone)]}
              onValueChange={([minutes]) => {
                if (minutes !== undefined) onChange(withMinuteOfDay(now, zone, minutes));
              }}
              className="relative flex h-7 w-full touch-none select-none items-center"
            >
              <SliderPrimitive.Track className="relative h-1.5 w-full grow overflow-hidden rounded-full bg-primary/20">
                <SliderPrimitive.Range className="absolute h-full bg-primary" />
              </SliderPrimitive.Track>
              <SliderPrimitive.Thumb
                aria-label="Time of day"
                aria-valuetext={formatShortTime(now, zone, hour12)}
                className="block size-4 cursor-grab rounded-full border-2 border-primary bg-background shadow-float transition-transform hover:scale-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring active:cursor-grabbing"
              />
            </SliderPrimitive.Root>
            <div aria-hidden className="flex justify-between font-mono text-[10px] leading-none text-muted-foreground">
              {ticks.map((label, i) => (
                <span key={i}>{label}</span>
              ))}
            </div>
          </div>
          <button type="button" aria-label="Forward one hour" onClick={() => onChange(shiftHours(now, 1))} className={STEP}>
            <ChevronRight className="size-4" aria-hidden />
          </button>
          <button type="button" aria-label="Forward one day" onClick={() => onChange(shiftDays(now, zone, 1))} className={STEP}>
            <ChevronsRight className="size-4" aria-hidden />
          </button>
        </div>

        <div className="flex shrink-0 items-center gap-2.5">
          <span data-testid="timeline-status" className="hidden items-center gap-1.5 text-[11px] text-muted-foreground sm:flex">
            <span className={`size-2 rounded-full ${live ? "bg-day" : "bg-muted-foreground"}`} />
            {live ? "Live" : "Chosen time"}
          </span>
          <button
            type="button"
            onClick={onNow}
            disabled={live}
            className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-default disabled:opacity-40"
          >
            <RotateCcw className="size-3.5" aria-hidden />
            Now
          </button>
        </div>
      </div>
    </section>
  );
}
