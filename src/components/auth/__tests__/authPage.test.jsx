import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { AuthProvider } from "../../../context/AuthContext";
import AuthPage from "../../../pages/AuthPage";

describe("AuthPage", () => {
  it("renders Email login, Continue with Google, signup toggle, legal links, and Local Mode fallback", () => {
    render(
      <MemoryRouter>
        <AuthProvider>
          <AuthPage />
        </AuthProvider>
      </MemoryRouter>
    );

    expect(screen.getByRole("button", { name: /Continue with Google/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Sign in$/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Continue in Local Mode/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Privacy Policy/i })).toHaveAttribute("href", "/privacy");
    expect(screen.getByRole("link", { name: /Terms of Service/i })).toHaveAttribute("href", "/terms");

    // Switch to sign-up view
    fireEvent.click(screen.getByRole("button", { name: /Create an account/i }));
    expect(screen.getByLabelText(/Full name/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Create account$/i })).toBeInTheDocument();
  });

  it("persists Local Mode preference when user chooses Continue in Local Mode", () => {
    localStorage.clear();
    render(
      <MemoryRouter>
        <AuthProvider>
          <AuthPage />
        </AuthProvider>
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole("button", { name: /Continue in Local Mode/i }));
    expect(localStorage.getItem("velora-local-mode")).toBe("true");
  });
});
