
import pandas as pd
import json
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
OUTPUT_DIR = BASE_DIR / "output"

# Read data quality report
with open(
    OUTPUT_DIR / "data_quality_report.json"
) as file:
    quality_report = json.load(file)

# Read processed statistics
daily = pd.read_csv(OUTPUT_DIR / "daily_summary.csv")
department = pd.read_csv(OUTPUT_DIR / "department_summary.csv")
attendance = pd.read_csv(OUTPUT_DIR / "attendance_summary.csv")
hourly = pd.read_csv(OUTPUT_DIR / "hourly_summary.csv")

# Combine data for frontend
dashboard_data = {
    "source": "Mendeley Medical Appointments No-Show",
    "quality_report": quality_report,
    "daily_appointments": daily.to_dict(orient="records"),
    "department_appointments": department.to_dict(orient="records"),
    "attendance_summary": attendance.to_dict(orient="records"),
    "hourly_appointments": hourly.to_dict(orient="records")
}

# Save dashboard JSON
file_path = OUTPUT_DIR / "dashboard_data.json"

with open(file_path, "w", encoding="utf-8") as file:
    json.dump(dashboard_data, file, indent=4)

print("Dashboard data exported successfully!")
print("File location:", file_path)
