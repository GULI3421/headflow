"use client";

import Link from "next/link";
import { Home, LayoutGrid, MessageCircle, ShoppingCart, UserRound } from "lucide-react";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import "@/src/i18n/config";
import { useClientMounted } from "@/components/use-client-mounted";
import { useCartStore } from "@/store/cart-store";

export function MobileQuickActions() {
  const mounted = useClientMounted();
  const cartCount = useCartStore((state) => state.count());
  const hydrateCart = useCartStore((state) => state.hydrateCart);
  const { t } = useTranslation();

  useEffect(() => {
    if (mounted) {
      hydrateCart();
    }
  }, [hydrateCart, mounted]);

  if (!mounted) {
    return null;
  }

  return (
    <div className="fixed inset-x-0 bottom-0 z-50 border-t border-white/10 bg-[#0F0F0F]/95 px-2 pt-2 pb-[env(safe-area-inset-bottom)] text-white shadow-2xl backdrop-blur lg:hidden">
      <div className="grid grid-cols-5 gap-1 pb-2">
        <Link className="flex h-[52px] min-w-0 flex-col items-center justify-center gap-1 rounded-md text-[10px] font-bold leading-none text-white/72 transition hover:bg-white/10 hover:text-white" href="/">
          <Home size={19} aria-hidden />
          <span className="max-w-full truncate text-[11px]">{t("mobileNav.home")}</span>
        </Link>
        <Link className="flex h-[52px] min-w-0 flex-col items-center justify-center gap-1 rounded-md text-[10px] font-bold leading-none text-white/72 transition hover:bg-white/10 hover:text-white" href="/catalog">
          <LayoutGrid size={19} aria-hidden />
          <span className="max-w-full truncate text-[11px]">{t("mobileNav.catalog")}</span>
        </Link>
        <Link className="relative flex h-[52px] min-w-0 flex-col items-center justify-center gap-1 rounded-md bg-[#C2410C] text-[10px] font-black leading-none text-white" href="/cart">
          <ShoppingCart size={19} aria-hidden />
          <span className="max-w-full truncate text-[11px]">{t("mobileNav.cart")}</span>
          {cartCount > 0 && (
            <span className="absolute -right-1.5 -top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-white px-0.5 text-[9px] font-black text-[#9A3412]">
              {cartCount}
            </span>
          )}
        </Link>
        <Link className="flex h-[52px] min-w-0 flex-col items-center justify-center gap-1 rounded-md text-[10px] font-bold leading-none text-white/72 transition hover:bg-white/10 hover:text-white" href="/account">
          <UserRound size={19} aria-hidden />
          <span className="max-w-full truncate text-[11px]">{t("mobileNav.account")}</span>
        </Link>
        <a className="flex h-[52px] min-w-0 flex-col items-center justify-center gap-1 rounded-md text-[10px] font-bold leading-none text-white/72 transition hover:bg-white/10 hover:text-white" href="https://wa.me/996555001122">
          <MessageCircle size={19} aria-hidden />
          <span className="max-w-full truncate text-[11px]">WhatsApp</span>
        </a>
      </div>
    </div>
  );
}
