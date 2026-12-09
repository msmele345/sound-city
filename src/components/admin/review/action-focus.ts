/**
 * After a failed request, a pressed button that was disabled while it ran can
 * leave focus on the page body. Put focus back on it so a retry is one key
 * away. Waits a frame so the button is enabled again.
 */
export function keepFocusAfterFailure(button: HTMLElement | null) {
  if (!button) return;
  requestAnimationFrame(() => {
    const active = document.activeElement;
    if (button.isConnected && (active === null || active === document.body)) {
      button.focus();
    }
  });
}
