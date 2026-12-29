# MediFlow AI — Healthcare Appointment & Operational Analytics System

**MediFlow AI** is a full-stack outpatient clinic administrative operations, scheduling workflow, machine learning, and operational analytics platform built with **React + Vite + Tailwind CSS + Recharts** on the frontend and **Python + Flask + SQLAlchemy (SQLite) + scikit-learn + pandas** on the backend.

>**Governance & Domain Scope:**
>*Operational & Administrative Support Only – Non-Clinical System.*
>MediFlow AI strictly handles outpatient scheduling, patient/doctor directory management, attendance intelligence, demand forecasting, and operational reporting. It does **not** perform clinical diagnosis, disease prediction, treatment planning, or prescription management.

---

## Key Capabilities

### 1. Core Backend, Dual-Portal Auth & Clinic Operations
- **Dual-Portal Role-Based Access Control (RBAC)** — Distinct **Admin Portal** (`/admin/login` → `/admin/dashboard`) and **Patient Portal** (`/patient/login`, `/patient/register` → `/patient/dashboard`), protected across both React routes and Flask APIs with `werkzeug.security` hashed passwords and `itsdangerous` signed bearer tokens. Patients can only access, book, reschedule, or cancel their own records.
- **Dynamic IST Date & Time Handling (`Asia/Kolkata`)** — Uses live server system time in `Asia/Kolkata` (`IST`) with past-slot booking/rescheduling protection and dynamic time-of-day greetings.
- **Persistent SQLite Storage (`SQLAlchemy`)** — Users, patients, doctors, departments, clinic settings, appointments, notifications, audit logs, and CSV ingestion logs persist in `backend/mediflow.db` across restarts, with safe additive schema migration (`_safe_migrate_schema`) that preserves existing records.
- **Indian Bengaluru Demonstration Seed Data** — Pre-populated clearly labelled demonstration records (`is_demo=True`) with Bengaluru outpatient clinic data, Indian names, `+91` phone numbers, and IST schedules.
- **Admin Dashboard, Calendar, Booking, Settings & Directory** — Live SQLite KPIs, Day/Week scheduling grid, 5-step guided booking wizard with conflict prevention (`HTTP 409`), patient & doctor management (including slot duration & availability toggles), and clinic settings (`/admin/settings`).
- **Patient Portal Experience** — Dedicated Patient Dashboard, guided Patient Appointment Booking showing genuinely open non-past slots, My Appointments (cancel/reschedule), in-app Notification Center, Administrative Help & FAQ assistant, and My Profile (contact updates & password change).

### 2. Machine Learning (`scikit-learn`)
- **No-Show Prediction (`/api/ml/no-show`)** — Trains `RandomForestClassifier`, `LogisticRegression`, `DecisionTreeClassifier`, and `KNeighborsClassifier` on historical clinic operational logs combined with a clearly labelled synthetic operational cohort (non-clinical features only: lead time, prior attendance rate, slot hour, day of week, reminder status). Supports one-click model retraining (`/api/ml/retrain`).
- **Appointment Demand Forecasting (`/api/ml/forecast`)** — Forecasts daily, weekly, and department-wise appointment volume using `scikit-learn` `Ridge` trend + weekday seasonality.
- **Appointment Clustering (`/api/ml/clusters`)** — Discovers operational scheduling cohorts (`Peak Morning Rush`, `High-Cancellation Late Afternoon`, `Short-Lead Walk-In Cluster`) using `KMeans (k=3)`.

### 3. Generative AI Assistant & Report Generator
- **Appointment & Clinic FAQ Assistant (`/api/ai/chat`)** — Queries live SQLite records for open slots, available doctors, cancelled visits, and approved clinic policy FAQs. Uses an optional external LLM when `LLM_API_KEY` is provided in `backend/.env`, and automatically runs a grounded rule-based fallback (`mode: "rule_based_fallback"`) when no API key is configured. Strictly rejects clinical diagnosis/prescription queries.
- **Operational Report Generator (`/api/reports/generate`, `/api/reports/export`)** — Generates Daily, Weekly, Doctor-wise, and Department-wise reports from SQLite with preview modal, CSV download, and print-friendly PDF output.

