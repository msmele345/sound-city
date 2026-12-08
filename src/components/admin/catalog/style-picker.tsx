"use client";

import { useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { chicagoStyleOptions } from "@/lib/chicago-styles";

import { Field, formValue } from "../form-primitives";

const stylesField = "styles";
const customStyleField = "customStyle";

function styleKey(style: string) {
  return style.trim().toLowerCase();
}

/** The styles without blanks or repeats, each kept as first spelled. */
function uniqueStyles(styles: readonly string[]) {
  const seen = new Set<string>();
  return styles.map((style) => style.trim()).filter((style) => {
    const key = styleKey(style);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

const knownKeys = new Set(chicagoStyleOptions.map(styleKey));

/**
 * The Chicago styles as chips, plus any custom styles the maintainer adds.
 * Each chosen style travels in its own hidden `styles` field, in the order it
 * was chosen. A custom style stays on screen when unchecked so it can come back.
 */
export function StylePicker({
  defaultStyles = [],
}: {
  defaultStyles?: readonly string[];
}) {
  const draftRef = useRef<HTMLInputElement>(null);
  const [chosen, setChosen] = useState(() => uniqueStyles(defaultStyles));
  const [custom, setCustom] = useState(() =>
    chosen.filter((style) => !knownKeys.has(styleKey(style))),
  );

  const isChosen = (style: string) =>
    chosen.some((item) => styleKey(item) === styleKey(style));

  function toggle(style: string, checked: boolean) {
    setChosen(
      checked
        ? uniqueStyles([...chosen, style])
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
      setCustom([...custom, text]);
      setChosen(uniqueStyles([...chosen, text]));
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
      {chosen.map((style) => (
        <input key={style} type="hidden" name={stylesField} value={style} />
      ))}
      <div className="mt-4 flex flex-wrap items-end gap-2">
        <div className="min-w-48 flex-1">
          <Field
            label="Custom style"
            name={customStyleField}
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

/**
 * The styles to send: the chosen chips, then any custom text typed but not
 * yet added, without repeats.
 */
export function stylesFromForm(form: FormData) {
  return uniqueStyles([
    ...form.getAll(stylesField).map(String),
    formValue(form, customStyleField),
  ]);
}
