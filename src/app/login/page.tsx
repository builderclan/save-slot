"use client";

import { useState, useEffect, Suspense, useCallback } from "react";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/context/auth-context";
import { authApi } from "@/features/auth/api";
import { formatDisplayName } from "@/lib/utils";
import { Button, Input, UserAvatar } from "@/components/ui";
import { campusConfig } from "@/lib/config/campus";
import {
  Lock,
  Mail,
  ArrowRight,
  ArrowLeft,
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  LogOut,
  Shield,
  Code2,
  Cpu,
  UserCheck,
  Briefcase,
  Check,
  GraduationCap,
  CalendarDays,
} from "lucide-react";

interface DemoAccount {
  id: string;
  name: string;
  role: string;
  context: string;
  email: string;
  password: string;
  badge: string;
  icon: typeof Shield;
  iconBg: string;
  iconColor: string;
  badgeStyle: string;
}

const SHOW_DEMO_PERSONAS = process.env.NEXT_PUBLIC_ENABLE_DEMO_LOGINS === "true";

const DEMO_PERSONAS: DemoAccount[] = SHOW_DEMO_PERSONAS
  ? [
      {
        id: "principal",
        name: "Principal",
        role: "College Principal",
        context: "Executive Office",
        email: "principal@aisat.ac.in",
        password: "principal123",
        badge: "Executive",
        icon: GraduationCap,
        iconBg: "bg-purple-50 text-purple-700 border-purple-200/70",
        iconColor: "text-purple-700",
        badgeStyle: "bg-purple-50 text-purple-700 border-purple-200/70",
      },
      {
        id: "vice_principal",
        name: "Vice Principal",
        role: "Vice Principal",
        context: "Academic Review",
        email: "vp@aisat.ac.in",
        password: "vp123",
        badge: "Academic",
        icon: GraduationCap,
        iconBg: "bg-indigo-50 text-indigo-700 border-indigo-200/70",
        iconColor: "text-indigo-700",
        badgeStyle: "bg-indigo-50 text-indigo-700 border-indigo-200/70",
      },
      {
        id: "admin",
        name: "IT Admin",
        role: "System Administrator",
        context: "IT & Ops",
        email: "admin@aisat.ac.in",
        password: "admin123",
        badge: "Ops",
        icon: Shield,
        iconBg: "bg-amber-50 text-amber-700 border-amber-200/70",
        iconColor: "text-amber-700",
        badgeStyle: "bg-amber-50 text-amber-800 border-amber-200/70",
      },
      {
        id: "hod",
        name: "HOD (CSE)",
        role: "Department HOD",
        context: "CSE Dept",
        email: "hod.cse@aisat.ac.in",
        password: "hod123",
        badge: "HOD",
        icon: UserCheck,
        iconBg: "bg-teal-50 text-teal-700 border-teal-200/70",
        iconColor: "text-teal-700",
        badgeStyle: "bg-teal-50 text-teal-700 border-teal-200/70",
      },
      {
        id: "fic",
        name: "IEEE FIC",
        role: "Faculty-in-Charge",
        context: "ECE / IEEE SB",
        email: "fic.ieee@aisat.ac.in",
        password: "fic123",
        badge: "FIC",
        icon: UserCheck,
        iconBg: "bg-cyan-50 text-cyan-700 border-cyan-200/70",
        iconColor: "text-cyan-700",
        badgeStyle: "bg-cyan-50 text-cyan-700 border-cyan-200/70",
      },
      {
        id: "coding",
        name: "Coding Club",
        role: "Coding Club Lead",
        context: "Internal • Tech",
        email: "lead.coding@aisat.ac.in",
        password: "lead123",
        badge: "Lead",
        icon: Code2,
        iconBg: "bg-sky-50 text-sky-700 border-sky-200/70",
        iconColor: "text-sky-700",
        badgeStyle: "bg-sky-50 text-sky-700 border-sky-200/70",
      },
      {
        id: "ieee",
        name: "IEEE SB",
        role: "IEEE Student Chair",
        context: "External • Tech",
        email: "lead.ieee@aisat.ac.in",
        password: "lead123",
        badge: "Lead",
        icon: Cpu,
        iconBg: "bg-rose-50 text-rose-700 border-rose-200/70",
        iconColor: "text-rose-700",
        badgeStyle: "bg-rose-50 text-rose-700 border-rose-200/70",
      },
      {
        id: "iedc",
        name: "IEDC AISAT",
        role: "IEDC Student Lead",
        context: "Incubation",
        email: "lead.iedc@aisat.ac.in",
        password: "lead123",
        badge: "Lead",
        icon: Briefcase,
        iconBg: "bg-emerald-50 text-emerald-700 border-emerald-200/70",
        iconColor: "text-emerald-700",
        badgeStyle: "bg-emerald-50 text-emerald-700 border-emerald-200/70",
      },
    ]
  : [];

