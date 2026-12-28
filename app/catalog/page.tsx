"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ProductGrid } from "@/components/product-grid";
import { SidebarCatalog } from "@/components/sidebar-catalog";
import { useClientMounted } from "@/components/use-client-mounted";
import { catalogCategories, categoryTranslationKey, subcategoryTranslationKey } from "@/lib/catalog";
import type { Product } from "@/lib/products";
import { listProductDocuments, mapProduct } from "@/src/lib/products-api";
import { useTranslation } from "react-i18next";
import "@/src/i18n/config";

function CatalogPageContent() {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const searchParams = useSearchParams();
  const mounted = useClientMounted();
  const [products, setProducts] = useState<Product[]>([]);
  const [isLoadingProducts, setIsLoadingProducts] = useState(true);
  const [productsError, setProductsError] = useState<string | null>(null);
  const [retryRequest, setRetryRequest] = useState(0);
  const activeCategory = useMemo(() => searchParams.get("category"), [searchParams]);
  const activeSubcategory = useMemo(() => searchParams.get("subcategory"), [searchParams]);
  const searchTerm = useMemo(() => searchParams.get("search")?.trim() ?? "", [searchParams]);

  function selectCategory(category: string | null) {
    const params = new URLSearchParams(searchParams.toString());

    if (category) {
      params.set("category", category);
      params.delete("subcategory");
    } else {
      params.delete("category");
      params.delete("subcategory");
    }

    const query = params.toString();
    router.replace(query ? `/catalog?${query}#products` : "/catalog#products", { scroll: false });
  }

  useEffect(() => {
    if (!mounted) return;

    let ignore = false;

    async function loadProducts() {
      setIsLoadingProducts(true);
      setProductsError(null);

      try {
        const response = await listProductDocuments(activeCategory, activeSubcategory, 100, searchTerm);

        if (ignore) return;

        const documents = Array.isArray(response?.documents) ? response.documents : [];
        setProducts(documents.map((product) => mapProduct(product, i18n.language)));
      } catch (error) {
        if (!ignore) {
          setProducts([]);
          setProductsError(
            process.env.NODE_ENV === "development" && error instanceof Error
              ? error.message
              : "Не удалось загрузить каталог. Проверьте соединение и попробуйте позже.",
          );
        }
      } finally {
        if (!ignore) {
          setIsLoadingProducts(false);
        }
      }
    }

    loadProducts();

    return () => {
      ignore = true;
    };
  }, [activeCategory, activeSubcategory, i18n.language, mounted, retryRequest, searchTerm]);

  if (!mounted) {
    return null;
  }

  return (
    <div className="flex min-w-0 items-start">
      <SidebarCatalog />
      <section
        className="min-h-screen min-w-0 flex-1 bg-[#F7F7F4] bg-[linear-gradient(rgba(15,15,15,0.045)_1px,transparent_1px),linear-gradient(90deg,rgba(15,15,15,0.045)_1px,transparent_1px)] bg-[size:42px_42px] px-4 pb-20 pt-6 text-[#151515] dark:bg-[#0F0F0F] dark:bg-[linear-gradient(rgba(255,255,255,0.045)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.045)_1px,transparent_1px)] dark:text-white md:pt-16"
        id="products"
      >
        <div className="container-shell min-w-0">
          <div className="mb-8 flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <p className="text-sm font-black uppercase text-[#FF4F00]">{t("catalog.eyebrow")}</p>
              <h1 className="mt-2 text-4xl font-black leading-tight md:text-6xl">{t("catalog.title")}</h1>
            </div>
            <p className="max-w-xl text-sm leading-6 text-black/58 dark:text-white/55 md:text-base">
              {t("catalog.description")}
            </p>
          </div>

          <div className="mb-8 flex gap-2 overflow-x-auto pb-2">
            <button
              className={`h-10 shrink-0 rounded-md border px-4 text-sm font-black uppercase transition ${
                activeCategory === null
                  ? "border-[#C2410C] bg-[#C2410C] text-white"
                  : "border-black/10 bg-white text-black/60 hover:border-[#C2410C] hover:text-[#C2410C] dark:border-white/10 dark:bg-white/5 dark:text-white/70"
              }`}
              onClick={() => selectCategory(null)}
              type="button"
            >
              {t("catalog.all")}
            </button>
            {catalogCategories.map((category, index) => {
              const translationKey = categoryTranslationKey(category);
              const categoryLabel = translationKey ? t(translationKey, { defaultValue: category }) : category;

              return (
                <button
                  className={`h-10 shrink-0 rounded-md border px-4 text-sm font-black uppercase transition ${
                    activeCategory === category
                      ? "border-[#C2410C] bg-[#C2410C] text-white"
                      : "border-black/10 bg-white text-black/60 hover:border-[#C2410C] hover:text-[#C2410C] dark:border-white/10 dark:bg-white/5 dark:text-white/70"
                  }`}
                  key={`catalog-category-${index}-${category}`}
                  onClick={() => selectCategory(category)}
                  type="button"
                >
                  {categoryLabel}
                </button>
              );
            })}
          </div>

          {activeCategory && (
            <div className="mb-6 rounded-md border border-black/10 bg-white/80 px-4 py-3 text-sm font-bold text-black/60 dark:border-white/10 dark:bg-white/5 dark:text-white/60">
              {(() => {
                const categoryKey = categoryTranslationKey(activeCategory);
                const categoryLabel = categoryKey ? t(categoryKey, { defaultValue: activeCategory }) : activeCategory;
                const subcategoryKey = activeSubcategory ? subcategoryTranslationKey(activeSubcategory) : "";
                const subcategoryLabel =
                  activeSubcategory && subcategoryKey
                    ? t(subcategoryKey, { defaultValue: activeSubcategory })
                    : activeSubcategory;

                return subcategoryLabel ? `${categoryLabel} / ${subcategoryLabel}` : categoryLabel;
              })()}
            </div>
          )}

          {searchTerm && (
            <div className="mb-6 rounded-md border border-black/10 bg-white/80 px-4 py-3 text-sm font-bold text-black/60 dark:border-white/10 dark:bg-white/5 dark:text-white/60">
              {t("catalog.searchLabel")}: {searchTerm}
            </div>
          )}

          {isLoadingProducts && (
            <div className="grid gap-4 md:grid-cols-3 lg:grid-cols-4">
              {Array.from({ length: 8 }).map((_, index) => (
                <div
                  className="h-80 animate-pulse rounded-md border border-black/10 bg-white/70 dark:border-white/5 dark:bg-white/5"
                  key={index}
                />
              ))}
            </div>
          )}
          {!isLoadingProducts && productsError && (
            <div
              className="flex flex-col gap-3 rounded-md border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm font-bold text-red-700 dark:text-red-300 sm:flex-row sm:items-center sm:justify-between"
              role="alert"
            >
              <p className="min-w-0 break-words">{productsError}</p>
              <button
                className="h-10 shrink-0 rounded-md bg-[#C2410C] px-4 text-sm font-black uppercase text-white transition hover:bg-[#9A3412] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C2410C]"
                onClick={() => setRetryRequest((attempt) => attempt + 1)}
                type="button"
              >
                Повторить
              </button>
            </div>
          )}
          {!isLoadingProducts && !productsError && products.length === 0 && (
            <p className="rounded-md border border-black/10 bg-white/80 px-4 py-6 text-sm font-bold text-black/60 dark:border-white/10 dark:bg-white/5 dark:text-white/60">
              Товары не найдены. Измените фильтры или попробуйте позже.
            </p>
          )}
          {!isLoadingProducts && !productsError && <ProductGrid products={products} />}
        </div>
      </section>
    </div>
  );
}

export default function CatalogPage() {
  return (
    <Suspense fallback={null}>
      <CatalogPageContent />
    </Suspense>
  );
}
