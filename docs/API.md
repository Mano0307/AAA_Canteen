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

## Team 2 authentication API

All protected endpoints require `Authorization: Bearer <JWT>`.

### POST /api/auth/register
Accepts student or faculty registration. `role` may be `STUDENT`, `TEACHER`, or `FACULTY`; `FACULTY` is stored as the existing `TEACHER` role.

Student request:
```json
{"name":"Ananya Ravi","email":"ananya@college.edu","phone":"9876543210","password":"StrongPass!123","collegeId":"<uuid>","department":"Computer Science","role":"STUDENT","registerNumber":"AAA2026001","year":2,"section":"A"}
```

Faculty request:
```json
{"name":"Dr. Ravi Kumar","email":"ravi@college.edu","phone":"9876543211","password":"StrongPass!123","collegeId":"<uuid>","department":"Computer Science","role":"FACULTY","employeeId":"STAFF-F001","designation":"Assistant Professor"}
```

Success response:
```json
{"user":{"id":"<uuid>","collegeId":"<uuid>","name":"Ananya Ravi","email":"ananya@college.edu","role":"STUDENT","approved":true,"isActive":true},"approved":true,"message":"Account created."}
```

Faculty accounts are created with `approved:false`; they cannot log in or access protected faculty features until an administrator approves them.

### POST /api/auth/login
```json
{"email":"ananya@college.edu","password":"StrongPass!123"}
```

Success:
```json
{"token":"<JWT>","user":{"id":"<uuid>","collegeId":"<uuid>","name":"Ananya Ravi","email":"ananya@college.edu","roles":["STUDENT"]}}
```

Password hashes and session identifiers are never returned.

### POST /api/auth/logout
Authenticated. Revokes the current session server-side.

```json
{"message":"Signed out successfully.","revoked":true}
```

### GET /api/auth/me
Authenticated. Returns the current database-backed profile. The existing `TEACHER` role is also represented as `role: "FACULTY"` in this profile while `roles` still contains `TEACHER`.

### POST /api/auth/change-password
```json
{"currentPassword":"StrongPass!123","newPassword":"NewStrongPass!456"}
```

This invalidates every existing session for the user. The caller must sign in again.

## Authentication errors
- `400` invalid fields or password rules
- `401` missing/invalid token or incorrect password/current password
- `403` inactive, pending, or unauthorized account
- `409` duplicate email, register number, or employee ID
- Zod validation responses include a `details` array with `field` and `message`
