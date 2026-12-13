# AAACanteen — Better Campus Dining

A multi-college campus ordering and canteen operations app. It pairs a React + Vite customer experience with an Express + PostgreSQL API, Drizzle ORM definitions, versioned SQL migration, and a role-aware backend. It is designed to run locally with seeded AAA College menus.

> **Project scope:** This download is a working local application foundation with live menu, registration/login, student/staff dashboards, administrative endpoints, transaction-safe order placement, stock entries, cashier payment recording, one-time pickup verification and sales summaries. It is not a production-certified deployment. Run the checks below, configure PostgreSQL, and review `PROJECT_STATUS.md` before exposing it to real users.

## Requirements
- Node.js 20.19+ (Node 22 LTS recommended) and npm 10+.
- PostgreSQL 15+.
- Windows 10/11 PowerShell, macOS, or Linux.

## Windows quick start (PowerShell)
1. Install Node.js LTS and PostgreSQL; during PostgreSQL installation note your database password.
2. Open **SQL Shell (psql)** or pgAdmin and create the database:
   ```sql
   CREATE DATABASE aaacanteen;
   ```
3. Open PowerShell in the extracted `AAACanteen` directory and create your local environment file:
   ```powershell
   Copy-Item .env.example .env
   notepad .env
   ```
   Set `DATABASE_URL` to your PostgreSQL username/password and port, for example `postgresql://postgres:YOUR_PASSWORD@localhost:5432/aaacanteen`. Set `JWT_SECRET` to a random secret at least 32 characters long. Do not commit `.env`.
4. Install packages, create the schema and load the development sample records:
   ```powershell
   npm install
   npm run db:migrate
   npm run db:seed
   ```
5. In that PowerShell window run both development servers:
   ```powershell
   npm run dev
   ```
6. Open **http://localhost:5173**. The API health endpoint is **http://localhost:4000/api/health**.

Alternatively, run the API and frontend in separate PowerShell windows with `npm run dev:api` and `npm run dev:web`.

## Demo account
- Super Admin: `superadmin@aaacet.ac.in`
- College Admin: `admin@aaacet.ac.in`
- Student: `student@aaacet.ac.in`
- Teacher: `teacher@aaacet.ac.in`
- Cashier: `cashier@aaacet.ac.in`
- Kitchen: `kitchen@aaacet.ac.in`
- Collection: `collection@aaacet.ac.in`
- Development-only shared password: `CampusDemo!2026`

The seed output prints credentials. Set `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` and `SEED_DEMO_PASSWORD` before seeding if you need non-default credentials. All demo identities and shared demo passwords are for local development only. Never use the published development password in production. Demo UPI is a **status/demo option**, not a payment gateway: it makes no real transfer. The cash workflow requires an authorized cashier/admin to record a paid payment before a token can be collected.

The database includes all seven registered account roles used by the app: Super Admin, College Admin, Student, Teacher, Cashier, Kitchen and Collection; guests order without an account. Create the first Super Admin separately through a controlled operator process rather than making admin registration public. A demo AAA College admin is included. Staff self-registration requests approval; students can register directly. Review pending requests at `GET /api/admin/registrations?collegeId=…`, then approve a matching user at `PATCH /api/admin/users/:id/approval` with `{ "approved": true }`. Super Admins assign College Admins with `POST /api/admin/college-admins`.

## Try the core flow
1. Open Home, select Oxford or Cambridge Block and choose a menu category.
2. Add a menu item to your bag and open checkout. Guest checkout requests a name and phone; choose a pickup time and cash or the clearly labelled DEMO UPI option.
3. The confirmation token is private, random and shown once. The order is saved in PostgreSQL. Use the exact order ID plus token in **Track order** (the confirmation link fills these in).
4. Sign into the admin account. The kitchen/counter operational APIs list the college's assigned canteens. Provision operational staff and their canteen access with `POST /api/admin/staff/permissions` (a college admin must first have a user account for the staff member), then use the role-protected order status endpoint to move an order through `ACCEPTED → PREPARING → READY`.
5. Record payment with `POST /api/orders/:id/payment` using an admin/cashier token. An authorized collection account verifies the pickup token at `POST /api/collection/verify` once the order is ready and paid; collection is locked transactionally to reject reuse.

