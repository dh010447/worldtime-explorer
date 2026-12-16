import { useEffect, useId, useRef, useState } from "react";
import { Check, Loader2, Plus, Search, X } from "lucide-react";
import { searchPlaces, type SearchResult } from "@/lib/geocode";
import { findDuplicate, type Place } from "@/lib/locations";
import { formatShortTime } from "@/lib/timezone";

interface SearchBoxProps {
  saved: Place[];
  now: Date;
  hour12: boolean;
  onPick: (place: Place) => void;
}

type Status = "idle" | "loading" | "done" | "error";

export function SearchBox({ saved, now, hour12, onPick }: SearchBoxProps) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [status, setStatus] = useState<Status>("idle");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const term = query.trim();

  useEffect(() => {
    if (term.length < 2) {
      setResults([]);
      setStatus("idle");
      return;
    }
    const controller = new AbortController();
    setStatus("loading");
    const timer = window.setTimeout(() => {
      searchPlaces(term, controller.signal)
        .then((found) => {
          setResults(found);
          setActive(0);
          setStatus("done");
        })
        .catch((error: unknown) => {
          if (controller.signal.aborted) return;
          console.error(error);
          setResults([]);
          setStatus("error");
        });
    }, 250);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [term]);

  useEffect(() => {
    const onDown = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, []);

  const pick = (result: SearchResult) => {
    const { kind: _kind, ...place } = result;
    onPick(place);
    setQuery("");
    setOpen(false);
  };

  const showPanel = open && term.length >= 2;

  return (
    <div ref={rootRef} className="relative">
      <label className="relative block">
        <span className="sr-only">Search for a city or country</span>
        <Search
          className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <input
          type="text"
          role="combobox"
          aria-expanded={showPanel}
          aria-controls={listId}
          aria-autocomplete="list"
          autoComplete="off"
          spellCheck={false}
          value={query}
          placeholder="Search a city or country"
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setOpen(true);
              setActive((i) => Math.min(i + 1, Math.max(results.length - 1, 0)));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((i) => Math.max(i - 1, 0));
            } else if (e.key === "Enter") {
              const result = results[active];
              if (showPanel && result) {
                e.preventDefault();
                pick(result);
              }
            } else if (e.key === "Escape") {
              setOpen(false);
            }
          }}
          className="h-10 w-full rounded-lg border border-input bg-background/60 pl-9 pr-9 text-sm text-foreground outline-hidden transition-colors placeholder:text-muted-foreground focus:border-ring"
        />
        {status === "loading" ? (
          <Loader2 className="absolute right-3 top-1/2 size-4 -translate-y-1/2 animate-spin text-muted-foreground" aria-hidden />
        ) : query ? (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => setQuery("")}
            className="absolute right-1.5 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-full text-muted-foreground hover:text-foreground"
          >
            <X className="size-4" aria-hidden />
          </button>
        ) : null}
      </label>

      {showPanel ? (
        <div className="absolute inset-x-0 top-full z-40 mt-1.5 max-h-80 animate-rise overflow-y-auto rounded-xl border border-border bg-popover p-1 shadow-float">
          <ul id={listId} role="listbox" aria-label="Search results">
            {results.map((result, index) => {
              const isSaved = !!findDuplicate(saved, result);
              const sub = [result.region, result.country].filter((s) => s && s !== result.name).join(", ");
              return (
                <li key={result.id} role="option" aria-selected={index === active}>
                  <button
                    type="button"
                    onClick={() => pick(result)}
                    onMouseEnter={() => setActive(index)}
                    className={`grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-lg px-2.5 py-2 text-left transition-colors ${
                      index === active ? "bg-accent" : ""
                    }`}
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium text-foreground">
                        {result.name}
                        {result.kind === "country" ? (
                          <span className="ml-1.5 rounded bg-muted px-1 py-px text-[10px] font-normal uppercase tracking-wide text-muted-foreground">
                            Country
                          </span>
                        ) : null}
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {sub || result.timeZone}
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      <span className="font-mono text-xs text-muted-foreground">
                        {formatShortTime(now, result.timeZone, hour12)}
                      </span>
                      {isSaved ? (
                        <Check className="size-4 text-primary" aria-label="Already in your clocks" />
                      ) : (
                        <Plus className="size-4 text-muted-foreground" aria-hidden />
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {status === "loading" && results.length === 0 ? (
            <p className="px-3 py-2.5 text-sm text-muted-foreground">Searching…</p>
          ) : null}
          {status === "done" && results.length === 0 ? (
            <p className="px-3 py-2.5 text-sm text-muted-foreground">No places found for “{term}”.</p>
          ) : null}
          {status === "error" ? (
            <p className="px-3 py-2.5 text-sm text-muted-foreground">
              Search isn’t reachable right now. You can still tap the map to add a place.
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
