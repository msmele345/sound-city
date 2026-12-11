import type { ComponentProps } from "react";

// Unlayered `font: inherit` on button beats layered utilities, so size and
// family are marked important to keep the 12px mono label.
// Disabled reads as unavailable without dropping below AA: faint ink (4.5:1),
// a dashed rule, and no hover or press feedback. Pending states reuse this.
const disabledClass =
  "disabled:cursor-not-allowed disabled:border-dashed disabled:bg-transparent disabled:text-ink-faint disabled:hover:bg-transparent disabled:hover:text-ink-faint";

const variantClass = {
  quiet:
    "min-h-9 min-w-9 shrink-0 pointer-coarse:min-h-11 pointer-coarse:min-w-11 border border-rule px-3 py-2 font-mono! text-label! uppercase tracking-[0.14em] text-ink-dim transition-colors duration-150 hover:bg-panel hover:text-signal",
  // Active panel class string: a toggle that is on (Lights). Pair it with aria-pressed.
  pressed:
    "min-h-9 min-w-9 shrink-0 pointer-coarse:min-h-11 pointer-coarse:min-w-11 border border-rule px-3 py-2 font-mono! text-label! uppercase tracking-[0.14em] bg-panel text-signal transition-colors duration-150 hover:bg-panel hover:text-signal",
} as const;

export function Button({
  variant = "quiet",
  type = "button",
  confirming = false,
  ...props
}: ComponentProps<"button"> & {
  variant?: keyof typeof variantClass;
  confirming?: boolean;
}) {
  return (
    <button
      {...props}
      type={type}
      data-confirm={confirming ? "true" : undefined}
      className={`${variantClass[variant]} ${disabledClass} pressable`}
    />
  );
}
