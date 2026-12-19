<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules

- Sun position, sunrise/sunset and the night overlay come only from `src/lib/sun.ts` (NOAA/Meeus formulas from the UTC instant). Why: one tested source keeps the map and the clock cards in agreement.
- Time zone offsets, DST and local times come only from `Intl` with IANA zone ids via `src/lib/timezone.ts`; never store or hardcode an offset. Why: offsets change with DST and law.
- Coordinates → IANA zone uses `@photostructure/tz-lookup` offline; place names use key-less services (Open-Meteo search, Nominatim reverse) in `src/lib/geocode.ts`. Why: the app must work without paid APIs.
- The explorer UI is browser-only: `src/routes/index.tsx` lazy-loads it inside `<ClientOnly>`. Why: MapLibre, the clock and localStorage cannot render on the server.
- Saved places and preferences go through `src/lib/locations.ts` (`addPlace` dedupes, `parseStoredState` validates). Why: one place enforces no-duplicates and safe restore.
- MapLibre paint colours live in the `MAP` constant in `WorldMap.tsx`; all other colours are tokens in `src/styles.css`. Why: map layers cannot read CSS variables.
- Saved places are listed once, in the `ClockCard` strip under the map; `ClockStrip.tsx` owns reordering. Why: a second list of the same items was duplicative and would fight over order.
- The displayed instant is one `now` owned by `Explorer.tsx` (live clock or the timeline's chosen time) and passed down as a prop; components never read the system clock themselves, and timeline date maths lives in `src/lib/timeline.ts`. Why: the map, sun and every clock must show the same moment.
- Weather readings come from Open-Meteo through `src/lib/weather.ts`, kept in °C and converted only for display by `formatTemperature`. Why: one key-less source and one conversion keep units consistent.
