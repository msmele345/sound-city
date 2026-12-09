import { useEffect, useRef } from "react";

import { Button } from "./button";

export function LoadError({
  message,
  onRetry,
  retrying = false,
}: {
  message: string;
  onRetry(): void;
  retrying?: boolean;
}) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const wasRetrying = useRef(false);

  // If a retry fails, the disabled button re-enables; keep focus on it when
  // disabling dropped focus onto the page body.
  useEffect(() => {
    if (wasRetrying.current && !retrying) {
      const button = buttonRef.current;
      requestAnimationFrame(() => {
        const active = document.activeElement;
        if (button?.isConnected && (active === null || active === document.body)) {
          button.focus();
        }
      });
    }
    wasRetrying.current = retrying;
  }, [retrying]);

  return (
    <div className="border-b border-rule py-5">
      <p role="alert" className="text-body text-ink-dim">
        {message}
      </p>
      <div className="mt-4">
        <Button
          ref={buttonRef}
          onClick={onRetry}
          disabled={retrying}
          aria-busy={retrying || undefined}
        >
          {retrying ? "Retrying…" : "Retry"}
        </Button>
      </div>
    </div>
  );
}