function LoginParamsHandler({
  onSetError,
  onSetSuccess,
  onSetRedirect,
}: {
  onSetError: (msg: string) => void;
  onSetSuccess: (msg: string) => void;
  onSetRedirect: (url: string) => void;
}) {
  const searchParams = useSearchParams();
  useEffect(() => {
    if (searchParams.get("reset") === "success") {
      onSetSuccess("Password successfully updated. Please sign in with your new credentials.");
    }
    if (searchParams.get("error") === "admin_required") {
      onSetError(
        "Administrative privileges required to access the Admin Console. Please sign in with an Administrator account."
      );
    }
    if (searchParams.get("error") === "principal_required") {
      onSetError(
        "Executive privileges required to access the Principal Desk. Please sign in with an authorized Principal or Vice-Principal account."
      );
    }
    if (searchParams.get("error") === "lead_required") {
      onSetError(
        "Organizer privileges required to access the Workspace. Please sign in with an authorized account."
      );
    }
    if (searchParams.get("error") === "hod_required") {
      onSetError(
        "HOD or active Acting HOD privileges required to access the HOD Desk."
      );
    }
    if (searchParams.get("error") === "fic_required") {
      onSetError(
        "Faculty-in-Charge privileges required to access the FIC Desk."
      );
    }
    const redirectParam =
      searchParams.get("redirect") ||
      searchParams.get("returnTo") ||
      searchParams.get("next");
    if (
      redirectParam &&
      redirectParam.startsWith("/") &&
      !redirectParam.startsWith("//") &&
      !redirectParam.includes("\\")
    ) {
      try {
        const resolved = new URL(redirectParam, window.location.origin);
        if (resolved.origin === window.location.origin) {
          onSetRedirect(resolved.pathname + resolved.search + resolved.hash);
        }
      } catch {
        // Fall back safely if URL parsing fails
      }
    }
  }, [searchParams, onSetError, onSetSuccess, onSetRedirect]);
  return null;
}

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [isRedirecting, setIsRedirecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [activePersonaId, setActivePersonaId] = useState<string | null>(null);
  const [customRedirect, setCustomRedirect] = useState<string | null>(null);
  const { user, logout, isLoggingOut } = useAuth();

  const handleSignOutExisting = async () => {
    await logout();
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSuccessMessage(null);

    try {
      const data = await authApi.login({ email: email.trim(), password });
      setIsRedirecting(true);

      const candidate = customRedirect || data.redirectUrl || "/";
      let destination = "/";
      try {
        const resolved = new URL(candidate, window.location.origin);
        if (resolved.origin === window.location.origin && !candidate.includes("\\")) {
          destination = resolved.pathname + resolved.search + resolved.hash;
        }
      } catch {
        destination = "/";
      }
      window.location.replace(destination);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Authentication error");
      setLoading(false);
      setIsRedirecting(false);
    }
  };

  const selectPersona = useCallback((persona: DemoAccount) => {
    setEmail(persona.email);
    setPassword(persona.password);
    setActivePersonaId(persona.id);
    setError(null);
    setSuccessMessage(null);
  }, []);

  return (
    <div className="min-h-screen bg-[#f7f7f8] text-zinc-950 lg:h-dvh lg:min-h-0 lg:overflow-hidden">
      <Suspense fallback={null}>
        <LoginParamsHandler
          onSetError={setError}
          onSetSuccess={setSuccessMessage}
          onSetRedirect={setCustomRedirect}
        />
      </Suspense>

      <div className="min-h-screen lg:grid lg:h-full lg:min-h-0 lg:grid-cols-[minmax(320px,0.88fr)_minmax(520px,1.12fr)]">
        <aside className="relative hidden flex-col overflow-hidden border-r border-zinc-200 bg-white px-10 py-5 lg:flex xl:px-14 xl:py-7">
          <div className="absolute inset-x-10 top-5 z-20 flex items-center justify-between xl:inset-x-14 xl:top-7">
            <Link href="/" className="flex items-center gap-3 group" aria-label="SaveSlot public schedule">
              <div className="relative w-10 h-10 rounded-xl border border-zinc-200 bg-zinc-950 p-1.5 shadow-2xs">
                <Image
                  src="/icon.png"
                  alt=""
                  width={40}
                  height={40}
                  priority
                  className="w-full h-full object-contain"
                />
              </div>
              <div>
                <div className="text-sm font-bold tracking-tight text-zinc-900">
                  Save<span className="text-indigo-600">Slot</span>
                </div>
                <div className="mt-0.5 text-[10px] font-medium text-zinc-500">
                  {campusConfig.shortName} Academic Portal
                </div>
              </div>
            </Link>
            <Link
              href="/"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-zinc-600 transition-colors hover:text-zinc-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900/20"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              Public schedule
            </Link>
          </div>

          <div className="relative z-10 flex flex-1 flex-col justify-center max-w-lg py-2 xl:py-3">
            <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl border border-indigo-200 bg-indigo-50 text-indigo-600">
              <CalendarDays className="h-5 w-5" aria-hidden="true" />
            </div>
            <p className="max-w-md text-[40px] leading-[1.05] font-bold tracking-[-0.04em] text-zinc-950 xl:text-[44px]">
              The campus calendar, in one place.
            </p>
            <p className="mt-4 max-w-md text-sm leading-6 text-zinc-500">
              Sign in to propose events, review schedules, and keep venues clear.
            </p>

            <div className="mt-5 w-full max-w-[430px] rounded-2xl border border-zinc-200 bg-[#fafafa] p-3 shadow-2xs" aria-hidden="true">
              <div className="grid grid-cols-7 gap-px overflow-hidden rounded-xl border border-zinc-200 bg-zinc-200">
                {["M", "T", "W", "T", "F", "S", "S"].map((day, index) => (
                  <div key={`${day}-${index}`} className="bg-white py-2 text-center text-[10px] font-semibold text-zinc-400">
                    {day}
                  </div>
                ))}
                {Array.from({ length: 35 }, (_, index) => (
                  <div key={index} className="relative min-h-6 bg-white">
                    {index === 10 && (
                      <span className="absolute inset-x-1.5 top-1 h-4 rounded-md border border-indigo-200 bg-indigo-50" />
                    )}
                    {index === 17 && (
                      <span className="absolute inset-x-1.5 top-1 h-4 rounded-md border border-emerald-200 bg-emerald-50" />
                    )}
                    {index === 24 && (
                      <span className="absolute inset-x-1.5 top-1 h-4 rounded-md border border-amber-200 bg-amber-50" />
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

        </aside>

        <section className="flex min-h-screen flex-col bg-white px-5 py-5 sm:px-8 sm:py-7 lg:h-full lg:min-h-0 lg:[justify-content:safe_center] lg:overflow-y-auto lg:px-12 lg:py-0 xl:px-16">
          <header className="flex items-center justify-between lg:hidden">
            <Link href="/" className="flex items-center gap-2.5" aria-label="SaveSlot public schedule">
              <div className="relative h-9 w-9 rounded-xl border border-zinc-200 bg-zinc-950 p-1">
                <Image src="/icon.png" alt="" width={36} height={36} priority className="h-full w-full object-contain" />
              </div>
              <span className="text-sm font-bold tracking-tight text-zinc-900">
                Save<span className="text-indigo-600">Slot</span>
              </span>
            </Link>
            <Link
              href="/"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-zinc-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900/20"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Schedule
            </Link>
          </header>

          <div className="mx-auto mt-10 w-full max-w-[460px] sm:mt-12 lg:mt-0 lg:py-0">
            <div className="mb-5">
              <h1 className="text-2xl font-bold tracking-tight text-zinc-950 sm:text-[28px]">
                Sign in to your workspace
              </h1>
              <p className="mt-2 text-sm text-zinc-500">
                Use your campus email and password.
              </p>
            </div>

            {/* Existing Active Session Banner (only when not actively navigating) */}
            {user && !isRedirecting && (
              <div className="mb-5 p-3 rounded-xl border border-indigo-200/80 bg-indigo-50/50 text-xs flex items-center justify-between gap-3 shadow-2xs">
                <div className="flex items-center gap-2.5 min-w-0">
                  <UserAvatar
                    name={formatDisplayName(user.fullName)}
                    email={user.email}
                    role={user.role}
                    avatarUrl={user.avatarUrl}
                    size={30}
                  />
                  <div className="min-w-0">
                    <div className="text-[11px] text-zinc-500">Signed in as:</div>
                    <div className="font-semibold text-zinc-900 truncate">
                      {formatDisplayName(user.fullName)}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={handleSignOutExisting}
                    disabled={isLoggingOut}
                    className="px-2.5 py-1 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-700 text-[11px] font-medium transition-colors cursor-pointer shadow-2xs"
                  >
                    <LogOut className="w-3 h-3 inline mr-1 text-zinc-500" aria-hidden="true" />
                    Switch
                  </button>
                  <Link
                    href={
                      user.isAdmin
                        ? "/admin"
                        : user.isPrincipal || user.isVicePrincipal
                        ? "/principal"
                        : user.isHod || user.isActingHod
                        ? "/hod"
                        : user.isFic
                        ? "/fic"
                        : user.isLead || user.isStaff
                        ? "/lead"
                        : "/"
                    }
                    className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-medium transition-colors cursor-pointer shadow-2xs"
                  >
                    Workspace →
                  </Link>
                </div>
              </div>
            )}

            {/* Success Message */}
            {successMessage && (
              <div
                role="status"
                aria-live="polite"
                className="mb-5 p-3 rounded-xl border border-emerald-200/90 bg-emerald-50/60 text-emerald-900 text-xs flex items-start gap-2.5"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" aria-hidden="true" />
                <div className="flex-1 font-medium">{successMessage}</div>
              </div>
            )}

            {/* Error Message */}
            {error && (
              <div
                id="login-error-msg"
                role="alert"
                aria-live="assertive"
                className="mb-5 p-3 rounded-xl border border-rose-200/90 bg-rose-50/60 text-rose-900 text-xs flex items-start gap-2.5"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" aria-hidden="true" />
                <div className="flex-1 font-medium">{error}</div>
              </div>
            )}

            {/* Credentials Form */}
            <form onSubmit={handleLogin} className="space-y-2" noValidate={false}>
              <Input
                id="login-email"
                name="email"
                label="Campus email"
                type="email"
                required
                autoComplete="email"
                disabled={loading || isRedirecting}
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (activePersonaId) setActivePersonaId(null);
                  if (successMessage) setSuccessMessage(null);
                }}
                aria-invalid={Boolean(error)}
                aria-describedby={error ? "login-error-msg" : undefined}
                placeholder={`name@${campusConfig.domain}`}
                leftIcon={<Mail className="h-4 w-4" aria-hidden="true" />}
                className="min-h-11 lg:min-h-0 lg:py-1.5"
              />

              <div>
                <Input
                  id="login-password"
                  name="password"
                  label="Password"
                  type={showPassword ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  disabled={loading || isRedirecting}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (activePersonaId) setActivePersonaId(null);
                  }}
                  aria-invalid={Boolean(error)}
                  aria-describedby={error ? "login-error-msg" : undefined}
                  placeholder="Enter your password"
                  leftIcon={<Lock className="h-4 w-4" aria-hidden="true" />}
                  className="min-h-11 pr-14 lg:min-h-0 lg:py-1.5 lg:pr-10"
                  rightElement={
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      disabled={loading || isRedirecting}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className="flex h-11 w-11 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900/20 disabled:opacity-50 lg:h-8 lg:w-8"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Eye className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  }
                />
                <div className="mt-2 flex justify-end">
                  <Link
                    href="/forgot-password"
                    className="text-xs font-semibold text-indigo-600 transition-colors hover:text-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/20"
                  >
                    Forgot password?
                  </Link>
                </div>
              </div>

              <Button
                type="submit"
                size="lg"
                disabled={loading || isRedirecting}
                className="mt-1 w-full rounded-xl bg-indigo-600 text-sm text-white hover:bg-indigo-700 active:bg-indigo-800"
                rightIcon={!loading && !isRedirecting ? <ArrowRight className="h-4 w-4" aria-hidden="true" /> : undefined}
                isLoading={loading || isRedirecting}
              >
                {isRedirecting
                  ? "Redirecting..."
                  : loading
                    ? "Signing in..."
                    : "Sign in"}
              </Button>
            </form>

            {SHOW_DEMO_PERSONAS && DEMO_PERSONAS.length > 0 && (
              <div className="mt-3 border-t border-zinc-100 pt-2">
                <div className="mb-2.5 flex items-center justify-between gap-3">
                  <span className="text-xs font-semibold text-zinc-600">Demo accounts</span>
                  {activePersonaId ? (
                    <span className="flex items-center gap-1 text-[11px] font-medium text-emerald-600">
                      <Check className="h-3 w-3" aria-hidden="true" />
                      Ready
                    </span>
                  ) : (
                    <span className="text-[11px] text-zinc-400">Select to autofill</span>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {DEMO_PERSONAS.map((persona) => {
                    const isSelected = activePersonaId === persona.id;
                    const Icon = persona.icon;
                    return (
                      <button
                        key={persona.id}
                        type="button"
                        disabled={loading || isRedirecting}
                        onClick={() => selectPersona(persona)}
                        className={`flex min-h-11 items-center gap-2 rounded-xl border p-2 text-left transition-all active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 ${
                          isSelected
                            ? "border-indigo-600 bg-indigo-50/60 ring-1 ring-indigo-500/10"
                            : "border-zinc-200/90 bg-white hover:border-zinc-300 hover:bg-zinc-50"
                        }`}
                      >
                        <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${persona.iconBg}`}>
                          <Icon className={`h-4 w-4 ${persona.iconColor}`} aria-hidden="true" />
                        </div>
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold text-zinc-900">
                            {persona.name}
                          </div>
                          <div className="mt-0.5 truncate text-[10px] text-zinc-500">
                            {persona.context}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

          </div>

          <footer className="mt-auto pt-8 text-center text-[11px] text-zinc-500 lg:mt-3 lg:pt-0">
            © 2026{" "}
            <a
              href="https://builderclan.org"
              target="_blank"
              rel="noopener noreferrer"
              className="transition-colors hover:text-zinc-700"
            >
              BuilderClan
            </a>
          </footer>
        </section>
      </div>
    </div>
  );
}
