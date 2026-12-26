import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import i18n from "@/i18n";
import { apiClient } from "@/shared/api/serverClient";
import Login from "../Login";

const auth = {
  login: vi.fn(),
  isAuthenticated: false,
};
vi.mock("@/shared/context/AuthContext", () => ({ useAuth: () => auth }));

describe("Login page backend availability and error reporting", () => {
  beforeEach(async () => {
    auth.login.mockReset();
    auth.isAuthenticated = false;
    await i18n.changeLanguage("en-US");
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("shows an offline banner when /config/defaults returns 502 and clears it after retry succeeds", async () => {
    const get = vi
      .spyOn(apiClient, "get")
      .mockRejectedValueOnce({
        isAxiosError: true,
        response: { status: 502, data: "<html>502 Bad Gateway</html>" },
      })
      .mockResolvedValueOnce({ data: { publicRegistrationEnabled: true } });

    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <Login />
      </MemoryRouter>
    );

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Backend service unavailable");
    expect(alert).toHaveTextContent("docker compose logs");
    expect(screen.getByText("AUTH: OFFLINE")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
    expect(screen.getByText("AUTH: READY")).toBeInTheDocument();
    expect(get).toHaveBeenCalledTimes(2);
  });

  it("does not disguise a 502 login failure as wrong email/password", async () => {
    vi.spyOn(apiClient, "get").mockResolvedValue({ data: { publicRegistrationEnabled: false } });
    vi.spyOn(apiClient, "post").mockRejectedValue(
      Object.assign(new Error("Request failed with status code 502"), {
        isAxiosError: true,
        response: { status: 502, data: "<html>502 Bad Gateway</html>" },
      })
    );
    const toastError = vi.spyOn(toast, "error").mockImplementation(() => "");

    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <Login />
      </MemoryRouter>
    );

    await user.type(screen.getByLabelText("Email address"), "admin@example.com");
    await user.type(screen.getByLabelText("Password"), "secret-password-123");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    await waitFor(() => expect(toastError).toHaveBeenCalled());
    const message = String(toastError.mock.calls[0][0]);
    expect(message).toContain("HTTP 502");
    expect(message).not.toContain("Check your email and password");
    expect(await screen.findByRole("alert")).toHaveTextContent("Backend service unavailable");
  });

  it("surfaces real 400 credential error detail from the backend", async () => {
    vi.spyOn(apiClient, "get").mockResolvedValue({ data: { publicRegistrationEnabled: false } });
    vi.spyOn(apiClient, "post").mockRejectedValue({
      isAxiosError: true,
      response: { status: 400, data: { detail: "Invalid email or password" } },
    });
    const toastError = vi.spyOn(toast, "error").mockImplementation(() => "");

    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <Login />
      </MemoryRouter>
    );

    await user.type(screen.getByLabelText("Email address"), "admin@example.com");
    await user.type(screen.getByLabelText("Password"), "wrong-pass");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    await waitFor(() => expect(toastError).toHaveBeenCalledWith("Invalid email or password"));
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
