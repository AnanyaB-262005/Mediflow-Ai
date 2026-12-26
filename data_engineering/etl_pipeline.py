
import pandas as pd
from pathlib import Path
import json

# File locations
BASE_DIR = Path(__file__).resolve().parent
DATA_PATH = BASE_DIR / "data" / "medical-appointments-no-show-en.csv"
OUTPUT_DIR = BASE_DIR / "output"

OUTPUT_DIR.mkdir(exist_ok=True)

print("=" * 60)
print("MEDIFLOW AI - ETL PIPELINE")
print("=" * 60)

# ========================================
# 1. EXTRACT DATA
# ========================================

df = pd.read_csv(DATA_PATH, sep=None, engine="python")

original_count = len(df)

print("\nTotal records:", original_count)
print("Total columns:", len(df.columns))

# ========================================
# 2. STANDARDIZE COLUMN NAMES
# ========================================

df.columns = (
    df.columns.str.strip()
    .str.lower()
    .str.replace(r"[^a-z0-9]+", "_", regex=True)
    .str.strip("_")
)

df = df.rename(columns={"no_show": "noshow"})

required_columns = [
    "specialty",
    "appointment_date",
    "appointment_time",
    "noshow"
]

for column in required_columns:
    if column not in df.columns:
        raise ValueError(f"Missing column: {column}")

# ========================================
# 3. DUPLICATE DETECTION
# ========================================

duplicate_count = int(df.duplicated().sum())

df["potential_duplicate"] = df.duplicated(keep=False)

print("\nPotential duplicates:", duplicate_count)

# ========================================
# 4. MISSING VALUE DETECTION
# ========================================

missing_before = int(
    df[required_columns].isna().sum().sum()
)

cleaned = df[
    required_columns + ["potential_duplicate"]
].copy()

# ========================================
# 5. SPECIALTY DATA CLEANING
# ========================================

# Preserve original specialty name
cleaned["original_specialty"] = cleaned["specialty"]

cleaned["specialty"] = (
    cleaned["specialty"]
    .astype("string")
    .str.strip()
    .str.lower()
    .replace("", pd.NA)
)

missing_specialty_count = int(
    cleaned["specialty"].isna().sum()
)

# Flag missing specialties
cleaned["specialty_missing"] = (
    cleaned["specialty"].isna()
)

# Standardize known specialty names
specialty_mapping = {
    "speech therapy": "Speech Therapy",
    "psychotherapy": "Psychotherapy",
    "physiotherapy": "Physiotherapy",
    "occupational therapy": "Occupational Therapy",
    "pedagogo": "Pedagogy",
    "sem especialidade": "No Specialty",
    "enf": "ENF",
    "assist": "ASSIST"
}

cleaned["specialty"] = (
    cleaned["specialty"]
    .replace(specialty_mapping)
    .fillna("Unknown Specialty")
)

print("\nSPECIALTY CLEANING COMPLETED")
print("Missing specialties labeled as Unknown:",
      missing_specialty_count)

# ========================================
# 6. ATTENDANCE TRANSFORMATION
# ========================================

cleaned["noshow"] = (
    cleaned["noshow"]
    .astype("string")
    .str.strip()
    .str.lower()
)

cleaned["status"] = cleaned["noshow"].map({
    "yes": "No-show",
    "no": "Attended"
})

# ========================================
# 7. DATE TRANSFORMATION
# ========================================

cleaned["appointment_date"] = pd.to_datetime(
    cleaned["appointment_date"],
    format="%d/%m/%Y",
    errors="coerce"
)

# ========================================
# 8. TIME TRANSFORMATION
# ========================================

time_text = (
    cleaned["appointment_time"]
    .astype("string")
    .str.strip()
)

parsed_time = pd.to_datetime(
    time_text,
    format="%H:%M",
    errors="coerce"
)

for fmt in [
    "%H:%M:%S",
    "%I:%M %p",
    "%I:%M:%S %p"
]:
    parsed_time = parsed_time.fillna(
        pd.to_datetime(
            time_text,
            format=fmt,
            errors="coerce"
        )
    )

cleaned["appointment_time"] = (
    parsed_time.dt.strftime("%H:%M:%S")
)

# ========================================
# 9. INVALID RECORD DETECTION
# ========================================

validation_columns = [
    "appointment_date",
    "appointment_time",
    "status"
]

