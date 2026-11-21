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
| **NGO Matching** | Multi-Factor Algorithmic Matcher | 0–100 score: Proximity ($\le 2\text{ mi} = 30\text{ pts}$), Category compatibility ($30\text{ pts}$), Daily intake capacity ($20\text{ pts}$), Fleet handling ($20\text{ pts}$). |
| **Rescue Assistant** | NLP Query Interpreter | Evaluates user prompts against live application state; returns transparent data-grounded answers with fallback source attribution. |
| **External LLM Integration** | Optional Gemini API / Provider | Configured via `GEMINI_API_KEY`. If unconfigured, the system automatically falls back to deterministic rule-based algorithms with zero user interruption. |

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
│   │   ├── ai/
│   │   │   └── engine.py         # Urgency decay & NGO matching algorithms
│   │   ├── models/
│   │   │   └── models.py         # SQLAlchemy models (User, Donation, NGO, Rescue)
│   │   ├── routes/
│   │   │   └── routes.py         # FastAPI REST endpoints & workflow handlers
│   │   ├── schemas/
│   │   │   └── schemas.py        # Pydantic validation schemas
│   │   ├── database.py           # SQLite connection & session maker
│   │   └── main.py               # FastAPI application entry & CORS middleware
│   ├── seed.py                   # Realistic seed data generator
│   └── requirements.txt          # Python dependencies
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

The FastAPI backend serves REST endpoints under the `/api` prefix:

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Service health status check |
| `GET` | `/api/donations` | List donations (supports `category`, `status`, `search` filters) |
| `POST` | `/api/donations` | Create a new donation with future deadline validation |
| `GET` | `/api/donations/{id}` | Retrieve specific donation details |
| `PATCH` | `/api/donations/{id}` | Update donation attributes |
| `DELETE` | `/api/donations/{id}` | Mark a donation as cancelled |
| `POST` | `/api/donations/{id}/accept` | NGO claims an available donation |
| `POST` | `/api/donations/{id}/schedule-pickup` | Schedule transport ETA and vehicle allocation |
| `PATCH` | `/api/donations/{id}/status` | Advance chain-of-custody status |
| `POST` | `/api/donations/{id}/complete` | Complete rescue and write into `RescueRecord` |
| `GET` | `/api/donations/{id}/ai-analysis` | Compute urgency score and safety handling advice |
| `GET` | `/api/donations/{id}/match-ngos` | Retrieve ranked compatible NGOs with explanations |
| `GET` | `/api/ngos` | List verified relief organizations |
| `GET` | `/api/statistics/dashboard` | Active donation counts and meal capacity |
| `GET` | `/api/statistics/impact` | Cumulative ESG impact and carbon offset metrics |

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

# Install requirements
pip install -r requirements.txt

# Seed the database with realistic sample records
python seed.py

# Launch FastAPI development server
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```
*Backend runs on `http://127.0.0.1:8000`.*

---

## Environment Variables

Copy `.env.example` to `.env` to configure your local environment:

| Variable | Default Value | Description |
| :--- | :--- | :--- |
| `VITE_API_URL` | `http://127.0.0.1:8000/api` | Target backend REST URL for frontend API calls |
| `PORT` | `5173` | Local Vite dev server port |
| `DATABASE_URL` | `sqlite:///./app/replate.db` | SQLAlchemy database connection string |
| `GEMINI_API_KEY` | *(Optional)* | Key for generative AI enhancements (falls back gracefully) |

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

