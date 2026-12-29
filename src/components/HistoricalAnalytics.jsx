
import React, { useEffect, useState } from "react";
import {
  Database,
  FileCheck,
  Copy,
  CheckCircle
} from "lucide-react";

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
  LineChart,
  Line
} from "recharts";

export default function HistoricalAnalytics() {

  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {

    fetch(`${import.meta.env.BASE_URL}mediflow-analytics.json`)
      .then((response) => {

        if (!response.ok) {
          throw new Error("Analytics data unavailable");
        }

        return response.json();
      })
      .then(setData)
      .catch(() => {
        setError(
          "Run the ETL pipeline and export the dashboard data first."
        );
      });

  }, []);

  if (error) {
    return (
      <div className="p-5 rounded-xl bg-red-50 text-red-700">
        {error}
      </div>
    );
  }

  if (!data) {
    return <div className="p-5">Loading historical analytics...</div>;
  }

  const report = data.quality_report;

  const attendance = [
    {
      name: "Attended",
      value: report.attended_records
    },
    {
      name: "No-show",
      value: report.no_show_records
    }
  ];

  const monthly = Object.entries(
    data.daily_appointments.reduce((result, row) => {

      const month = row.appointment_date.slice(0, 7);

      result[month] =
        (result[month] || 0) + row.total_appointments;

      return result;

    }, {})
  )
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, total]) => ({
      month,
      total
    }));

  const cards = [
    {
      label: "Source Appointments",
      value: report.source_records.toLocaleString(),
      icon: Database
    },
    {
      label: "Processed Records",
      value: report.cleaned_records.toLocaleString(),
      icon: FileCheck
    },
    {
      label: "Potential Duplicates",
      value: report.potential_duplicate_records.toLocaleString(),
      icon: Copy
    },
    {
      label: "Data Retention",
      value: `${report.data_retention_percentage}%`,
      icon: CheckCircle
    }
  ];

  return (

    <section className="space-y-6 py-6">

      <div>
        <h2 className="text-2xl font-bold text-slate-800">
          Historical Appointment Analytics
        </h2>

        <p className="text-sm text-slate-500 mt-1">
          Mendeley rehabilitation centre dataset, Brazil.
          Historical records from 2016–2022.
        </p>
      </div>

      {/* Summary cards */}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">

        {cards.map((card) => {

          const Icon = card.icon;

          return (
            <div
              key={card.label}
              className="bg-white border rounded-xl p-5 shadow-sm"
            >
              <Icon className="text-teal-600 w-6 h-6 mb-3" />

              <p className="text-sm text-slate-500">
                {card.label}
              </p>

              <p className="text-2xl font-bold text-slate-800 mt-1">
                {card.value}
              </p>
            </div>
          );

        })}

      </div>

      {/* Monthly appointment trend */}

      <div className="bg-white border rounded-xl p-5 shadow-sm">

        <h3 className="font-semibold mb-5">
          Monthly Appointment Trends
        </h3>

        <ResponsiveContainer width="100%" height={300}>

          <LineChart data={monthly}>

            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="month" minTickGap={30} />
            <YAxis />
            <Tooltip />

            <Line
              type="monotone"
              dataKey="total"
              name="Appointments"
              stroke="#0d9488"
              strokeWidth={3}
              dot={false}
            />

          </LineChart>

        </ResponsiveContainer>

      </div>

      {/* Specialty and attendance charts */}

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">

        <div className="bg-white border rounded-xl p-5 shadow-sm">

          <h3 className="font-semibold mb-5">
            Specialty-wise Appointments
          </h3>

          <ResponsiveContainer width="100%" height={340}>

            <BarChart
              data={data.department_appointments}
              layout="vertical"
            >

              <CartesianGrid strokeDasharray="3 3" />

              <XAxis type="number" />

              <YAxis
                type="category"
                dataKey="specialty"
                width={145}
                tick={{ fontSize: 11 }}
              />

              <Tooltip />

              <Bar
                dataKey="total_appointments"
                name="Appointments"
                fill="#0d9488"
                radius={[0, 5, 5, 0]}
              />

            </BarChart>

          </ResponsiveContainer>

        </div>

        <div className="bg-white border rounded-xl p-5 shadow-sm">

          <h3 className="font-semibold mb-5">
            Appointment Attendance
          </h3>

          <ResponsiveContainer width="100%" height={300}>

            <PieChart>

              <Pie
                data={attendance}
                dataKey="value"
                nameKey="name"
                innerRadius={55}
                outerRadius={95}
                label
              >

                <Cell fill="#16a34a" />
                <Cell fill="#f97316" />

              </Pie>

              <Tooltip />
              <Legend />

            </PieChart>

          </ResponsiveContainer>

          <p className="text-center font-semibold">
            No-show rate: {report.no_show_percentage}%
          </p>

        </div>

      </div>

      {/* Peak appointment hours */}

      <div className="bg-white border rounded-xl p-5 shadow-sm">

        <h3 className="font-semibold mb-5">
          Appointment Demand by Hour
        </h3>

        <ResponsiveContainer width="100%" height={280}>

          <BarChart data={data.hourly_appointments}>

            <CartesianGrid strokeDasharray="3 3" />

            <XAxis
              dataKey="hour"
              tickFormatter={(hour) => `${hour}:00`}
            />

            <YAxis />
            <Tooltip />

            <Bar
              dataKey="total_appointments"
              name="Appointments"
              fill="#2563eb"
              radius={[5, 5, 0, 0]}
            />

          </BarChart>

        </ResponsiveContainer>

      </div>

      {/* Data quality report */}

      <div className="bg-white border rounded-xl p-5 shadow-sm">

        <h3 className="font-semibold mb-4">
          ETL Data Quality Report
        </h3>

        <div className="space-y-3 text-sm">

          <p>
            Rejected records: {report.rejected_records}
          </p>

          <p>
            Missing specialties labeled: {report.missing_specialties_labeled}
          </p>

          <p>
            Duplicate records removed: {report.duplicates_removed}
          </p>

          <p className="font-semibold text-green-700">
            Data consistency: {report.data_consistency_check}
          </p>

          <p className="text-slate-500">
            Potential duplicates are flagged, not automatically deleted.
            Unknown specialties are not assigned fabricated departments.
          </p>

        </div>

      </div>

    </section>

  );
}
