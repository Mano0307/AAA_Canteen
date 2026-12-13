# API notes

Protected routes use a signed 12-hour Bearer JWT. All college-owned reads and writes must use the authenticated user's college ID; only `SUPER_ADMIN` can cross tenant boundaries. Staff canteen permissions are explicit rows in `staff_canteen_permissions` (`orders`, `kitchen`, `collection`, `inventory`, `menu`).

## Important request bodies
- `POST /api/orders`: `collegeId`, `canteenId`, `items: [{ foodItemId, quantity }]`, future ISO `pickupAt`, `paymentMethod: CASH | DEMO_UPI`, plus guest `guestPhone` when not signed in.
- `PATCH /api/orders/:id/status`: `status: ACCEPTED | PREPARING | READY | CANCELLED`; illegal transitions return 409.
- `POST /api/orders/:id/payment`: `method: CASH | DEMO_UPI`; authorized staff record the counter payment. DEMO UPI is not a gateway.
- `POST /api/collection/verify`: `{ token }`; staff must hold permission for the order canteen, order must be READY + PAID, and the token is atomically consumed once.
- `POST /api/inventory/daily`: one of `foodItemId` or `ingredientId`, plus nonnegative `opening`, `received`, `used`, `wastage`; closing is calculated by the server.

## Local example
```sh
curl -H 'Content-Type: application/json' -d '{"email":"admin@aaacet.ac.in","password":"CampusDemo!2026"}' http://localhost:4000/api/auth/login
```
