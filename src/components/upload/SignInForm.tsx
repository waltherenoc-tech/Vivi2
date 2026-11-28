"use client";


import { tr } from "@/lib/i18n";
import Link from "next/link";
import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Info, Loader2 } from "lucide-react";
import { useSession } from "@/lib/store/session";
import { cn } from "@/lib/format";
import { LogoMark } from "../brand/Logo";
import { Button } from "../ui/Button";
import { useToast } from "../ui/Toast";

type Mode = "sign-in" | "sign-up" | "reset";
const field = "h-11 w-full rounded-xl border border-steel bg-charcoal px-3.5 text-[15px] placeholder:text-mist focus:border-volt/70 focus:outline-none";
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function SignInForm() {
  const session = useSession();
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get("next")?.startsWith("/") ? params.get("next")! : "/";
  const toast = useToast();
  const [mode, setMode] = useState<Mode>("sign-in");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!EMAIL.test(email)) return setError(tr("Enter a valid email address."));
    if (mode !== "reset" && password.length < 8) return setError(tr("Passwords are at least 8 characters."));
    if (mode === "sign-up" && !name.trim()) return setError(tr("Add your name."));
    setBusy(true);
    const res =
      mode === "sign-in" ? await session.signIn(email, password)
      : mode === "sign-up" ? await session.signUp(name.trim(), email, password)
      : await session.resetPassword(email);
    setBusy(false);
    if (res.error) return setError(res.error);
    if (mode === "reset") return setSent(true);
    if (mode === "sign-up" && "needsConfirmation" in res && res.needsConfirmation) return setSent(true);
    toast(mode === "sign-in" ? tr("Signed in") : tr("Account created"));
    router.push(next);
  }

  const titles: Record<Mode, string> = { "sign-in": "Sign in to Vivi2", "sign-up": "Create your account", reset: "Reset your password" };

  return (
    <div className="mx-auto flex min-h-[calc(100dvh-var(--header-h)-80px)] max-w-sm flex-col justify-center px-4 py-10">
      <LogoMark className="h-10 w-10" />
      <h1 className="mt-5 font-display text-3xl font-extrabold tracking-[-0.03em]">{tr(titles[mode])}</h1>
      <p className="mt-2 text-sm text-fog">{mode === "reset" ? tr("We'll email you a link to choose a new password.") : tr("Subscribe, comment, save playlists and upload your own videos.")}</p>

      {session.mode === "demo" && (
        <div role="note" className="mt-6 rounded-2xl border border-volt/30 bg-volt/[0.06] p-4 text-sm">
          <p className="flex items-center gap-2 font-semibold"><Info className="h-4 w-4 text-volt" />{tr("Accounts aren't connected yet")}</p>
          <p className="mt-1 text-fog">{tr("Add Supabase keys to turn on real sign-in. Until then, explore with a demo profile stored only on this device.")}</p>
          <Button variant="primary" size="sm" className="mt-3" onClick={() => { session.startDemo(); toast(tr("Using demo profile")); router.push(next); }}>{tr("Continue with demo profile")}</Button>
        </div>
      )}

      {sent ? (
        <div role="status" className="mt-6 rounded-2xl border border-steel bg-charcoal p-4 text-sm">
          <p className="font-semibold">{tr("Check your email")}</p>
          <p className="mt-1 text-fog">{tr("We sent a link to")}{" "}{email}{tr(". It expires in one hour.")}</p>
        </div>
      ) : (
        <form onSubmit={onSubmit} noValidate className="mt-6 space-y-4">
          {mode === "sign-up" && (
            <div>
              <label htmlFor="name" className="mb-1.5 block text-sm font-medium">{tr("Name")}</label>
              <input id="name" autoComplete="name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} className={field} />
            </div>
          )}
          <div>
            <label htmlFor="email" className="mb-1.5 block text-sm font-medium">{tr("Email")}</label>
            <input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={field} placeholder={tr("you@example.com")} />
          </div>
          {mode !== "reset" && (
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label htmlFor="password" className="text-sm font-medium">{tr("Password")}</label>
                {mode === "sign-in" && <button type="button" onClick={() => { setMode("reset"); setError(""); }} className="text-xs font-semibold text-fog hover:text-paper">{tr("Forgot password?")}</button>}
              </div>
              <input id="password" type="password" autoComplete={mode === "sign-up" ? "new-password" : "current-password"} value={password} onChange={(e) => setPassword(e.target.value)} className={field} />
              {mode === "sign-up" && <p className="mt-1.5 text-xs text-mist">{tr("At least 8 characters.")}</p>}
            </div>
          )}
          {error && <p role="alert" className="text-sm text-danger">{error}</p>}
          <Button type="submit" variant="primary" size="lg" className="w-full justify-center" disabled={busy}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            {mode === "sign-in" ? tr("Sign in") : mode === "sign-up" ? tr("Create account") : tr("Send reset link")}
          </Button>
        </form>
      )}

      <p className="mt-6 text-center text-sm text-fog">
        {mode === "sign-in" ? tr("New to Vivi2? ") : tr("Already have an account? ")}
        <button onClick={() => { setMode(mode === "sign-in" ? "sign-up" : "sign-in"); setError(""); setSent(false); }} className={cn("font-semibold text-volt hover:underline")}>
          {mode === "sign-in" ? tr("Create an account") : tr("Sign in")}
        </button>
      </p>
      <p className="mt-4 text-center text-xs leading-relaxed text-mist">
        {tr("By continuing, you agree to the")} <Link href="/terms" className="underline">{tr("Terms")}</Link> {tr("and the")} <Link href="/privacy" className="underline">{tr("Privacy Policy")}</Link>.
      </p>
    </div>
  );
}
