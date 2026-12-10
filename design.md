# Design Baseline & Component Specification

*Note: The current UI is considered production baseline. All modifications must adhere strictly to these established conventions.*

---

## 1. Design Principles
- **Clean, Intuitive & Consistent**: Prioritize user task completion with clear information hierarchy.
- **Accessible & Responsive**: Fully responsive layout adapting across mobile, tablet, and desktop viewports.
- **Utility-First**: Styled using Tailwind CSS utility classes and design tokens.
- **No Data Masking**: Values such as Aura points, balances, and member names are presented completely without artificial truncation.

---

## 2. Visual Hierarchy & Color System
- **Backgrounds**: Dark theme baseline with subtle layered elevation:
  - Base: `bg-slate-950` / `bg-[#0B0F19]`
  - Surface/Card: `bg-slate-900/60` to `bg-slate-900/90` with subtle border `border-slate-800`
  - Elevated Popovers/Modals: `bg-slate-900` with shadow and backdrop blur
- **Accent & Aura Gradients**:
  - Primary Brand/Aura: Amber/Orange gradient (`from-amber-500 to-orange-500`)
  - Aura Points Text: `text-amber-400 font-semibold`
  - Badges & Streaks: Warm orange/amber accenting with pulse animation for active states
- **Role Badges**:
  - `SUPERADMIN`: Purple gradient (`bg-purple-900/50 text-purple-300 border-purple-700/50`)
  - `ADMIN`: Blue gradient (`bg-blue-900/50 text-blue-300 border-blue-700/50`)
  - `RECOVERY_OPERATOR`: Emerald badge (`bg-emerald-900/50 text-emerald-300 border-emerald-700/50`)
  - `MEMBER`: Slate badge (`bg-slate-800 text-slate-300 border-slate-700`)

---

## 3. Navigation & Mobile Responsiveness

### Desktop Navigation (>= 768px)
- **Collapsible Sidebar**: Left sidebar navigation toggleable between full width (`w-64`) and compact icon-only width (`w-20`).
- **Header Row**:
  - Live search bar with instant dropdown for Tasks, Store Items, and Members.
  - Interactive notification bell with unread count badge and notification drawer.
  - User profile menu displaying user avatar, full name, and role badge.

### Mobile Navigation (< 768px)
- **Hamburger Menu Button**: Accessible trigger in mobile header with icon toggle (`Menu` / `X`).
- **Slide-Out Drawer**:
  - Fixed left drawer (`w-72 max-w-[85vw] h-full fixed inset-y-0 left-0 z-50 bg-slate-900 border-r border-slate-800`).
  - Backdrop overlay (`fixed inset-0 bg-black/60 backdrop-blur-sm z-40`) closing drawer on click.
  - Automatic drawer dismissal upon route or tab navigation.
  - Body scroll lock during drawer presentation.

---

## 4. Typography & Display Integrity
- **Font Stack**: Inter / Geist Sans with monospace variants for IDs and code.
- **Full Name Display**: Full user names (first and last name) are preserved and displayed completely without premature ellipsis clipping or aggressive truncation across cards, tables, and headers.
- **Precision Aura Points**: Integer points are formatted via `.toLocaleString()` (e.g. `1,250 Aura`). Points are never artificially shortened (e.g. `1.2k`) in detail views or leaderboards.

---

## 5. Form Ergonomics & Security Controls
- **Password Visibility Toggle**:
  - Integrated into password inputs on Login (`/login`), Forgot Password, and Reset Password views.
  - Interactive eye icon button (`Eye` / `EyeOff` from Lucide) toggling input type between `"password"` and `"text"`.
  - Accessible `aria-label` ("Show password" / "Hide password") and keyboard focusable without triggering form submission.
- **Form Validation & Feedback**:
  - Real-time client-side validation paired with backend error message normalization.
  - Clear red outline (`border-rose-500/50`) and inline error text for invalid fields.
  - Disabled and loading states on submission buttons with spinner animations.

---

## 6. Leaderboard & Gamification UI

### Dynamic Monthly Reset
- **Active Month Indicator**: Header banner displaying current calendar month context (e.g., *"November 2026 Monthly Leaderboard"*), indicating that scores represent points earned in the current cycle.
- **Podium Rankings**:
  - 🥇 **1st Place**: Gold badge / accent border (`border-amber-400/40 bg-amber-500/10`)
  - 🥈 **2nd Place**: Silver badge / accent border (`border-slate-300/40 bg-slate-300/10`)
  - 🥉 **3rd Place**: Bronze badge / accent border (`border-amber-700/40 bg-amber-700/10`)
  - Other ranks: Clean numeric rank badge (`#4`, `#5`, etc.).
- **Real-Time Scores**: Displays exact untruncated points earned during the month.

---

## 7. Tag Teams & Collaboration UI
- **Single-Team Protection**: Users can belong to at most one squad. UI indicates current squad membership and disables invalid multi-squad assignments.
- **Squad Score Badge**: Displays squad's aggregate points earned during the active calendar month.
- **Admin Member Management Modal**: Accessible dialog for team captains/admins to view members, search eligible unassigned members, and remove or reassign members.
- **Kudos Wall**:
  - Sticky-note style peer recognition cards with sender, recipient, message, and timestamp.
  - Quick "Send Kudos" button embedded in the Members table row opening a pre-populated recognition modal.

---

## 8. Store & Rewards Catalog UI
- **Authoritative Available Aura Badge**:
  - Horizontal control bar displays live member balance: `Available Aura | ⚡ {balance.toLocaleString()} Aura`.
  - Amber-gradient highlight with live refresh upon redemption without requiring a page reload.
- **Product Cards**:
  - External image preview using `StoreProductImage` component.
  - Graceful fallback: If an image fails to load or is omitted, renders a clean `Package` icon placeholder.
  - Price display with Aura coin icon and redemption button.
- **Redemption Status Badges**:
  - `Awaiting Fulfillment ⏳` (`bg-amber-500/20 text-amber-300 border-amber-500/30`)
  - `Accepted & Delivered 🎉` (`bg-emerald-500/20 text-emerald-300 border-emerald-500/30`)

---

## 9. Security & Recovery UI (Recovery Operator)
- **Dedicated Recovery Queue**: Restricted view for `RECOVERY_OPERATOR` role.
- **Verification Modal**: Operator confirms user identity before issuing a one-time link.
- **Single-Use Handoff Card**:
  - Displays the generated one-time link once and only once.
  - Prominent "Copy Link" button with copied confirmation state.
  - Explicit warning that the link expires in 15 minutes and will not be displayed again.

---

## 10. Modals & Dialogs
- **Accessibility**: Focus trapped within open dialogs; accessible via `Escape` key and backdrop click.
- **Consistent Structure**: Header with title and close icon (`X`), scrollable body, and right-aligned action buttons (Cancel + Primary Action).
- **Z-Index Layering**: Modals use `z-50`, backdrops use `z-40`, popovers use `z-30`.
