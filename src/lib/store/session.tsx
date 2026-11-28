"use client";

/**
 * Session state. Uses Supabase Auth when NEXT_PUBLIC_SUPABASE_* is set.
 * Without it the app offers a clearly labeled local demo profile so the signed-in
 * UI can be reviewed. The demo profile never touches a server and has no password.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { getSupabase, isSupabaseConfigured } from "../supabase/client";

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  handle: string;
  avatarUrl?: string;
}

interface SessionCtx {
  user: SessionUser | null;
  mode: "supabase" | "demo";
  ready: boolean;
  signIn(email: string, password: string): Promise<{ error?: string }>;
  signUp(name: string, email: string, password: string): Promise<{ error?: string; needsConfirmation?: boolean }>;
  resetPassword(email: string): Promise<{ error?: string }>;
  startDemo(): void;
  signOut(): Promise<void>;
}

const DEMO_KEY = "vivi2.demo-session";
const Ctx = createContext<SessionCtx | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const supabase = getSupabase();
  const mode = isSupabaseConfigured() ? "supabase" : "demo";
  const [user, setUser] = useState<SessionUser | null>(null);
  const [ready, setReady] = useState(false);
  const userIdRef = useRef<string | null>(null);
  useEffect(() => {
    userIdRef.current = user?.id ?? null;
  }, [user]);

  useEffect(() => {
    if (supabase) {
      // Profile row (handle, name, avatar) is created by a database trigger on sign-up.
      const withProfile = async (u: { id: string; email?: string; user_metadata?: { name?: string } } | undefined) => {
        if (!u) return setUser(null);
        const base = toUser(u.id, u.email ?? "", u.user_metadata?.name);
        setUser(base);
        const { data: p } = await supabase.from("profiles").select("handle, name, avatar_url").eq("id", u.id).maybeSingle();
        if (p) setUser({ ...base, handle: p.handle, name: p.name, avatarUrl: p.avatar_url ?? undefined });
      };
      supabase.auth.getSession().then(async ({ data }) => {
        await withProfile(data.session?.user);
        setReady(true);
      });
      const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
        if (session?.user?.id !== userIdRef.current) withProfile(session?.user);
      });
      return () => sub.subscription.unsubscribe();
    }
    try {
      const raw = localStorage.getItem(DEMO_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- hydrate demo session
      if (raw) setUser(JSON.parse(raw));
    } catch {}
    setReady(true);
  }, [supabase]);

  const signIn = useCallback<SessionCtx["signIn"]>(
    async (email, password) => {
      if (!supabase) return { error: "Accounts aren't connected yet. Use the demo profile to explore." };
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      return error ? { error: error.message } : {};
    },
    [supabase],
  );

  const signUp = useCallback<SessionCtx["signUp"]>(
    async (name, email, password) => {
      if (!supabase) return { error: "Accounts aren't connected yet. Use the demo profile to explore." };
      const { data, error } = await supabase.auth.signUp({ email, password, options: { data: { name }, emailRedirectTo: window.location.origin } });
      if (error) return { error: error.message };
      return { needsConfirmation: !data.session };
    },
    [supabase],
  );

  const resetPassword = useCallback<SessionCtx["resetPassword"]>(
    async (email) => {
      if (!supabase) return { error: "Accounts aren't connected yet." };
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/sign-in?mode=update`,
      });
      return error ? { error: error.message } : {};
    },
    [supabase],
  );

  const startDemo = useCallback(() => {
    const demo: SessionUser = { id: "demo", name: "Demo Viewer", email: "demo@vivi2.local", handle: "demoviewer" };
    localStorage.setItem(DEMO_KEY, JSON.stringify(demo));
    setUser(demo);
  }, []);

  const signOut = useCallback(async () => {
    if (supabase) await supabase.auth.signOut();
    localStorage.removeItem(DEMO_KEY);
    setUser(null);
  }, [supabase]);

  const value = useMemo(
    () => ({ user, mode, ready, signIn, signUp, resetPassword, startDemo, signOut }) as SessionCtx,
    [user, mode, ready, signIn, signUp, resetPassword, startDemo, signOut],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

function toUser(id: string, email: string, name?: string): SessionUser {
  const display = name || email.split("@")[0];
  return { id, email, name: display, handle: display.toLowerCase().replace(/[^a-z0-9]/g, "") };
}

export function useSession() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useSession must be used inside <SessionProvider>");
  return v;
}
