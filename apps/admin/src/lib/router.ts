import { useSyncExternalStore } from "react";
import { parseRoute, type Route, routePath } from "./routes";

function current(): string {
  const hash = window.location.hash.replace(/^#/, "");
  return hash.startsWith("/") ? hash : "/";
}

function subscribe(cb: () => void): () => void {
  window.addEventListener("hashchange", cb);
  return () => window.removeEventListener("hashchange", cb);
}

export function useRoute(): Route {
  return parseRoute(useSyncExternalStore(subscribe, current));
}

export function hrefOf(route: Route): string {
  return `#${routePath(route)}`;
}

export function navigate(route: Route): void {
  window.location.hash = routePath(route);
  window.scrollTo(0, 0);
}
