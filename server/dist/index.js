"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
require("dotenv/config");
const cors_1 = __importDefault(require("cors"));
const express_1 = __importDefault(require("express"));
const client_1 = require("@prisma/client");
const prisma_1 = require("./prisma");
const app = (0, express_1.default)();
const port = Number(process.env.PORT ?? 5000);
const clientOrigin = process.env.CLIENT_ORIGIN ?? "http://localhost:5173";
const supportedLanguages = new Set(["ru", "ky", "en"]);
app.use((0, cors_1.default)({
    origin: clientOrigin,
}));
app.use(express_1.default.json());
function normalizeKgPhone(value) {
    const compact = value.replace(/[\s()\-]/g, "");
    if (/^\+996\d{9}$/.test(compact))
        return compact;
    if (/^996\d{9}$/.test(compact))
        return `+${compact}`;
    if (/^0\d{9}$/.test(compact))
        return `+996${compact.slice(1)}`;
    return null;
}
function localizedText(lang, values) {
    if (lang === "ky")
        return values.ky;
    if (lang === "en")
        return values.en;
    return values.ru;
}
function safeImageUrl(value) {
    return value && value.length <= 2048 && !/^data:/i.test(value) ? value : null;
}
app.get("/api/health", (_request, response) => {
    response.json({ ok: true });
});
app.get("/api/products", async (request, response) => {
    const requestedLanguage = String(request.query.lang ?? "ru");
    const lang = supportedLanguages.has(requestedLanguage) ? requestedLanguage : "ru";
    const requestedLimit = Number(request.query.limit ?? 100);
    const limit = Number.isFinite(requestedLimit) ? Math.min(Math.max(Math.floor(requestedLimit), 1), 100) : 100;
    const products = await prisma_1.prisma.product.findMany({
        select: {
            id: true,
            i18nKey: true,
            title_ru: true,
            title_ky: true,
            title_en: true,
            brand: true,
            price: true,
            imageUrl: true,
            badgeKey: true,
            energyClass: true,
            pressure: true,
            power: true,
            stock: true,
            description_ru: true,
            description_ky: true,
            description_en: true,
            category: {
                select: {
                    id: true,
                    slug: true,
                    i18nKey: true,
                    name_ru: true,
                    name_ky: true,
                    name_en: true,
                },
            },
        },
        orderBy: {
            title_ru: "asc",
        },
        take: limit,
    });
    return response.json({
        success: true,
        products: products.map((product) => ({
            id: product.id,
            i18nKey: product.i18nKey,
            nameKey: `products.items.${product.i18nKey}.name`,
            descriptionKey: `products.items.${product.i18nKey}.description`,
            name: localizedText(lang, { ru: product.title_ru, ky: product.title_ky, en: product.title_en }),
            title: localizedText(lang, { ru: product.title_ru, ky: product.title_ky, en: product.title_en }),
            brand: product.brand,
            categorySlug: product.category.slug,
            price: product.price,
            image: safeImageUrl(product.imageUrl),
            imageUrl: safeImageUrl(product.imageUrl),
            badgeKey: product.badgeKey,
            badge: `products.badges.${product.badgeKey}`,
            energyClass: product.energyClass,
            pressure: product.pressure,
            power: product.power,
            stock: product.stock,
            description: localizedText(lang, {
                ru: product.description_ru,
                ky: product.description_ky,
                en: product.description_en,
            }),
            category: {
                id: product.category.id,
                slug: product.category.slug,
                i18nKey: product.category.i18nKey,
                nameKey: `heatingCategories.items.${product.category.i18nKey}.title`,
                name: localizedText(lang, {
                    ru: product.category.name_ru,
                    ky: product.category.name_ky,
                    en: product.category.name_en,
                }),
            },
        })),
    });
});
app.post("/api/leads", async (request, response) => {
    const name = String(request.body.name ?? request.body.customer_name ?? "").trim();
    const phone = String(request.body.phone ?? "").trim();
    const message = String(request.body.message ?? request.body.projectDetails ?? "").trim();
    const type = request.body.type === "CALCULATOR" || request.body.type === "calculator" ? client_1.LeadType.CALCULATOR : client_1.LeadType.CALLBACK;
    const normalizedPhone = normalizeKgPhone(phone);
    if (!name) {
        return response.status(400).json({ success: false, message: "Name is required." });
    }
    if (!normalizedPhone) {
        return response.status(400).json({
            success: false,
            message: "Phone number must be a valid KG format, for example +996700123456.",
        });
    }
    const lead = await prisma_1.prisma.lead.create({
        data: {
            name,
            phone: normalizedPhone,
            message: message || null,
            type,
        },
    });
    return response.status(201).json({
        success: true,
        message: "Thank you! We will contact you shortly.",
        leadId: lead.id,
    });
});
app.listen(port, () => {
});
