/**
 * After a failed request, a pressed button that was disabled while it ran can
 * leave focus on the page body.
 */
export function keepFocusAfterFailure(button: HTMLElement | null) {
  if (!button) return;
  requestAnimationFrame(() => {
    const active = document.activeElement;
    const dropped =
      active === null ||
      active === document.body ||
      active === document.getElementById("content");
    if (button.isConnected && dropped) {
      button.focus();
    }
  });
}
