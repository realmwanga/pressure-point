"use client";
import { useActionState } from "react";
import { loginAction } from "../actions";

export function LoginForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState(loginAction, null);
  return (
    <form action={action} className="login__form">
      <input type="hidden" name="next" value={next} />
      <label className="field"><span>Email</span><input name="email" type="email" className="input" autoComplete="username" required /></label>
      <label className="field"><span>Password</span><input name="password" type="password" className="input" autoComplete="current-password" required /></label>
      {state?.error && <p className="field-err">{state.error}</p>}
      <button className="btn btn--accent" disabled={pending}>{pending ? "Signing in…" : "Sign in"}</button>
    </form>
  );
}
