import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { AuthProvider } from "../../../context/AuthContext";
import AuthPage from "../../../pages/AuthPage";

describe("AuthPage", () => {
  it("renders Email login, Continue with Google, signup toggle, and Local Mode fallback", () => {
    render(
      <AuthProvider>
        <AuthPage />
      </AuthProvider>
    );

    expect(screen.getByRole("button", { name: /Continue with Google/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Sign in$/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Continue in Local Mode/i })).toBeInTheDocument();

    // Switch to sign-up view
    fireEvent.click(screen.getByRole("button", { name: /Create an account/i }));
    expect(screen.getByLabelText(/Full name/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Create account$/i })).toBeInTheDocument();
  });

  it("shows Supabase setup notice when environment variables are not configured", () => {
    localStorage.clear();
    render(
      <AuthProvider>
        <AuthPage />
      </AuthProvider>
    );

    expect(screen.getByText(/Supabase not connected yet/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Continue in Local Mode/i }));
    expect(localStorage.getItem("velora-local-mode")).toBe("true");
  });
});
