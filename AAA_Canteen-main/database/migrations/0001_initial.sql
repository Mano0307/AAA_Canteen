CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE TYPE app_role AS ENUM ('SUPER_ADMIN','COLLEGE_ADMIN','STUDENT','TEACHER','CASHIER','KITCHEN','COLLECTION');
CREATE TYPE order_status AS ENUM ('PLACED','ACCEPTED','PREPARING','READY','COLLECTED','CANCELLED');
CREATE TYPE payment_method AS ENUM ('CASH','DEMO_UPI');
CREATE TABLE colleges (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL, slug text NOT NULL UNIQUE, email_domain text, address text, is_active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE college_themes (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), college_id uuid NOT NULL UNIQUE REFERENCES colleges(id) ON DELETE CASCADE, primary_color char(7) NOT NULL DEFAULT '#263AA8', accent_color char(7) NOT NULL DEFAULT '#E52E20', logo_url text, settings jsonb NOT NULL DEFAULT '{}');
CREATE TABLE departments (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), college_id uuid NOT NULL REFERENCES colleges(id) ON DELETE CASCADE, name text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(college_id,name));
CREATE TABLE canteens (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), college_id uuid NOT NULL REFERENCES colleges(id) ON DELETE CASCADE, name text NOT NULL, description text, location text, image_url text, is_active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(college_id,name));
CREATE TABLE users (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), college_id uuid REFERENCES colleges(id) ON DELETE CASCADE, department_id uuid, name text NOT NULL, email text NOT NULL UNIQUE, phone text, password_hash text NOT NULL, register_number text, year int, section text, employee_id text, designation text, approved boolean NOT NULL DEFAULT true, is_active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE roles (id smallserial PRIMARY KEY, name app_role NOT NULL UNIQUE);
CREATE TABLE user_roles (user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE, role_id smallint NOT NULL REFERENCES roles(id), PRIMARY KEY(user_id,role_id));
CREATE TABLE staff_canteen_permissions (user_id uuid NOT NULL, college_id uuid NOT NULL REFERENCES colleges(id) ON DELETE CASCADE, canteen_id uuid NOT NULL, permission text NOT NULL, PRIMARY KEY(user_id,canteen_id,permission));
CREATE TABLE food_categories (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), college_id uuid NOT NULL REFERENCES colleges(id) ON DELETE CASCADE, name text NOT NULL, sort_order int NOT NULL DEFAULT 0, UNIQUE(college_id,name));
CREATE TABLE food_items (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), college_id uuid NOT NULL REFERENCES colleges(id) ON DELETE CASCADE, canteen_id uuid NOT NULL REFERENCES canteens(id) ON DELETE CASCADE, category_id uuid REFERENCES food_categories(id) ON DELETE SET NULL, name text NOT NULL, description text, image_url text, price numeric(10,2) NOT NULL CHECK(price >= 0), is_published boolean NOT NULL DEFAULT false, is_available boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE daily_menus (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), college_id uuid NOT NULL REFERENCES colleges(id), canteen_id uuid NOT NULL REFERENCES canteens(id), menu_date date NOT NULL DEFAULT CURRENT_DATE, is_published boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(canteen_id,menu_date));
CREATE TABLE daily_menu_items (menu_id uuid NOT NULL REFERENCES daily_menus(id) ON DELETE CASCADE, food_item_id uuid NOT NULL REFERENCES food_items(id), daily_quantity int NOT NULL DEFAULT 0 CHECK(daily_quantity >= 0), PRIMARY KEY(menu_id,food_item_id));
CREATE TABLE orders (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), college_id uuid NOT NULL REFERENCES colleges(id), canteen_id uuid NOT NULL REFERENCES canteens(id), customer_id uuid REFERENCES users(id) ON DELETE SET NULL, guest_name text, guest_email text, guest_phone text, status order_status NOT NULL DEFAULT 'PLACED', total numeric(10,2) NOT NULL CHECK(total >= 0), pickup_at timestamptz NOT NULL, payment_status text NOT NULL DEFAULT 'PENDING' CHECK(payment_status IN ('PENDING','PAID','FAILED')), payment_method payment_method, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), CHECK(customer_id IS NOT NULL OR guest_phone IS NOT NULL));
CREATE INDEX orders_tenant_status_idx ON orders(college_id,canteen_id,status,created_at DESC);
CREATE TABLE order_items (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE, food_item_id uuid NOT NULL REFERENCES food_items(id), item_name text NOT NULL, quantity int NOT NULL CHECK(quantity > 0), unit_price numeric(10,2) NOT NULL CHECK(unit_price >= 0), subtotal numeric(10,2) NOT NULL CHECK(subtotal >= 0));
CREATE TABLE station_orders (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE, station text NOT NULL, status text NOT NULL DEFAULT 'PENDING', updated_by uuid REFERENCES users(id), updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE payments (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), college_id uuid NOT NULL REFERENCES colleges(id), order_id uuid NOT NULL REFERENCES orders(id), method payment_method NOT NULL, status text NOT NULL, amount numeric(10,2) NOT NULL, transaction_reference text, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE collection_tokens (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), order_id uuid NOT NULL UNIQUE REFERENCES orders(id) ON DELETE CASCADE, token_hash text NOT NULL UNIQUE, token_hint text NOT NULL, status text NOT NULL DEFAULT 'ACTIVE' CHECK(status IN ('ACTIVE','USED','REVOKED')), expires_at timestamptz NOT NULL, used_by uuid REFERENCES users(id), used_at timestamptz, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE collection_logs (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), order_id uuid NOT NULL REFERENCES orders(id), token_id uuid NOT NULL REFERENCES collection_tokens(id), collector_id uuid NOT NULL REFERENCES users(id), result text NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE ingredients (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    college_id uuid NOT NULL REFERENCES colleges(id),
    canteen_id uuid NOT NULL REFERENCES canteens(id),
    name text NOT NULL,
    unit text NOT NULL,
    minimum_stock numeric(12,3) NOT NULL DEFAULT 0,
    UNIQUE(canteen_id,name),
    UNIQUE(id,college_id)
);
CREATE TABLE recipes (food_item_id uuid NOT NULL REFERENCES food_items(id) ON DELETE CASCADE, ingredient_id uuid NOT NULL REFERENCES ingredients(id), quantity numeric(12,3) NOT NULL CHECK(quantity > 0), PRIMARY KEY(food_item_id,ingredient_id));
CREATE TABLE inventory_batches (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), ingredient_id uuid NOT NULL REFERENCES ingredients(id), received_quantity numeric(12,3) NOT NULL CHECK(received_quantity >= 0), remaining_quantity numeric(12,3) NOT NULL CHECK(remaining_quantity >= 0), unit_cost numeric(10,2) NOT NULL DEFAULT 0, received_at timestamptz NOT NULL DEFAULT now(), expires_at date, supplier_id uuid);
CREATE TABLE daily_stock_entries (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), college_id uuid NOT NULL REFERENCES colleges(id), canteen_id uuid NOT NULL REFERENCES canteens(id), food_item_id uuid REFERENCES food_items(id), ingredient_id uuid REFERENCES ingredients(id), stock_date date NOT NULL, opening numeric(12,3) NOT NULL CHECK(opening >= 0), received numeric(12,3) NOT NULL DEFAULT 0 CHECK(received >= 0), used numeric(12,3) NOT NULL DEFAULT 0 CHECK(used >= 0), wastage numeric(12,3) NOT NULL DEFAULT 0 CHECK(wastage >= 0), closing numeric(12,3) NOT NULL CHECK(closing >= 0), minimum_stock numeric(12,3) NOT NULL DEFAULT 0, remarks text, entered_by uuid REFERENCES users(id), created_at timestamptz NOT NULL DEFAULT now(), CHECK((food_item_id IS NULL) <> (ingredient_id IS NULL)));
CREATE UNIQUE INDEX daily_stock_food_day_uq ON daily_stock_entries(canteen_id,food_item_id,stock_date) WHERE food_item_id IS NOT NULL;
CREATE UNIQUE INDEX daily_stock_ingredient_day_uq ON daily_stock_entries(canteen_id,ingredient_id,stock_date) WHERE ingredient_id IS NOT NULL;
CREATE TABLE stock_transactions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), college_id uuid NOT NULL REFERENCES colleges(id), canteen_id uuid NOT NULL REFERENCES canteens(id), food_item_id uuid REFERENCES food_items(id), ingredient_id uuid REFERENCES ingredients(id), quantity_delta numeric(12,3) NOT NULL, reason text NOT NULL, reference_id uuid, created_by uuid REFERENCES users(id), created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE suppliers (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), college_id uuid NOT NULL REFERENCES colleges(id), name text NOT NULL, phone text, email text, created_at timestamptz NOT NULL DEFAULT now());
ALTER TABLE inventory_batches ADD CONSTRAINT inventory_batches_supplier_fk FOREIGN KEY(supplier_id) REFERENCES suppliers(id);
CREATE TABLE purchase_orders (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), college_id uuid NOT NULL REFERENCES colleges(id), canteen_id uuid NOT NULL REFERENCES canteens(id), supplier_id uuid REFERENCES suppliers(id), status text NOT NULL DEFAULT 'DRAFT', created_by uuid REFERENCES users(id), created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE purchase_order_items (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), purchase_order_id uuid NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE, ingredient_id uuid NOT NULL REFERENCES ingredients(id), quantity numeric(12,3) NOT NULL CHECK(quantity > 0), unit_cost numeric(10,2) NOT NULL DEFAULT 0);
CREATE TABLE notifications (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), college_id uuid REFERENCES colleges(id) ON DELETE CASCADE, user_id uuid, title text NOT NULL, body text NOT NULL, read_at timestamptz, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE feedback (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), college_id uuid NOT NULL REFERENCES colleges(id), canteen_id uuid NOT NULL REFERENCES canteens(id), order_id uuid, user_id uuid, rating int NOT NULL CHECK(rating BETWEEN 1 AND 5), comment text, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE audit_logs (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), college_id uuid REFERENCES colleges(id), user_id uuid, action text NOT NULL, entity_type text NOT NULL, entity_id uuid, details jsonb NOT NULL DEFAULT '{}', created_at timestamptz NOT NULL DEFAULT now());
-- Composite tenant keys make cross-college links impossible even if a future API path misses a check.
ALTER TABLE departments ADD CONSTRAINT departments_tenant_key UNIQUE(id,college_id);
ALTER TABLE canteens ADD CONSTRAINT canteens_tenant_key UNIQUE(id,college_id);
ALTER TABLE food_categories ADD CONSTRAINT categories_tenant_key UNIQUE(id,college_id);
ALTER TABLE users ADD CONSTRAINT users_tenant_key UNIQUE(id,college_id);
ALTER TABLE food_items ADD CONSTRAINT food_items_tenant_key UNIQUE(id,college_id);
ALTER TABLE orders ADD CONSTRAINT orders_tenant_key UNIQUE(id,college_id);
ALTER TABLE departments ADD CONSTRAINT departments_college_fk FOREIGN KEY(college_id) REFERENCES colleges(id) ON DELETE CASCADE;
ALTER TABLE users ADD CONSTRAINT users_department_tenant_fk FOREIGN KEY(department_id,college_id) REFERENCES departments(id,college_id) ON DELETE SET NULL;
ALTER TABLE staff_canteen_permissions ADD CONSTRAINT staff_permission_user_tenant_fk FOREIGN KEY(user_id,college_id) REFERENCES users(id,college_id) ON DELETE CASCADE;
ALTER TABLE staff_canteen_permissions ADD CONSTRAINT staff_permission_canteen_tenant_fk FOREIGN KEY(canteen_id,college_id) REFERENCES canteens(id,college_id) ON DELETE CASCADE;
ALTER TABLE food_items ADD CONSTRAINT food_items_canteen_tenant_fk FOREIGN KEY(canteen_id,college_id) REFERENCES canteens(id,college_id) ON DELETE CASCADE;
ALTER TABLE food_items ADD CONSTRAINT food_items_category_tenant_fk FOREIGN KEY(category_id,college_id) REFERENCES food_categories(id,college_id);
ALTER TABLE daily_menus ADD CONSTRAINT daily_menus_canteen_tenant_fk FOREIGN KEY(canteen_id,college_id) REFERENCES canteens(id,college_id) ON DELETE CASCADE;
ALTER TABLE orders ADD CONSTRAINT orders_canteen_tenant_fk FOREIGN KEY(canteen_id,college_id) REFERENCES canteens(id,college_id);
ALTER TABLE orders ADD CONSTRAINT orders_customer_tenant_fk FOREIGN KEY(customer_id,college_id) REFERENCES users(id,college_id);
ALTER TABLE payments ADD CONSTRAINT payments_order_tenant_fk FOREIGN KEY(order_id,college_id) REFERENCES orders(id,college_id) ON DELETE CASCADE;
ALTER TABLE ingredients ADD CONSTRAINT ingredients_canteen_tenant_fk FOREIGN KEY(canteen_id,college_id) REFERENCES canteens(id,college_id) ON DELETE CASCADE;
ALTER TABLE daily_stock_entries ADD CONSTRAINT daily_stock_canteen_tenant_fk FOREIGN KEY(canteen_id,college_id) REFERENCES canteens(id,college_id) ON DELETE CASCADE;
ALTER TABLE daily_stock_entries ADD CONSTRAINT daily_stock_user_tenant_fk FOREIGN KEY(entered_by,college_id) REFERENCES users(id,college_id);
ALTER TABLE daily_stock_entries ADD CONSTRAINT daily_stock_food_tenant_fk FOREIGN KEY(food_item_id,college_id) REFERENCES food_items(id,college_id);
ALTER TABLE daily_stock_entries ADD CONSTRAINT daily_stock_ingredient_tenant_fk FOREIGN KEY(ingredient_id,college_id) REFERENCES ingredients(id,college_id);
ALTER TABLE stock_transactions ADD CONSTRAINT stock_transactions_user_tenant_fk FOREIGN KEY(created_by,college_id) REFERENCES users(id,college_id);
ALTER TABLE stock_transactions ADD CONSTRAINT stock_transactions_canteen_tenant_fk FOREIGN KEY(canteen_id,college_id) REFERENCES canteens(id,college_id) ON DELETE CASCADE;
ALTER TABLE suppliers ADD CONSTRAINT suppliers_tenant_key UNIQUE(id,college_id);
ALTER TABLE purchase_orders ADD CONSTRAINT purchase_orders_canteen_tenant_fk FOREIGN KEY(canteen_id,college_id) REFERENCES canteens(id,college_id) ON DELETE CASCADE;
ALTER TABLE notifications ADD CONSTRAINT notification_user_tenant_fk FOREIGN KEY(user_id,college_id) REFERENCES users(id,college_id);
ALTER TABLE audit_logs ADD CONSTRAINT audit_user_tenant_fk FOREIGN KEY(user_id,college_id) REFERENCES users(id,college_id);
ALTER TABLE feedback ADD CONSTRAINT feedback_canteen_tenant_fk FOREIGN KEY(canteen_id,college_id) REFERENCES canteens(id,college_id);
ALTER TABLE feedback ADD CONSTRAINT feedback_order_tenant_fk FOREIGN KEY(order_id,college_id) REFERENCES orders(id,college_id);
ALTER TABLE feedback ADD CONSTRAINT feedback_user_tenant_fk FOREIGN KEY(user_id,college_id) REFERENCES users(id,college_id);
ALTER TABLE purchase_orders ADD CONSTRAINT purchase_orders_supplier_tenant_fk FOREIGN KEY(supplier_id,college_id) REFERENCES suppliers(id,college_id);

INSERT INTO roles(name) VALUES ('SUPER_ADMIN'),('COLLEGE_ADMIN'),('STUDENT'),('TEACHER'),('CASHIER'),('KITCHEN'),('COLLECTION') ON CONFLICT DO NOTHING;
