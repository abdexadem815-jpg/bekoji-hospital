# Bekoji Digital Patient Registration & Appointment System

A full-stack outpatient registration, duplicate prevention, and appointment scheduling application built for **Bekoji Primary Hospital**.

---

## 1. Project Overview

This system replaces manual paper registration books and handwritten appointment ledgers with a fast, role-secured web application tailored to Ethiopian healthcare workflows:

- **Ethiopian Naming & Address Structures:** First Name, Father's Name, optional Grandfather's Name (supporting both English and Amharic/Ethiopic script via `Noto Sans Ethiopic`), plus Region → Zone/City → Woreda → Kebele hierarchy.
- **Flexible Age Entry:** Exact Date of Birth or Estimated Age in years.
- **Ethiopian Phone Validation:** Accepts `09...`, `07...`, or `+251...` and normalizes consistently to `+251...`.
- **Duplicate Patient Prevention:** Pre-registration live matching and server-side conflict alerts before generating a new `BPH-YYYY-NNNNNN` Patient ID.
- **Conflict-Free Appointment Scheduling:** Dynamic Department → Doctor → Weekday Availability → Real-Time Slot Grid with atomic database transaction locking (`APT-YYYYMMDD-NNNN`).
- **Role-Based Access Control (RBAC):** Enforced on both frontend routes and Express API endpoints across `ADMIN`, `RECEPTIONIST`, `APPOINTMENT_CLERK`, and `DOCTOR`.
- **Printable Outputs:** Dedicated print stylesheets for **Patient Registration Cards** and **Appointment Confirmation Slips**.

---

## 2. Technology Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, React Router, Lucide Icons
- **Backend:** Node.js, Express 4, TypeScript (`tsx`)
- **Database:** MySQL 8.0 (`mysql2`) for local hospital/production servers, with a built-in zero-config persistent SQLite (`node:sqlite`) fallback when `DB_HOST` is not set
- **Testing:** Node built-in test runner (`node:test` + `tsx --test`)

---

## 3. Folder Structure

```text
├── database/
│   ├── migrations/
│   │   └── 001_initial_schema.sql      # MySQL 8.0 normalized DDL (12 tables)
│   └── seeds/
│       └── 001_initial_seed.sql        # Roles, permissions, settings, departments
├── shared/
│   ├── types.ts                        # Shared domain TypeScript interfaces
│   ├── validation.ts                   # Ethiopian phone, name & duplicate rules
│   ├── appointmentRules.ts             # Slot generator, overlap & state machine
│   └── rules.test.ts                   # Unit tests for core business rules
├── server/
│   ├── config/env.ts                   # Environment configuration
│   ├── db/adapter.ts                   # MySQL / SQLite relational adapter
│   ├── middleware/                     # auth.ts, rbac.ts, errorHandler.ts
│   ├── services/                       # securityService, idService, auditService
│   ├── routes/                         # REST API endpoints
│   └── seedDemo.ts                     # Optional sample data seeder
├── src/
│   ├── context/                        # AuthContext (HttpOnly cookie + in-memory token), ToastContext
│   ├── services/api.ts                 # Typed fetch wrapper
│   ├── components/                     # UI primitives, AppShell, Print templates
│   └── pages/                          # All 12 application views
├── server.ts                           # Express + Vite server entry point
├── .env.example                        # Environment variable template
└── package.json
```

---

## 4. Local Installation & Environment Setup

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Create environment configuration:**
   ```bash
   cp .env.example .env
   ```
   Edit `.env` and set a strong `SESSION_SECRET`.
   - To use **MySQL 8.0**, set `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, and `DB_NAME`.
   - Leave `DB_HOST` empty to use the built-in persistent SQLite database at `./data/bekoji_hospital.db`.

---

## 5. MySQL Database Setup & Migrations

When running against MySQL 8.0 locally:

```bash
mysql -u root -p < database/migrations/001_initial_schema.sql
mysql -u root -p < database/seeds/001_initial_seed.sql
```

*(Note: When `DB_HOST` is left blank in development, the server automatically initializes the SQLite schema and seeds roles, permissions, settings, and starter departments/doctors on startup.)*

---

## 6. Running, Building & Testing

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start full-stack Express + Vite server on `http://localhost:3000` |
| `npm test` | Run unit tests for validation, duplicate rules, and appointment slots |
| `npm run lint` | Run TypeScript type-checking (`tsc --noEmit`) |
| `npm run build` | Build production frontend bundle into `dist/` |
| `npm start` | Start production server (`NODE_ENV=production` recommended) |
| `npm run seed:demo` | Seed 6 sample patients & 6 appointments (run after creating initial Admin) |

### First-Run Administrator Setup
On first launch when no staff accounts exist in the database, open `/login` and complete the **Create Hospital Administrator** form. Once submitted, this bootstrap form permanently locks and all further staff accounts are managed under **Users & Access**.

---

## 7. Git & GitHub Workflow

```bash
git init
git add .
git commit -m "Complete Bekoji Digital Patient Registration & Appointment System"
git branch -M main
git remote add origin https://github.com/<your-username>/<repo-name>.git
git push -u origin main
```

---

## 8. Deployment Options & Considerations

1. **Local Hospital LAN Server (Recommended for Low Connectivity):**
   Run `npm run build` and `NODE_ENV=production npm start` on a dedicated hospital server PC with local MySQL 8.0. Registration desks connect over the hospital Wi-Fi/LAN without requiring constant internet access.
2. **Cloud Hosting (Demo / Multi-Site):**
   - **Application Server:** Render, Railway, or a Linux VPS (Ubuntu + PM2 + Nginx reverse proxy). Free/hobby tiers may sleep when idle; paid VPS (~$5–$10/month) gives predictable uptime.
   - **Database:** Managed MySQL (e.g., Railway MySQL, DigitalOcean Managed MySQL, or PlanetScale/Aiven). Always enable TLS/SSL and restrict firewall access.

---

## 9. Security Practices Implemented

- Staff passwords hashed with `crypto.scryptSync` and unique per-user salts (`crypto.timingSafeEqual` verification).
- Signed session tokens issued via `HttpOnly` `SameSite=Lax` cookies (and optional `Authorization: Bearer` headers kept only in memory; never stored in `localStorage` or `sessionStorage`).
- All SQL queries use parameterized `?` statements to prevent SQL injection.
- Server-side `requireAuth` and `requirePermission` middleware enforce RBAC on every API route, including doctor-level scoping.
- Database credentials and session secrets stay strictly on the server via `.env` (excluded by `.gitignore`).
