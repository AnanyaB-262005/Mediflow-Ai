import React from "react";
import Analytics from "./Analytics";
import HistoricalAnalytics from "../components/HistoricalAnalytics";

export default function AnalyticsWithHistory() {
  return (
    <div className="space-y-6">
      <Analytics />
      <HistoricalAnalytics />
    </div>
  );
}