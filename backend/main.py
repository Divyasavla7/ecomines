
from pathlib import Path
import os
import sqlite3
import json
from datetime import datetime, timezone
from uuid import uuid4

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from typing import Optional
from lca_engine import calculate_impacts

from fastapi import Query
from data_loader import discover_datasets, preview_dataset

from io import BytesIO
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import (
    SimpleDocTemplate,
    Paragraph,
    Spacer,
    Table,
    TableStyle,
)
from fastapi.responses import StreamingResponse

from reportlab.graphics.shapes import Drawing
from reportlab.graphics.charts.barcharts import HorizontalBarChart
from reportlab.platypus import KeepTogether
from reportlab.graphics.shapes import Drawing, String


import html
from datetime import datetime
from io import BytesIO

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import (
    SimpleDocTemplate,
    Paragraph,
    Spacer,
    Table,
    TableStyle,
    PageBreak,
    KeepTogether,
)
from reportlab.graphics.shapes import Drawing, String, Rect
from fastapi.responses import StreamingResponse

# --------------------------------------------------
# Configuration
# --------------------------------------------------

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = BASE_DIR / "ecomines.db"

app = FastAPI(
    title="EcoMines API",
    description="AI-assisted Life Cycle Assessment for metals",
    version="0.1.0",
)

