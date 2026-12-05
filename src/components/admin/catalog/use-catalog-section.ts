"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";

import {
  catalogSectionParam,
  parseCatalogSection,
  type CatalogSection,
} from "./catalog-sections";

export function useCatalogSection() {
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const section = parseCatalogSection(searchParams.get(catalogSectionParam));

  function setSection(next: CatalogSection) {
    const params = new URLSearchParams(searchParams.toString());
    if (next === "all") {
      params.delete(catalogSectionParam);
    } else {
      params.set(catalogSectionParam, next);
    }
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, {
      scroll: false,
    });
  }

  return { section, setSection };
}
