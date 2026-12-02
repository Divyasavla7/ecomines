# EcoMines (LCAi)

An AI-assisted **Life Cycle Assessment (LCA)** web application prototype for metals and mining (Aluminium, Copper, Coal, and related industrial processes). EcoMines combines a **FastAPI + SQLite** backend, a **React + Vite** frontend, dynamic **CSV/Excel dataset inspection**, **screening GWP impact calculations**, **same-project median imputation proposals**, and **ReportLab PDF report generation**.

> **Prototype Notice:** Configured emission factors in `backend/lca_engine.py` (`DEMO_FACTORS`) are **illustrative demonstration values (`DEMO_FACTORS_NOT_VALIDATED`)** and must not be used as verified or independently validated LCA results.

---

## Project Structure

```text
ecomines/
├── backend/
│   ├── main.py             # FastAPI app, SQLite schema, REST endpoints, PDF report builder
│   ├── lca_engine.py       # Screening GWP impact calculation engine (illustrative factors)
│   ├── data_loader.py      # Discovery, safe path validation, and profiling for DATA/ files
│   ├── ecomines.db         # Local SQLite database (projects, inventory, analyses)
│   └── .venv/              # Python virtual environment
├── frontend/
│   ├── src/
│   │   ├── App.jsx         # Main React application (Dashboard, Projects, New LCA, Inventory, Reports)
│   │   ├── App.css         # Application styling
│   │   ├── index.css       # Tailwind CSS v4 entry
│   │   └── main.jsx        # React DOM entry point
│   ├── package.json        # Frontend dependencies (React 19, Vite 8, Axios, Recharts, Lucide)
│   └── vite.config.js      # Vite configuration
├── DATA/                   # Reference CSV/XLSX/XLS datasets (mining, GHG factors, India energy, etc.)
├── Documentation/          # Project report, presentation, and research paper PDFs
├── Screenshots/            # UI screenshots
└── README.md
```

---

## Tech Stack

- **Backend:** Python 3.13, FastAPI, Uvicorn, SQLite (`sqlite3`), Pandas, OpenPyXL, xlrd, ReportLab
- **Frontend:** React 19, Vite 8, Tailwind CSS v4, Axios, Recharts, Lucide React
- **API Base URL:** `http://localhost:8000/api` (CORS enabled for `http://localhost:5173` and `http://127.0.0.1:5173`)

---

## Key Features & Modules

### Implemented Workflows
1. **Dashboard** — Overview of saved projects, discovered datasets in `DATA/`, and quick navigation.
2. **Goal & Scope (`New LCA`)** — Create LCA projects with material, functional unit, geography, study year, system boundary, and technology metadata.
3. **Projects** — Browse saved projects and open any project to manage its inventory.
4. **Inventory Database** — Automatically discovers `.csv`, `.xlsx`, and `.xls` files in `DATA/`, computes row counts and missing-value percentages, and previews sample rows.
5. **Inventory Input** — Add, edit, and delete project inventory rows; load a 6-item **Aluminium Production Template**; run an **Aluminium Inventory Completeness** check; and request **missing-value imputation suggestions** (same-project category & unit median).
6. **Reports (`Impact Assessment Results`)** — Run screening GWP calculations (`kg CO₂-eq`), inspect stage and category contribution bar charts, review excluded records and warnings, compare scope readiness against the **IAI Primary Aluminium Industry Benchmark** (`16.0921 t CO₂-eq/t`, 2018–2019 global reference), and download a formatted **PDF Report**.

### Placeholder Modules (In Progress)
- **Comparisons**, **AI Insights**, **Settings**, and **Help & Support** in the sidebar currently render placeholder screens awaiting future workflow integration.

---

## Backend API Reference

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/` | API welcome info and `/docs` pointer |
| `GET` | `/api/health` | Health check (`status`, `database`) |
| `GET` | `/api/projects` | List all saved LCA projects |
| `POST` | `/api/projects` | Create a new LCA project |
| `GET` | `/api/projects/{project_id}` | Get project details |
| `GET` | `/api/projects/{project_id}/inventory` | List inventory rows for a project |
| `GET` | `/api/projects/{project_id}/analyses` | List saved impact analyses for a project |
| `POST` | `/api/inventory` | Add an inventory row |
| `PUT` | `/api/inventory/{item_id}` | Update an existing inventory row |
| `DELETE` | `/api/inventory/{item_id}` | Delete an inventory row |
| `POST` | `/api/projects/{project_id}/impact` | Run screening GWP impact assessment and save results |
| `POST` | `/api/projects/{project_id}/impute` | Suggest missing quantities from same-project category/unit medians |
| `GET` | `/api/projects/{project_id}/report/pdf` | Generate and download a ReportLab PDF assessment report |
| `GET` | `/api/datasets` | List supported datasets in `DATA/` |
| `GET` | `/api/datasets/summary` | Summary metadata (rows, columns, missing %) for all datasets |
| `GET` | `/api/datasets/preview?path=...` | Preview rows and numeric/missing statistics for a dataset |
| `GET` | `/api/benchmarks/aluminium` | Retrieve the IAI primary aluminium industry benchmark |

---

## Running Locally (Windows)

### 1. Start the Backend (FastAPI)
```powershell
.\backend\.venv\Scripts\python.exe -m uvicorn main:app --app-dir backend --host 127.0.0.1 --port 8000
```
- Backend API: `http://127.0.0.1:8000`
- Interactive Swagger Docs: `http://127.0.0.1:8000/docs`

### 2. Start the Frontend (Vite + React)
```powershell
npm.cmd --prefix frontend run dev -- --host 127.0.0.1 --port 5173
```
- Frontend App: `http://127.0.0.1:5173` (also `http://localhost:5173` if bound to localhost/all interfaces)

### 3. Production Frontend Build
```powershell
npm.cmd --prefix frontend run build
```

---

## Screening LCA Engine Details

Currently, `backend/lca_engine.py` evaluates rows matching these categories and units:
- `electricity` (`kWh`) — `0.70 kg CO₂-eq/kWh`
- `diesel` (`L`) — `2.68 kg CO₂-eq/L`
- `transport` (`tkm`) — `0.10 kg CO₂-eq/tkm`

Rows with missing/non-numeric/negative quantities, unsupported categories, or mismatched units are safely excluded and itemized in `excluded_rows` with explicit reasons.
