# KAI Aura Platform

KAI Aura is an enterprise task, gamification, and team collaboration platform designed around an authoritative Aura points ledger, squad collaboration ("Tag Teams"), peer recognition ("Kudos"), and rewards store redemption.

---

## Architecture Overview

The platform uses a decoupled, deployment-ready architecture:
- **Frontend (`frontend/`)**: Next.js 16 (App Router), React 19, Tailwind CSS, shadcn-style component library, Lucide icons, universal API client with automated JWT session cookie forwarding.
- **Backend (`backend/`)**: Express + TypeScript REST API on port 4000, Prisma 7 ORM, PostgreSQL database, BullMQ + Redis asynchronous delivery queue with database-polling fallback, and Nodemailer SMTP engine.

---

## Core Capabilities

1. **Authoritative Aura Ledger**: Double-entry append-only points ledger tracking reward issuance, discretionary bonuses, peer kudos, and store redemptions with strict concurrency and balance protection.
2. **Dynamic Monthly Leaderboards**: Real-time calendar-month resets with podium rankings (🥇 1st, 🥈 2nd, 🥉 3rd) and unclipped, untruncated score display.
3. **Tag Teams & Collaboration**: Team creation, single-team membership protection, dynamic monthly squad score calculation, and peer recognition on the Kudos Wall (+10 Aura).
4. **Task & Activity Lifecycle**: Task creation with deadlines, multi-user assignment, submission deliverables, and admin review flows with change request capabilities.
5. **Store & Rewards**: PostgreSQL-backed inventory, live Available Aura balance badge, product image preview with fallback, and admin redemption fulfillment queue.
6. **Zero-Trust One-Time Password Reset**: Dedicated recovery operator permissions (`PASSWORD_RESET_REQUEST_MANAGE`), SHA-256 token hashing, 15-minute TTL, single-use operator handoff view, and automatic session revocation.
7. **Mobile Usability & Ergonomics**: Slide-out mobile navigation drawer (<768px), accessible password show/hide eye toggle, and unclipped full user name display.
8. **Notification Infrastructure**: Central dispatcher, user notification preferences, XSS-safe HTML email templates, BullMQ/Redis worker, and admin delivery observability dashboard.

---

## Quick Start

### 1. Start Backend API
```bash
npm run backend
# Listens on http://localhost:4000
```

### 2. Start Frontend App
```bash
npm run frontend
# Available at http://localhost:3000
```

### 3. Run Test Suites
```bash
npm test
# Executes all backend unit and integration test suites
```

For complete setup instructions, environment variable configurations, and database migration steps, refer to [SETUP.md](file:///d:/E/Vedant/Code/Krios/AURA/KAI%20Aura%20App/KAI%20Aura%20App/SETUP.md).

---

## Documentation Links
- [Project Setup & Dev Guide](file:///d:/E/Vedant/Code/Krios/AURA/KAI%20Aura%20App/KAI%20Aura%20App/SETUP.md)
- [Project Phases & Roadmap](file:///d:/E/Vedant/Code/Krios/AURA/KAI%20Aura%20App/KAI%20Aura%20App/phases.md)
- [Design Baseline & Components](file:///d:/E/Vedant/Code/Krios/AURA/KAI%20Aura%20App/KAI%20Aura%20App/design.md)
- [Architecture Specification](file:///d:/E/Vedant/Code/Krios/AURA/KAI%20Aura%20App/KAI%20Aura%20App/architecture.md)
- [Project Memory & Iteration Log](file:///d:/E/Vedant/Code/Krios/AURA/KAI%20Aura%20App/KAI%20Aura%20App/memory.md)
