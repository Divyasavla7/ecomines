
"""
EcoMines LCA calculation engine.

DEMO FACTORS ARE ILLUSTRATIVE, NOT VERIFIED INDUSTRIAL FACTORS.
Do not present the resulting values as validated LCA results.
"""

from typing import Any


# Illustrative values for a demonstration only.
# Factor units are kg CO2-equivalent per unit of activity.
DEMO_FACTORS = {
    "electricity": {
        "unit": "kWh",
        "factor": 0.70,
        "source": "Illustrative demonstration factor",
    },
    "diesel": {
        "unit": "L",
        "factor": 2.68,
        "source": "Illustrative demonstration factor",
    },
    "transport": {
        "unit": "tkm",
        "factor": 0.10,
        "source": "Illustrative demonstration factor",
    },
}


def calculate_impacts(inventory: list[dict[str, Any]]) -> dict:
    """Calculate screening GWP for supported inventory rows."""

    total_gwp = 0.0
    included_rows = []
    excluded_rows = []
    stage_totals: dict[str, float] = {}
    category_totals: dict[str, float] = {}

    for row in inventory:
        item_name = row.get("item", "Unknown")
        category = str(row.get("category", "")).lower().strip()
        stage = str(row.get("stage") or "Unspecified")
        amount = row.get("amount")
        unit = str(row.get("unit") or "").strip()

        if amount is None:
            excluded_rows.append({
                "item": item_name,
                "reason": "Missing quantity",
            })
            continue

        try:
            amount = float(amount)
        except (TypeError, ValueError):
            excluded_rows.append({
                "item": item_name,
                "reason": "Quantity is not numeric",
            })
            continue

        if amount < 0:
            excluded_rows.append({
                "item": item_name,
                "reason": "Negative quantity is unsupported",
            })
            continue

        factor_info = DEMO_FACTORS.get(category)

        if factor_info is None:
            excluded_rows.append({
                "item": item_name,
                "reason": (
                    "No configured GWP factor for this category"
                ),
            })
            continue

        expected_unit = factor_info["unit"]

        if unit.lower() != expected_unit.lower():
            excluded_rows.append({
                "item": item_name,
                "reason": (
                    f"Unit mismatch: expected {expected_unit}, "
                    f"received {unit or 'unspecified'}"
                ),
            })
            continue

        factor = factor_info["factor"]
        emissions = amount * factor

        total_gwp += emissions
        stage_totals[stage] = (
            stage_totals.get(stage, 0.0) + emissions
        )
        category_totals[category] = (
            category_totals.get(category, 0.0) + emissions
        )

        included_rows.append({
            "item": item_name,
            "stage": stage,
            "category": category,
            "amount": amount,
            "unit": unit,
            "emission_factor": factor,
            "emission_factor_unit": (
                f"kg CO2-eq/{expected_unit}"
            ),
            "factor_source": factor_info["source"],
            "gwp_kg_co2e": round(emissions, 6),
        })

    stage_contributions = [
        {
            "stage": stage,
            "gwp_kg_co2e": round(value, 6),
            "contribution_percent": round(
                value / total_gwp * 100, 2
            ) if total_gwp else 0,
        }
        for stage, value in sorted(
            stage_totals.items(),
            key=lambda entry: entry[1],
            reverse=True,
        )
    ]

    category_contributions = [
        {
            "category": category,
            "gwp_kg_co2e": round(value, 6),
            "contribution_percent": round(
                value / total_gwp * 100, 2
            ) if total_gwp else 0,
        }
        for category, value in sorted(
            category_totals.items(),
            key=lambda entry: entry[1],
            reverse=True,
        )
    ]

    return {
        "total_gwp_kg_co2e": round(total_gwp, 6),
        "functional_unit": None,
        "method": "Illustrative screening calculation",
        "factor_status": "DEMO_FACTORS_NOT_VALIDATED",
        "included_count": len(included_rows),
        "excluded_count": len(excluded_rows),
        "included_rows": included_rows,
        "excluded_rows": excluded_rows,
        "stage_contributions": stage_contributions,
        "category_contributions": category_contributions,
        "warnings": [
            "All configured factors are illustrative demonstration values.",
            "Results are not verified or independently validated LCA results.",
            "Only rows with supported categories and matching units are included.",
            "Confirm the functional unit, system boundary, and factor sources.",
            "Energy, water, and waste impacts are not calculated by this GWP engine.",
        ],
    }
