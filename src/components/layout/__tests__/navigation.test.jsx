import { describe, expect, it, beforeEach } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import AppLayout from "../AppLayout";

describe("Collapsible vertical navigation (desktop & mobile)", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("toggles desktop sidebar to icon-only collapsed mode and persists preference", () => {
    render(
      <MemoryRouter>
        <AppLayout />
      </MemoryRouter>
    );

    const aside = screen.getByLabelText("Primary navigation");
    expect(aside).not.toHaveClass("is-collapsed");

    const collapseButtons = screen.getAllByRole("button", { name: /Collapse sidebar to icons/i });
    fireEvent.click(collapseButtons[0]);

    expect(aside).toHaveClass("is-collapsed");
    expect(JSON.parse(localStorage.getItem("velora-local-settings")).sidebarCollapsed).toBe(true);

    const expandButtons = screen.getAllByRole("button", { name: /Expand sidebar/i });
    fireEvent.click(expandButtons[0]);
    expect(aside).not.toHaveClass("is-collapsed");
  });

  it("opens and compacts the collapsible vertical mobile drawer without any horizontal bottom bar", () => {
    render(
      <MemoryRouter>
        <AppLayout />
      </MemoryRouter>
    );

    const aside = screen.getByLabelText("Primary navigation");
    const openBtn = screen.getByRole("button", { name: /Open navigation menu/i });
    fireEvent.click(openBtn);
    expect(aside).toHaveClass("is-mobile-open");

    const compactBtn = screen.getByRole("button", { name: /Collapse mobile navigation to icons/i });
    fireEvent.click(compactBtn);
    expect(aside).toHaveClass("is-mobile-compact");

    const closeButtons = screen.getAllByRole("button", { name: /Close navigation menu/i });
    fireEvent.click(closeButtons[0]);
    expect(aside).not.toHaveClass("is-mobile-open");
  });
});
