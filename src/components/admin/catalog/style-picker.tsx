"use client";

import { useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { chicagoStyleOptions } from "@/lib/chicago-styles";

import { Field, formValue } from "../form-primitives";

const stylesField = "styles";
const draftStyleField = "draftStyle";

function styleKey(style: string) {
  return style.trim().toLowerCase();
}

function withStyle(styles: readonly string[], style: string) {
  const key = styleKey(style);
  if (!key || styles.some((item) => styleKey(item) === key)) return [...styles];
  return [...styles, style.trim()];
}

const knownKeys = new Set(chicagoStyleOptions.map(styleKey));

export function StylePicker({
  defaultStyles = [],
}: {
  defaultStyles?: readonly string[];
}) {
  const draftRef = useRef<HTMLInputElement>(null);
  const [chosen, setChosen] = useState(() => [...defaultStyles]);
  const [custom, setCustom] = useState(() =>
    defaultStyles
      .filter((style) => !knownKeys.has(styleKey(style)))
      .reduce<string[]>(withStyle, []),
  );

  const isChosen = (style: string) =>
    chosen.some((item) => styleKey(item) === styleKey(style));

  function toggle(style: string, checked: boolean) {
    setChosen(
      checked
        ? withStyle(chosen, style)
        : chosen.filter((item) => styleKey(item) !== styleKey(style)),
    );
  }

  function addDraft() {
    const draft = draftRef.current;
    const text = draft?.value.trim() ?? "";
    if (!draft || !text) return;
    const key = styleKey(text);
    const existing =
      chicagoStyleOptions.find((style) => styleKey(style) === key) ??
      custom.find((style) => styleKey(style) === key);
    if (existing) {
      toggle(existing, true);
    } else {
      setCustom(withStyle(custom, text));
      setChosen(withStyle(chosen, text));
    }
    draft.value = "";
  }

  return (
    <fieldset className="min-w-0 sm:col-span-2">
      <legend className="float-left mb-1 w-full font-mono text-label uppercase tracking-[0.16em] text-ink-faint">
        Styles
      </legend>
      <div className="clear-left flex flex-wrap gap-2">
        {[...chicagoStyleOptions, ...custom].map((style) => (
          <Chip
            key={style}
            pressed={isChosen(style)}
            checked={isChosen(style)}
            onChange={(event) => toggle(style, event.target.checked)}
          >
            {style}
          </Chip>
        ))}
      </div>
      {chosen.map((style, index) => (
        <input key={index} type="hidden" name={stylesField} value={style} />
      ))}
      <div className="mt-4 flex flex-wrap items-end gap-2">
        <div className="min-w-48 flex-1">
          <Field
            label="Custom style"
            name={draftStyleField}
            required={false}
            inputRef={draftRef}
            onKeyDown={(event) => {
              if (event.key !== "Enter") return;
              event.preventDefault();
              addDraft();
            }}
          />
        </div>
        <Button onClick={addDraft}>Add style</Button>
      </div>
    </fieldset>
  );
}

export function stylesFromForm(form: FormData) {
  return withStyle(
    form.getAll(stylesField).map(String),
    formValue(form, draftStyleField),
  );
}
