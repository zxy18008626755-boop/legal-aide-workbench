import { createContext, useContext, type ReactNode } from "react";

export interface LocalUser {
  id: "local";
  email: string;
}

interface AuthCtx {
  session: null;
  user: LocalUser;
  loading: false;
  isDemo: false;
  signIn: () => Promise<void>;
  signUp: () => Promise<void>;
  signOut: () => Promise<void>;
}

const localUser: LocalUser = {
  id: "local",
  email: "本地单机模式",
};

const Ctx = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  return (
    <Ctx.Provider
      value={{
        session: null,
        user: localUser,
        loading: false,
        isDemo: false,
        signIn: async () => undefined,
        signUp: async () => undefined,
        signOut: async () => undefined,
      }}
    >
      {children}
    </Ctx.Provider>
  );
}

export function useAuth() {
  const value = useContext(Ctx);
  if (!value) throw new Error("useAuth must be inside AuthProvider");
  return value;
}
