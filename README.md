# Worldtime Daynight Atlas

Build: WorldTime Explorer

Create a polished, responsive personal world clock web application called WorldTime Explorer.

Main objective

Build an interactive world map that displays the current time around the world and visually distinguishes daylight from nighttime.

Interactive map

Use MapLibre GL JS.

Display a detailed world map with an attractive dark theme.

Support mouse dragging, panning, scrolling to zoom, double-click zoom and touch gestures.

Allow users to click anywhere on the map to select a location.

Display a marker for every saved location.

Clicking a saved marker should display its local time and location information.

Include a button to return to the full-world view.

Day and night visualization

Calculate the current position of the sun using the current UTC time.

Render an accurate daylight/nighttime overlay across the entire Earth.

Display the solar terminator (the boundary between day and night).

Update the overlay automatically as time passes.

Ensure the overlay works at different zoom levels.

Account for the seasonal changes in sunlight and Earth’s axial tilt.

World clocks

Allow users to search for cities and countries.

Allow users to add locations to their personal clock list.

Automatically determine the correct IANA time zone.

Display each location’s:



City and country

Current local time

Local date

Time zone abbreviation

UTC offset

Day or night status

Sunrise and sunset times

Saved locations

Allow adding and removing locations.

Allow reordering saved locations.

Save preferences and locations in browser local storage.

Restore saved locations when the application is reopened.

Prevent duplicate locations.

Design

Modern dark interface.

Large interactive map as the primary visual element.

Compact clock cards in a sidebar.

Beautiful typography and subtle animations.

Clearly distinguish daytime and nighttime.

Responsive desktop and mobile layouts.

Technical requirements

Use accurate astronomical calculations for sunlight positioning.

Use IANA time zone data and handle daylight saving time automatically.

Do not use hardcoded time zone offsets.

Keep the application functional without requiring a paid API wherever possible.

Implement real functionality rather than static mockups.

Build the initial working application first. Test the map interactions, time calculations, location search, saved locations and daylight/nighttime overlay. Do not leave placeholder functionality.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://worldtime-daynight-atlas.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/cd2dc15f-7899-50f9-80aa-27df455e3de3).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
