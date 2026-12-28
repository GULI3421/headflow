"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { type FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Calculator, ChevronDown, Heart, LogOut, MapPin, Menu, Phone, Search, ShoppingCart, UserRound, X } from "lucide-react";
import "@/src/i18n/config";
import { LanguageSwitcher } from "@/components/language-switcher";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { useClientMounted } from "@/components/use-client-mounted";
import { categoryHref } from "@/lib/catalog";
import type { Product } from "@/lib/products";
import { listProductDocuments, mapProduct } from "@/src/lib/products-api";
import { useCartStore } from "@/store/cart-store";
import { useFavorites } from "@/store/use-favorites";

const menu = [
  { labelKey: "header.nav.boilers", href: categoryHref("Котлы") },
  { labelKey: "header.nav.radiators", href: categoryHref("Радиаторы") },
  { labelKey: "header.nav.underfloor", href: categoryHref("Теплый пол") },
  { labelKey: "header.nav.installation", href: "/installation" },
];

const desktopCategories = [
  { category: "Котлы", labelKey: "header.nav.boilers" },
  { category: "Радиаторы", labelKey: "header.nav.radiators" },
  { category: "Теплый пол", labelKey: "header.nav.underfloor" },
  { category: "Комплектующие и фитинги", labelKey: "header.nav.fittings" },
  { category: "Тепловые насосы", labelKey: "header.nav.heatPumps" },
];

type HeaderUser = {
  id: string;
  name: string;
  email: string;
};

