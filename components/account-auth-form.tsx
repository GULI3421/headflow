"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { useTranslation } from "react-i18next";
import { LoaderCircle, LockKeyhole, UserRound } from "lucide-react";
import { useClientMounted } from "@/components/use-client-mounted";
import "@/src/i18n/config";

type AccountAuthFormProps = {
  mode: "login" | "register";
};

export function AccountAuthForm({ mode }: AccountAuthFormProps) {
  const { t } = useTranslation();
  const router = useRouter();
  const mounted = useClientMounted();
  const isRegister = mode === "register";
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSubmitting(true);

    try {
      const response = await fetch(`/api/auth/${mode}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(isRegister ? { name: name.trim(), phone: phone.trim() || undefined } : {}),
          email: email.trim(),
          password,
        }),
      });

      if (!response.ok) {
        if (response.status === 409) throw new Error(t("authPage.emailExists"));
        if (response.status === 401) throw new Error(t("authPage.invalidCredentials"));
        if (response.status === 400) throw new Error(t("authPage.validationError"));
        throw new Error(t("authPage.requestError"));
      }

      router.replace("/account");
      router.refresh();
    } catch (submitError) {
      console.error(`Account ${mode} request failed`, submitError);
      setError(submitError instanceof Error ? submitError.message : t("authPage.requestError"));
    } finally {
      setSubmitting(false);
    }
  }

  if (!mounted) {
    return (
      <section aria-busy="true" className="min-h-screen bg-white px-4 pb-20 pt-36 dark:bg-black md:pt-40">
        <div className="mx-auto max-w-md rounded-2xl border border-zinc-200 bg-zinc-50 p-8 dark:border-zinc-800 dark:bg-zinc-950">
          <div className="h-8 w-40 animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
          <div className="mt-4 h-4 w-full animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
          <div className="mt-8 grid gap-4">
            <div className="h-12 animate-pulse rounded-lg bg-zinc-200 dark:bg-zinc-800" />
            <div className="h-12 animate-pulse rounded-lg bg-zinc-200 dark:bg-zinc-800" />
            <div className="h-12 animate-pulse rounded-lg bg-zinc-200 dark:bg-zinc-800" />
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="min-h-screen bg-white px-4 pb-20 pt-36 text-zinc-950 dark:bg-black dark:text-white md:pt-40">
      <div className="mx-auto max-w-md">
        <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-6 shadow-xl shadow-black/5 dark:border-zinc-800 dark:bg-zinc-950 dark:shadow-black/30 sm:p-8">
          <div className="mb-6 grid size-12 place-items-center rounded-xl bg-orange-500/10 text-orange-600 dark:text-orange-400">
            {isRegister ? <UserRound size={23} aria-hidden /> : <LockKeyhole size={23} aria-hidden />}
          </div>
          <h1 className="text-3xl font-black">{t(isRegister ? "authPage.registerTitle" : "authPage.loginTitle")}</h1>
          <p className="mt-2 text-sm leading-6 text-zinc-600 dark:text-zinc-400">
            {t(isRegister ? "authPage.registerDescription" : "authPage.loginDescription")}
          </p>

          <form className="mt-7 grid gap-4" onSubmit={handleSubmit}>
            {isRegister && (
              <>
                <label className="grid gap-2 text-sm font-bold">
                  {t("authPage.name")}
                  <input
                    autoComplete="name"
                    className="h-12 rounded-lg border border-zinc-300 bg-white px-4 text-zinc-950 outline-none transition focus:border-orange-500 dark:border-zinc-700 dark:bg-black dark:text-white"
                    maxLength={120}
                    onChange={(event) => setName(event.target.value)}
                    required
                    value={name}
                  />
                </label>
                <label className="grid gap-2 text-sm font-bold">
                  {t("authPage.phone")}
                  <input
                    autoComplete="tel"
                    className="h-12 rounded-lg border border-zinc-300 bg-white px-4 text-zinc-950 outline-none transition focus:border-orange-500 dark:border-zinc-700 dark:bg-black dark:text-white"
                    onChange={(event) => setPhone(event.target.value)}
                    type="tel"
                    value={phone}
                  />
                </label>
              </>
            )}
            <label className="grid gap-2 text-sm font-bold">
              {t("authPage.email")}
              <input
                autoComplete="email"
                className="h-12 rounded-lg border border-zinc-300 bg-white px-4 text-zinc-950 outline-none transition focus:border-orange-500 dark:border-zinc-700 dark:bg-black dark:text-white"
                maxLength={254}
                onChange={(event) => setEmail(event.target.value)}
                required
                type="email"
                value={email}
              />
            </label>
            <label className="grid gap-2 text-sm font-bold">
              {t("authPage.password")}
              <input
                autoComplete={isRegister ? "new-password" : "current-password"}
                className="h-12 rounded-lg border border-zinc-300 bg-white px-4 text-zinc-950 outline-none transition focus:border-orange-500 dark:border-zinc-700 dark:bg-black dark:text-white"
                maxLength={128}
                minLength={8}
                onChange={(event) => setPassword(event.target.value)}
                required
                type="password"
                value={password}
              />
            </label>

            {error && (
              <p className="rounded-lg border border-red-500/25 bg-red-500/10 px-3 py-2 text-sm font-semibold text-red-700 dark:text-red-300" role="alert">
                {error}
              </p>
            )}

            <button
              className="mt-1 inline-flex h-12 items-center justify-center gap-2 rounded-lg bg-[#FF4F00] px-4 text-sm font-black text-white transition hover:bg-orange-600 disabled:cursor-wait disabled:opacity-60"
              disabled={submitting}
              type="submit"
            >
              {submitting && <LoaderCircle className="animate-spin" size={18} aria-hidden />}
              {t(isRegister ? "authPage.registerSubmit" : "authPage.loginSubmit")}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-zinc-600 dark:text-zinc-400">
            {t(isRegister ? "authPage.switchToLogin" : "authPage.switchToRegister")}{" "}
            <Link
              className="font-bold text-orange-700 underline-offset-4 hover:underline dark:text-orange-400"
              href={isRegister ? "/login" : "/register"}
            >
              {t(isRegister ? "authPage.loginLink" : "authPage.registerLink")}
            </Link>
          </p>
        </div>
      </div>
    </section>
  );
}
