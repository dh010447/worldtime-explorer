import { Loader2, Moon, Plus, Sun, Sunrise, Sunset, X, Check } from "lucide-react";
import type { Place, TemperatureUnit } from "@/lib/locations";
import { formatTemperature, useTemperature } from "@/lib/weather";
import { clockInfo } from "@/lib/clock-info";

interface PlaceDetailsProps {
  place: Place;
  now: Date;
  hour12: boolean;
  temperatureUnit: TemperatureUnit;
  saved: boolean;
  resolving: boolean;
  onAdd: () => void;
  onClose: () => void;
}

/** Popup shown on the map for a clicked point or a saved marker. */
export function PlaceDetails({ place, now, hour12, temperatureUnit, saved, resolving, onAdd, onClose }: PlaceDetailsProps) {
  const info = clockInfo(place, now, hour12);
  const temperature = useTemperature(place.lat, place.lon);
  const sub = [place.region, place.country].filter((s) => s && s !== place.name).join(", ");
  return (
    <div className="w-60 p-3.5 font-sans" role="dialog" aria-label={`${place.name} details`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate font-display text-base font-semibold leading-tight text-foreground">
            {place.name}
          </p>
          <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-muted-foreground">
            {resolving ? <Loader2 className="size-3 animate-spin" aria-hidden /> : null}
            {resolving ? "Finding the nearest place…" : sub || "Open sea"}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close details"
          className="-mr-1 -mt-1 grid size-7 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
        >
          <X className="size-4" aria-hidden />
        </button>
      </div>

      <div className="mt-2.5 flex items-end justify-between gap-2">
        <p className="font-mono text-3xl font-medium leading-none tracking-tight text-foreground">
          {info.clock.time}
          <span className="text-base text-muted-foreground">:{info.clock.seconds}</span>
          {info.clock.period ? (
            <span className="ml-1 text-xs text-muted-foreground">{info.clock.period}</span>
          ) : null}
        </p>
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
            info.daylight ? "bg-day-soft text-day" : "bg-night-soft text-night"
          }`}
        >
          {info.daylight ? <Sun className="size-3" aria-hidden /> : <Moon className="size-3" aria-hidden />}
          {info.daylight ? "Day" : "Night"}
        </span>
      </div>

      <p className="mt-2 text-xs text-muted-foreground">
        <span className="font-medium text-foreground">{info.relativeDay}</span> · {info.date}
      </p>
      <p className="mt-0.5 text-xs text-muted-foreground">
        <span className="font-medium text-foreground">{info.abbreviation}</span> · {info.offset} ·{" "}
        {place.timeZone}
      </p>

      <div className="mt-2.5 flex items-center gap-4 border-t border-border pt-2.5 text-xs text-muted-foreground">
        {info.polar ? (
          <span>{info.polar} — the sun doesn’t {info.polar === "Polar night" ? "rise" : "set"} today</span>
        ) : (
          <>
            <span className="flex items-center gap-1.5">
              <Sunrise className="size-3.5 text-day" aria-hidden />
              <span className="font-mono text-foreground">{info.sunrise}</span>
            </span>
            <span className="flex items-center gap-1.5">
              <Sunset className="size-3.5 text-night" aria-hidden />
              <span className="font-mono text-foreground">{info.sunset}</span>
            </span>
          </>
        )}
      </div>
      <p className="mt-1.5 flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>Length of day</span>
        <span className="font-mono text-foreground" data-testid="day-length">
          {info.dayLength}
        </span>
      </p>
      <p className="mt-1 flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>Length of night</span>
        <span className="font-mono text-foreground" data-testid="night-length">
          {info.nightLength}
        </span>
      </p>
      <p className="mt-1 flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>Daylight left</span>
        <span className="font-mono text-foreground" data-testid="daylight-left">
          {info.daylightLeft}
        </span>
      </p>
      <p className="mt-1 flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>Temperature now</span>
        <span className="font-mono text-foreground" data-testid="temperature">
          {temperature.status === "ready"
            ? formatTemperature(temperature.celsius, temperatureUnit)
            : temperature.status === "loading"
              ? "…"
              : "Unavailable"}
        </span>
      </p>

      {saved ? (
        <p className="mt-3 flex items-center gap-1.5 text-xs font-medium text-primary">
          <Check className="size-3.5" aria-hidden /> In your clocks
        </p>
      ) : (
        <button
          type="button"
          onClick={onAdd}
          className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <Plus className="size-4" aria-hidden /> Add to my clocks
        </button>
      )}
    </div>
  );
}
