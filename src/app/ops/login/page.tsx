import type { Metadata } from "next";
import { LoginForm } from "./LoginForm";
import { Logo } from "@/components/Logo";

export const metadata: Metadata = { title: "Sign in", robots: { index: false, follow: false } };

export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const devMode = !process.env.OPS_PASSWORD && process.env.NODE_ENV !== "production";
  return (
    <main className="login">
      <div className="login__card">
        <Logo tone="dark" />
        <h1 className="login__title">Operations</h1>
        <LoginForm next={next ?? "/ops"} />
        {devMode && <p className="login__dev">Development mode: any email, password <code>dev</code>.</p>}
      </div>
    </main>
  );
}
