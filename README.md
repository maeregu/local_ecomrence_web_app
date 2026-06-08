# Mekelle Market

A Docker-ready full-stack eCommerce marketplace for local businesses in Mekelle, Tigray, Ethiopia. The project is built for realistic local constraints: ETB pricing, cash on delivery first, small image uploads, simple delivery zones, low-bandwidth UI, and placeholders for Telebirr, CBE Birr, SMS, and email notifications.

## Stack

- Frontend: Next.js, React, Tailwind CSS
- Backend: Node.js, Express, JWT auth, Zod validation
- Database: PostgreSQL
- Deployment: Docker Compose

## Project Structure

```text
.
├── apps
│   ├── api
│   │   ├── src/db/schema.sql
│   │   ├── src/db/seed.js
│   │   ├── src/routes
│   │   └── src/server.js
│   └── web
│       ├── app
│       ├── components
│       └── lib
├── docker-compose.yml
├── .env.example
└── package.json
```

## Run Locally With Docker

```bash
cp .env.example .env
docker compose up --build
```

Then open:

- Web: http://localhost:3000
- API health: http://localhost:4000/health

The API container runs migrations and seed data automatically.

## Run Without Docker

Use Node.js 20+ and a local PostgreSQL database.

```bash
cp .env.example .env
npm install
npm run db:migrate --workspace apps/api
npm run db:seed --workspace apps/api
npm run dev --workspace apps/api
npm run dev --workspace apps/web
```

## Seed Accounts

All seeded accounts use `Password123!`.

- Admin: `admin@mekellemarket.local`
- Vendor: `selam@mekellemarket.local`
- Vendor: `dawit@mekellemarket.local`
- Vendor: `marta@mekellemarket.local`

## API Endpoints

Auth:

- `POST /api/auth/register` customer or vendor registration with email and phone
- `POST /api/auth/login` returns JWT token
- `GET /api/auth/me` current profile
- `PATCH /api/auth/me` update profile and preferred language

Products:

- `GET /api/products` search and filter by `q`, `category`, `minPrice`, `maxPrice`, `location`, `featured`
- `GET /api/products/categories`
- `GET /api/products/recommendations`
- `GET /api/products/:slug`
- `POST /api/products` vendor/admin product creation, supports image upload
- `PATCH /api/products/:id`
- `DELETE /api/products/:id` soft delete

Cart and checkout:

- `GET /api/cart`
- `POST /api/cart/items`
- `PATCH /api/cart/items/:id`
- `DELETE /api/cart/items/:id`
- `POST /api/orders` splits checkout by vendor and applies delivery fee

Orders:

- `GET /api/orders` customer, vendor, or admin scoped list
- `GET /api/orders/:id`
- `PATCH /api/orders/:id/status` vendor/admin order status update

Vendors:

- `GET /api/vendors`
- `GET /api/vendors/me`
- `PATCH /api/vendors/me`
- `GET /api/vendors/me/delivery-zones`
- `POST /api/vendors/me/delivery-zones`

Admin:

- `GET /api/admin/analytics`
- `GET /api/admin/users`
- `GET /api/admin/vendors`
- `PATCH /api/admin/vendors/:id/status`
- `GET /api/admin/products`

Engagement:

- `GET /api/products/:productId/reviews`
- `POST /api/products/:productId/reviews`
- `GET /api/wishlist`
- `POST /api/wishlist`
- `DELETE /api/wishlist/:productId`

## Database Schema

The schema in `apps/api/src/db/schema.sql` includes:

- `users` with `admin`, `vendor`, and `customer` roles
- `vendors` with approval status
- `delivery_zones` for Mekelle neighborhoods and fees
- `categories`, `products`, `reviews`, `wishlist_items`
- `carts`, `cart_items`
- `orders`, `order_items`
- `notifications` as an SMS/email placeholder

## Ethiopia-Focused Implementation Notes

- Currency is stored and displayed as ETB.
- Cash on Delivery is the default payment method.
- Telebirr and CBE Birr are represented as payment method placeholders so provider APIs can be added later without changing order structure.
- Product image upload is limited to 1.5 MB for lower bandwidth.
- The storefront avoids heavy animation and keeps cards compact for mobile networks.
- Delivery zones are vendor-defined, which matches local delivery capacity differences across Mekelle neighborhoods.
- Vendor accounts default to pending approval during registration.

## Next Steps

- Wire the client cart to authenticated API cart endpoints.
- Add real provider integrations for Telebirr or CBE Birr when merchant credentials are available.
- Replace placeholder SMS/email notification rows with a local SMS gateway provider.
- Add Playwright coverage for checkout and dashboard flows.
