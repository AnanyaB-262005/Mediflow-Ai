
import unittest
import pandas as pd
import json
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
OUTPUT_DIR = BASE_DIR / "output"


class TestETLPipeline(unittest.TestCase):

    @classmethod
    def setUpClass(cls):

        cls.cleaned = pd.read_csv(
            OUTPUT_DIR / "cleaned_appointments.csv"
        )

        with open(
            OUTPUT_DIR / "data_quality_report.json"
        ) as file:
            cls.report = json.load(file)

    # Test 1: Record count consistency
    def test_record_count(self):

        self.assertEqual(
            len(self.cleaned),
            self.report["cleaned_records"]
        )

        self.assertEqual(
            self.report["source_records"],
            len(self.cleaned)
            + self.report["rejected_records"]
        )

    # Test 2: Required fields
    def test_missing_values(self):

        required = [
            "specialty",
            "appointment_date",
            "appointment_time",
            "status"
        ]

        self.assertEqual(
            self.cleaned[required].isnull().sum().sum(),
            0
        )

    # Test 3: Date format validation
    def test_date_format(self):

        dates = pd.to_datetime(
            self.cleaned["appointment_date"],
            format="%Y-%m-%d",
            errors="coerce"
        )

        self.assertEqual(dates.isna().sum(), 0)

    # Test 4: Time format validation
    def test_time_format(self):

        times = pd.to_datetime(
            self.cleaned["appointment_time"],
            format="%H:%M:%S",
            errors="coerce"
        )

        self.assertEqual(times.isna().sum(), 0)

    # Test 5: Daily aggregation
    def test_daily_summary(self):

        daily = pd.read_csv(
            OUTPUT_DIR / "daily_summary.csv"
        )

        self.assertEqual(
            daily["total_appointments"].sum(),
            len(self.cleaned)
        )

    # Test 6: Department aggregation
    def test_department_summary(self):

        departments = pd.read_csv(
            OUTPUT_DIR / "department_summary.csv"
        )

        self.assertEqual(
            departments["total_appointments"].sum(),
            len(self.cleaned)
        )

    # Test 7: Attendance validation
    def test_attendance_status(self):

        self.assertTrue(
            self.cleaned["status"].isin(
                ["Attended", "No-show"]
            ).all()
        )

        attended = (
            self.cleaned["status"] == "Attended"
        ).sum()

        no_show = (
            self.cleaned["status"] == "No-show"
        ).sum()

        self.assertEqual(
            attended,
            self.report["attended_records"]
        )

        self.assertEqual(
            no_show,
            self.report["no_show_records"]
        )

    # Test 8: Hourly aggregation
    def test_hourly_summary(self):

        hourly = pd.read_csv(
            OUTPUT_DIR / "hourly_summary.csv"
        )

        self.assertEqual(
            hourly["total_appointments"].sum(),
            len(self.cleaned)
        )


if __name__ == "__main__":
    unittest.main(verbosity=2)
