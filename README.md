# HeatFlow

HeatFlow is a Next.js 16 storefront and admin application for heating equipment. It uses the App Router, Tailwind CSS, Prisma, and MongoDB.

## Development

```sh
npm install
npm run dev
```

The optional Express API runs separately:

```sh
npm --prefix server install
npm --prefix server run dev
```

Create `.env.local` using `.env.example` as a template. Configure `DATABASE_URL` and any optional Telegram settings used by the application. Product images are added using public HTTPS URLs; image files must be hosted outside the Vercel deployment.

## Validation and production

```sh
npm run lint
npx tsc --noEmit
npm run build
npm --prefix server run build
npm start
```

The root `api:dev` and `api:start` scripts run the Express service in `server/`.
