"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ExternalLink, MapPinned } from "lucide-react";

type RoutePoint = {
  address: string;
  latitude: number;
  longitude: number;
};

type MapInstance = { fitBounds(bounds: MapBounds, padding?: number): void };
type MapBounds = { extend(position: { lat: number; lng: number }): void; isEmpty(): boolean };
type MapOverlay = { setMap(map: MapInstance | null): void };
type MapsApi = {
  Map: new(element: HTMLElement, options: Record<string, unknown>) => MapInstance;
  LatLngBounds: new() => MapBounds;
  Marker: new(options: Record<string, unknown>) => MapOverlay;
  Polyline: new(options: Record<string, unknown>) => MapOverlay;
  importLibrary?: (name: string) => Promise<Record<string, unknown>>;
};
type MapsWindow = Window & { google?: { maps: MapsApi }; gm_authFailure?: () => void };

export function decodeGooglePolyline(encoded: string) {
  const points: Array<{ lat: number; lng: number }> = [];
  let index = 0;
  let latitude = 0;
  let longitude = 0;
  while (index < encoded.length) {
    const decodeValue = () => {
      let result = 0;
      let shift = 0;
      let value: number;
      do {
        value = encoded.charCodeAt(index++) - 63;
        result |= (value & 0x1f) << shift;
        shift += 5;
      } while (value >= 0x20 && index <= encoded.length);
      return result & 1 ? ~(result >> 1) : result >> 1;
    };
    latitude += decodeValue();
    longitude += decodeValue();
    points.push({ lat: latitude / 100_000, lng: longitude / 100_000 });
  }
  return points;
}

