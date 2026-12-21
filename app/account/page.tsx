"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { CalendarDays, ShoppingBag, UserRound, Wrench } from "lucide-react";
import { useClientMounted } from "@/components/use-client-mounted";
import "@/src/i18n/config";

type AccountOrder = {
  orderNumber: string;
  createdAt: string;
  status: "NEW" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED";
  totalAmount: number;
  items: { name: string; variant: string | null; quantity: number }[];
};

type AccountEstimate = {
  id: string;
  createdAt: string;
  status: "NEW" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED";
  totalAmount: number;
  phone: string;
};

type AccountData = {
  user: { name: string; email: string; phone: string | null; createdAt: string };
  orders: AccountOrder[];
  estimates: AccountEstimate[];
};

type PageState =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; account: AccountData };

function statusTranslationKey(status: AccountOrder["status"]) {
  if (status === "IN_PROGRESS") return "accountPage.statusInProgress";
  if (status === "COMPLETED") return "accountPage.statusCompleted";
  if (status === "CANCELLED") return "accountPage.statusCancelled";
  return "accountPage.statusNew";
}

export default function AccountPage() {
  const { i18n, t } = useTranslation();
  const router = useRouter();
  const mounted = useClientMounted();
  const [pageState, setPageState] = useState<PageState>({ status: "loading" });
  const locale = i18n.resolvedLanguage?.startsWith("en")
    ? "en-GB"
    : i18n.resolvedLanguage?.startsWith("ky")
      ? "ky-KG"
      : "ru-RU";
  const currency = i18n.resolvedLanguage?.startsWith("en") ? "KGS" : "сом";
  const money = (value: number) => `${new Intl.NumberFormat(locale).format(value)} ${currency}`;
  const date = (value: string) => new Intl.DateTimeFormat(locale, {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Bishkek",
  }).format(new Date(value));

  useEffect(() => {
    if (!mounted) return;
    let ignore = false;

    async function loadAccount() {
      try {
        const response = await fetch("/api/account", { cache: "no-store" });
        if (response.status === 401) {
          router.replace("/login");
          return;
        }
        if (!response.ok) throw new Error(`Account request failed (${response.status}).`);

        const account = await response.json() as AccountData;
        if (!ignore) setPageState({ status: "ready", account });
      } catch (error) {
        console.error("Failed to load account page", error);
        if (!ignore) setPageState({ status: "error" });
      }
    }

    void loadAccount();
    return () => {
      ignore = true;
    };
  }, [mounted, router]);

  if (!mounted) {
    return (
      <div aria-busy="true" className="min-h-screen bg-white px-4 pb-20 pt-36 dark:bg-black md:pt-40">
        <div className="mx-auto max-w-5xl">
          <div className="h-10 w-56 animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
          <div className="mt-8 h-32 animate-pulse rounded-2xl bg-zinc-100 dark:bg-zinc-900" />
          <div className="mt-10 h-24 animate-pulse rounded-xl bg-zinc-100 dark:bg-zinc-900" />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white px-4 pb-20 pt-36 text-zinc-950 dark:bg-black dark:text-white md:pt-40">
      <div className="mx-auto max-w-5xl">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-black uppercase tracking-[0.16em] text-[#FF4F00]">HeatFlow</p>
            <h1 className="mt-2 text-3xl font-black md:text-4xl">{t("accountPage.title")}</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-600 dark:text-zinc-400">
              {t("accountPage.description")}
            </p>
          </div>
          <div className="flex gap-2">
            <Link className="rounded-lg border border-zinc-300 px-4 py-2.5 text-sm font-bold transition hover:border-orange-500 hover:text-orange-700 dark:border-zinc-700 dark:hover:text-orange-400" href="/catalog">
              {t("accountPage.backToCatalog")}
            </Link>
            <Link className="rounded-lg bg-[#FF4F00] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-orange-600" href="/calculator">
              {t("accountPage.openCalculator")}
            </Link>
          </div>
        </div>

        {pageState.status === "loading" ? (
          <p className="mt-8 rounded-xl border border-zinc-200 bg-zinc-50 p-6 text-sm text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
            {t("accountPage.loading")}
          </p>
        ) : pageState.status === "error" ? (
          <p className="mt-8 rounded-xl border border-red-500/25 bg-red-500/10 p-6 text-sm font-semibold text-red-700 dark:text-red-300" role="alert">
            {t("accountPage.loadError")}
          </p>
        ) : (
          <>
            <section className="mt-8 rounded-2xl border border-zinc-200 bg-zinc-50 p-6 dark:border-zinc-800 dark:bg-zinc-950">
              <div className="flex items-center gap-3">
                <div className="grid size-11 place-items-center rounded-xl bg-orange-500/10 text-orange-600 dark:text-orange-400">
                  <UserRound size={21} aria-hidden />
                </div>
                <div>
                  <h2 className="text-xl font-black">{t("accountPage.profile")}</h2>
                  <p className="text-sm text-zinc-600 dark:text-zinc-400">{pageState.account.user.email}</p>
                </div>
              </div>
              <div className="mt-5 grid gap-4 text-sm sm:grid-cols-3">
                <div><p className="text-zinc-500">{t("authPage.name")}</p><p className="mt-1 font-bold">{pageState.account.user.name}</p></div>
                <div><p className="text-zinc-500">{t("accountPage.phone")}</p><p className="mt-1 font-bold">{pageState.account.user.phone || t("accountPage.phoneNotSet")}</p></div>
                <div><p className="text-zinc-500">{t("accountPage.createdAt")}</p><p className="mt-1 font-bold">{date(pageState.account.user.createdAt)}</p></div>
              </div>
            </section>

            <section className="mt-10">
              <h2 className="flex items-center gap-2 text-2xl font-black">
                <ShoppingBag className="text-[#FF4F00]" size={22} aria-hidden />
                {t("accountPage.orders")}
              </h2>
              {pageState.account.orders.length === 0 ? (
                <p className="mt-4 rounded-xl border border-zinc-200 bg-zinc-50 p-5 text-sm text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
                  {t("accountPage.emptyOrders")}
                </p>
              ) : (
                <div className="mt-4 grid gap-3">
                  {pageState.account.orders.map((order) => (
                    <article className="rounded-xl border border-zinc-200 bg-zinc-50 p-5 dark:border-zinc-800 dark:bg-zinc-950" key={order.orderNumber}>
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <h3 className="font-black">{t("accountPage.orderNumber")} № {order.orderNumber}</h3>
                          <p className="mt-1 flex items-center gap-1.5 text-xs text-zinc-500">
                            <CalendarDays size={14} aria-hidden /> {date(order.createdAt)}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="font-black text-[#FF4F00]">{money(order.totalAmount)}</p>
                          <p className="mt-1 text-xs font-semibold text-zinc-500">{t(statusTranslationKey(order.status))}</p>
                        </div>
                      </div>
                      <ul className="mt-4 grid gap-1 border-t border-zinc-200 pt-3 text-sm text-zinc-600 dark:border-zinc-800 dark:text-zinc-400">
                        {order.items.map((item, index) => (
                          <li key={`${order.orderNumber}-${index}`}>
                            {item.name}{item.variant ? ` · ${item.variant}` : ""} — {item.quantity}
                          </li>
                        ))}
                      </ul>
                    </article>
                  ))}
                </div>
              )}
            </section>

            <section className="mt-10">
              <h2 className="flex items-center gap-2 text-2xl font-black">
                <Wrench className="text-[#FF4F00]" size={22} aria-hidden />
                {t("accountPage.estimates")}
              </h2>
              {pageState.account.estimates.length === 0 ? (
                <p className="mt-4 rounded-xl border border-zinc-200 bg-zinc-50 p-5 text-sm text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
                  {t("accountPage.emptyEstimates")}
                </p>
              ) : (
                <div className="mt-4 grid gap-3">
                  {pageState.account.estimates.map((estimate) => (
                    <article className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-zinc-50 p-5 dark:border-zinc-800 dark:bg-zinc-950" key={estimate.id}>
                      <div>
                        <h3 className="font-black">{t("accountPage.estimateNumber")} № {estimate.id.slice(-8)}</h3>
                        <p className="mt-1 flex items-center gap-1.5 text-xs text-zinc-500">
                          <CalendarDays size={14} aria-hidden /> {date(estimate.createdAt)} · {estimate.phone}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-black text-[#FF4F00]">{money(estimate.totalAmount)}</p>
                        <p className="mt-1 text-xs font-semibold text-zinc-500">{t(statusTranslationKey(estimate.status))}</p>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
}
