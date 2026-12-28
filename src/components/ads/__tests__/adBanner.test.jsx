import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import AdBanner from "../AdBanner";

describe("AdBanner", () => {
  it("renders nothing when AdSense environment variables are not configured", () => {
    const { container } = render(
      <MemoryRouter>
        <AdBanner />
      </MemoryRouter>
    );
    expect(container.firstChild).toBeNull();
  });
});
