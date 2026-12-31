# MediFlow AI — Healthcare Appointment & Operational Analytics System

MediFlow AI is a full-stack outpatient clinic administrative operations, appointment scheduling, machine learning, and operational analytics platform built using React, Flask, SQLite, scikit-learn, pandas, and Generative AI.

**Governance & Domain Scope: Operational & Administrative Support Only – Non-Clinical System**

MediFlow AI focuses on outpatient scheduling, patient and doctor directory management, appointment coordination, attendance intelligence, demand forecasting, and operational reporting. It does not perform clinical diagnosis, disease prediction, treatment planning, or prescription management.

---

## Key Features

### 1. Three-Portal Role-Based Authentication & Clinic Operations

MediFlow AI provides three dedicated portals with role-based authentication and access control.

- **Admin Portal:** Complete clinic administration, staff management, patient and doctor directories, appointment scheduling, analytics, reports, and system configuration.
- **Doctor Portal:** Dedicated doctor dashboard for viewing assigned appointments, managing availability, updating appointment statuses, and accessing relevant patient details.
- **Patient Portal:** Patient registration, appointment booking, appointment tracking, rescheduling, cancellation, notifications, and profile management.

**Security & Authentication:**
- Role-Based Access Control (RBAC) across all three portals.
- Protected React routes and Flask API endpoints.
- Password hashing using `werkzeug.security`.
- Signed bearer tokens using `itsdangerous`.
- Role-specific access to application resources.
- Patients can only access and manage their own appointment records.

### 2. Admin Portal

- Admin login and operational dashboard.
- Live clinic KPIs and appointment statistics.
- Day and week appointment calendar.
- Five-step guided appointment booking wizard.
- Appointment conflict prevention.
- Patient and doctor management.
- Doctor availability and slot duration management.
- Department management.
- Clinic settings and configuration.
- Machine learning analytics dashboards.
- Operational reports and CSV exports.

### 3. Doctor Portal

- Dedicated doctor login and dashboard.
- View assigned appointments.
- Access relevant patient details.
- Manage personal availability and scheduling.
- Update appointment statuses.
- Monitor daily appointment schedules.
- View appointment-related information relevant to assigned patients.

### 4. Patient Portal

- Patient registration and login.
- Personalized patient dashboard.
- Guided appointment booking with genuinely available, non-past slots.
- View upcoming and previous appointments.
- Cancel and reschedule appointments.
- In-app notification center.
- Administrative Help & FAQ assistant.
- Manage personal profile and contact information.
- Change password functionality.

### 5. Machine Learning & Predictive Analytics

Built using Python, scikit-learn, pandas, and NumPy.

| Model / Technique | Purpose |
|---|---|
| Random Forest Classifier | Appointment no-show prediction |
| Logistic Regression | No-show classification |
| Decision Tree Classifier | Attendance prediction |
| K-Nearest Neighbors | Attendance classification |
| Ridge Regression | Appointment demand forecasting |
| KMeans Clustering | Operational appointment segmentation |

**Capabilities:**
- No-show prediction using historical clinic operational logs and a clearly labelled synthetic operational cohort.
- One-click model retraining.
- Daily, weekly, and department-wise appointment demand forecasting.
- Appointment clustering into:
  - Peak Morning Rush
  - High-Cancellation Late Afternoon
  - Short-Lead Walk-In Cluster

Only non-clinical operational features are used, including lead time, prior attendance rate, slot hour, day of week, and reminder status.

### 6. Generative AI Assistant & Reporting

- Appointment and clinic FAQ assistant.
- Queries live SQLite records for open slots, available doctors, cancelled visits, and approved clinic policies.
- Optional external LLM integration through an environment variable.
- Grounded rule-based fallback when no LLM API key is configured.
- Role-aware responses for administrators and patients.
- Rejects clinical diagnosis and prescription-related queries.
- Daily, weekly, doctor-wise, and department-wise operational reports.
- Report preview, CSV download, and print-friendly PDF output.

### 7. CSV Data Engineering Pipeline

Built using pandas.

- CSV upload and column validation.
- Missing-value detection.
- Duplicate appointment detection using doctor, date, and time.
- Date normalization (`YYYY-MM-DD`).
- 12-hour and 24-hour time format normalization.
- Daily and department-wise aggregation.
- Cleaned CSV export.
- Validated record insertion into SQLite.
- CSV ingestion logging.

