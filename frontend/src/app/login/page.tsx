"use client";

import { useState } from "react";
import { loginAction } from "@/actions/auth.actions";
import { useRouter, useSearchParams } from "next/navigation";
import { Zap, Eye, EyeOff } from "lucide-react";
import { Suspense } from "react";
import Link from "next/link";

function LoginForm() {
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectTo = searchParams.get("redirect") || "/";

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError("");

    const formData = new FormData(e.currentTarget);
    const res = await loginAction(formData);
    
    if (res.success) {
      router.push(redirectTo);
    } else {
      setError((res as any).error || "Login failed");
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#fffaf5] px-4">
      <div className="w-full max-w-sm rounded-3xl bg-white p-8 shadow-[0_8px_30px_rgb(0,0,0,0.04)] border border-zinc-100">
        <div className="flex justify-center mb-8">
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-orange-600 to-amber-600 text-white shadow-md">
            <Zap className="h-6 w-6 fill-current"/>
          </span>
        </div>
        <h1 className="text-2xl font-bold text-center mb-2">Welcome to Aura</h1>
        <p className="text-zinc-500 text-center mb-2 text-sm">Sign in to continue</p>
        {redirectTo !== "/" && (
          <p className="text-orange-600 text-center mb-6 text-xs font-medium bg-orange-50 rounded-xl py-2 px-3">
            🔒 Please sign in to access that page
          </p>
        )}
        {!redirectTo.includes("/") && <div className="mb-4" />}
        
        {error && <div className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-600 text-center">{error}</div>}
        
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1.5 text-zinc-700">Email Address</label>
            <input
              name="email"
              type="email"
              required
              className="w-full rounded-xl border border-zinc-200 px-4 py-2.5 text-sm focus:border-orange-500 focus:outline-none focus:ring-1 focus:ring-orange-500"
              placeholder="you@kaiaura.com"
            />
          </div>
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-sm font-medium text-zinc-700">Password</label>
              <Link
                href="/forgot-password"
                className="text-xs font-semibold text-orange-600 hover:text-orange-700 transition"
              >
                Forgot password?
              </Link>
            </div>
            <div className="relative">
              <input
                name="password"
                type={showPassword ? "text" : "password"}
                required
                className="w-full rounded-xl border border-zinc-200 px-4 py-2.5 pr-10 text-sm focus:border-orange-500 focus:outline-none focus:ring-1 focus:ring-orange-500"
                placeholder="••••••••"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-zinc-600 focus:outline-none"
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>
          <button
            type="submit"
            disabled={loading}
            className="mt-6 w-full rounded-xl bg-orange-600 py-3 text-sm font-bold text-white transition hover:bg-orange-700 disabled:opacity-50"
          >
            {loading ? "Signing in..." : "Sign In"}
          </button>
        </form>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#fffaf5]" />}>
      <LoginForm />
    </Suspense>
  );
}
