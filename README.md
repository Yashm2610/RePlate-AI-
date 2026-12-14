# RePlate AI — Intelligent Food Rescue Network

> **"Rescue surplus food. Redistribute intelligently. Create measurable impact."**

[![TypeScript](https://img.shields.io/badge/TypeScript-5.6-blue?logo=typescript)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-18.3-61DAFB?logo=react)](https://react.dev/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.110+-009688?logo=fastapi)](https://fastapi.tiangolo.com/)
[![TailwindCSS](https://img.shields.io/badge/TailwindCSS-3.4-38B2AC?logo=tailwindcss)](https://tailwindcss.com/)
[![SQLite](https://img.shields.io/badge/SQLite-SQLAlchemy-003B57?logo=sqlite)](https://www.sqlite.org/)

RePlate AI is a decision-support and dispatch platform that coordinates commercial food donors (hotels, caterers, banquet halls, restaurants) with verified non-profit relief organizations. By computing time-decay spoilage dynamics, logistical transit feasibility, and capacity matching, RePlate AI prevents edible surpluses from entering landfills and ensures safe, dignified redistribution.

---

## Table of Contents
1. [Problem Statement](#problem-statement)
2. [Solution](#solution)
3. [Key Features](#key-features)
4. [Rescue Radar™ Decision Support](#rescue-radar-decision-support)
5. [AI & Deterministic Intelligence](#ai-and-deterministic-intelligence)
6. [How It Works](#how-it-works)
7. [System Architecture](#system-architecture)
8. [Technology Stack](#technology-stack)
9. [Project Structure](#project-structure)
10. [API Reference](#api-reference)
11. [Installation & Setup](#installation--setup)
12. [Environment Variables](#environment-variables)
13. [Hackathon Demo Flow](#hackathon-demo-flow)
14. [Impact & ESG Accounting](#impact--esg-accounting)
15. [Future Roadmap](#future-roadmap)
16. [Contributing](#contributing)
17. [License](#license)
18. [Acknowledgements](#acknowledgements)

---

## Problem Statement

Across the commercial hospitality and catering sector, large volumes of high-quality, freshly prepared meals are produced daily for events, banquets, and dining operations. When surplus remains at the conclusion of an event:
- **Strict Time-Decay Window**: Perishable cooked items must be collected and cooled or distributed within 2 to 4 hours under municipal food safety regulations.
- **Coordination Friction**: Donors lack instant visibility into which nearby NGOs have intake capacity, refrigeration vehicles, and active drivers available right now.
- **Information Deficit**: Relief agencies receive vague alerts without temperature logs, packaging specs, or allergen tags, resulting in refused handoffs or safety bottlenecks.
- **Landfill Default**: Because coordinating ad-hoc pickups via phone is difficult during late evening hours, edible surplus is frequently discarded.

---

## Solution

RePlate AI replaces chaotic coordination with an automated, explainable rescue network:
- **Instant Digital Manifest**: Commercial donors publish surpluses in seconds with AI-assisted categorizations and storage safety parameters.
- **Rescue Radar™ Intelligence**: Evaluates all unclaimed donations against dynamic decay curves and highlights the single highest-risk batch requiring immediate intervention.
- **Deterministic NGO Scoring**: Ranks relief organizations based on proximity, meal intake capacity, temperature handling, and historical reliability.
- **Chain of Custody Tracking**: Provides transparent 5-stage milestone tracking from donor dock to beneficiary distribution hub.

---

## Key Features

### 1. Rescue Radar™ Console
- Real-time priority queue continuously sorting donations by time remaining, category vulnerability, volume, and logistical feasibility.
- **Rescue Opportunity Score (0–100)**: Evaluates whether dispatch can succeed based on four explicit, deterministic factors:
  - *Time Feasibility (30 pts)*
  - *NGO Availability & Proximity (25 pts)*
  - *Volume & Nutritional Impact (25 pts)*
  - *Storage & Handling Readiness (20 pts)*
- Actionable prescriptive recommendations (e.g., *"Immediate dispatch required. Notify nearest refrigerated transit NGO"*).

### 2. Donor Hub & Creation Engine
- Streamlined donation publishing with instant meal yield calculation.
- **AI Auto-Fill Assistant**: Generates realistic banquet batches with temperature requirements, packaging status, and safety handling notes.
- Donor dashboard displaying active items, pending pickups, and historical rescue yields.

### 3. NGO Food Distribution Radar
- Browse available network donations with real-time countdown clocks.
- Filter by category (`Cooked Meals`, `Bakery & Pastry`, `Fresh Produce`, `Dairy`, `Packaged`, `Beverages`), urgency level, and distance radius.
- **Single-Claim Guarantee**: Prevents double-claiming race conditions by atomically locking batches upon acceptance and moving them into *"My Rescues In Progress"*.

### 4. Interactive AI Rescue Assistant
- Natural Language Assistant embedded in a slide-out drawer.
- Understands live application records to answer questions such as:
  - *"Which donations require immediate pickup?"*
  - *"Which NGO is best suited for this donation?"*
  - *"Why is this donation marked critical?"*
  - *"Summarize today's rescue activity."*
- Full transparency: explicitly attributes whether conclusions derive from rule-based decay models or generative AI fallback.

### 5. 5-Stage Rescue Chain of Custody
- Tracks donations through five defined milestone states:
  $$\text{Available} \longrightarrow \text{Accepted} \longrightarrow \text{Pickup Scheduled} \longrightarrow \text{Collected} \longrightarrow \text{Completed}$$
- Simulated fleet assignment, temperature compliance checkpoints, and automated recording into persistent SQLite `RescueRecord` tables upon completion.

### 6. ESG & Impact Analytics
- Live calculations derived from actual database records:
  - Total meals rescued
  - Diverted food weight (kg)
  - CO₂ equivalent emissions mitigated ($1.8\text{ kg CO}_2\text{e}$ per kg of rescued food)
  - Verified donor and NGO partner directory.

### 7. Judge Demo Role Switcher
- Instant toggle between **Donor** (`Commercial Kitchen`), **NGO** (`Food Relief Hub`), and **Admin** (`Platform Ops`) in the top navigation bar.

---

## Rescue Radar™ Decision Support

Rescue Radar is designed to solve decision fatigue for food rescue dispatchers:

```mermaid
flowchart TD
    A[Unclaimed Donation] --> B{Time Remaining?}
    B -->|< 2 Hours| C[Critical Urgency: Hot Dispatch]
    B -->|2 to 6 Hours| D[High Urgency: Priority Window]
    B -->|> 6 Hours| E[Standard Window: Scheduled Routing]
    
    C --> F[Calculate Rescue Opportunity Score]
    D --> F
    E --> F
    
    F --> G[Rank Priority Queue]
    G --> H[Synthesize Prescriptive Next Action]
    H --> I[Rescue Radar Real-Time Console]
```

---

## AI & Deterministic Intelligence

RePlate AI adheres to ethical AI food safety principles: **Never claim food is safe based solely on AI**.

| Capability | Engine Type | Deterministic Logic / Criteria |
| :--- | :--- | :--- |
| **Urgency Classification** | Deterministic Decay Model | Evaluates category half-life ($W_{cat}$), hours to deadline, storage temperature (`hot-holding`, `chilled`, `ambient`), and volume yield. |
| **NGO Matching** | Multi-Factor Algorithmic Matcher | 0–100 score: Proximity per NGO via haversine distance ($\le 3.2\text{ km} = 30\text{ pts}$), Category compatibility ($30\text{ pts}$), capacity remaining today ($20\text{ pts}$), Fleet handling ($20\text{ pts}$). Unverified, off-duty, category-mismatched or unreachable-before-deadline NGOs are marked ineligible with reasons. |
| **Rescue Assistant** | NLP Query Interpreter | Evaluates user prompts against live application state; returns transparent data-grounded answers with fallback source attribution. |
| **External LLM Integration** | *Planned* | Not implemented yet: all intelligence is deterministic and rule-based. `GEMINI_API_KEY` is reserved for a future integration. |

---

## How It Works

1. **Donation Creation**: A commercial donor logs surplus (e.g., 65 portions of catered meals). RePlate AI evaluates the deadline and flags temperature constraints.
2. **Prioritization**: Rescue Radar™ scores the batch and places it at the top of the priority queue if the collection window is narrowing.
3. **NGO Discovery & Claiming**: A partner relief organization inspects the batch on the NGO Radar, views compatibility, and claims the rescue.
4. **Transit & Custody**: The NGO schedules an intake window; the batch advances from `Pickup Scheduled` to `Collected` and finally `Completed`.
5. **Impact Ledger**: The completed rescue updates the platform ledger, computing meal equivalents and carbon offsets in real time.

---

## System Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                      Client Layer                           │
│  React 18 + TypeScript + Vite + Tailwind CSS + Lucide Icons │
│  • Persistent Left Navigation Sidebar (Collapsible)         │
│  • Minimal Top Header with Segmented Role Switcher         │
│  • AppContext State Management with LocalStorage Cache      │
└──────────────────────────────┬──────────────────────────────┘
                               │ REST / JSON (Fetch API)
                               ▼
┌─────────────────────────────────────────────────────────────┐
│                      Backend Layer                          │
│               Python 3.11 + FastAPI Server                  │
│  • Pydantic v2 Schema Validation (Strict Future Deadlines)  │
│  • State Machine Transition Guards                          │
│  • Deterministic Urgency & NGO Matching Engines             │
└──────────────────────────────┬──────────────────────────────┘
                               │ SQLAlchemy ORM
                               ▼
┌─────────────────────────────────────────────────────────────┐
│                    Persistence Layer                        │
│                 SQLite Relational Database                  │
│  • users  • donations  • ngos  • requests  • rescue_records │
└─────────────────────────────────────────────────────────────┘
```

---

## Technology Stack

| Category | Technology | Usage |
| :--- | :--- | :--- |
| **Frontend Framework** | React 18.3 | Component architecture & reactive UI |
| **Language** | TypeScript 5.6 | Strict static typing and interface contracts |
| **Build Tool** | Vite 6.4 | Hot module replacement & production bundling |
| **Styling** | Tailwind CSS 3.4 | Utility-first design system with custom forest/warm palette |
| **Icons** | Lucide React | Consistent, accessible iconography |
| **Backend Framework** | FastAPI 0.110+ | High-performance Python async REST APIs |
| **Data Validation** | Pydantic v2 | Request/response schema constraints and validators |
| **ORM & Database** | SQLAlchemy & SQLite | Relational database persistence and foreign-key integrity |
| **Server Engine** | Uvicorn | ASGI production server |

---

## Project Structure

```
c:/codebenders/
├── backend/
│   ├── app/
│   │   ├── ai/engine.py          # Deterministic urgency & food-safety engine
│   │   ├── models/               # SQLAlchemy models + domain enums
│   │   ├── routes/               # HTTP layer: auth, donations, ngos, stats, admin
│   │   ├── schemas/schemas.py    # Pydantic request/response contracts
│   │   ├── services/             # Business logic: lifecycle, matching, expiry, stats, accounts
│   │   ├── config.py             # Environment-driven settings
│   │   ├── database.py           # Engine, sessions, UTC datetime type
│   │   ├── security.py / deps.py # Password hashing, JWT, auth & role dependencies
│   │   ├── exceptions.py         # Domain errors -> consistent JSON responses
│   │   ├── policy.py             # Food-safety windows & impact factors
│   │   └── main.py               # App factory, middleware, lifespan (migrate + seed)
│   ├── migrations/               # Alembic schema migrations
│   ├── tests/                    # pytest suite (auth, lifecycle, matching, expiry, ...)
│   ├── seed.py                   # Demo data (`python seed.py --reset` for fresh deadlines)
│   ├── requirements.txt          # Runtime dependencies
│   └── requirements-dev.txt      # + test dependencies
├── src/
│   ├── components/
│   │   ├── AiAssistantDrawer.tsx # Slide-out NLP inquiry assistant
│   │   ├── CreateDonationModal.tsx# Donation creation modal with validation
│   │   ├── DonationCard.tsx      # Standardized batch presentation card
│   │   ├── Navigation.tsx        # Persistent sidebar & responsive header
│   │   └── ToastContainer.tsx    # Live feedback notification system
│   ├── context/
│   │   └── AppContext.tsx        # Centralized application state & API bridge
│   ├── engine/
│   │   ├── aiAssistant.ts        # Client query matching & attribution
│   │   ├── matchingEngine.ts     # Client-side NGO recommendation logic
│   │   ├── rescueRadar.ts        # Rescue Radar™ 4-factor scoring engine
│   │   └── urgencyEngine.ts      # Spoilage decay curves
│   ├── pages/
│   │   ├── AdminDashboard.tsx    # Platform overview & verified NGOs
│   │   ├── DonationDetails.tsx   # Deep inspection, safety tags & AI analysis
│   │   ├── DonorDashboard.tsx    # Commercial kitchen donation hub
│   │   ├── ImpactDashboard.tsx   # ESG metrics & environmental ledger
│   │   ├── LandingPage.tsx       # Public showcase & mission hero
│   │   ├── NgoDashboard.tsx      # Discovery grid & claimed rescue tracking
│   │   ├── RescueRadarDashboard.tsx # Standout Rescue Radar™ console
│   │   └── RescueTracking.tsx    # 5-stage chain of custody timeline
│   ├── App.tsx                   # Main route switchboard & layout wrapper
│   ├── index.css                 # Custom font definitions & Tailwind directives
│   └── types.ts                  # Core TypeScript interfaces & enum models
├── index.html                    # HTML5 entrypoint
├── package.json                  # NPM scripts & dependencies
├── tailwind.config.js            # Custom forest green & warm neutral palette
├── tsconfig.json                 # TypeScript strict compiler options
└── vite.config.ts                # Vite dev server & proxy settings
```

---

## API Reference

The FastAPI backend serves REST endpoints under the `/api` prefix. Reads are public; every write needs a bearer token (`Authorization: Bearer <token>`) and the right role. Errors always have the shape `{"detail": "...", "code": "..."}` and all timestamps are UTC ISO-8601 (`Z`).

| Method | Endpoint | Who | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/register` | public | Donor or NGO sign-up (NGOs start *pending* verification) |
| `POST` | `/api/auth/login` · `/api/auth/token` | public | Email/password sign-in (JSON · OAuth2 form for Swagger) |
| `POST` | `/api/auth/demo-login` | public, DEMO_MODE only | Token for a seeded demo role (powers the role switcher) |
| `POST` | `/api/auth/refresh` | refresh token | Rotate tokens (single use; reuse revokes the session) |
| `POST` | `/api/auth/logout` · `/api/auth/logout-all` | refresh token · any user | End this session · every session |
| `POST` | `/api/auth/verify-email` · `/api/auth/resend-verification` | token · any user | Email verification |
| `POST` | `/api/auth/password-reset/request` · `/confirm` | public | Emailed single-use reset link (rate limited) |
| `GET` | `/api/auth/me` | any user | Current account |
| `GET` | `/health` | public | Liveness + database connectivity |
| `GET` | `/api/donations` | public | List (`category`, `status`, `urgency`, `search`, `donor_id`, `limit`, `offset`) |
| `POST` | `/api/donations` | donor, admin | Publish a donation (identity, urgency and meals are server-assigned) |
| `GET` | `/api/donations/{id}` | public | Donation details incl. live urgency |
| `PATCH` | `/api/donations/{id}` | owner, admin | Edit descriptive fields while still available (no status changes) |
| `DELETE` | `/api/donations/{id}` | owner, admin | Cancel (soft) before collection |
| `POST` | `/api/donations/{id}/accept` | NGO (verified), admin | Atomic claim: concurrent claims get `409` |
| `POST` | `/api/donations/{id}/schedule-pickup` | claiming NGO, admin | Schedule/reschedule pickup before the deadline |
| `PATCH` | `/api/donations/{id}/status` | per transition | Advance the lifecycle (validated state machine) |
| `POST` | `/api/donations/{id}/complete` | claiming NGO, admin | Complete rescue and write the `RescueRecord` |
| `GET` | `/api/donations/{id}/history` | any user | Lifecycle audit trail |
| `GET` | `/api/donations/{id}/ai-analysis` | public | Urgency score and food-safety advice |
| `GET` | `/api/donations/{id}/match-ngos` | public | Ranked NGOs with eligibility, distance, ETA and explanations |
| `GET` | `/api/ngos` · `/api/ngos/{id}` | public | NGO directory |
| `PATCH` | `/api/ngos/{id}` | own NGO staff, admin | Availability, fleet, capacity, categories |
| `GET` | `/api/statistics/dashboard` · `/impact` | public | Counters and impact from completed rescues only |
| `PATCH` | `/api/admin/ngos/{id}/verification` | admin | Verify / reject an NGO |
| `POST` | `/api/admin/expiry/run` | admin | Expire overdue donations now |

**Donation lifecycle:** `available → accepted → pickup_scheduled → collected → completed`, plus `cancelled` (donor/admin, before collection) and `expired` (automatic: available donations at the deadline, claimed ones after a 30-minute grace period; collected food never expires).

*Interactive Swagger documentation is available at `http://127.0.0.1:8000/docs`.*

---

## Installation & Setup

### Prerequisites
- Node.js 18+ and npm
- Python 3.10+ (or embedded Python)

### 1. Clone the Repository
```bash
git clone https://github.com/Yashm2610/RePlate-AI-.git
cd RePlate-AI-
```

### 2. Frontend Setup
```bash
# Install frontend dependencies
npm install

# Start Vite development server
npm run dev
```
*Frontend runs on `http://localhost:5173`.*

### 3. Backend Setup
```bash
cd backend

# Create virtual environment (optional but recommended)
python -m venv venv
# Windows:
venv\Scripts\activate
# Linux/macOS:
source venv/bin/activate

# Install requirements (requirements-dev.txt adds the test tools)
pip install -r requirements-dev.txt

# Optional: migrate + seed explicitly (the server also does this on startup in development).
# Use --reset to wipe and re-seed with fresh pickup deadlines before a demo.
python seed.py

# Launch FastAPI development server
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload

# Run the test suite
pytest
```

Schema changes are managed with Alembic: after editing `app/models`, run
`alembic revision --autogenerate -m "describe change"`, review the file in `migrations/versions/`, then `alembic upgrade head`.

> **Upgrading from the pre-auth version:** the default database file moved from `backend/app/replate.db` to `backend/replate.sqlite3`. The old file is no longer read and can be deleted.
*Backend runs on `http://127.0.0.1:8000`.*

---

## Environment Variables

Copy `.env.example` to `.env` to configure your local environment:

| Variable | Default Value | Description |
| :--- | :--- | :--- |
| `VITE_API_URL` | `http://127.0.0.1:8000/api` | Target backend REST URL for frontend API calls |
| `PORT` | `5173` | Local Vite dev server port |
| `ENV` | `development` | `production` turns off demo login, auto-seeding and API docs by default, and requires `JWT_SECRET` |
| `DATABASE_URL` | `sqlite:///backend/replate.sqlite3` | SQLAlchemy URL. Use PostgreSQL in production (`postgres://` URLs from Render are accepted) |
| `JWT_SECRET` | random per process (dev) | Token signing key, at least 32 characters. **Required in production** |
| `ACCESS_TOKEN_MINUTES` | `720` | Access token lifetime |
| `CORS_ORIGINS` | localhost + `https://replate-ai.onrender.com` | Comma-separated allowed frontend origins (`*` is rejected) |
| `DEMO_MODE` | `true` (dev) / `false` (prod) | Enables `/api/auth/demo-login` for the role switcher |
| `ACCESS_TOKEN_MINUTES` / `REFRESH_TOKEN_DAYS` | `15` / `14` | Token lifetimes |
| `REQUIRE_EMAIL_VERIFICATION` | `false` (dev) / `true` (prod) | Unverified accounts cannot perform writes |
| `MAIL_BACKEND` | `console` | `console`, `file` or `smtp` (+ `SMTP_*`, `MAIL_FROM`, `FRONTEND_URL`) |
| `LOGIN_MAX_ATTEMPTS` / `LOGIN_WINDOW_SECONDS` | `5` / `300` | Failed sign-in limit per email (per IP: 4x) |
| `SEED_ON_STARTUP` | `true` (dev) / `false` (prod) | Seed demo data into an empty database at startup |
| `AUTO_MIGRATE` | `true` | Run Alembic migrations at startup (set `false` if you run them as a release step) |
| `ENABLE_DOCS` | `true` (dev) / `false` (prod) | Serve `/docs`, `/redoc` and `/openapi.json` |
| `CLAIMED_EXPIRY_GRACE_MINUTES` | `30` | Grace after the deadline before an accepted-but-uncollected donation expires |
| `SEED_DEMO_PASSWORD` | *(unset)* | If set, seeded accounts can also sign in with this password |
| `LOG_LEVEL` | `INFO` | Python logging level |
| `GEMINI_API_KEY` | *(reserved)* | Not used yet. Reserved for a future LLM integration |

---

## Hackathon Demo Flow

1. **Step 1 — Landing Page & Mission Overview**: Explore the hero section, how it works, and platform statistics.
2. **Step 2 — Donor Experience**:
   - In the top header role switcher, select **Donor**.
   - Click **+ New Donation**; click **AI Auto-Fill** to populate a catering surplus batch.
   - Click **Publish Donation**; notice immediate real-time synchronization to the database.
3. **Step 3 — Rescue Radar™ Demonstration**:
   - Click **Rescue Radar™** in the left sidebar navigation.
   - Show how the algorithm dynamically ranks the highest-risk batches and provides transparent factor breakdowns.
4. **Step 4 — NGO Workflow & Claiming**:
   - Switch role to **NGO** (`City Bread & Shelter Relief`).
   - Navigate to **NGO Radar**; click **Claim Rescue** on an available batch.
   - Notice that the claimed batch immediately disappears from available listings and moves into **My Rescues In Progress**.
5. **Step 5 — Custody Tracking Progression**:
   - Open the claimed donation's **Rescue Tracking** page.
   - Progress through milestones: `Accepted` $\rightarrow$ `Pickup Scheduled` $\rightarrow$ `Collected` $\rightarrow$ `Completed`.
6. **Step 6 — AI Assistant Inquiries**:
   - Click **Ask AI Assistant** in the sidebar.
   - Select quick prompt *"Which donations require immediate pickup?"* to view live, grounded calculations.
7. **Step 7 — Impact & Platform Admin**:
   - Switch role to **Admin** to inspect aggregated carbon savings and verified partner logistics.

---

## Impact & ESG Accounting

RePlate AI measures potential environmental and community benefits:
- **Food Recovery**: Diverting nutritious meals from anaerobic decomposition in municipal landfills.
- **Emissions Factor**: Applying EPA WARM greenhouse gas equivalency ($\approx 1.8\text{ kg CO}_2\text{e}$ mitigated per kilogram of edible food rescued).
- **Nutritional Access**: Targeting low-income shelters and food banks within short transit radii.

*Note: Production statistics displayed in the live demo reflect seeded and session-accumulated transactions for demonstration purposes.*

---

## Future Roadmap

- [ ] **Live GPS Telemetry**: Integration with vehicle telematics for turn-by-turn cold-chain transit tracking.
- [ ] **Automated SMS & WhatsApp Alerts**: Push dispatch triggers to NGO drivers when critical batches appear.
- [ ] **Multi-Hub Routing Optimization**: Travelling salesperson dispatch solving multi-stop pickups in a single run.
- [ ] **IoT Cold-Chain Sensors**: Bluetooth LE temperature data logger integration for regulatory health compliance.
- [ ] **Multilingual Interface**: Spanish, French, and Mandarin localization for diverse community relief kitchens.

---

## Contributing

Contributions are welcome! Please follow these steps:
1. Fork the repository.
2. Create your feature branch (`git checkout -b feature/AmazingFeature`).
3. Commit your changes (`git commit -m 'Add AmazingFeature'`).
4. Push to the branch (`git push origin feature/AmazingFeature`).
5. Open a Pull Request.

---

## License

This project currently has no open-source license file attached. All rights are reserved by the original project contributors.

---

## Acknowledgements

- Built with [React](https://react.dev/), [TypeScript](https://www.typescriptlang.org/), and [Vite](https://vitejs.dev/)
- Styling powered by [Tailwind CSS](https://tailwindcss.com/) and [Lucide Icons](https://lucide.dev/)
- Backend engine powered by [FastAPI](https://fastapi.tiangolo.com/) and [SQLAlchemy](https://www.sqlalchemy.org/)
- Inspired by the global mission to eliminate commercial food waste and end community food insecurity.

---

**RePlate AI** • *Intelligent Autonomous Food Rescue Network* • [GitHub Repository](https://github.com/Yashm2610/RePlate-AI-.git)

