"use client";

import { useSyncExternalStore } from "react";

export const lightsStorageKey = "sound-city.lights.v1";

// The stored choice is an external store: the server (and the hydration pass)
// reads the default, "on", so a stored "off" never makes the first render lie.
// The button and the rig layer are not parent and child, so they share this
// store. Writes notify in-tab listeners; `storage` carries other tabs.
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

function readStoredLights() {
  return window.localStorage.getItem(lightsStorageKey) !== "off";
}

function readServerLights() {
  return true;
}

function writeStoredLights(on: boolean) {
  window.localStorage.setItem(lightsStorageKey, on ? "on" : "off");
  listeners.forEach((listener) => listener());
}

/** The listener's Lights choice. Anything but a stored "off" reads as on. */
export function useLights() {
  const on = useSyncExternalStore(subscribe, readStoredLights, readServerLights);
  return { on, setOn: writeStoredLights };
}
