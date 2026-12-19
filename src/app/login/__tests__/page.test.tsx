import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("@/context/auth-context", () => ({
  useAuth: () => ({
    user: null,
    logout: vi.fn(),
    isLoggingOut: false,
  }),
}));

vi.mock("@/features/auth/api", () => ({
  authApi: {
    login: vi.fn(),
  },
}));

async function renderLoginPage(demoFlag?: string) {
  const previousValue = process.env.NEXT_PUBLIC_ENABLE_DEMO_LOGINS;
  if (demoFlag === undefined) {
    delete process.env.NEXT_PUBLIC_ENABLE_DEMO_LOGINS;
  } else {
    process.env.NEXT_PUBLIC_ENABLE_DEMO_LOGINS = demoFlag;
  }

  vi.resetModules();
  try {
    const { default: LoginPage } = await import("../page");
    return renderToString(<LoginPage />);
  } finally {
    if (previousValue === undefined) {
      delete process.env.NEXT_PUBLIC_ENABLE_DEMO_LOGINS;
    } else {
      process.env.NEXT_PUBLIC_ENABLE_DEMO_LOGINS = previousValue;
    }
  }
}

describe("LoginPage", () => {
  it("renders the sign-in form and public schedule link", async () => {
    const html = await renderLoginPage("false");

    expect(html).toContain("Sign in to your workspace");
    expect(html).toContain("Campus email");
    expect(html).toContain("Forgot password?");
    expect(html).toContain("Public schedule");
    expect(html).toContain("© 2026");
    expect(html).not.toContain("<main");
    expect(html).not.toContain("Demo accounts");
  });

  it.each(["false", undefined])("hides demo profiles when the flag is %s", async (flag) => {
    const html = await renderLoginPage(flag);

    expect(html).not.toContain("Demo accounts");
    expect(html).not.toContain("Principal");
  });

  it("shows demo profiles only when explicitly enabled", async () => {
    const html = await renderLoginPage("true");

    expect(html).toContain("Demo accounts");
    expect(html).toContain("Principal");
  });
});