---

## Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React 18, Vite 7 |
| Styling | Tailwind CSS 3 |
| Routing | React Router DOM |
| Charts | Recharts |
| Icons | Lucide React |
| Backend | Python 3.12, Flask 3.1.2 |
| ORM | SQLAlchemy 2.0.51 |
| Database | SQLite |
| Authentication | Werkzeug Security, itsdangerous |
| Machine Learning | scikit-learn 1.6.1 |
| Data Processing | pandas 3.0.5, NumPy 2.1.3 |
| Configuration | python-dotenv |
| AI Integration | Optional external LLM API |

---

## Project Structure

```text
MediFlow-AI/
├── .env.example
├── index.html
├── package.json
├── vite.config.js
├── README.md
│
├── backend/
│   ├── .env.example
│   ├── app.py
│   ├── auth.py
│   ├── config.py
│   ├── database.py
│   ├── models.py
│   ├── seed_data.py
│   ├── init_db.py
│   ├── utils_date.py
│   ├── ml_engine.py
│   ├── genai_engine.py
│   ├── data_pipeline.py
│   └── requirements.txt
│
└── src/
    ├── App.jsx
    ├── context/
    ├── services/
    ├── components/
    └── pages/
        ├── auth/
        ├── admin/
        ├── doctor/
        └── patient/
```

---

## Getting Started

### Prerequisites

- Git
- Python 3.12
- Node.js and npm
- Modern web browser

### Step 1: Clone the Repository

```bash
git clone https://github.com/AnanyaB-262005/Mediflow-Ai.git
cd Mediflow-Ai
git checkout feature/backend-ml
```

Other available branches:

- `feature/backend-ml`
- `feature/mediflow-ai-frontend`
- `feature/data-engineering`
- `feature/generative-ai`

### Step 2: Backend Setup

```bash
cd backend
python -m venv venv
```

Activate on Windows PowerShell:

```powershell
.\venv\Scripts\Activate.ps1
```

Activate on macOS/Linux:

```bash
source venv/bin/activate
```

Install dependencies:

```bash
pip install -r requirements.txt
```

Create the environment file.

Windows:

```powershell
Copy-Item .env.example .env
```

macOS/Linux:

```bash
cp .env.example .env
```

Initialize the database:

```bash
python init_db.py
```

Start Flask:

```bash
python app.py
```

Backend URL: `http://127.0.0.1:5000`

Health check: `http://127.0.0.1:5000/api/health`

### Step 3: Frontend Setup

Open a second terminal in the project root.

Install dependencies:

```bash
npm install
```

Create the frontend environment file.

Windows:

```powershell
Copy-Item .env.example .env
```

macOS/Linux:

```bash
cp .env.example .env
```

Start the frontend:

```bash
npm run dev
```

Frontend URL: `http://localhost:5173`

Keep both frontend and backend terminals running while using the application.

---

## Database Management

MediFlow AI uses SQLite with SQLAlchemy.

Database location:

`backend/mediflow.db`

The database stores users, patients, doctors, departments, appointments, notifications, audit logs, clinic settings, and CSV ingestion logs.

Initialize:

```bash
python init_db.py
```

Reset to clean demonstration records:

```bash
python init_db.py --reset
```

**Warning:** Resetting deletes existing application records and recreates the demonstration dataset.

---

## Local Demonstration Accounts

### Admin Portal

Route: `/admin/login`

| Field | Value |
|---|---|
| Email | `admin@mediflowai.in` |
| Password | `Admin@MediFlow2026` |

### Patient Portal

Route: `/patient/login`

| Demo Account | Email | Password |
|---|---|---|
| Patient 1 | `ananya.sharma@example.in` | `Patient@MediFlow2026` |
| Patient 2 | `priya.reddy@example.in` | `Patient@MediFlow2026` |

### Doctor Portal

Use the doctor demonstration credentials configured in your local database seed data.

Patients can also register through `/patient/register`.

**Security:** Demonstration credentials are intended for local testing only. Change them before production deployment.

---

## Environment Variables

### Backend (`backend/.env`)