default_origins = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "https://ecomines-frontend.onrender.com",
]
extra_origins = [
    origin.strip().rstrip("/")
    for origin in os.getenv("CORS_ORIGINS", "").split(",")
    if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=list(dict.fromkeys(default_origins + extra_origins)),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# --------------------------------------------------
# Database
# --------------------------------------------------

def get_connection():
    connection = sqlite3.connect(DB_PATH)
    connection.row_factory = sqlite3.Row
    return connection


def initialize_database():
    with get_connection() as connection:
        connection.execute("""
            CREATE TABLE IF NOT EXISTS projects (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                description TEXT DEFAULT '',
                material TEXT NOT NULL,
                functional_unit TEXT NOT NULL,
                geography TEXT DEFAULT 'India',
                study_year INTEGER NOT NULL,
                boundary TEXT DEFAULT 'Cradle to Gate',
                technology TEXT DEFAULT '',
                scope_json TEXT DEFAULT '{}',
                created_at TEXT NOT NULL
            )
        """)

        connection.execute("""
            CREATE TABLE IF NOT EXISTS inventory (
                id TEXT PRIMARY KEY,
                project_id TEXT NOT NULL,
                stage TEXT NOT NULL,
                item TEXT NOT NULL,
                amount REAL,
                unit TEXT NOT NULL,
                category TEXT NOT NULL,
                source TEXT DEFAULT '',
                estimated INTEGER DEFAULT 0,
                method TEXT DEFAULT '',
                FOREIGN KEY (project_id)
                    REFERENCES projects(id)
            )
        """)

        connection.execute("""
            CREATE TABLE IF NOT EXISTS analyses (
                id TEXT PRIMARY KEY,
                project_id TEXT NOT NULL,
                results_json TEXT NOT NULL,
                created_at TEXT NOT NULL,
                FOREIGN KEY (project_id)
                    REFERENCES projects(id)
            )
        """)


initialize_database()


# --------------------------------------------------
# Request models
# --------------------------------------------------

class ProjectCreate(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    description: str = ""
    material: str = "Aluminium"
    functional_unit: str = "1 kg of material"
    geography: str = "India"
    study_year: int = Field(default=2024, ge=1900, le=2100)
    boundary: str = "Cradle to Gate"
    technology: str = ""
    scope: dict = Field(default_factory=dict)


# --------------------------------------------------
# API routes
# --------------------------------------------------

@app.get("/")
def home():
    return {
        "application": "EcoMines",
        "message": "EcoMines API is running",
        "docs": "/docs",
    }


@app.get("/api/health")
def health():
    return {
        "status": "healthy",
        "application": "EcoMines",
        "database": "SQLite",
    }


@app.get("/api/projects")
def list_projects():
    with get_connection() as connection:
        rows = connection.execute("""
            SELECT * FROM projects ORDER BY created_at DESC
        """).fetchall()

    projects = []
    for row in rows:
        project = dict(row)
        project["scope"] = json.loads(project.pop("scope_json"))
        projects.append(project)

    return projects


@app.post("/api/projects", status_code=201)
def create_project(project: ProjectCreate):
    project_id = str(uuid4())
    created_at = datetime.now(timezone.utc).isoformat()

    with get_connection() as connection:
        connection.execute("""
            INSERT INTO projects (
                id, name, description, material,
                functional_unit, geography, study_year,
                boundary, technology, scope_json, created_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (
            project_id,
            project.name,
            project.description,
            project.material,
            project.functional_unit,
            project.geography,
            project.study_year,
            project.boundary,
            project.technology,
            json.dumps(project.scope),
            created_at,
        ))

    return {
        "id": project_id,
        "message": "Project created successfully",
        "name": project.name,
        "created_at": created_at,
    }


@app.get("/api/projects/{project_id}")
def get_project(project_id: str):
    with get_connection() as connection:
        row = connection.execute(
            "SELECT * FROM projects WHERE id = ?",
            (project_id,),
        ).fetchone()

    if row is None:
        raise HTTPException(
            status_code=404,
            detail="Project not found",
        )

    project = dict(row)
    project["scope"] = json.loads(project.pop("scope_json"))
    return project


@app.get("/api/projects/{project_id}/inventory")
def get_inventory(project_id: str):
    with get_connection() as connection:
        project = connection.execute(
            "SELECT id FROM projects WHERE id = ?",
            (project_id,),
        ).fetchone()

        if project is None:
            raise HTTPException(404, "Project not found")

        rows = connection.execute("""
            SELECT * FROM inventory WHERE project_id = ?
            ORDER BY rowid
        """, (project_id,)).fetchall()

    return [dict(row) for row in rows]


@app.get("/api/projects/{project_id}/analyses")
def get_analyses(project_id: str):
    with get_connection() as connection:
        rows = connection.execute("""
            SELECT * FROM analyses
            WHERE project_id = ?
            ORDER BY created_at DESC
        """, (project_id,)).fetchall()

    return [
        {
            "id": row["id"],
            "project_id": row["project_id"],
            "results": json.loads(row["results_json"]),
            "created_at": row["created_at"],
        }
        for row in rows
    ]
# --------------------------------------------------
# Inventory and impact assessment endpoints
# --------------------------------------------------

class InventoryCreate(BaseModel):
    project_id: str
    stage: str = "Processing"
    item: str = Field(min_length=1, max_length=200)
    amount: Optional[float] = Field(default=None, ge=0)
    unit: str = "kg"
    category: str = "other"
    source: str = "User input"


@app.post("/api/inventory", status_code=201)
def add_inventory_item(item: InventoryCreate):
    item_id = str(uuid4())

    with get_connection() as connection:
        project = connection.execute(
            "SELECT id FROM projects WHERE id = ?",
            (item.project_id,),
        ).fetchone()

        if project is None:
            raise HTTPException(404, "Project not found")

        connection.execute("""
            INSERT INTO inventory (
                id, project_id, stage, item, amount,
                unit, category, source, estimated, method
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, '')
        """, (
            item_id,
            item.project_id,
            item.stage,
            item.item,
            item.amount,
            item.unit,
            item.category.lower().strip(),
            item.source,
        ))
    
    return {
        "id": item_id,
        "message": "Inventory item saved",
    }
    
@app.put("/api/inventory/{item_id}")
def update_inventory_item(item_id: str, item: InventoryCreate):
    with get_connection() as connection:
        existing = connection.execute(
            "SELECT id FROM inventory WHERE id = ?",
            (item_id,),
        ).fetchone()

        if existing is None:
            raise HTTPException(404, "Inventory item not found")

        connection.execute("""
            UPDATE inventory
            SET stage = ?,
                item = ?,
                amount = ?,
                unit = ?,
                category = ?,
                source = ?
            WHERE id = ?
        """, (
            item.stage,
            item.item,
            item.amount,
            item.unit,
            item.category.lower().strip(),
            item.source,
            item_id,
        ))

    return {
        "id": item_id,
        "message": "Inventory item updated successfully",
    }


@app.delete("/api/inventory/{item_id}")
def delete_inventory_item(item_id: str):
    with get_connection() as connection:
        existing = connection.execute(
            "SELECT id FROM inventory WHERE id = ?",
            (item_id,),
        ).fetchone()

        if existing is None:
            raise HTTPException(404, "Inventory item not found")

        connection.execute(
            "DELETE FROM inventory WHERE id = ?",
            (item_id,),
        )

    return {
        "id": item_id,
        "message": "Inventory item deleted successfully",
    }



@app.post("/api/projects/{project_id}/impact")
def run_impact_assessment(project_id: str):
    with get_connection() as connection:
        project = connection.execute(
            "SELECT * FROM projects WHERE id = ?",
            (project_id,),
        ).fetchone()

        if project is None:
            raise HTTPException(404, "Project not found")

        rows = connection.execute("""
            SELECT * FROM inventory WHERE project_id = ?
        """, (project_id,)).fetchall()

    if not rows:
        raise HTTPException(
            400,
            "Add inventory items before running the assessment",
        )

    result = calculate_impacts([dict(row) for row in rows])
    result["functional_unit"] = project["functional_unit"]
    result["project_id"] = project_id
    result["project_name"] = project["name"]

    analysis_id = str(uuid4())
    created_at = datetime.now(timezone.utc).isoformat()

    with get_connection() as connection:
        connection.execute("""
            INSERT INTO analyses (
                id, project_id, results_json, created_at
            )
            VALUES (?, ?, ?, ?)
        """, (
            analysis_id,
            project_id,
            json.dumps(result),
            created_at,
        ))

    return {
        "analysis_id": analysis_id,
        "created_at": created_at,
        "results": result,
    }


@app.post("/api/projects/{project_id}/impute")
def suggest_missing_values(project_id: str):
    """Suggest values only when comparable inventory data exists."""

    with get_connection() as connection:
        project = connection.execute(
            "SELECT id FROM projects WHERE id = ?",
            (project_id,),
        ).fetchone()

        if project is None:
            raise HTTPException(404, "Project not found")

        rows = connection.execute("""
            SELECT * FROM inventory WHERE project_id = ?
        """, (project_id,)).fetchall()

    inventory = [dict(row) for row in rows]
    suggestions = []

    for row in inventory:
        if row["amount"] is not None:
            continue

        comparable = [
            float(other["amount"])
            for other in inventory
            if other["amount"] is not None
            and other["category"] == row["category"]
            and other["unit"] == row["unit"]
        ]

        if not comparable:
            suggestions.append({
                "inventory_id": row["id"],
                "item": row["item"],
                "status": "requires_user_input",
                "message": (
                    "No comparable observations with matching "
                    "category and unit are available."
                ),
            })
            continue

        # Simple median-based demonstration estimate.
        ordered = sorted(comparable)
        middle = len(ordered) // 2

        if len(ordered) % 2:
            estimate = ordered[middle]
        else:
            estimate = (ordered[middle - 1] + ordered[middle]) / 2

        suggestions.append({
            "inventory_id": row["id"],
            "item": row["item"],
            "suggested_value": estimate,
            "unit": row["unit"],
            "method": "same-project category median",
            "confidence": "unvalidated",
            "source": "Comparable inventory rows in this project",
            "requires_review": True,
        })

    return {
        "project_id": project_id,
        "suggestions": suggestions,
        "message": (
            "Estimates are proposals only. Review before applying."
        ),
    }

@app.get("/api/datasets")
def list_datasets():
    return {
        "data_directory": "DATA",
        "datasets": discover_datasets(),
    }


@app.get("/api/datasets/preview")
def dataset_preview(
    path: str = Query(..., description="Relative path under DATA"),
):
    try:
        return preview_dataset(path)
    except FileNotFoundError:
        raise HTTPException(404, "Dataset not found")
    except ValueError as exc:
        raise HTTPException(400, str(exc))
    except Exception as exc:
        raise HTTPException(
            422,
            f"Could not read dataset: {type(exc).__name__}",
        )

@app.get("/api/datasets/summary")
def dataset_summary():
    datasets = discover_datasets()
    summaries = []

    for dataset in datasets:
        try:
            result = preview_dataset(
                dataset["path"],
                limit=1,
            )

            summaries.append({
                "name": dataset["name"],
                "path": dataset["path"],
                "type": dataset["type"],
                "size_bytes": dataset["size_bytes"],
                "total_rows": result["total_rows"],
                "columns": result["columns"],
                "missing_percent": result["missing_percent"],
            })

        except Exception as exc:
            summaries.append({
                "name": dataset["name"],
                "path": dataset["path"],
                "type": dataset["type"],
                "error": type(exc).__name__,
            })

    return {
        "dataset_count": len(summaries),
        "datasets": summaries,
    }



def build_contribution_chart(title, entries, label_key):
    """Create a compact, printable contribution chart."""
    width, height = 500, 220
    drawing = Drawing(width, height)

    drawing.add(String(
        0, height - 15, title,
        fontName="Helvetica-Bold",
        fontSize=11,
        fillColor=colors.HexColor("#176b37"),
    ))

    cleaned = []
    for entry in entries or []:
        try:
            value = float(entry.get("gwp_kg_co2e", 0) or 0)
        except (TypeError, ValueError):
            continue

        if value >= 0:
            cleaned.append((
                str(entry.get(label_key) or "Unspecified"),
                value,
            ))

    cleaned.sort(key=lambda item: item[1], reverse=True)
    cleaned = cleaned[:6]

    if not cleaned:
        drawing.add(String(
            0, height - 40, "No contribution data available.",
            fontSize=9,
            fillColor=colors.HexColor("#64748b"),
        ))
        return drawing

    max_value = max(value for _, value in cleaned) or 1
    bar_x = 175
    bar_width = 250
    top_y = height - 43
    row_gap = 27
    bar_height = 12

    for index, (label, value) in enumerate(cleaned):
        y = top_y - index * row_gap
        safe_label = label[:27]

        drawing.add(String(
            bar_x - 10, y + 2, safe_label,
            fontSize=8,
            textAnchor="end",
            fillColor=colors.HexColor("#334155"),
        ))

        drawing.add(Rect(
            bar_x, y - 1,
            bar_width, bar_height,
            fillColor=colors.HexColor("#edf2ee"),
            strokeColor=None,
        ))

        actual_width = bar_width * value / max_value
        drawing.add(Rect(
            bar_x, y - 1,
            actual_width, bar_height,
            fillColor=colors.HexColor("#238636"),
            strokeColor=None,
        ))

        drawing.add(String(
            bar_x + bar_width + 8, y + 2,
            f"{value:.3f}",
            fontSize=8,
            fillColor=colors.HexColor("#334155"),
        ))

    drawing.add(String(
        bar_x, 8, "GWP (kg CO2-eq)",
        fontSize=8,
        fillColor=colors.HexColor("#64748b"),
    ))

    return drawing


@app.get("/api/projects/{project_id}/report/pdf")
def download_lca_report(project_id: str):
    import json
    from fastapi import HTTPException

    db = get_connection()
    try:
        project = db.execute(
            "SELECT * FROM projects WHERE id = ?",
            (project_id,),
        ).fetchone()

        if project is None:
            raise HTTPException(404, "Project not found")

        inventory = [
            dict(row) for row in db.execute(
                "SELECT * FROM inventory WHERE project_id = ?",
                (project_id,),
            ).fetchall()
        ]

        analysis = db.execute(
            """SELECT * FROM analyses
               WHERE project_id = ?
               ORDER BY created_at DESC LIMIT 1""",
            (project_id,),
        ).fetchone()

        if analysis is None:
            raise HTTPException(
                400,
                "Run an impact assessment before downloading the report.",
            )

        analysis = dict(analysis)
    finally:
        db.close()

    try:
        results = json.loads(analysis.get("results_json") or "{}")
    except (TypeError, json.JSONDecodeError):
        raise HTTPException(500, "Saved assessment results are invalid.")

    project = dict(project)
    buffer = BytesIO()

    doc = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        rightMargin=17 * mm,
        leftMargin=17 * mm,
        topMargin=24 * mm,
        bottomMargin=20 * mm,
        title=f"LCAi Environmental Assessment - {project.get('name', 'Project')}",
        author="LCAi",
    )

    green = colors.HexColor("#176b37")
    dark = colors.HexColor("#18352a")
    muted = colors.HexColor("#64748b")
    light = colors.HexColor("#f0f7f1")
    orange = colors.HexColor("#fff4e5")
    red = colors.HexColor("#9a3412")

    styles = getSampleStyleSheet()
    styles.add(ParagraphStyle(
        name="ReportTitle",
        parent=styles["Title"],
        fontName="Helvetica-Bold",
        fontSize=24,
        leading=29,
        alignment=TA_LEFT,
        textColor=dark,
        spaceAfter=8,
    ))
    styles.add(ParagraphStyle(
        name="SectionTitle",
        parent=styles["Heading2"],
        fontName="Helvetica-Bold",
        fontSize=14,
        leading=18,
        textColor=green,
        spaceBefore=12,
        spaceAfter=8,
        keepWithNext=True,
    ))
    styles.add(ParagraphStyle(
        name="SubTitle",
        parent=styles["Heading3"],
        fontSize=10,
        leading=13,
        textColor=dark,
        spaceBefore=7,
        spaceAfter=5,
    ))
    styles.add(ParagraphStyle(
        name="ReportBody",
        parent=styles["BodyText"],
        fontSize=8.5,
        leading=12,
        textColor=colors.HexColor("#334155"),
        spaceAfter=5,
    ))
    styles.add(ParagraphStyle(
        name="SmallNote",
        parent=styles["BodyText"],
        fontSize=7.5,
        leading=10,
        textColor=muted,
        spaceAfter=4,
    ))
    styles.add(ParagraphStyle(
        name="TableCell",
        parent=styles["BodyText"],
        fontSize=7.5,
        leading=9,
        wordWrap="CJK",
    ))
    styles.add(ParagraphStyle(
        name="TableHeader",
        parent=styles["BodyText"],
        fontName="Helvetica-Bold",
        fontSize=7.5,
        leading=9,
        textColor=colors.white,
    ))

    def safe(value):
        return html.escape(str(value if value is not None else "—"))

    def cell(value, header=False):
        style = styles["TableHeader"] if header else styles["TableCell"]
        return Paragraph(safe(value), style)

    def styled_table(data, widths, header_color=green):
        table = Table(
            data,
            colWidths=widths,
            repeatRows=1,
            hAlign="LEFT",
        )
        table.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), header_color),
            ("GRID", (0, 0), (-1, -1), 0.35, colors.HexColor("#d7e0da")),
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ("LEFTPADDING", (0, 0), (-1, -1), 6),
            ("RIGHTPADDING", (0, 0), (-1, -1), 6),
            ("TOPPADDING", (0, 0), (-1, -1), 6),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
            ("ROWBACKGROUNDS", (0, 1), (-1, -1), [
                colors.white, light
            ]),
        ]))
        return table

    total_gwp = float(results.get("total_gwp_kg_co2e") or 0)
    included_count = int(results.get("included_count") or 0)
    excluded_count = int(results.get("excluded_count") or 0)
    factor_status = str(results.get("factor_status") or "Not specified")
    warnings = results.get("warnings") or []
    excluded_rows = results.get("excluded_rows") or []

    story = []

    # ---------------------------------------------------------
    # REPORT HEADER AND PROJECT INFORMATION
    # ---------------------------------------------------------
    story.append(Paragraph("LCAi", styles["ReportTitle"]))
    story.append(Paragraph(
        "LIFE CYCLE ASSESSMENT | ENVIRONMENTAL IMPACT REPORT",
        styles["SubTitle"],
    ))
    story.append(Paragraph(
        "A structured summary of the saved project inventory and "
        "the most recently completed impact assessment.",
        styles["ReportBody"],
    ))
    story.append(Spacer(1, 8))

    project_rows = [
        [cell("PROJECT", True), cell("ASSESSMENT DETAILS", True)],
        [
            cell(project.get("name")),
            cell(f"Material: {project.get('material', 'Not specified')}"),
        ],
        [
            cell(f"Project ID: {project.get('id')}"),
            cell(f"Functional unit: {project.get('functional_unit', 'Not specified')}"),
        ],
        [
            cell(f"Generated: {datetime.now().strftime('%d %b %Y, %H:%M')}"),
            cell(f"Assessment date: {analysis.get('created_at', 'Not specified')}"),
        ],
    ]

    story.append(styled_table(project_rows, [85 * mm, 85 * mm]))
    story.append(Spacer(1, 14))

    # ---------------------------------------------------------
    # EXECUTIVE SUMMARY AND KPI CARDS
    # ---------------------------------------------------------
    story.append(Paragraph("01 | Executive Summary", styles["SectionTitle"]))
    story.append(Paragraph(
        f"The saved assessment reports <b>{total_gwp:,.3f} kg CO2-eq</b> "
        f"from {included_count} included inventory record(s). "
        f"{excluded_count} record(s) were excluded by the calculation engine. "
        "This total covers only the inventory entries accepted by the "
        "configured calculation method; it should not be interpreted as a "
        "complete product footprint when relevant inputs are missing.",
        styles["ReportBody"],
    ))

    kpi_data = [[
        cell("TOTAL GWP", True),
        cell("INCLUDED RECORDS", True),
        cell("EXCLUDED RECORDS", True),
    ], [
        cell(f"{total_gwp:,.3f} kg CO2-eq"),
        cell(str(included_count)),
        cell(str(excluded_count)),
    ]]

    kpi_table = Table(kpi_data, colWidths=[56.7 * mm] * 3)
    kpi_table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), dark),
        ("BACKGROUND", (0, 1), (-1, 1), light),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#d7e0da")),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("LEFTPADDING", (0, 0), (-1, -1), 8),
        ("TOPPADDING", (0, 0), (-1, -1), 9),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 9),
    ]))
    story.append(kpi_table)
    story.append(Spacer(1, 10))

    warning_box = Table([[
        Paragraph(
            "<b>PRELIMINARY DEMONSTRATION RESULT</b><br/>"
            "Emission factors are illustrative and unvalidated. Inputs "
            "without configured factors may be excluded. This report is "
            "not a verified cradle-to-gate aluminium footprint and must "
            "not be used for formal environmental claims.",
            styles["ReportBody"],
        )
    ]], colWidths=[170 * mm])
    warning_box.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), orange),
        ("BOX", (0, 0), (-1, -1), 0.8, colors.HexColor("#d97706")),
        ("LEFTPADDING", (0, 0), (-1, -1), 10),
        ("RIGHTPADDING", (0, 0), (-1, -1), 10),
        ("TOPPADDING", (0, 0), (-1, -1), 9),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 9),
    ]))
    story.append(warning_box)

    # ---------------------------------------------------------
    # INVENTORY SUMMARY
    # ---------------------------------------------------------
    story.append(Paragraph("02 | Inventory Summary", styles["SectionTitle"]))
    story.append(Paragraph(
        f"The project currently contains {len(inventory)} saved inventory "
        "record(s). Values below are transcribed from the project database; "
        "they are not independently verified.",
        styles["ReportBody"],
    ))

    inventory_rows = [[
        cell("Life-cycle stage", True),
        cell("Input", True),
        cell("Quantity", True),
        cell("Unit", True),
        cell("Category", True),
        cell("Data source", True),
    ]]

    for row in inventory:
        amount = row.get("amount")
        amount_text = "Missing" if amount is None else str(amount)
        inventory_rows.append([
            cell(row.get("stage")),
            cell(row.get("item")),
            cell(amount_text),
            cell(row.get("unit")),
            cell(row.get("category")),
            cell(row.get("source")),
        ])

    story.append(styled_table(
        inventory_rows,
        [33 * mm, 43 * mm, 20 * mm, 16 * mm, 25 * mm, 33 * mm],
    ))

    # ---------------------------------------------------------
    # CONTRIBUTION ANALYSIS AND CHARTS
    # ---------------------------------------------------------
    story.append(Paragraph("03 | Contribution Analysis", styles["SectionTitle"]))
    story.append(Paragraph(
        "The charts below visualize the contributions returned by the "
        "calculation engine. They include only calculated contributions; "
        "excluded inputs are not represented as zero-emission activities.",
        styles["ReportBody"],
    ))

    stage_contributions = results.get("stage_contributions") or []
    category_contributions = results.get("category_contributions") or []

    story.append(KeepTogether([
        build_contribution_chart(
            "Global Warming Potential by Life-Cycle Stage",
            stage_contributions,
            "stage",
        ),
        Spacer(1, 8),
    ]))

    story.append(KeepTogether([
        build_contribution_chart(
            "Global Warming Potential by Input Category",
            category_contributions,
            "category",
        ),
        Spacer(1, 8),
    ]))

    # Detailed stage table
    story.append(Paragraph("Stage Contribution Details", styles["SubTitle"]))
    stage_rows = [[
        cell("Stage", True),
        cell("GWP (kg CO2-eq)", True),
        cell("Share of calculated total", True),
    ]]

    for item in sorted(
        stage_contributions,
        key=lambda x: float(x.get("gwp_kg_co2e") or 0),
        reverse=True,
    ):
        value = float(item.get("gwp_kg_co2e") or 0)
        share = (value / total_gwp * 100) if total_gwp > 0 else 0
        stage_rows.append([
            cell(item.get("stage")),
            cell(f"{value:,.3f}"),
            cell(f"{share:.1f}%"),
        ])

    if len(stage_rows) == 1:
        stage_rows.append([
            cell("No stage contribution data available"),
            cell("—"),
            cell("—"),
        ])

    story.append(styled_table(
        stage_rows, [65 * mm, 45 * mm, 60 * mm]
    ))

    # ---------------------------------------------------------
    # EXCLUSIONS AND DATA QUALITY
    # ---------------------------------------------------------
    story.append(Paragraph("04 | Coverage and Exclusions", styles["SectionTitle"]))
    story.append(Paragraph(
        f"The assessment engine included {included_count} record(s) and "
        f"excluded {excluded_count}. An excluded input can represent a "
        "material or process that is relevant to the product footprint. "
        "Therefore, exclusion must not be interpreted as zero impact.",
        styles["ReportBody"],
    ))

    if excluded_rows:
        exclusion_data = [[cell("Excluded input", True), cell("Reason", True)]]
        for item in excluded_rows:
            exclusion_data.append([
                cell(item.get("item", "Unknown input")),
                cell(item.get("reason", "Reason not specified")),
            ])
        story.append(styled_table(exclusion_data, [60 * mm, 110 * mm]))
    else:
        story.append(Paragraph(
            "No inventory records were excluded by the current calculation.",
            styles["ReportBody"],
        ))

    story.append(Paragraph("Data Quality and Warnings", styles["SubTitle"]))
    story.append(Paragraph(
        f"<b>Factor status:</b> {safe(factor_status)}",
        styles["ReportBody"],
    ))

    if warnings:
        for warning in warnings:
            story.append(Paragraph(
                "• " + safe(warning),
                styles["ReportBody"],
            ))
    else:
        story.append(Paragraph(
            "The calculation engine returned no additional warnings. "
            "This does not independently establish data quality or completeness.",
            styles["ReportBody"],
        ))

    # ---------------------------------------------------------
    # METHOD AND LIMITATIONS
    # ---------------------------------------------------------
    story.append(Paragraph("05 | Methodology and Limitations", styles["SectionTitle"]))
    story.append(Paragraph(
        f"<b>Calculation method:</b> {safe(results.get('method', 'Not specified'))}",
        styles["ReportBody"],
    ))
    story.append(Paragraph(
        "The reported GWP is the sum of inventory amounts multiplied by "
        "the factors configured in the current calculation engine. Only "
        "supported categories and compatible units can contribute to the "
        "calculated total. Results depend on input accuracy, factor selection, "
        "geographic and temporal representativeness, allocation choices, and "
        "system-boundary completeness.",
        styles["ReportBody"],
    ))
    story.append(Paragraph(
        "The historical global primary-aluminium benchmark displayed in the "
        "application is a separate reference value. It is not substituted "
        "for missing inventory factors and is not directly comparable to an "
        "electricity-only result. Any numerical comparison requires aligned "
        "functional units, boundaries, geography, technology, and methodology.",
        styles["ReportBody"],
    ))
    story.append(Paragraph(
        "This document is a prototype assessment report. Before using results "
        "for decisions or external claims, verify all factors against traceable "
        "sources, validate units and quantities, document assumptions and "
        "cut-offs, assess data quality, and review the study against the "
        "applicable LCA methodology.",
        styles["ReportBody"],
    ))

    # ---------------------------------------------------------
    # PAGE HEADER / FOOTER
    # ---------------------------------------------------------
    def draw_page(canvas, document):
        canvas.saveState()
        page_width, page_height = A4

        canvas.setStrokeColor(colors.HexColor("#d7e0da"))
        canvas.setLineWidth(0.5)
        canvas.line(
            document.leftMargin,
            page_height - 15 * mm,
            page_width - document.rightMargin,
            page_height - 15 * mm,
        )
        canvas.setFont("Helvetica-Bold", 8)
        canvas.setFillColor(green)
        canvas.drawString(
            document.leftMargin,
            page_height - 11 * mm,
            "LCAi | ENVIRONMENTAL ASSESSMENT",
        )

        canvas.setStrokeColor(colors.HexColor("#d7e0da"))
        canvas.line(
            document.leftMargin,
            14 * mm,
            page_width - document.rightMargin,
            14 * mm,
        )
        canvas.setFont("Helvetica", 7)
        canvas.setFillColor(muted)
        canvas.drawString(
            document.leftMargin,
            9 * mm,
            "Preliminary report | Illustrative factors are not validated",
        )
        canvas.drawRightString(
            page_width - document.rightMargin,
            9 * mm,
            f"Page {document.page}",
        )
        canvas.restoreState()

    doc.build(story, onFirstPage=draw_page, onLaterPages=draw_page)
    buffer.seek(0)

    safe_name = "".join(
        char if char.isalnum() or char in "-_" else "_"
        for char in str(project.get("name") or "LCAi_Project")
    )

    return StreamingResponse(
        buffer,
        media_type="application/pdf",
        headers={
            "Content-Disposition": (
                f'attachment; filename="{safe_name}_LCA_Report.pdf"'
            )
        },
    )



@app.get("/api/benchmarks/aluminium")
def get_aluminium_benchmark():
    return {
        "material": "Primary aluminium",
        "value": 16.0921,
        "unit": "tonnes CO2-eq per tonne of primary aluminium",
        "year": "2018–2019",
        "geography": "Global industry",
        "boundary": "Cradle to gate",
        "source": (
            "International Aluminium Institute (IAI), "
            "GHG Emission Data for Aluminium Sector, "
            "Per Tonne Primary Emissions worksheet"
        ),
        "source_workbook_date": "2021-06-04",
        "status": "Historical industry benchmark; not an India-specific factor",
        "use": "Comparison only; not automatically applied to inventory calculations",
    }
