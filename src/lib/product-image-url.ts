const fallbackImageUrl = "/assets/image.png";

export function getProductImageUrl(imageId: string | string[]) {
  const value = Array.isArray(imageId) ? imageId[0] ?? "" : imageId;
  if (!value) return fallbackImageUrl;

  if (/^https?:\/\//i.test(value)) {
    try {
      const url = new URL(value);
      return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : fallbackImageUrl;
    } catch {
      return fallbackImageUrl;
    }
  }

  if (value.startsWith("/uploads/")) {
    const filename = value.match(/^\/uploads\/([\da-f-]+\.(?:avif|gif|jpe?g|png|webp))$/i)?.[1];
    return filename ? `/assets/products/${filename}` : fallbackImageUrl;
  }

  return value.startsWith("/") ? value : fallbackImageUrl;
}