| Variable | Default | Description |
|---|---|---|
| `FLASK_ENV` | `development` | Flask environment |
| `PORT` | `5000` | Backend port |
| `SECRET_KEY` | Development fallback | Authentication signing secret |
| `TOKEN_EXPIRES_SECONDS` | `86400` | Token validity |
| `DATABASE_URL` | `sqlite:///mediflow.db` | Database connection |
| `CORS_ORIGINS` | Local Vite origins | Allowed frontend origins |
| `DEMO_ADMIN_EMAIL` | `admin@mediflowai.in` | Demo admin email |
| `DEMO_ADMIN_PASSWORD` | Configured locally | Demo admin password |
| `DEMO_PATIENT_PASSWORD` | Configured locally | Demo patient password |
| `LLM_API_KEY` | Empty | Optional LLM API key |
| `LLM_MODEL` | `gpt-4o-mini` | Optional LLM model |

### Frontend (`.env`)

| Variable | Default | Description |
|---|---|---|
| `VITE_API_BASE_URL` | `/api` | Backend API base URL |

The Vite development proxy forwards `/api` requests to `http://127.0.0.1:5000`.

### Environment File Security

- Never commit actual `.env` files.
- Maintain `.env.example` files for configuration guidance.
- Use a unique, strong `SECRET_KEY`.
- Never expose API keys in frontend code.
- Avoid using demonstration credentials in production.

---

## API Endpoints

### Health & Public Scheduling

- `GET /api/health`
- `GET /api/public/clinic-info`
- `GET /api/doctors/:id/slots`

### Authentication

- `POST /api/auth/admin/login`
- `POST /api/auth/patient/login`
- `POST /api/auth/patient/register`
- `POST /api/auth/patient/forgot-password`
- `GET /api/auth/me`
- `POST /api/auth/change-password`

### Admin Operations

- `GET /api/bootstrap`
- `GET /api/dashboard/stats`
- `GET /api/settings`
- `PATCH /api/settings`
- `POST /api/departments`
- `PATCH /api/departments/:id`
- `POST /api/notifications/mark-read`

### Patients & Doctors

- `GET /api/patients`
- `POST /api/patients`
- `GET /api/patients/:id`
- `PATCH /api/patients/:id`
- `GET /api/doctors`
- `POST /api/doctors`
- `PATCH /api/doctors/:id`
- `PATCH /api/doctors/:id/availability`

### Appointments

- `GET /api/appointments`
- `POST /api/appointments`
- `PATCH /api/appointments/:id`
- `POST /api/appointments/:id/cancel`
- `POST /api/appointments/:id/reminder`
- `DELETE /api/appointments/:id`

### Patient Operations

- `GET /api/patient/dashboard`
- `GET /api/patient/appointments`
- `GET /api/patient/appointments/:id`
- `POST /api/patient/appointments`
- `POST /api/patient/appointments/:id/cancel`
- `POST /api/patient/appointments/:id/reschedule`
- `GET /api/patient/profile`
- `PATCH /api/patient/profile`
- `POST /api/patient/notifications/mark-read`

### Machine Learning

- `GET /api/ml/no-show`
- `POST /api/ml/retrain`
- `GET /api/ml/forecast`
- `GET /api/ml/clusters`

### Generative AI & Reports

- `POST /api/ai/chat`
- `GET /api/reports/generate`
- `GET /api/reports/export`

### CSV Data Pipeline

- `POST /api/pipeline/preview`
- `POST /api/pipeline/commit`

Doctor-specific endpoints are implemented according to the role-based doctor operations in the backend.

---

## Application Scope & Limitations

- MediFlow AI is designed for administrative and operational healthcare workflows.
- ML predictions support operational planning, not clinical decisions.
- Synthetic demonstration records are clearly labelled.
- The AI assistant handles administrative queries and rejects clinical diagnosis and prescription requests.
- SQLite is used for local development and demonstration.
- Production deployment requires appropriate security, privacy, backup, database, and infrastructure configurations.

---

## Future Enhancements

- Cloud database integration.
- Production deployment and CI/CD automation.
- Advanced operational forecasting.
- Enhanced AI-powered administrative assistance.
- Advanced analytics and interactive reporting.

---

*Built with React, Flask, SQLite, Machine Learning, and Generative AI.*
