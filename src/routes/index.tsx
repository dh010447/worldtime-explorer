import { lazy, Suspense } from "react";
import { ClientOnly, createFileRoute } from "@tanstack/react-router";

// The map and the clocks read the browser's clock and storage, so they load in the browser only.
const Explorer = lazy(() => import("@/components/explorer/Explorer"));

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "WorldTime Explorer — live world clock and day/night map" },
      {
        name: "description",
        content:
          "See the current time anywhere on an interactive world map with a live day and night overlay, sunrise and sunset times, and your own list of city clocks.",
      },
      { property: "og:title", content: "WorldTime Explorer — live world clock and day/night map" },
      {
        property: "og:description",
        content:
          "An interactive world map showing local times, daylight and darkness in real time. Save the cities you care about.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Loading() {
  return (
    <div className="grid h-dvh place-items-center bg-background text-foreground">
      <div className="text-center">
        <h1 className="font-display text-2xl font-semibold tracking-tight">WorldTime Explorer</h1>
        <p className="mt-2 text-sm text-muted-foreground">Loading the world…</p>
      </div>
    </div>
  );
}

function Index() {
  return (
    <ClientOnly fallback={<Loading />}>
      <Suspense fallback={<Loading />}>
        <Explorer />
      </Suspense>
    </ClientOnly>
  );
}
