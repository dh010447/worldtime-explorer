import type { HandAngles } from "@/lib/clock-info";

interface AnalogClockProps {
  hands: HandAngles;
  daylight: boolean;
  weekday: string;
  dayMonth: string;
  /** Spoken description, e.g. "14:05, Wed 16 Dec". */
  label: string;
  className?: string;
}

const TICKS = Array.from({ length: 60 }, (_, i) => i);

/** Analog face: white by day, black by night, with the local date inside. */
export function AnalogClock({ hands, daylight, weekday, dayMonth, label, className = "" }: AnalogClockProps) {
  return (
    <svg
      viewBox="0 0 100 100"
      role="img"
      aria-label={label}
      data-face={daylight ? "day" : "night"}
      className={`${daylight ? "text-clock-day-ink" : "text-clock-night-ink"} ${className}`}
    >
      <circle
        cx="50"
        cy="50"
        r="48.5"
        className={daylight ? "fill-clock-day stroke-day" : "fill-clock-night stroke-night"}
        strokeWidth="2"
      />
      {TICKS.map((i) => {
        const major = i % 5 === 0;
        return (
          <line
            key={i}
            x1="50"
            y1="5"
            x2="50"
            y2={major ? 11 : 7}
            stroke="currentColor"
            strokeWidth={major ? (i % 15 === 0 ? 2.2 : 1.4) : 0.5}
            strokeOpacity={major ? 1 : 0.55}
            strokeLinecap="round"
            transform={`rotate(${i * 6} 50 50)`}
          />
        );
      })}
      <text x="50" y="34" textAnchor="middle" fill="currentColor" className="font-sans text-[9.5px] font-semibold uppercase tracking-[0.12em]">
        {weekday}
      </text>
      <text x="50" y="74" textAnchor="middle" fill="currentColor" className="font-sans text-[10.5px] font-semibold">
        {dayMonth}
      </text>
      <line x1="50" y1="56" x2="50" y2="27" stroke="currentColor" strokeWidth="3.6" strokeLinecap="round" transform={`rotate(${hands.hour} 50 50)`} />
      <line x1="50" y1="58" x2="50" y2="14" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" transform={`rotate(${hands.minute} 50 50)`} />
      <line x1="50" y1="62" x2="50" y2="11" className="stroke-destructive" strokeWidth="1" strokeLinecap="round" transform={`rotate(${hands.second} 50 50)`} />
      <circle cx="50" cy="50" r="2.6" fill="currentColor" />
      <circle cx="50" cy="50" r="1.1" className="fill-destructive" />
    </svg>
  );
}