### 4. CSV Data Engineering Pipeline (`pandas`)
- **CSV Upload, Cleaning & Aggregation (`/api/pipeline/preview`, `/api/pipeline/commit`)** — Validates columns, detects missing values, removes duplicate `(doctor, date, time)` bookings, normalizes date (`YYYY-MM-DD`) and 12h/24h time formats, computes daily/department aggregations, allows exporting cleaned CSVs, and commits validated records into SQLite.

---

## Tech Stack

- **Frontend:** React 18, Vite 7, React Router DOM, Tailwind CSS 3, Lucide React, Recharts
- **Backend:** Python 3.12, Flask 3.1.2, SQLAlchemy 2.0.51, SQLite, python-dotenv
- **ML & Data Engineering:** scikit-learn 1.6.1, pandas 3.0.5, numpy 2.1.3

---

## Project Structure

```text
MediFlow-AI/
├── .env.example
├── index.html
├── package.json
├── vite.config.js                   # Includes /api proxy to http://127.0.0.1:5000
├── README.md
├── backend/
│   ├── .env.example
│   ├── app.py                       # Flask REST API, RBAC protection, CORS, dual-portal endpoints
│   ├── auth.py                      # Password hashing, signed bearer tokens, @require_auth decorator
│   ├── config.py                    # Environment configuration (IST timezone, token TTL, demo seed config)
│   ├── database.py                  # SQLAlchemy engine & session setup
│   ├── models.py                    # User, Patient, Doctor, Department, ClinicSettings, Appointment, AuditLog, Notification
│   ├── seed_data.py                 # Safe schema migration & Indian Bengaluru demonstration seeding
│   ├── init_db.py                   # CLI script to initialize or --reset SQLite DB
│   ├── utils_date.py                # Asia/Kolkata (IST) dynamic date/time & past-slot helpers
│   ├── ml_engine.py                 # No-show classifiers, Ridge forecast, KMeans clustering
│   ├── genai_engine.py              # Grounded AI assistant (admin & patient-scoped) + report builder
│   ├── data_pipeline.py             # pandas CSV validation, cleaning & aggregation pipeline
│   └── requirements.txt
└── src/
    ├── App.jsx                      # Dual-portal router (/admin/* & /patient/*) with ProtectedRoute
    ├── context/AuthContext.jsx      # Session token, login/register/logout state
    ├── context/ClinicContext.jsx    # Role-scoped clinic operations synced with Flask SQLite backend
    ├── services/                    # apiClient.js, patientService.js, appointmentService.js, analyticsService.js
    ├── components/                  # Admin Sidebar/TopHeader, PatientLayout, ProtectedRoute, Drawer, UI kit
    └── pages/
        ├── auth/                    # PortalLanding, AdminLogin, PatientLogin, PatientRegister
        ├── admin/                   # AdminSettings + Admin operational, ML, Analytics, Reports pages
        └── patient/                 # PatientDashboard, PatientBookAppointment, PatientAppointments, Notifications, HelpFAQ, Profile
```

---

## Getting Started (Backend + Frontend)

### 1. Clone Repository & Branch
```bash
git clone https://github.com/Priyadarshini1508/Healthcare.git
cd Healthcare
git checkout feature/mediflow-ai-frontend
```

### 2. Backend & Database Setup
```bash
cd backend
pip install -r requirements.txt
copy .env.example .env
python init_db.py
python app.py
```
- The Flask server starts at `http://127.0.0.1:5000`.
- Verify health check: `http://127.0.0.1:5000/api/health`.
- To reset the SQLite database back to clean seed records: `python backend/init_db.py --reset`.

### 3. Frontend Setup (in a second terminal)
```bash
npm install
copy .env.example .env
npm run dev
```
- Open `http://127.0.0.1:5173` in your browser to choose **Admin Portal** or **Patient Portal**.
- **Safe Database Migration:** Running `python backend/init_db.py` applies additive column/table migrations safely without overwriting user-created records. Only run `--reset` when intentionally re-creating clean demo seed records.

### Local Demonstration Accounts
- **Admin Portal (`/admin/login`):**
  - Email: `admin@mediflowai.in`
  - Password: `Admin@MediFlow2026` *(configured via `DEMO_ADMIN_EMAIL` / `DEMO_ADMIN_PASSWORD` in `backend/.env`)*
