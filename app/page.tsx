"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { AdvantagesSection } from "@/components/advantages-section";
import { CategorySection } from "@/components/category-section";
import { Hero } from "@/components/hero";
import { ProductGrid } from "@/components/product-grid";
import { SidebarCatalog } from "@/components/sidebar-catalog";
import { TrustBlocks } from "@/components/trust-blocks";
import { useClientMounted } from "@/components/use-client-mounted";
import type { Product } from "@/lib/products";
import { listProductDocuments, mapProduct } from "@/src/lib/products-api";
import { useTranslation } from "react-i18next";
import "@/src/i18n/config";

export default function HomePage() {
  const mounted = useClientMounted();
  const { i18n } = useTranslation();
  const [featuredProducts, setFeaturedProducts] = useState<Product[]>([]);
  const [isLoadingFeatured, setIsLoadingFeatured] = useState(true);
  const [featuredProductsError, setFeaturedProductsError] = useState<string | null>(null);

  useEffect(() => {
    if (!mounted) return;

    let ignore = false;

    async function loadFeaturedProducts() {
      setIsLoadingFeatured(true);
      setFeaturedProductsError(null);

      try {
        const response = await listProductDocuments(null, null, 8);

        if (!ignore) {
          setFeaturedProducts(response.documents.map((product) => mapProduct(product, i18n.language)));
        }
      } catch (error) {
        if (!ignore) {
          setFeaturedProducts([]);
          setFeaturedProductsError(
            process.env.NODE_ENV === "development" && error instanceof Error
              ? error.message
              : "Не удалось загрузить товары. Откройте каталог или попробуйте позже.",
          );
        }
      } finally {
        if (!ignore) {
          setIsLoadingFeatured(false);
        }
      }
    }

    loadFeaturedProducts();

    return () => {
      ignore = true;
    };
  }, [i18n.language, mounted]);

  if (!mounted) {
    return null;
  }

  return (
    <div className="flex min-w-0 items-start">
      <SidebarCatalog />

      <div className="min-w-0 flex-1">
        <Hero />

        <section className="bg-[#F7F7F4] py-14 text-[#151515] dark:bg-[#0F0F0F] dark:text-white md:py-20">
          <div className="container-shell min-w-0">
            <div className="mb-8 flex flex-col justify-between gap-4 md:flex-row md:items-end">
              <div>
                <p className="text-sm font-black uppercase text-[#FF4F00]">Популярные товары</p>
                <h2 className="mt-2 text-4xl font-black leading-tight md:text-5xl">Быстрый выбор оборудования</h2>
              </div>
              <Link className="text-sm font-black uppercase text-[#FF4D00]" href="/catalog">
                Смотреть весь каталог
              </Link>
            </div>

            {isLoadingFeatured && (
              <div className="grid min-h-52 place-items-center rounded-md border border-black/10 bg-white/60 dark:border-white/10 dark:bg-white/5">
                <Loader2 className="animate-spin text-[#FF4D00]" size={28} aria-hidden />
              </div>
            )}
            {!isLoadingFeatured && featuredProductsError && (
              <p
                className="rounded-md border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm font-bold text-red-700 dark:text-red-300"
                role="alert"
              >
                {featuredProductsError}{" "}
                <Link className="underline underline-offset-4" href="/catalog">
                  Открыть каталог
                </Link>
              </p>
            )}
            {!isLoadingFeatured && featuredProducts.length > 0 && (
              <ProductGrid hideLowStockBadge products={featuredProducts} />
            )}
            {!isLoadingFeatured && !featuredProductsError && featuredProducts.length === 0 && (
              <p className="rounded-md border border-black/10 bg-white/60 px-4 py-6 text-sm font-bold text-black/60 dark:border-white/10 dark:bg-white/5 dark:text-white/60">
                Товары пока не добавлены.
              </p>
            )}
          </div>
        </section>

        <AdvantagesSection />
        <CategorySection />
        <TrustBlocks />
      </div>
    </div>
  );
}
