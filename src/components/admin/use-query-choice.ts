"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";

/**
 * A fixed choice kept in one query parameter. A missing or unknown value reads
 * as the default, choosing the default removes the parameter, and other
 * parameters are kept.
 */
export function useQueryChoice<Value extends string>(
  param: string,
  choices: readonly { value: Value }[],
  defaultValue: Value,
): [Value, (next: Value) => void] {
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const raw = searchParams.get(param);
  const choice =
    choices.find(({ value }) => value === raw)?.value ?? defaultValue;

  function setChoice(next: Value) {
    const params = new URLSearchParams(searchParams.toString());
    if (next === defaultValue) {
      params.delete(param);
    } else {
      params.set(param, next);
    }
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, {
      scroll: false,
    });
  }

  return [choice, setChoice];
}
