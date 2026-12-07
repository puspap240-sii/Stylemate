# StyleMate

StyleMate is a wardrobe and outfit styling platform with a fashion catalog and a role-protected admin area. The browser frontend is in `frontend/`; the Express REST API and MySQL schema are in `backend/`.

The desktop mockup is in `../Design/StyleMate Mockup.html`. The database tables and their relationships are documented in `../Design/StyleMate ER Diagram.mmd`.

## What is included

- Responsive storefront with local clothing photos, catalog search, category/size/gender/price filters, sorting, and product details.
- Customer registration, sign-in, profile preferences, saved products and outfit ideas, a personal wardrobe, cart, checkout, and order history.
- Styling edit based on selected occasion, style, color, budget, and saved profile preferences.
- Role-protected admin overview, product and image CRUD, category CRUD, outfit content CRUD, customer access management, and order status management.
- MySQL schema and idempotent seed script for categories, 14 demo products, 6 outfit ideas, and one admin account.

## Requirements

- Node.js 20 or newer.
- MySQL 8.0 or newer (or a compatible MySQL server with JSON column support).

## Local setup

1. From the `Implementation/` folder, create `backend/.env` from the example if you have not already set it up:

   ~~~sh
   cp -n backend/.env.example backend/.env
   ~~~

2. If the app needs a different MySQL account, edit `backend/.env` and set its database connection values. The example seed admin account uses `ADMIN_EMAIL` and `ADMIN_PASSWORD`; change those before seeding if you want a different admin login.

3. Create the database and tables. You can use the MySQL command line:

   ~~~sh
   mysql -u root -p < backend/database/stylemate.sql
   ~~~

   Or open `backend/database/stylemate.sql` in MySQL Workbench and run it. The script creates the database and its tables if they do not already exist.

   To use the example connection settings, create the local app user with an administrator account, then make DB_PASSWORD in .env match:

   ~~~sql
   CREATE USER 'stylemate_app'@'127.0.0.1' IDENTIFIED BY 'change-me';
   GRANT ALL PRIVILEGES ON stylemate.* TO 'stylemate_app'@'127.0.0.1';
   FLUSH PRIVILEGES;
   ~~~

4. Return to `Implementation/`, install the backend dependencies, and prepare the database and admin account:

   ~~~sh
   npm --prefix backend install
   npm run setup
   npm run seed
   ~~~

   To apply local product and outfit photos to an existing catalog and clear unbundled demo image URLs, run `npm run update-images` from `Implementation/`.

5. Run `npm start` from `Implementation/` and visit http://localhost:3000. Create a customer account in the app. Admin sign-in uses `ADMIN_EMAIL` and `ADMIN_PASSWORD` from `backend/.env`.

From the Implementation folder, `npm run dev` uses Node's watch mode while editing. npm run setup can be run again safely; it only adds missing columns and tables. Running npm run seed again refreshes the sample product SKUs and storefront looks and sets the admin account password from .env; do not use the seed script as a production data migration.

## Configuration

| Setting | Purpose |
| --- | --- |
| PORT | Local HTTP port; defaults to 3000. |
| NODE_ENV | Set to production behind HTTPS when deploying. |
| APP_SECRET | Signs the HTTP-only login cookie. Use a unique random value. |
| DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME | MySQL connection. |
| ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD | Admin account created by the seed script. |

Registration always creates a customer account. Admin role is assigned only by the seed script or another admin through the protected admin screen. Passwords are hashed with bcrypt. The login cookie is HTTP-only, same-site, expires after eight hours, and is marked secure in production.

## Project layout

~~~text
frontend/index.html       Browser app shell
frontend/styles.css       Responsive screen styles
frontend/app.js           Customer and admin screens
backend/database/stylemate.sql  MySQL database and table definitions
backend/scripts/          Database setup and seed scripts
backend/src/               Express routes, database connection, and security
frontend/uploads/          Bundled photos and local image uploads
~~~

## Photos

All storefront photos are served from `frontend/uploads/`. This folder contains the six original bundled photos plus 15 photos supplied for this update. The site does not load product photos from Unsplash. Catalog items without a local product photo stay hidden from product grids until an image is added.

## Demo behavior and external services

- Catalog prices are seeded and displayed in USD. Change the formatter and catalog prices if you use another currency.
- Admin product images upload to `frontend/uploads/`; use persistent object storage for a deployed multi-instance site.
- Checkout records an order and reduces inventory, but no card payment, tax service, shipping provider, email service, or delivery tracking is connected. The demo shipping rule is $6.95 below $100 and free at $100 or more.
- Styling recommendations are transparent catalog-matching rules. No AI model or external styling API is connected.
- The footer newsletter form is a visual placeholder and does not send email.

## API outline

Public routes: /api/health, /api/categories, /api/products, /api/outfits, /api/styling/recommendations, and /api/auth/register / /api/auth/login.

Signed-in routes: /api/cart, /api/orders, /api/favorites, /api/wardrobe, and /api/profile. The current database/API does not implement community posts, likes, comments, or follows.

Administrator routes: /api/admin/stats, /api/admin/products, /api/admin/categories, /api/admin/outfits, /api/admin/orders, and /api/admin/users.
