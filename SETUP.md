# KAI Aura App - Setup & Development Guide

This guide covers local environment setup, configuration, database migrations, and running the decoupled KAI Aura platform.

---

## 1. Prerequisites
- **Node.js**: v20.x or v22.x LTS
- **npm**: v10.x or higher
- **PostgreSQL**: v14.x or higher (local or managed cloud instance such as Render PostgreSQL)

---

## 2. Architecture Overview
KAI Aura is structured as an independently deployable decoupled monorepo:
- **`backend/`**: Express + TypeScript REST API on port `4000` with Prisma 7 ORM, JWT authentication, and BullMQ/Redis background delivery workers.
- **`frontend/`**: Next.js 16 (App Router) + React 19 + Tailwind CSS application on port `3000`.

---

## 3. Environment Configuration

### Backend (`backend/.env`)
Create `backend/.env` (or copy from `backend/.env.example`):
```env
PORT=4000
FRONTEND_URL=http://localhost:3000
DATABASE_URL="postgresql://postgres:password@localhost:5432/kai_aura_dev?schema=public"
JWT_SECRET="your-super-secret-jwt-key-min-32-chars-long"

# Email / SMTP Configuration
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-email@example.com
SMTP_PASS=your-app-password
SMTP_FROM="KAI Aura <noreply@kaiaura.com>"

# Optional Redis Queue (BullMQ fallback to DB polling if omitted)
REDIS_URL="redis://localhost:6379"
QUEUE_ENABLED=false
```

### Frontend (`frontend/.env.local`)
Create `frontend/.env.local`:
```env
NEXT_PUBLIC_API_URL=http://localhost:4000
API_URL=http://localhost:4000
```

---

## 4. Database Setup & Migrations

Navigate to the `backend/` directory:
```bash
cd backend
```

1. **Install Dependencies:**
   ```bash
   npm install
   ```

2. **Generate Prisma Client:**
   ```bash
   npx prisma generate
   ```

3. **Deploy Migrations:**
   ```bash
   npx prisma migrate deploy
   ```

4. **Seed Database:**
   ```bash
   npm run db:seed
   ```
   *(Seeds standard roles: `SUPERADMIN`, `ADMIN`, `MEMBER`, `RECOVERY_OPERATOR`, initial squads, store catalog, and test accounts)*.

5. **(Optional) Database Browser:**
   ```bash
   npx prisma studio
   ```

---

## 5. Running the Application Locally

Because the backend and frontend are independent services, both must be running:

### Terminal 1: Backend API (Port 4000)
From the project root:
```bash
npm run backend
# or: npm run dev:backend
```
*Health Check: Open [http://localhost:4000/api/health](http://localhost:4000/api/health) to confirm `{"status":"ok"}`.*

### Terminal 2: Frontend Web App (Port 3000)
From the project root:
```bash
npm run frontend
# or: npm run dev:frontend
```
*Open [http://localhost:3000](http://localhost:3000) in your browser to view the application.*

### Terminal 3 (Optional): Background Delivery Worker
To run the background email delivery worker:
```bash
npm run dev:worker
```

---

## 6. Default Test Accounts

After running `npm run db:seed`, the following accounts are available for testing:

| Role | Email | Password | Primary Capabilities |
| :--- | :--- | :--- | :--- |
| **Superadmin** | `superadmin@kaiaura.com` | `superadmin123` | Full system access, Discretionary Aura awards, Settings |
| **Admin** | `admin@kaiaura.com` | `admin123` | Task management, Team management, Store fulfillment, Analytics |
| **Recovery Operator** | `recovery@kaiaura.com` | `recovery123` | Recovery Queue, One-time password reset issuance |
| **Member** | `member@kaiaura.com` | `member123` | Tasks, Store redemption, Kudos wall, Squads, Leaderboards |

---

## 7. Running Tests & Quality Verification

Run full test suite from project root:
```bash
npm test
```

Run frontend linting:
```bash
npm run lint
```

Build both tiers for production verification:
```bash
npm run build:backend
npm run build:frontend
```
