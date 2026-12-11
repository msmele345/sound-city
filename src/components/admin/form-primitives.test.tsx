import { createRoot } from "react-dom/client";
import { screen } from "@testing-library/react";

import { DeleteConfirm } from "./form-primitives";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}

// Holds up the render past the scheduler's 5ms frame, so React commits the row
// and yields before running its effects, as on a slow machine.
function SlowToRender() {
  const until = performance.now() + 10;
  while (performance.now() < until) {
    // busy wait
  }
  return null;
}

function whenAdded(container: HTMLElement, selector: string) {
  return new Promise<HTMLElement>((resolve) => {
    const observer = new MutationObserver(() => {
      const element = container.querySelector<HTMLElement>(selector);
      if (!element) return;
      observer.disconnect();
      resolve(element);
    });
    observer.observe(container, { childList: true, subtree: true });
  });
}

describe("DeleteConfirm", () => {
  it("puts focus on Cancel when Delete is pressed the moment the row appears", async () => {
    // Outside act, React runs a row's effects only after it has painted, the
    // way it does in a browser.
    const actEnvironment = globalThis.IS_REACT_ACT_ENVIRONMENT;
    globalThis.IS_REACT_ACT_ENVIRONMENT = false;
    const container = document.body.appendChild(document.createElement("div"));
    const root = createRoot(container);
    try {
      const deleteAdded = whenAdded(container, '[aria-label="Delete smartbar"]');
      root.render(
        <>
          <SlowToRender />
          <DeleteConfirm recordLabel="smartbar" onDelete={async () => true} />
        </>,
      );
      const deleteButton = await deleteAdded;
      deleteButton.focus();
      deleteButton.click();
      await new Promise((resolve) => setTimeout(resolve, 50));

      expect(
        screen.getByRole("button", { name: "Cancel deleting smartbar" }),
      ).toHaveFocus();
    } finally {
      root.unmount();
      container.remove();
      globalThis.IS_REACT_ACT_ENVIRONMENT = actEnvironment;
    }
  });
});