- **Patient Portal (`/patient/login`):**
  - Demo Patient 1: `ananya.sharma@example.in` / `Patient@MediFlow2026`
  - Demo Patient 2: `priya.reddy@example.in` / `Patient@MediFlow2026`
- **Patient Self-Registration (`/patient/register`):**
  - Patients can self-register with Full Name, Date of Birth, Gender, Email, Indian `+91` Mobile Number, Address, Password, and Consent Checkbox. Duplicate email addresses are blocked (`HTTP 409`).

---

## Environment Variables

### Backend (`backend/.env`)
| Variable | Default | Description |
| :--- | :--- | :--- |
| `FLASK_ENV` | `development` | Flask runtime mode |
| `PORT` | `5000` | Backend HTTP port |
| `SECRET_KEY` | *(dev fallback)* | Signing secret for session bearer tokens (`itsdangerous`) |
| `TOKEN_EXPIRES_SECONDS` | `86400` | Session token validity window (24 hours) |
| `DATABASE_URL` | `sqlite:///mediflow.db` | SQLAlchemy database connection string |
| `CORS_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173` | Allowed frontend origins |
| `DEMO_ADMIN_EMAIL` | `admin@mediflowai.in` | Seeded demonstration admin email |
| `DEMO_ADMIN_PASSWORD` | `Admin@MediFlow2026` | Seeded demonstration admin password |
| `DEMO_PATIENT_PASSWORD` | `Patient@MediFlow2026` | Seeded demonstration patient password |
| `LLM_API_KEY` | *(empty)* | Optional OpenAI key; uses local grounded rule-based fallback if unset |
| `LLM_MODEL` | `gpt-4o-mini` | Optional model when `LLM_API_KEY` is provided |

### Frontend (`.env`)
| Variable | Default | Description |
| :--- | :--- | :--- |
| `VITE_API_BASE_URL` | `/api` | API base URL (uses Vite proxy to `http://127.0.0.1:5000` by default) |

---

## API Endpoints

- **Health & Public Scheduling:** `GET /api/health`, `GET /api/public/clinic-info`, `GET /api/doctors/:id/slots`
- **Authentication:** `POST /api/auth/admin/login`, `POST /api/auth/patient/login`, `POST /api/auth/patient/register`, `POST /api/auth/patient/forgot-password`, `GET /api/auth/me`, `POST /api/auth/change-password`
- **Admin Operations:** `GET /api/bootstrap`, `GET /api/dashboard/stats`, `POST /api/notifications/mark-read`, `GET /api/settings`, `PATCH /api/settings`, `POST /api/departments`, `PATCH /api/departments/:id`
- **Admin Patients & Doctors:** `GET /api/patients`, `POST /api/patients`, `GET /api/patients/:id`, `PATCH /api/patients/:id`, `GET /api/doctors`, `POST /api/doctors`, `PATCH /api/doctors/:id`, `PATCH /api/doctors/:id/availability`
- **Admin Appointments:** `GET /api/appointments`, `POST /api/appointments`, `PATCH /api/appointments/:id`, `POST /api/appointments/:id/cancel`, `POST /api/appointments/:id/reminder`, `DELETE /api/appointments/:id`
- **Patient Portal (Self-Scoped RBAC):** `GET /api/patient/dashboard`, `GET /api/patient/appointments`, `GET /api/patient/appointments/:id`, `POST /api/patient/appointments`, `POST /api/patient/appointments/:id/cancel`, `POST /api/patient/appointments/:id/reschedule`, `GET /api/patient/profile`, `PATCH /api/patient/profile`, `POST /api/patient/notifications/mark-read`
- **Machine Learning (Admin):** `GET /api/ml/no-show`, `POST /api/ml/retrain`, `GET /api/ml/forecast`, `GET /api/ml/clusters`
- **GenAI & Reports:** `POST /api/ai/chat` (role-aware), `GET /api/reports/generate`, `GET /api/reports/export`
- **CSV Pipeline (Admin):** `POST /api/pipeline/preview`, `POST /api/pipeline/commit`
