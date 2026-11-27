"use client";

import { useEffect } from "react";
import { signIn, useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import FadeIn from "@/components/FadeIn";

export default function SignInCard({ callbackUrl }: { callbackUrl: string }) {
  const { status } = useSession();
  const router = useRouter();

  // Someone who is already logged in has nothing to do here.
  useEffect(() => {
    if (status === "authenticated") router.replace(callbackUrl);
  }, [status, callbackUrl, router]);

  return (
    <FadeIn className="w-full max-w-md">
      <div className="rounded-xl border border-leo-gray/20 bg-white p-8 text-center shadow-lg">
        <h1 className="text-2xl font-bold text-leo-blue">Sign in to KVLC</h1>
        <p className="mt-3 text-sm text-leo-gray">
          Sign in with your Google account to write, like and comment on
          literature.
        </p>
        <button
          type="button"
          onClick={() => signIn("google", { callbackUrl })}
          disabled={status === "loading" || status === "authenticated"}
          className="mt-6 w-full rounded-lg bg-leo-yellow px-5 py-3 text-sm font-semibold text-leo-gray transition-shadow duration-300 hover:shadow-lg hover:shadow-leo-yellow/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-leo-blue/50 disabled:opacity-60"
        >
          {status === "authenticated" ? "Signing you in…" : "Sign In with Google"}
        </button>
        <p className="mt-4 text-xs text-leo-gray/80">
          We only store your name, email and profile photo.
        </p>
      </div>
    </FadeIn>
  );
}
