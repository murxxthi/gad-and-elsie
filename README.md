# FuturePass — Event Ticketing System

**Future Labs Africa · End of Month 2 Project**

A full-stack, mobile-responsive event ticketing web application where **organisers** publish events and verify single-use QR tickets at the door, while **attendees** browse events, book within strict capacity limits, pay via **M-Pesa (Daraja Sandbox)**, and receive unique QR tickets in their account and by email.

---

## Core Features

- **Accounts & Role-Based Access (`organiser` & `attendee`)**
  - Secure signup, login, and logout using `bcryptjs` password hashing and HTTP-only JWT session cookies (`jose`).
  - Organiser-only routes and owner-only guards ensure only an event's creator can edit, delete, view revenue stats, or check in tickets for their events.
- **Event Management (Organisers)**
  - Create, edit, and delete events with title, description, category, date/time, venue, and multiple ticket types (tier name, KES price, capacity).
  - Safeguards prevent reducing capacity below already-sold tickets or deleting events with confirmed sales.
- **Public Event Browsing & Search**
  - Anyone can browse upcoming events and filter by keyword (title, venue, description), category, and date range (Today, Next 7 days, Next 30 days).
- **Capacity-Safe Booking & M-Pesa Payment (Daraja Sandbox + Local Simulator)**
  - Atomic SQLite transactions reserve capacity during checkout and verify remaining capacity before issuing tickets so events **never oversell**.
  - Full **Safaricom Daraja Sandbox STK Push** integration (`/api/payments/mpesa/stkpush`, `/api/payments/mpesa/callback`, `/api/orders/[id]`).
  - Built-in **Local M-Pesa Sandbox Simulator** automatically activates when Daraja credentials are not set in `.env`, enabling instant end-to-end testing locally.
- **Unique QR Code Tickets & Email Confirmation**
  - Tickets are issued **only after payment confirmation**, each with a unique `FLA-XXXX-XXXX` code and scannable QR code (`qrcode`).
  - Confirmation emails with embedded QR images are sent via **Nodemailer/SMTP** (with a built-in local email preview log when SMTP is unconfigured).
- **Door Check-in Portal (Single-Use Verification)**
  - Organisers verify tickets via manual code entry or the built-in **live camera QR scanner** (`jsqr`).
  - Atomic single-use check-in rejects duplicate scans and displays the original check-in timestamp.
- **Organiser Dashboard**
  - Real-time metrics per event: **tickets sold**, **remaining capacity**, **M-Pesa revenue (KES)**, **check-ins**, tier breakdown, and recent issued tickets.

---

## Tech Stack

- **Framework:** Next.js 16 (App Router, React 19, TypeScript)
- **Styling:** Tailwind CSS v4 (mobile & laptop responsive)
- **Database & ORM:** SQLite + Prisma ORM (`prisma`, `@prisma/client`)
- **Validation & Auth:** `zod`, `bcryptjs`, `jose`
- **Payments, QR & Email:** Safaricom Daraja Sandbox REST API, `qrcode`, `jsqr`, `nodemailer`

---

## Setup Steps (Local Development)

1. **Clone the repository & install dependencies**
   ```bash
   git clone <your-repo-url>
   cd "event ticketing system"
   npm install
   ```

2. **Configure environment variables**
   ```bash
   cp .env.example .env
   ```
   > Leaving `MPESA_CONSUMER_KEY` / `SMTP_HOST` empty runs the app in **Local Sandbox Simulator & Email Preview** mode out of the box. To use live Daraja Sandbox STK Push, populate `MPESA_CONSUMER_KEY`, `MPESA_CONSUMER_SECRET`, `MPESA_SHORTCODE`, `MPESA_PASSKEY`, and a public `MPESA_CALLBACK_URL` (e.g. via `ngrok`).

3. **Set up the SQLite database & seed sample data**
   ```bash
   npx prisma generate
   npx prisma db push
   npm run db:seed
   ```

4. **Start the development server**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

5. **Run automated tests & production build check**
   ```bash
   npm test
   npm run build
   ```

---

## Test Login Details

The seed script creates ready-to-use test accounts (also available via the **Quick Demo Accounts** buttons on `/login`):

| Role | Email | Password |
| :--- | :--- | :--- |
| **Organiser** | `organiser@futurelabs.africa` | `Organiser123!` |
| **Attendee** | `attendee@futurelabs.africa` | `Attendee123!` |

---

## Screenshots

> Add screenshots of the deployed app before final submission:
> - `docs/screenshots/home.png` — Public event browsing & filters (mobile & desktop)
> - `docs/screenshots/checkout.png` — M-Pesa STK Push checkout & confirmation
> - `docs/screenshots/tickets.png` — Attendee QR ticket wallet
> - `docs/screenshots/dashboard.png` — Organiser analytics & door check-in portal

---

## Team Contributions

Update with each pair member's specific Git commits and areas owned:

- **Member 1:** Authentication, database schema, event CRUD APIs, organiser dashboard & door check-in portal.
- **Member 2:** Event browsing/filtering UI, booking flow, M-Pesa Daraja integration, QR ticket generation & email confirmation.