valid = cleaned[validation_columns].notna().all(axis=1)

rejected_count = int((~valid).sum())

rejected_records = []

for index in cleaned.index[~valid]:

    reasons = [
        column
        for column in validation_columns
        if pd.isna(cleaned.loc[index, column])
    ]

    rejected_records.append({
        "source_record": int(index) + 1,
        "reason": "Missing or invalid: " + ", ".join(reasons)
    })

rejected_df = pd.DataFrame(
    rejected_records,
    columns=["source_record", "reason"]
)

cleaned = cleaned.loc[valid].copy()

if cleaned.empty:
    raise ValueError("No valid appointment records found.")

# ========================================
# 10. FEATURE ENGINEERING
# ========================================

cleaned["day_of_week"] = (
    cleaned["appointment_date"].dt.day_name()
)

cleaned["month"] = (
    cleaned["appointment_date"].dt.month
)

cleaned["year"] = (
    cleaned["appointment_date"].dt.year
)

cleaned["hour"] = (
    cleaned["appointment_time"]
    .str.slice(0, 2)
    .astype(int)
)

cleaned["no_show_flag"] = (
    cleaned["status"] == "No-show"
).astype(int)

# ========================================
# 11. DAILY AGGREGATION
# ========================================

daily_summary = (
    cleaned.groupby("appointment_date")
    .size()
    .reset_index(name="total_appointments")
)

# ========================================
# 12. DEPARTMENT AGGREGATION
# ========================================

department_summary = (
    cleaned.groupby("specialty")
    .size()
    .reset_index(name="total_appointments")
    .sort_values("total_appointments", ascending=False)
)

# ========================================
# 13. ATTENDANCE AGGREGATION
# ========================================

attendance_summary = (
    cleaned.groupby(["specialty", "status"])
    .size()
    .reset_index(name="total_appointments")
)

# ========================================
# 14. HOURLY AGGREGATION
# ========================================

hourly_summary = (
    cleaned.groupby("hour")
    .size()
    .reset_index(name="total_appointments")
)

# ========================================
# 15. DATA CONSISTENCY CHECKS
# ========================================

assert original_count == len(cleaned) + rejected_count

for summary in [
    daily_summary,
    department_summary,
    attendance_summary,
    hourly_summary
]:
    assert summary["total_appointments"].sum() == len(cleaned)

# ========================================
# 16. DATA QUALITY REPORT
# ========================================

quality_report = {
    "source": "Mendeley Medical Appointments No-Show",
    "source_records": original_count,
    "potential_duplicate_records": duplicate_count,
    "missing_required_values_before": missing_before,
    "missing_specialties_labeled": missing_specialty_count,
    "rejected_records": rejected_count,
    "cleaned_records": len(cleaned),
    "duplicates_removed": 0,
    "attended_records": int(
        (cleaned["status"] == "Attended").sum()
    ),
    "no_show_records": int(
        (cleaned["status"] == "No-show").sum()
    ),
    "no_show_percentage": round(
        float(cleaned["no_show_flag"].mean()) * 100, 2
    ),
    "data_retention_percentage": round(
        len(cleaned) / original_count * 100, 2
    ),
    "data_consistency_check": "Passed"
}

# ========================================
# 17. LOAD - EXPORT ALL OUTPUT FILES
# ========================================

outputs = {
    "cleaned_appointments.csv": cleaned,
    "daily_summary.csv": daily_summary,
    "department_summary.csv": department_summary,
    "attendance_summary.csv": attendance_summary,
    "hourly_summary.csv": hourly_summary,
    "rejected_records.csv": rejected_df
}

for filename, dataframe in outputs.items():
    dataframe.to_csv(
        OUTPUT_DIR / filename,
        index=False
    )

with open(
    OUTPUT_DIR / "data_quality_report.json", "w"
) as file:
    json.dump(quality_report, file, indent=4)

# ========================================
# FINAL RESULTS
# ========================================

print("\nDEPARTMENT SUMMARY")
print(department_summary.to_string(index=False))

print("\n" + "=" * 60)
print("ETL PIPELINE COMPLETED SUCCESSFULLY")
print("=" * 60)

print(json.dumps(quality_report, indent=4))

print("\nAll output files generated successfully!")
print("Output folder:", OUTPUT_DIR)