function googleDirectionsUrl(pickup: RoutePoint, destination: RoutePoint, stops: RoutePoint[]) {
  const params = new URLSearchParams({
    api: "1",
    origin: `${pickup.latitude},${pickup.longitude}`,
    destination: `${destination.latitude},${destination.longitude}`,
    travelmode: "driving",
  });
  if (stops.length) params.set("waypoints", stops.map((stop) => `${stop.latitude},${stop.longitude}`).join("|"));
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

export function RouteMapPreview({ pickup, destination, stops = [], encodedPolyline, mapsKey }: {
  pickup: RoutePoint;
  destination: RoutePoint;
  stops?: RoutePoint[];
  encodedPolyline?: string;
  mapsKey?: string;
}) {
  const mapElement = useRef<HTMLDivElement>(null);
  const [mapsReady, setMapsReady] = useState(false);
  const [mapsFailed, setMapsFailed] = useState(!mapsKey);
  const routePath = useMemo(() => encodedPolyline ? decodeGooglePolyline(encodedPolyline) : [], [encodedPolyline]);
  const directionsUrl = useMemo(() => googleDirectionsUrl(pickup, destination, stops), [pickup, destination, stops]);

  useEffect(() => {
    if (!mapsKey) return;
    const mapsWindow = window as MapsWindow;
    const previousAuthFailure = mapsWindow.gm_authFailure;
    mapsWindow.gm_authFailure = () => { setMapsFailed(true); setMapsReady(false); };
    const existing = document.querySelector<HTMLScriptElement>("script[data-dovid-maps]");
    const ready = async () => {
      for (let attempt = 0; attempt < 10; attempt += 1) {
        try {
          if (!mapsWindow.google?.maps) throw new Error("Google Maps did not load");
          if (mapsWindow.google.maps.importLibrary) await Promise.all([mapsWindow.google.maps.importLibrary("maps"), mapsWindow.google.maps.importLibrary("marker")]);
          if (mapsWindow.google.maps.Map) { setMapsReady(true); setMapsFailed(false); return; }
        } catch {
          // The asynchronous loader may expose importLibrary before the maps library is ready.
        }
        await new Promise((resolve) => window.setTimeout(resolve, 300));
      }
      setMapsFailed(true);
    };
    const failed = () => setMapsFailed(true);
    const loaded = () => { void ready(); };
    if (mapsWindow.google?.maps) void ready();
    else if (existing) {
      existing.addEventListener("load", loaded, { once: true });
      existing.addEventListener("error", failed, { once: true });
    } else {
      const script = document.createElement("script");
      script.dataset.dovidMaps = "true";
      script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(mapsKey)}&v=weekly&loading=async`;
      script.async = true;
      script.addEventListener("load", loaded, { once: true });
      script.addEventListener("error", failed, { once: true });
      document.head.append(script);
    }
    return () => {
      existing?.removeEventListener("load", loaded);
      existing?.removeEventListener("error", failed);
      mapsWindow.gm_authFailure = previousAuthFailure;
    };
  }, [mapsKey]);

  useEffect(() => {
    if (!mapsReady || mapsFailed || !mapElement.current || !routePath.length) return;
    const maps = (window as MapsWindow).google?.maps;
    if (!maps) return;
    let map: MapInstance | null = null;
    let failureTimer: number | undefined;
    const overlays: MapOverlay[] = [];
    try {
      map = new maps.Map(mapElement.current, {
        center: routePath[0], zoom: 12, clickableIcons: false, fullscreenControl: false,
        mapTypeControl: false, streetViewControl: false, gestureHandling: "cooperative",
      });
      overlays.push(new maps.Polyline({ map, path: routePath, strokeColor: "#F36C21", strokeOpacity: 1, strokeWeight: 5 }));
      const markers = [
        { point: pickup, label: "P", title: `Pickup: ${pickup.address}` },
        ...stops.map((point, index) => ({ point, label: String(index + 1), title: `Stop ${index + 1}: ${point.address}` })),
        { point: destination, label: "D", title: `Destination: ${destination.address}` },
      ];
      markers.forEach(({ point, label, title }) => overlays.push(new maps.Marker({ map, position: { lat: point.latitude, lng: point.longitude }, label, title })));
      const bounds = new maps.LatLngBounds();
      routePath.forEach((point) => bounds.extend(point));
      if (!bounds.isEmpty()) map.fitBounds(bounds, 44);
    } catch {
      failureTimer = window.setTimeout(() => setMapsFailed(true), 0);
    }
    return () => {
      if (failureTimer) window.clearTimeout(failureTimer);
      overlays.forEach((overlay) => overlay.setMap(null));
    };
  }, [destination, mapsFailed, mapsReady, pickup, routePath, stops]);

  return <section className="overflow-hidden rounded-3xl border border-navy/10 bg-cloud" aria-label="Your delivery route">
    <div className="flex items-start gap-3 p-4 sm:p-5">
      <MapPinned className="mt-0.5 size-5 shrink-0 text-orange" aria-hidden="true" />
      <div className="min-w-0"><h3 className="font-extrabold text-navy">Your road route</h3><p className="mt-1 text-xs leading-5 text-slate">Pickup, stops and destination are shown using the route Google returned for this delivery.</p></div>
    </div>
    {!mapsFailed && routePath.length ? <div className="relative"><div ref={mapElement} className="h-64 min-h-64 w-full bg-slate-100" aria-label="Map showing the delivery road route" />{!mapsReady ? <div className="pointer-events-none absolute inset-0 grid place-items-center bg-slate-100 text-sm font-bold text-slate" role="status">Loading your route map…</div> : null}</div> : <div className="grid min-h-40 place-items-center border-y border-navy/10 bg-white p-5 text-center text-sm leading-6 text-slate">The in-page map is unavailable, but you can still open the confirmed route in Google Maps.</div>}
    <a className="flex min-h-12 items-center justify-center gap-2 px-4 text-center text-sm font-bold text-orange" href={directionsUrl} target="_blank" rel="noreferrer">Open full route in Google Maps <ExternalLink className="size-4" aria-hidden="true" /></a>
  </section>;
}