export function Header() {
  const mounted = useClientMounted();
  const router = useRouter();
  const pathname = usePathname();
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [catalogMenuOpen, setCatalogMenuOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [accountUser, setAccountUser] = useState<HeaderUser | null>(null);
  const [accountCheckState, setAccountCheckState] = useState<"loading" | "ready" | "error">("loading");
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [accountError, setAccountError] = useState("");
  const [logoutPending, setLogoutPending] = useState(false);
  const [accountCheckAttempt, setAccountCheckAttempt] = useState(0);
  const [products, setProducts] = useState<Product[]>([]);
  const desktopSearchRef = useRef<HTMLFormElement>(null);
  const mobileSearchRef = useRef<HTMLFormElement>(null);
  const catalogMenuRef = useRef<HTMLDivElement>(null);
  const moreMenuRef = useRef<HTMLDivElement>(null);
  const cartCount = useCartStore((state) => state.count());
  const hydrateCart = useCartStore((state) => state.hydrateCart);
  const { favorites } = useFavorites();
  const { t, i18n } = useTranslation();

  useEffect(() => {
    if (mounted) {
      hydrateCart();
    }
  }, [hydrateCart, mounted]);

  useEffect(() => {
    if (!mounted) return;
    let ignore = false;

    async function checkAccountSession() {
      setAccountCheckState("loading");
      setAccountError("");

      try {
        const response = await fetch("/api/auth/me", { cache: "no-store" });
        if (!response.ok) throw new Error(`Account session request failed (${response.status}).`);
        const result = await response.json() as { user?: HeaderUser | null };
        if (ignore) return;
        setAccountUser(result.user ?? null);
        setAccountCheckState("ready");
      } catch (error) {
        console.error("Failed to check account session", error);
        if (!ignore) {
          setAccountError(t("header.accountLoadFailed"));
          setAccountCheckState("error");
        }
      }
    }

    void checkAccountSession();
    return () => {
      ignore = true;
    };
  }, [accountCheckAttempt, mounted, pathname, t]);

  useEffect(() => {
    const searchTerm = query.trim();
    if (!mounted || searchTerm.length < 2) {
      setProducts([]);
      return;
    }

    let ignore = false;

    async function loadProducts() {
      try {
        const response = await listProductDocuments(null, null, 10, searchTerm);

        if (ignore) return;

        setProducts(response.documents.map((product) => mapProduct(product, i18n.language)));
      } catch (error) {
        console.error("Не удалось загрузить подсказки поиска", error);
        if (!ignore) {
          setProducts([]);
        }
      }
    }

    const timeoutId = window.setTimeout(loadProducts, 200);

    return () => {
      ignore = true;
      window.clearTimeout(timeoutId);
    };
  }, [i18n.language, mounted, query]);

  useEffect(() => {
    if (!mounted || pathname !== "/catalog") return;

    const params = new URLSearchParams(window.location.search);
    setQuery(params.get("search") ?? "");
    setSearchOpen(false);
  }, [mounted, pathname]);

  useEffect(() => {
    function handleDocumentClick(event: MouseEvent) {
      const target = event.target as Node;

      if (!desktopSearchRef.current?.contains(target) && !mobileSearchRef.current?.contains(target)) {
        setSearchOpen(false);
      }

      if (!catalogMenuRef.current?.contains(target)) {
        setCatalogMenuOpen(false);
      }
      if (!moreMenuRef.current?.contains(target)) {
        setMoreMenuOpen(false);
      }
    }

    document.addEventListener("mousedown", handleDocumentClick);

    return () => document.removeEventListener("mousedown", handleDocumentClick);
  }, []);

  useEffect(() => {
    if (!mounted || pathname !== "/catalog") return;

    const timeoutId = window.setTimeout(() => {
      const searchQuery = query.trim();
      const params = new URLSearchParams(window.location.search);

      if (searchQuery) {
        params.set("search", searchQuery);
      } else {
        params.delete("search");
      }

      const nextQuery = params.toString();
      router.replace(nextQuery ? `/catalog?${nextQuery}#products` : "/catalog#products", { scroll: false });
    }, 300);

    return () => window.clearTimeout(timeoutId);
  }, [mounted, pathname, query, router]);

  const suggestions = useMemo(
    () =>
      query.length < 2
        ? []
        : products.filter((product) => product.name.toLowerCase().includes(query.toLowerCase())),
    [products, query],
  );

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSearchOpen(false);

    const searchQuery = query.trim();
    if (searchQuery) {
      router.push(`/catalog?search=${encodeURIComponent(searchQuery)}#products`);
    }
  }

  function handleQueryChange(value: string) {
    setQuery(value);
    setSearchOpen(value.length >= 2);
  }

  function closeSearchResults() {
    setSearchOpen(false);
  }

  async function logout() {
    setLogoutPending(true);
    setAccountError("");

    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (!response.ok) throw new Error(`Account logout request failed (${response.status}).`);

      setAccountUser(null);
      setAccountCheckState("ready");
      setAccountMenuOpen(false);
      setMenuOpen(false);
      router.refresh();
      if (pathname === "/account") router.replace("/login");
    } catch (error) {
      console.error("Failed to log out of account", error);
      setAccountError(t("header.logoutFailed"));
    } finally {
      setLogoutPending(false);
    }
  }

  function renderMobileAccountLinks() {
    if (accountCheckState === "loading") return null;
    if (accountCheckState === "error") {
      return (
        <div className="grid gap-2 border-t border-black/10 pt-3 dark:border-white/10" role="alert">
          <p className="text-sm text-red-700 dark:text-red-300">{accountError}</p>
          <button className="text-left text-sm font-bold text-orange-700 dark:text-orange-400" onClick={() => setAccountCheckAttempt((value) => value + 1)} type="button">
            {t("header.retry")}
          </button>
        </div>
      );
    }

    return (
      <div className="grid gap-1 border-t border-black/10 pt-3 dark:border-white/10">
        {accountUser ? (
          <>
            <Link className="rounded-md py-2 text-sm font-bold" href="/account" onClick={() => setMenuOpen(false)}>
              {t("header.profile")} · {accountUser.name}
            </Link>
            <button className="flex items-center gap-2 py-2 text-left text-sm font-semibold text-zinc-600 dark:text-white/70" disabled={logoutPending} onClick={() => void logout()} type="button">
              <LogOut size={16} aria-hidden />
              {t("header.logout")}
            </button>
          </>
        ) : (
          <>
            <Link className="py-2 text-sm font-bold" href="/login" onClick={() => setMenuOpen(false)}>{t("header.login")}</Link>
            <Link className="py-2 text-sm font-semibold text-zinc-600 dark:text-white/70" href="/register" onClick={() => setMenuOpen(false)}>{t("header.register")}</Link>
          </>
        )}
      </div>
    );
  }

  if (!mounted) {
    return null;
  }

  return (
    <header className="sticky top-0 z-[999] w-full border-b border-zinc-200 bg-white text-zinc-950 shadow-xl shadow-black/10 dark:border-zinc-800 dark:bg-black dark:text-white dark:shadow-black/20">
      <div className="border-b border-zinc-200 bg-zinc-50 px-4 py-2 text-xs text-zinc-600 dark:border-zinc-800/60 dark:bg-zinc-900/50 dark:text-zinc-400">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-4">
            <span className="inline-flex items-center gap-2 whitespace-nowrap">
              <MapPin size={14} className="text-[#FF4F00]" aria-hidden />
              {t("header.city")}
            </span>
            <a className="hidden items-center gap-2 whitespace-nowrap font-semibold text-zinc-700 transition hover:text-zinc-950 dark:text-zinc-300 dark:hover:text-white sm:inline-flex" href="tel:+996708605281">
              <Phone size={14} className="text-[#FF4F00]" aria-hidden />
              +996 (708) 605-281
            </a>
          </div>

          <a className="shrink-0 font-semibold text-[#C2410C] transition hover:text-zinc-950 dark:hover:text-white" href="/price.pdf" rel="noopener noreferrer" target="_blank">
            {t("header.downloadPrice")}
          </a>
        </div>
      </div>

      <div className="mx-auto flex min-h-20 max-w-7xl items-center justify-between gap-3 px-4 py-3 xl:flex-nowrap xl:gap-4 xl:whitespace-nowrap">
        <Link href="/" className="flex min-w-fit shrink-0 items-center gap-3" aria-label={t("common.brand")}>
          <Image
            alt={t("common.brand")}
            className="object-contain"
            height={44}
            priority
            src="/assets/logo.png"
            width={44}
          />
          <div className="block leading-none">
            <span className="block text-base font-black uppercase text-zinc-950 dark:text-white sm:text-xl">ЦЕНТР</span>
            <span className="mt-1 block text-xs font-bold uppercase tracking-widest text-[#FF4F00]">
              ОТОПЛЕНИЯ
            </span>
          </div>
        </Link>

        <nav className="hidden shrink-0 items-center gap-0.5 xl:flex" aria-label={t("catalog.eyebrow")}>
          <div className="relative" ref={catalogMenuRef}>
            <button
              aria-controls="desktop-catalog-menu"
              aria-expanded={catalogMenuOpen}
              className="inline-flex items-center gap-1 rounded-md px-2.5 py-2 text-sm font-semibold text-zinc-700 transition hover:bg-black/5 hover:text-zinc-950 dark:text-white/78 dark:hover:bg-white/10 dark:hover:text-white"
              onClick={() => setCatalogMenuOpen((value) => !value)}
              type="button"
            >
              {t("catalog.eyebrow")}
              <ChevronDown aria-hidden size={14} />
            </button>
            <div
              className={`absolute left-0 top-full z-[1000] min-w-56 rounded-xl border border-zinc-200 bg-white p-2 text-zinc-950 shadow-2xl transition dark:border-zinc-800 dark:bg-zinc-950 dark:text-white ${
                catalogMenuOpen ? "visible opacity-100" : "invisible opacity-0"
              }`}
              id="desktop-catalog-menu"
            >
              {desktopCategories.map((category) => (
                <Link
                  className="block rounded-lg px-3 py-2 text-sm font-semibold transition hover:bg-zinc-100 dark:hover:bg-zinc-900"
                  href={categoryHref(category.category)}
                  key={category.category}
                  onClick={() => setCatalogMenuOpen(false)}
                >
                  {t(category.labelKey)}
                </Link>
              ))}
            </div>
          </div>
          <Link className="rounded-md px-2.5 py-2 text-sm font-semibold text-zinc-700 transition hover:bg-black/5 hover:text-zinc-950 dark:text-white/78 dark:hover:bg-white/10 dark:hover:text-white" href="/calculator">
            {t("header.calculator")}
          </Link>
          <Link className="rounded-md px-2.5 py-2 text-sm font-semibold text-zinc-700 transition hover:bg-black/5 hover:text-zinc-950 dark:text-white/78 dark:hover:bg-white/10 dark:hover:text-white" href="/installation">
            {t("header.nav.installation")}
          </Link>
          <div className="relative" ref={moreMenuRef}>
            <button
              aria-controls="desktop-more-menu"
              aria-expanded={moreMenuOpen}
              aria-label={t("header.more")}
              className="inline-flex items-center gap-1 rounded-md px-2.5 py-2 text-sm font-semibold text-zinc-700 transition hover:bg-black/5 hover:text-zinc-950 dark:text-white/78 dark:hover:bg-white/10 dark:hover:text-white"
              onClick={() => setMoreMenuOpen((value) => !value)}
              type="button"
            >
              {t("header.more")}
              <ChevronDown aria-hidden size={14} />
            </button>
            <div
              className={`absolute right-0 top-full z-[1000] min-w-48 rounded-xl border border-zinc-200 bg-white p-2 text-zinc-950 shadow-2xl transition dark:border-zinc-800 dark:bg-zinc-950 dark:text-white ${
                moreMenuOpen ? "visible opacity-100" : "invisible opacity-0"
              }`}
              id="desktop-more-menu"
            >
              <Link className="block rounded-lg px-3 py-2 text-sm font-semibold transition hover:bg-zinc-100 dark:hover:bg-zinc-900" href="/about" onClick={() => setMoreMenuOpen(false)}>
                {t("header.about")}
              </Link>
              <Link className="block rounded-lg px-3 py-2 text-sm font-semibold transition hover:bg-zinc-100 dark:hover:bg-zinc-900" href="/contacts" onClick={() => setMoreMenuOpen(false)}>
                {t("header.contacts")}
              </Link>
              <Link className="block rounded-lg px-3 py-2 text-sm font-semibold transition hover:bg-zinc-100 dark:hover:bg-zinc-900" href="/orders" onClick={() => setMoreMenuOpen(false)}>
                {t("header.orders")}
              </Link>
            </div>
          </div>
        </nav>

        <form className="relative hidden min-w-0 max-w-sm flex-1 lg:block" onSubmit={handleSearch} ref={desktopSearchRef}>
          <Search className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-zinc-500" size={18} />
          <input
            aria-label={t("header.searchLabel")}
            className="h-12 w-full rounded-md border border-zinc-200 bg-zinc-50 pl-11 pr-4 text-sm text-zinc-950 outline-none transition placeholder:text-zinc-400 focus:border-[#FF4F00] focus:bg-white dark:border-zinc-700 dark:bg-zinc-900/75 dark:text-white dark:placeholder:text-zinc-500 dark:focus:bg-zinc-900"
            onChange={(event) => handleQueryChange(event.target.value)}
            onFocus={() => setSearchOpen(query.length >= 2)}
            placeholder={t("header.searchPlaceholder")}
            value={query}
          />
          {searchOpen && suggestions.length > 0 && (
            <div className="absolute left-0 right-0 top-14 z-[999] overflow-hidden rounded-md border border-zinc-200 bg-white text-zinc-950 shadow-2xl dark:border-zinc-800 dark:bg-zinc-950 dark:text-white">
              {suggestions.map((product, index) => (
                <Link
                  className="flex items-center justify-between px-4 py-3 text-sm transition hover:bg-zinc-100 dark:hover:bg-zinc-900"
                  href={`/product/${product.id}`}
                  key={`${product.id}-${index}`}
                  onClick={closeSearchResults}
                >
                  <span className="font-semibold">{product.name}</span>
                  <span className="text-xs text-zinc-500 dark:text-zinc-500">{product.power}</span>
                </Link>
              ))}
            </div>
          )}
        </form>

        <div className="flex shrink-0 items-center gap-2">
          <div className="hidden items-center gap-2 lg:flex">
            <LanguageSwitcher compact />
            <ThemeSwitcher />
          </div>

          <div className="relative hidden sm:block">
            {accountCheckState === "ready" && !accountUser ? (
              <Link
                aria-label={t("header.login")}
                className="inline-flex h-10 items-center gap-2 rounded-md border border-zinc-300 px-3 text-sm font-bold text-zinc-800 transition hover:border-orange-500 hover:bg-orange-500/5 hover:text-orange-700 dark:border-zinc-700 dark:text-zinc-200 dark:hover:text-orange-400"
                href="/login"
              >
                <UserRound size={18} aria-hidden />
                <span className="hidden lg:inline">{t("header.login")}</span>
              </Link>
            ) : (
              <button
                aria-expanded={accountMenuOpen}
                aria-label={accountUser ? t("header.profile") : t("header.accountMenu")}
                className={`inline-flex h-10 items-center justify-center gap-2 rounded-md border px-2 transition ${
                  accountCheckState === "error"
                    ? "border-red-500/50 text-red-700 dark:text-red-300"
                    : "border-zinc-300 text-zinc-800 hover:border-orange-500 hover:bg-orange-500/5 dark:border-zinc-700 dark:text-zinc-200 dark:hover:text-orange-400"
                }`}
                disabled={accountCheckState === "loading"}
                onClick={() => setAccountMenuOpen((value) => !value)}
                title={accountCheckState === "ready" && accountUser ? accountUser.name : t("header.accountMenu")}
                type="button"
              >
                <UserRound size={18} aria-hidden />
                {accountUser && <span className="hidden text-sm font-bold xl:inline">{t("header.profile")}</span>}
              </button>
            )}
            {accountMenuOpen && (
              <div className="absolute right-0 top-12 z-[1000] grid min-w-52 gap-1 rounded-xl border border-zinc-200 bg-white p-2 text-zinc-950 shadow-2xl dark:border-zinc-800 dark:bg-zinc-950 dark:text-white">
                {accountCheckState === "error" ? (
                  <>
                    <p className="px-3 py-2 text-sm text-red-700 dark:text-red-300" role="alert">{accountError}</p>
                    <button className="rounded-lg px-3 py-2 text-left text-sm font-bold hover:bg-zinc-100 dark:hover:bg-zinc-900" onClick={() => setAccountCheckAttempt((value) => value + 1)} type="button">
                      {t("header.retry")}
                    </button>
                  </>
                ) : accountUser ? (
                  <>
                    <Link className="rounded-lg px-3 py-2 text-sm font-bold hover:bg-zinc-100 dark:hover:bg-zinc-900" href="/account" onClick={() => setAccountMenuOpen(false)}>
                      {t("header.profile")}
                    </Link>
                    {accountError && <p className="px-3 text-xs text-red-700 dark:text-red-300" role="alert">{accountError}</p>}
                    <button className="flex items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-semibold text-zinc-600 hover:bg-zinc-100 disabled:opacity-60 dark:text-zinc-300 dark:hover:bg-zinc-900" disabled={logoutPending} onClick={() => void logout()} type="button">
                      <LogOut size={16} aria-hidden />
                      {t("header.logout")}
                    </button>
                  </>
                ) : (
                  <Link className="rounded-lg px-3 py-2 text-sm font-bold hover:bg-zinc-100 dark:hover:bg-zinc-900" href="/register" onClick={() => setAccountMenuOpen(false)}>
                    {t("header.register")}
                  </Link>
                )}
              </div>
            )}
          </div>

          <Link className="relative grid size-10 place-items-center rounded-md bg-black/5 transition hover:bg-black/10 dark:bg-white/10 dark:hover:bg-white/15" href="/favorites" aria-label="Избранное">
            <Heart size={20} aria-hidden />
            {favorites.length > 0 && (
              <span className="absolute -right-1.5 -top-1.5 grid size-5 place-items-center rounded-full bg-red-500 text-xs font-black text-white">
                {favorites.length}
              </span>
            )}
          </Link>

          <Link className="relative grid size-10 place-items-center rounded-md bg-black/5 transition hover:bg-black/10 dark:bg-white/10 dark:hover:bg-white/15" href="/cart" aria-label={t("header.cart")}>
            <ShoppingCart size={20} aria-hidden />
            {cartCount > 0 && (
              <span className="absolute -right-1.5 -top-1.5 grid size-4 place-items-center rounded-full bg-[#C2410C] text-[10px] font-black text-white">
                {cartCount}
              </span>
            )}
          </Link>
        </div>

        <button
          className="grid size-10 place-items-center rounded-md bg-black/5 transition hover:bg-black/10 dark:bg-white/10 dark:hover:bg-white/15 xl:hidden"
          onClick={() => setMenuOpen((value) => !value)}
          aria-label={t("header.openMenu")}
        >
          {menuOpen ? <X size={20} /> : <Menu size={20} />}
        </button>
      </div>

      <div className="block border-t border-zinc-200 bg-white px-4 py-3 dark:border-zinc-800 dark:bg-black lg:hidden">
        <form className="relative mx-auto max-w-7xl" onSubmit={handleSearch} ref={mobileSearchRef}>
          <Search className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-zinc-500" size={18} />
          <input
            aria-label={t("header.searchLabel")}
            className="h-11 w-full rounded-md border border-zinc-200 bg-zinc-50 pl-11 pr-4 text-sm text-zinc-950 outline-none transition placeholder:text-zinc-400 focus:border-[#FF4F00] focus:bg-white dark:border-zinc-700 dark:bg-zinc-900/75 dark:text-white dark:placeholder:text-zinc-500 dark:focus:bg-zinc-900"
            onChange={(event) => handleQueryChange(event.target.value)}
            onFocus={() => setSearchOpen(query.length >= 2)}
            placeholder={t("header.searchPlaceholder")}
            value={query}
          />
          {searchOpen && suggestions.length > 0 && (
            <div className="absolute left-0 right-0 top-12 z-[1000] overflow-hidden rounded-md border border-zinc-200 bg-white text-zinc-950 shadow-2xl dark:border-zinc-800 dark:bg-zinc-950 dark:text-white">
              {suggestions.map((product, index) => (
                <Link
                  className="flex items-center justify-between px-4 py-3 text-sm transition hover:bg-zinc-100 dark:hover:bg-zinc-900"
                  href={`/product/${product.id}`}
                  key={`${product.id}-${index}`}
                  onClick={closeSearchResults}
                >
                  <span className="font-semibold">{product.name}</span>
                  <span className="text-xs text-zinc-500 dark:text-zinc-500">{product.power}</span>
                </Link>
              ))}
            </div>
          )}
        </form>
      </div>

      {menuOpen && (
        <div className="relative z-[999] max-h-[calc(100dvh-180px)] overflow-y-auto border-t border-zinc-200 bg-white px-4 pb-5 text-zinc-950 dark:border-zinc-800 dark:bg-black dark:text-white xl:hidden">
          <div className="mx-auto grid max-w-7xl gap-2 py-2">
            {menu.map((item, index) => (
              <Link
                className="rounded-md py-3 text-base font-bold"
                href={item.href}
                key={`${item.labelKey}-${index}-${item.href}`}
                onClick={() => setMenuOpen(false)}
              >
                {t(item.labelKey)}
              </Link>
            ))}
            <Link className="flex items-center gap-2 rounded-md py-3 text-base font-bold text-[#FF4F00]" href="/calculator" onClick={() => setMenuOpen(false)}>
              <Calculator size={18} aria-hidden />
              {t("header.calculator")}
            </Link>
            <div className="sm:hidden">{renderMobileAccountLinks()}</div>
            <div className="flex items-center gap-2 py-2 lg:hidden">
              <LanguageSwitcher />
              <ThemeSwitcher />
            </div>
            <div className="mt-2 border-t border-black/10 pt-3 dark:border-white/10">
              <Link className="block rounded-md py-2 text-sm font-semibold text-zinc-600 dark:text-white/70" href="/about">
                {t("header.about")}
              </Link>
              <Link className="block rounded-md py-2 text-sm font-semibold text-zinc-600 dark:text-white/70" href="/contacts">
                {t("header.contacts")}
              </Link>
              <Link className="block rounded-md py-2 text-sm font-semibold text-zinc-600 dark:text-white/70" href="/orders" onClick={() => setMenuOpen(false)}>
                {t("header.orders")}
              </Link>
              <a className="block rounded-md py-2 text-sm font-semibold text-[#FF4F00]" href="/price.pdf" rel="noopener noreferrer" target="_blank">
                {t("header.downloadPrice")}
              </a>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