## API overview
All API routes are under `/api`; send `Authorization: Bearer <JWT>` on protected routes.
- Public: `GET /health`, `GET /colleges`, `GET /canteens?collegeId=…`, `GET /menu?canteenId=…`, `POST /auth/register`, `POST /auth/login`, `GET /orders/track/:id?token=…`, `POST /orders`.
- Admin: `POST /admin/colleges` (super admin), `POST /admin/canteens`, `POST /admin/food`.
- Student: `GET /auth/me`, `GET /orders/mine`.
- Operations: `GET /operations/orders`, `PATCH /orders/:id/status`, `POST /orders/:id/payment`, `POST /inventory/daily`, `GET /inventory/summary?collegeId=…`, `POST /collection/verify`, `GET /reports/summary`.

Order placement locks the daily menu stock row and inserts order, line items, stock movements and token in one PostgreSQL transaction. Each order has an unpredictable 192-bit token stored as a SHA-256 hash; its QR payload is returned to the placing client and is never saved in the order row. Daily stock entries are append-only by stock date and enforce the closing-stock formula. College ownership is checked on operational and private routes. Staff assignment rows are the authority for canteen-scoped permissions.

## Database and project commands
```powershell
npm run db:migrate  # apply database/migrations/0001_initial.sql (idempotent base migration)
npm run db:seed     # load initial AAA College and two sample canteens/menu
npm test            # backend domain workflow tests
npm run build        # TypeScript checks and frontend production build
```

## Add a college or canteen
Sign in as Super Admin and call `POST /api/admin/colleges` with `{ "name":"College Name", "slug":"college-name" }`. Sign in as that college's College Admin and call `POST /api/admin/canteens` with `{ "collegeId":"…", "name":"North Canteen" }`. College Admin assignment currently needs to be done by a trusted operator by adding the target user to `user_roles`; public registration cannot self-assign administrative rights. Staff canteen assignments are stored in `staff_canteen_permissions` and should be granted by a privileged database/operator workflow.

## Publish food
An authorized cashier/college admin can call `POST /api/admin/food` with a college UUID, canteen UUID, food name, a numeric INR price and optionally a valid hosted image URL, `publish:true`, and the starting `dailyQuantity`. The API creates today's menu row and menu item. Menu photos should be hosted on a durable image/CDN service; local arbitrary filesystem uploads and file scanning are not wired in this release.

## Security and external services
- Passwords are bcrypt-hashed; API input is Zod-validated; JWTs expire after 12 hours; the auth routes have rate limits and Helmet headers.
- Local JWT secret fallback is development-only; set `JWT_SECRET` before production and never commit `.env`.
- Payment collection, Google Workspace SSO, Socket.IO push notifications, durable image upload, email/SMS, role invitation UI, full stock/recipe consumption, kiosk scanning, detailed audit views, and platform admin screens require additional integration/configuration. Current order refresh is request/polling-based. Demo UPI does not take payment.
- Do not expose this project to a public network until deployment security review, secrets, TLS, backups, rate limits, logging, data-retention policy and payment integration are configured.

## Layout
```
frontend/                 React + TypeScript + Vite campus experience
backend/src/              Express API, validation, permissions and workflows
backend/tests/             Executable domain workflow tests
database/migrations/       PostgreSQL DDL, constraints and tenant references
database/schema.ts         Drizzle ORM typed schema
scripts/                    Local helper scripts
docs/                       Additional project documentation
.env.example                Environment template
PROJECT_STATUS.md           Implemented scope, caveats and validation record
```
