import { parseHttpUrl } from "@/lib/http-url";

import {
  healthStatusOptions,
  ownerKindOptions,
  parserStrategyOptions,
  refreshCadenceOptions,
  trustLevelOptions,
} from "./types";

/**
 * Formats an HTTP/HTTPS source target URL without its scheme or leading www,
 * keeping host, non-default port, path, query, and hash so targets on the
 * same site stay distinct. Returns null for non-HTTP(S) values.
 */
export function formatSourceTargetUrl(rawUrl: string): string | null {
  const url = parseHttpUrl(rawUrl.trim());
  if (!url) return null;
  const host = url.host.toLowerCase().replace(/^www\./, "");
  const path = url.pathname.replace(/\/+$/, "");
  return `${host}${path}${url.search}${url.hash}`;
}

function optionLabel(
  options: readonly { value: string; label: string }[],
  value: string,
): string {
  return options.find((option) => option.value === value)?.label ?? value;
}

export function ownerKindLabel(kind: string): string {
  return optionLabel(ownerKindOptions, kind);
}

export function parserStrategyLabel(strategy: string): string {
  return optionLabel(parserStrategyOptions, strategy);
}

export function trustLevelLabel(trust: string): string {
  return optionLabel(trustLevelOptions, trust);
}

export function cadenceLabel(cadence: string): string {
  return optionLabel(refreshCadenceOptions, cadence);
}

export function healthStatusLabel(status: string): string {
  return optionLabel(healthStatusOptions, status);
}
