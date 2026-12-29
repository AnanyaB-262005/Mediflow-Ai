import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ClipboardList,
  Database,
  Download,
  Eye,
  FileDown,
  FileSpreadsheet,
  FileText,
  History,
  Printer,
  ShieldCheck,
  Sparkles,
  UploadCloud,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useClinic } from '../context/ClinicContext';
import {
  DEPARTMENTS,
  getCleanCsvTemplateText,
  getSampleCsvText,
} from '../data/mockClinicData';
import { clinicApi } from '../services/apiClient';
import {
  addDaysToDate,
  downloadCsvFile,
  formatDisplayDate,
  formatTime12h,
  getClinicTodayIST,
} from '../utils/clinicHelpers';
import Modal from '../components/ui/Modal';
import StatusBadge from '../components/ui/StatusBadge';

const PIPELINE_STEPS = [
  'Upload',
  'Validate',
  'Clean',
  'Transform',
  'Aggregate',
  'Complete',
];

function triggerTextDownload(text, filename, mime = 'text/csv;charset=utf-8;') {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export default function Reports() {
  const {
    clinicToday,
    appointments,
    patients,
    doctors,
    csvLogs,
    previewCsv,
    commitCsvImport,
    backendStatus,
    addToast,
  } = useClinic();
  const todayDate = clinicToday || getClinicTodayIST();

  const [dragging, setDragging] = useState(false);
  const [stagedFile, setStagedFile] = useState(null);
  const [allowNewPatients, setAllowNewPatients] = useState(false);
  const [pipelineStage, setPipelineStage] = useState(0);
  const [importing, setImporting] = useState(false);
  const [previewTab, setPreviewTab] = useState('valid'); // 'valid' | 'invalid' | 'duplicates'
  const [lastImportSummary, setLastImportSummary] = useState(null);
  const [aggregates, setAggregates] = useState(null);
  const fileInputRef = useRef(null);

  // Report Generator controls
  const [reportType, setReportType] = useState('daily');
  const [fromDate, setFromDate] = useState(() => addDaysToDate(getClinicTodayIST(), -14));
  const [toDate, setToDate] = useState(() => addDaysToDate(getClinicTodayIST(), 6));
  const [filterEntity, setFilterEntity] = useState('All');
  const [previewModalOpen, setPreviewModalOpen] = useState(false);
  const [generatingReport, setGeneratingReport] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [backendReport, setBackendReport] = useState(null);
  const [reportHistory, setReportHistory] = useState([]);

  const loadBackendMetadata = useCallback(async () => {
    if (backendStatus !== 'connected') return;
    try {
      const [aggRes, histRes] = await Promise.all([
        clinicApi.getPipelineAggregates(),
        clinicApi.getReportHistory(),
      ]);
      setAggregates(aggRes);
      setReportHistory(histRes.reports || []);
    } catch {
      // ignore fallback
    }
  }, [backendStatus]);

  useEffect(() => {
    loadBackendMetadata();
  }, [loadBackendMetadata, appointments]);

  const stageCsvData = async (text, fileName, overrideAllowNew = allowNewPatients) => {
    setPipelineStage(2);
    const preview = await previewCsv(text, overrideAllowNew);
    setStagedFile({ fileName, rawText: text, preview });
    setPreviewTab(
      preview?.error
        ? 'valid'
        : preview?.validRows?.length > 0
        ? 'valid'
        : preview?.invalidRows?.length > 0
        ? 'invalid'
        : 'duplicates'
    );
    setPipelineStage(preview?.error ? 1 : 5);
  };

  const handleToggleAllowNewPatients = async (checked) => {
    setAllowNewPatients(checked);
    if (stagedFile?.rawText) {
      await stageCsvData(stagedFile.rawText, stagedFile.fileName, checked);
    }
  };

  const handleFile = (file) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      stageCsvData(String(ev.target?.result || ''), file.name);
    };
    reader.readAsText(file);
  };

  const handleConfirmImport = async () => {
    if (!stagedFile || stagedFile.preview.error) return;
    setImporting(true);
    try {
      const res = await commitCsvImport(stagedFile.preview, stagedFile.fileName, allowNewPatients);
      if (res) {
        setLastImportSummary(
          res.summary || {
            fileName: stagedFile.fileName,
            importedAt: todayDate,
            uploadedRows: stagedFile.preview.totalRows,
            importedRows: stagedFile.preview.validRows.length,
            duplicateRows: stagedFile.preview.duplicateRows.length,
            invalidRows: stagedFile.preview.invalidRows.length,
            rejectedRows:
              stagedFile.preview.invalidRows.length +
              stagedFile.preview.duplicateRows.length,
            importSummaryCsv: stagedFile.preview.importSummaryCsv || '',
          }
        );
        setPipelineStage(6);
        setStagedFile(null);
        await loadBackendMetadata();
      }
    } finally {
      setImporting(false);
    }
  };

  const localReportData = useMemo(() => {
    const inRange = appointments.filter(
      (a) => (!fromDate || a.date >= fromDate) && (!toDate || a.date <= toDate)
    );
    const scoped =
      reportType === 'daily'
        ? appointments.filter((a) => a.date === (fromDate || todayDate))
        : reportType === 'doctor' && filterEntity !== 'All'
        ? inRange.filter((a) => a.doctorId === filterEntity)
        : reportType === 'department' && filterEntity !== 'All'
        ? inRange.filter((a) => a.department === filterEntity)
        : inRange;

    const comp = scoped.filter((a) => a.status === 'Completed').length;
    const canc = scoped.filter((a) => a.status === 'Cancelled').length;
    const miss = scoped.filter((a) => a.status === 'Missed').length;
    const upc = scoped.filter((a) =>
      ['Booked', 'Confirmed', 'Pending'].includes(a.status)
    ).length;

    const rows = scoped.slice(0, 30).map((a) => {
      const p = patients.find((pt) => pt.id === a.patientId);
      const d = doctors.find((dc) => dc.id === a.doctorId);
      return [
        `${a.date} ${formatTime12h(a.time)}`,
        p?.code || a.patientId,
        d?.name || a.doctorId,
        a.department,
        a.status,
      ];
    });

    return {
      reportType,
      title: `${reportType.charAt(0).toUpperCase() + reportType.slice(1)} Operational Report`,
      generatedAt: `${todayDate} IST`,
      reportingPeriod: `${fromDate || todayDate} to ${toDate || todayDate} (IST)`,
      aiMode: 'rule_based_fallback',
      aiModeLabel: 'Rule-Based Summary Fallback (Local State)',
      executiveSummary: `[Rule-Based Summary] Generated from ${scoped.length} local clinic records (${comp} completed, ${upc} upcoming, ${canc} cancelled, ${miss} missed).`,
      headers: ['Date & Time', 'Patient Code', 'Doctor', 'Department', 'Status'],
      rows,
      summary: {
        total: scoped.length,
        completed: comp,
        cancelled: canc,
        noShowCount: miss,
        upcoming: upc,
        fulfillmentRatePct: comp + miss > 0 ? Math.round((comp / (comp + miss)) * 100) : 100,
      },
      observations: [
        `${scoped.length} appointment(s) evaluated across selected scope.`,
      ],
      recommendations: [
        'Use in-app reminders for upcoming long-lead and late-afternoon bookings.',
      ],
      departmentBreakdown: [],
      filename: `mediflow_${reportType}_${todayDate}.csv`,
    };
  }, [reportType, fromDate, toDate, filterEntity, appointments, patients, doctors, todayDate]);

  const handleOpenReportPreview = async () => {
    setGeneratingReport(true);
    try {
      if (backendStatus === 'connected') {
        try {
          const rep = await clinicApi.generateReport({
            type: reportType,
            fromDate: reportType === 'daily' ? todayDate : fromDate,
            toDate,
            entity: filterEntity,
            save: true,
          });
          setBackendReport(rep);
          setPreviewModalOpen(true);
          await loadBackendMetadata();
          return;
        } catch (err) {
          addToast(err.message || 'Falling back to local report preview.', 'warning');
        }
      }
      setBackendReport(null);
      setPreviewModalOpen(true);
    } finally {
      setGeneratingReport(false);
    }
  };

  const handleOpenSavedReport = async (savedId) => {
    try {
      const res = await clinicApi.getReportHistoryItem(savedId);
      if (res?.report) {
        setBackendReport(res.report);
        setReportType(res.reportType || 'daily');
        setFilterEntity(res.filterEntity || 'All');
        setPreviewModalOpen(true);
      }
    } catch (err) {
      addToast(err.message || 'Unable to load saved report.', 'error');
    }
  };

  const handleDownloadPdf = async (overrideType) => {
    const rType = overrideType || backendReport?.reportType || reportType;
    setDownloadingPdf(true);
    try {
      if (backendStatus === 'connected') {
        const blob = await clinicApi.exportReportPdfBlob({
          type: rType,
          fromDate: rType === 'daily' ? todayDate : fromDate,
          toDate,
          entity: filterEntity,
        });
        triggerBlobDownload(blob, `mediflow_${rType}_report_${todayDate}.pdf`);
        addToast('Operational PDF report downloaded.', 'success');
      } else {
        window.print();
      }
    } catch (err) {
      addToast(err.message || 'PDF download failed.', 'error');
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleDownloadCsv = async () => {
    if (backendStatus === 'connected') {
      try {
        const blob = await clinicApi.exportReportCsvBlob({
          type: reportData.reportType || reportType,
          fromDate: (reportData.reportType || reportType) === 'daily' ? todayDate : fromDate,
          toDate,
          entity: filterEntity,
        });
        triggerBlobDownload(
          blob,
          reportData.filename || `mediflow_${reportType}_report.csv`
        );
      } catch (err) {
        addToast(err.message || 'CSV export failed.', 'error');
      }
    } else {
      downloadCsvFile(reportData.filename, reportData.headers, reportData.rows);
    }
  };

  const reportData = backendReport || localReportData;

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* SECTION 1: DATA ENGINEERING & CSV PIPELINE */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#CCFBF1]/70 text-[#0D9488] flex items-center justify-center shrink-0">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-base sm:text-lg font-bold text-[#172B3A]">
                CSV Data Engineering &amp; Cleaning Pipeline
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                Validates required headers, patient/doctor/department references, and IST dates/times; separates duplicates and rejected rows before syncing SQLite.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() =>
                triggerTextDownload(
                  getCleanCsvTemplateText(),
                  'mediflow_appointment_template.csv'
                )
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E2E8F0] bg-white hover:bg-[#F7FAFA] text-[#172B3A] text-xs font-semibold"
            >
              <Download className="w-3.5 h-3.5 text-[#0D9488]" />
              Download CSV Template
            </button>
            <button
              type="button"
              onClick={() => stageCsvData(getSampleCsvText(), 'sample_clinic_export.csv')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold shadow-sm"
            >
              <FileSpreadsheet className="w-4 h-4" />
              Load Sample CSV Preview
            </button>
          </div>
        </div>

        {/* 6-Step Visual Stepper */}
        <div className="p-4 rounded-xl bg-[#F7FAFA] border border-[#E2E8F0] overflow-x-auto">
          <div className="flex items-center justify-between min-w-[540px]">
            {PIPELINE_STEPS.map((label, idx) => {
              const stepNum = idx + 1;
              const completed = pipelineStage >= stepNum;
              return (
                <React.Fragment key={label}>
                  <div className="flex items-center gap-2">
                    <span
                      className={`w-6 h-6 rounded-full text-[11px] font-bold flex items-center justify-center ${
                        completed
                          ? 'bg-[#0D9488] text-white'
                          : 'bg-white border border-[#E2E8F0] text-[#64748B]'
                      }`}
                    >
                      {completed ? <Check className="w-3.5 h-3.5" /> : stepNum}
                    </span>
                    <span
                      className={`text-xs font-semibold ${
                        completed ? 'text-[#172B3A]' : 'text-[#64748B]'
                      }`}
                    >
                      {label}
                    </span>
                  </div>
                  {idx < PIPELINE_STEPS.length - 1 && (
                    <div
                      className={`flex-1 h-0.5 mx-2.5 ${
                        pipelineStage > stepNum ? 'bg-[#0D9488]' : 'bg-[#E2E8F0]'
                      }`}
                    />
                  )}
                </React.Fragment>
              );
            })}
          </div>
        </div>

        {/* Drag & Drop Zone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            const file = e.dataTransfer?.files?.[0];
            if (file) handleFile(file);
          }}
          onClick={() => fileInputRef.current?.click()}
          className={`cursor-pointer rounded-xl border-2 border-dashed p-6 text-center transition-all ${
            dragging
              ? 'border-[#0D9488] bg-[#CCFBF1]/30'
              : 'border-slate-300 bg-[#F7FAFA] hover:border-[#0D9488]'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => handleFile(e.target.files?.[0])}
          />
          <UploadCloud className="w-7 h-7 text-[#0D9488] mx-auto mb-2" />
          <p className="text-sm font-bold text-[#172B3A]">
            Drag &amp; drop appointment CSV file or click to browse
          </p>
          <p className="text-xs text-[#64748B] mt-1">
            Supports Indian DD/MM/YYYY &amp; YYYY-MM-DD dates, 12h/24h IST times, patient_id/doctor_id reference checks, and duplicate rejection.
          </p>
        </div>

        {/* Explicit Admin Approval Control for New Patient Onboarding */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#F7FAFA] border border-[#E2E8F0] text-xs">
          <label className="flex items-center gap-2.5 cursor-pointer text-[#172B3A] font-medium">
            <input
              type="checkbox"
              checked={allowNewPatients}
              onChange={(e) => handleToggleAllowNewPatients(e.target.checked)}
              className="rounded border-[#E2E8F0] text-[#0D9488] focus:ring-[#0D9488]"
            />
            <span>
              Allow administrator-approved creation of unmatched new patient names (unmatched records are rejected by default)
            </span>
          </label>
          <span className="text-[11px] font-semibold text-[#0D9488]">
            {allowNewPatients ? 'Explicit New-Patient Onboarding ON' : 'Strict Existing-Patient Validation'}
          </span>
        </div>

        {/* Staged Preview Before Import */}
        {stagedFile && (
          <div className="rounded-xl border border-[#0D9488]/40 bg-[#F7FAFA] p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-[#172B3A]">
                  Import Preview: {stagedFile.fileName}
                </h3>
                <p className="text-xs text-[#64748B]">
                  Review validated records, duplicates, and rejected errors prior to SQLite commit.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setStagedFile(null);
                    setPipelineStage(0);
                  }}
                  className="px-3.5 py-2 rounded-xl border border-[#E2E8F0] bg-white text-xs font-semibold text-[#64748B]"
                >
                  Discard
                </button>
                {stagedFile.preview.importSummaryCsv && (
                  <button
                    type="button"
                    onClick={() =>
                      triggerTextDownload(
                        stagedFile.preview.importSummaryCsv,
                        `import_summary_${stagedFile.fileName}`
                      )
                    }
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-xs font-semibold text-[#172B3A]"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Import Summary
                  </button>
                )}
                {stagedFile.preview.cleanedCsv && (
                  <button
                    type="button"
                    onClick={() =>
                      triggerTextDownload(
                        stagedFile.preview.cleanedCsv,
                        `cleaned_${stagedFile.fileName}`
                      )
                    }
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-xs font-semibold text-[#172B3A] hover:border-[#0D9488]"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Cleaned CSV
                  </button>
                )}
                <button
                  type="button"
                  disabled={
                    importing ||
                    Boolean(stagedFile.preview.error) ||
                    (stagedFile.preview.validRows?.length || 0) === 0
                  }
                  onClick={handleConfirmImport}
                  className="px-4 py-2 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] disabled:bg-slate-200 text-white text-xs font-semibold shadow-sm"
                >
                  {importing
                    ? 'Importing...'
                    : `Confirm Import (${stagedFile.preview.validRows?.length || 0} valid)`}
                </button>
              </div>
            </div>

            {stagedFile.preview.error ? (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{stagedFile.preview.error}</span>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs tabular-nums">
                  <div className="p-3 rounded-xl bg-white border border-[#E2E8F0]">
                    <p className="text-[#64748B]">Uploaded Rows</p>
                    <p className="text-lg font-bold text-[#172B3A]">
                      {stagedFile.preview.totalRows}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-white border border-[#E2E8F0]">
                    <p className="text-[#64748B]">Valid Records</p>
                    <p className="text-lg font-bold text-emerald-700">
                      {stagedFile.preview.validRows.length}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-white border border-[#E2E8F0]">
                    <p className="text-[#64748B]">Rejected (Invalid)</p>
                    <p className="text-lg font-bold text-rose-700">
                      {stagedFile.preview.invalidRows.length}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-white border border-[#E2E8F0]">
                    <p className="text-[#64748B]">Duplicates Detected</p>
                    <p className="text-lg font-bold text-amber-700">
                      {stagedFile.preview.duplicateRows.length}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-white border border-[#E2E8F0]">
                    <p className="text-[#64748B]">IST Normalized</p>
                    <p className="text-lg font-bold text-[#0D9488]">
                      {stagedFile.preview.normalizedCount}
                    </p>
                  </div>
                </div>

                {/* Review Tabs: Valid | Invalid | Duplicates */}
                <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
                  {[
                    { id: 'valid', label: `Valid Rows (${stagedFile.preview.validRows.length})` },
                    { id: 'invalid', label: `Invalid Rejected (${stagedFile.preview.invalidRows.length})` },
                    { id: 'duplicates', label: `Duplicates (${stagedFile.preview.duplicateRows.length})` },
                  ].map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setPreviewTab(t.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                        previewTab === t.id
                          ? 'bg-[#0D9488] text-white'
                          : 'bg-white border border-[#E2E8F0] text-[#64748B]'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                {previewTab === 'valid' && (
                  <div className="overflow-x-auto bg-white rounded-xl border border-[#E2E8F0]">
                    {stagedFile.preview.validRows.length === 0 ? (
                      <p className="p-4 text-xs text-[#64748B]">No valid importable rows found in this CSV.</p>
                    ) : (
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-[#F7FAFA] border-b border-[#E2E8F0] text-[10px] font-bold uppercase text-[#64748B]">
                            <th className="py-2 px-3">Row</th>
                            <th className="py-2 px-3">Patient</th>
                            <th className="py-2 px-3">Doctor &amp; Dept</th>
                            <th className="py-2 px-3">Normalized IST Date &amp; Time</th>
                            <th className="py-2 px-3">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {stagedFile.preview.validRows.map((r) => (
                            <tr key={r.rowNumber}>
                              <td className="py-2 px-3 tabular-nums text-[#64748B]">#{r.rowNumber}</td>
                              <td className="py-2 px-3 font-semibold text-[#172B3A]">
                                {r.patientName} {r.patientCode ? `(${r.patientCode})` : ''}
                              </td>
                              <td className="py-2 px-3 text-[#64748B]">
                                {r.doctorName} • {r.department}
                              </td>
                              <td className="py-2 px-3 tabular-nums text-[#172B3A]">
                                {r.date} {formatTime12h(r.time)}
                              </td>
                              <td className="py-2 px-3"><StatusBadge status={r.status} /></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                )}

                {previewTab === 'invalid' && (
                  <div className="overflow-x-auto bg-white rounded-xl border border-rose-200">
                    {stagedFile.preview.invalidRows.length === 0 ? (
                      <p className="p-4 text-xs text-[#64748B]">Zero invalid rows detected.</p>
                    ) : (
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-rose-50 border-b border-rose-200 text-[10px] font-bold uppercase text-rose-700">
                            <th className="py-2 px-3">Row</th>
                            <th className="py-2 px-3">Patient / Doctor Ref</th>
                            <th className="py-2 px-3">Raw Date &amp; Time</th>
                            <th className="py-2 px-3">Rejection Reason</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-rose-100">
                          {stagedFile.preview.invalidRows.map((r) => (
                            <tr key={r.rowNumber}>
                              <td className="py-2 px-3 tabular-nums text-rose-700 font-semibold">#{r.rowNumber}</td>
                              <td className="py-2 px-3 text-[#172B3A]">{r.patientRef} / {r.doctorRef}</td>
                              <td className="py-2 px-3 tabular-nums text-[#64748B]">{r.rawDate || '—'} • {r.rawTime || '—'}</td>
                              <td className="py-2 px-3 font-semibold text-rose-700">{r.reason}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                )}

                {previewTab === 'duplicates' && (
                  <div className="overflow-x-auto bg-white rounded-xl border border-amber-200">
                    {stagedFile.preview.duplicateRows.length === 0 ? (
                      <p className="p-4 text-xs text-[#64748B]">Zero duplicate conflicts detected.</p>
                    ) : (
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-amber-50 border-b border-amber-200 text-[10px] font-bold uppercase text-amber-800">
                            <th className="py-2 px-3">Row</th>
                            <th className="py-2 px-3">Patient &amp; Doctor</th>
                            <th className="py-2 px-3">Slot (IST)</th>
                            <th className="py-2 px-3">Duplicate Source / Reason</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-amber-100">
                          {stagedFile.preview.duplicateRows.map((r) => (
                            <tr key={r.rowNumber}>
                              <td className="py-2 px-3 tabular-nums text-amber-800 font-semibold">#{r.rowNumber}</td>
                              <td className="py-2 px-3 text-[#172B3A]">{r.patientName} • {r.doctorName}</td>
                              <td className="py-2 px-3 tabular-nums text-[#64748B]">{r.date} {formatTime12h(r.time)}</td>
                              <td className="py-2 px-3 font-medium text-amber-800">{r.reason}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* Post-Import Summary Card */}
        {lastImportSummary && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="space-y-1">
              <p className="font-bold text-emerald-900 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                Import Completed: {lastImportSummary.fileName} ({lastImportSummary.importedAt})
              </p>
              <p className="text-emerald-800 tabular-nums">
                Uploaded: <strong>{lastImportSummary.uploadedRows}</strong> • Imported: <strong>{lastImportSummary.importedRows}</strong> • Duplicates: <strong>{lastImportSummary.duplicateRows}</strong> • Invalid: <strong>{lastImportSummary.invalidRows}</strong> • Total Rejected: <strong>{lastImportSummary.rejectedRows}</strong>
              </p>
            </div>
            {lastImportSummary.importSummaryCsv && (
              <button
                type="button"
                onClick={() =>
                  triggerTextDownload(
                    lastImportSummary.importSummaryCsv,
                    `import_summary_${lastImportSummary.fileName}`
                  )
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-emerald-300 text-emerald-800 font-semibold shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                Download Import Summary
              </button>
            )}
          </div>
        )}
      </div>

      {/* Live SQLite Daily Aggregates & Department Analytics */}
      {aggregates && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-6 bg-white rounded-xl border border-[#E2E8F0] shadow-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-[#172B3A]">
                  Live SQLite Daily Aggregates
                </h3>
                <p className="text-xs text-[#64748B]">
                  Daily counts aggregated across {aggregates.totalAppointments} persisted records
                </p>
              </div>
              <ClipboardList className="w-4 h-4 text-[#0D9488]" />
            </div>
            <div className="overflow-x-auto max-h-60 border border-[#E2E8F0] rounded-xl">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 bg-[#F7FAFA] border-b border-[#E2E8F0] text-[10px] font-bold uppercase text-[#64748B]">
                  <tr>
                    <th className="py-2 px-3">Date (IST)</th>
                    <th className="py-2 px-3">Total</th>
                    <th className="py-2 px-3">Done</th>
                    <th className="py-2 px-3">Upcoming</th>
                    <th className="py-2 px-3">Canc / Miss</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {(aggregates.dailyAggregates || []).slice(0, 10).map((d) => (
                    <tr key={d.date}>
                      <td className="py-2 px-3 font-semibold text-[#172B3A]">{d.date}</td>
                      <td className="py-2 px-3 font-bold">{d.total}</td>
                      <td className="py-2 px-3 text-emerald-700">{d.completed}</td>
                      <td className="py-2 px-3 text-sky-700">{d.upcoming}</td>
                      <td className="py-2 px-3 text-rose-700">{d.cancelled} / {d.missed}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="lg:col-span-6 bg-white rounded-xl border border-[#E2E8F0] shadow-card p-5 space-y-3">
            <div>
              <h3 className="text-sm font-bold text-[#172B3A]">
                Department &amp; Doctor Volume Analytics
              </h3>
              <p className="text-xs text-[#64748B]">
                Live distribution aggregated directly from SQLite appointments
              </p>
            </div>
            <div className="h-[220px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={(aggregates.departmentAnalytics || []).map((d) => ({
                    ...d,
                    short: d.department.replace('Outpatient ', '').replace(' & Audiology', ''),
                  }))}
                  margin={{ top: 8, right: 8, left: -16, bottom: 20 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="short" tick={{ fontSize: 10, fill: '#64748B' }} angle={-12} textAnchor="end" height={42} interval={0} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748B' }} allowDecimals={false} />
                  <Tooltip contentStyle={{ borderRadius: '10px', borderColor: '#E2E8F0', fontSize: '12px' }} />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Bar dataKey="completed" name="Completed" stackId="a" fill="#0D9488" />
                  <Bar dataKey="upcoming" name="Upcoming" stackId="a" fill="#3B82F6" />
                  <Bar dataKey="cancelled" name="Cancelled" stackId="a" fill="#F59E0B" />
                  <Bar dataKey="missed" name="Missed" stackId="a" fill="#EF4444" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 2: AI OPERATIONAL REPORT GENERATOR */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base sm:text-lg font-bold text-[#172B3A] flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#6366F1]" />
              AI Appointment Report Generator
            </h3>
            <p className="text-xs text-[#64748B] mt-0.5">
              Generates Daily, Weekly, Doctor-wise, and Department-wise executive reports from live SQLite metrics with CSV and real PDF downloads.
            </p>
          </div>
          <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-indigo-50 text-[#6366F1] border border-indigo-200 self-start">
            PII Anonymized • Non-Clinical
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#172B3A] mb-1.5">
              Report Type
            </label>
            <select
              value={reportType}
              onChange={(e) => {
                setReportType(e.target.value);
                setFilterEntity('All');
              }}
              className="w-full px-3.5 py-2 text-xs font-semibold rounded-xl border border-[#E2E8F0] bg-[#F7FAFA]"
            >
              <option value="daily">Daily Appointment Report</option>
              <option value="weekly">Weekly Appointment Report</option>
              <option value="doctor">Doctor-wise Workload Report</option>
              <option value="department">Department-wise Report</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#172B3A] mb-1.5">
              From Date
            </label>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="w-full px-3.5 py-2 text-xs rounded-xl border border-[#E2E8F0] bg-[#F7FAFA] tabular-nums"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#172B3A] mb-1.5">
              To Date
            </label>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="w-full px-3.5 py-2 text-xs rounded-xl border border-[#E2E8F0] bg-[#F7FAFA] tabular-nums"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#172B3A] mb-1.5">
              {reportType === 'doctor'
                ? 'Doctor Scope'
                : reportType === 'department'
                ? 'Department Scope'
                : 'Clinic Scope'}
            </label>
            <select
              value={filterEntity}
              disabled={reportType === 'daily' || reportType === 'weekly'}
              onChange={(e) => setFilterEntity(e.target.value)}
              className="w-full px-3.5 py-2 text-xs font-semibold rounded-xl border border-[#E2E8F0] bg-[#F7FAFA] disabled:opacity-50"
            >
              <option value="All">All Clinics / Specialists</option>
              {reportType === 'doctor' &&
                doctors.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              {reportType === 'department' &&
                DEPARTMENTS.map((dept) => (
                  <option key={dept} value={dept}>
                    {dept}
                  </option>
                ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
          <button
            type="button"
            disabled={downloadingPdf}
            onClick={() => handleDownloadPdf()}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#E2E8F0] bg-white hover:bg-[#F7FAFA] text-[#172B3A] text-xs font-semibold"
          >
            <FileDown className="w-4 h-4 text-[#6366F1]" />
            {downloadingPdf ? 'Preparing PDF...' : 'Download PDF'}
          </button>
          <button
            type="button"
            disabled={generatingReport}
            onClick={handleOpenReportPreview}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] disabled:opacity-60 text-white text-xs font-semibold shadow-sm"
          >
            <Eye className="w-4 h-4" />
            {generatingReport ? 'Generating Report...' : 'Generate Report Preview'}
          </button>
        </div>
      </div>

      {/* Previously Generated Reports History + Pipeline Audit Log */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 bg-white rounded-xl border border-[#E2E8F0] shadow-card overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#172B3A] flex items-center gap-2">
              <History className="w-4 h-4 text-[#6366F1]" />
              Previously Generated Reports ({reportHistory.length})
            </h3>
          </div>
          {reportHistory.length === 0 ? (
            <p className="p-5 text-xs text-[#64748B]">
              Click &quot;Generate Report Preview&quot; above to save an audited report snapshot here.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
              {reportHistory.map((rep) => (
                <div key={rep.id} className="px-5 py-3 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <p className="font-semibold text-[#172B3A] truncate">{rep.title}</p>
                    <p className="text-[11px] text-[#64748B] tabular-nums">
                      {rep.generatedAt} • {rep.summary?.total ?? 0} records • {rep.aiMode === 'llm_connected' ? 'LLM' : 'Rule-Based'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleOpenSavedReport(rep.id)}
                    className="px-3 py-1.5 rounded-lg border border-[#E2E8F0] hover:border-[#0D9488] text-[11px] font-semibold text-[#172B3A] shrink-0"
                  >
                    Open
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-6 bg-white rounded-xl border border-[#E2E8F0] shadow-card overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-100">
            <h3 className="text-sm font-bold text-[#172B3A]">Data Ingestion Audit Log</h3>
          </div>
          <div className="overflow-x-auto max-h-64">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#F7FAFA] border-b border-[#E2E8F0] text-[11px] font-semibold uppercase text-[#64748B]">
                  <th className="py-2.5 px-4">Timestamp</th>
                  <th className="py-2.5 px-4">File</th>
                  <th className="py-2.5 px-4">Synced / Dup / Inv</th>
                  <th className="py-2.5 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {csvLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="py-2.5 px-4 tabular-nums text-[#64748B]">{log.timestamp}</td>
                    <td className="py-2.5 px-4 font-semibold text-[#172B3A]">{log.fileName}</td>
                    <td className="py-2.5 px-4 tabular-nums">
                      <span className="text-emerald-700 font-semibold">{log.validatedRows}</span> /{' '}
                      <span className="text-amber-700">{log.duplicatesRemoved}</span> /{' '}
                      <span className="text-rose-700">{log.invalidRows ?? 0}</span>
                    </td>
                    <td className="py-2.5 px-4">
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0D9488]">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {log.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Report Preview Modal */}
      <Modal
        open={previewModalOpen}
        onClose={() => setPreviewModalOpen(false)}
        title={reportData.title}
        subtitle={`Generated: ${reportData.generatedAt || formatDisplayDate(todayDate)} • Period: ${reportData.reportingPeriod || todayDate}`}
        maxWidth="max-w-4xl"
        footer={
          <>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E2E8F0] bg-white hover:bg-[#F7FAFA] text-xs font-semibold text-[#172B3A]"
            >
              <Printer className="w-3.5 h-3.5" />
              Print
            </button>
            <button
              type="button"
              disabled={downloadingPdf}
              onClick={() => handleDownloadPdf(reportData.reportType)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#6366F1] hover:bg-[#4F46E5] text-white text-xs font-semibold"
            >
              <FileText className="w-3.5 h-3.5" />
              Download PDF
            </button>
            <button
              type="button"
              onClick={handleDownloadCsv}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold"
            >
              <Download className="w-3.5 h-3.5" />
              Download CSV
            </button>
          </>
        }
      >
        <div className="print-only-area space-y-4">
          {/* Executive Summary + Mode Badge */}
          <div className="rounded-xl bg-indigo-50/70 border border-indigo-200 p-4 space-y-2 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-[#6366F1] flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                Executive Operational Summary
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-white border border-indigo-200 text-[10px] font-semibold text-[#6366F1]">
                {reportData.aiModeLabel || 'Rule-Based Summary Fallback'}
              </span>
            </div>
            <p className="text-[#172B3A] leading-relaxed">{reportData.executiveSummary}</p>
          </div>

          {/* Key Stats */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center text-xs">
            <div className="p-3 rounded-xl bg-[#F7FAFA] border border-[#E2E8F0]">
              <p className="text-[#64748B]">Total Records</p>
              <p className="text-lg font-bold text-[#172B3A] tabular-nums">{reportData.summary.total}</p>
            </div>
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
              <p className="text-emerald-700">Completed</p>
              <p className="text-lg font-bold text-emerald-700 tabular-nums">{reportData.summary.completed}</p>
            </div>
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
              <p className="text-amber-700">Cancelled</p>
              <p className="text-lg font-bold text-amber-700 tabular-nums">{reportData.summary.cancelled}</p>
            </div>
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200">
              <p className="text-rose-700">No-Show (Missed)</p>
              <p className="text-lg font-bold text-rose-700 tabular-nums">{reportData.summary.noShowCount ?? 0}</p>
            </div>
          </div>

          {/* Observations & Administrative Recommendations */}
          {(reportData.observations?.length > 0 || reportData.recommendations?.length > 0) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="p-3.5 rounded-xl bg-[#F7FAFA] border border-[#E2E8F0] space-y-1.5">
                <p className="font-bold text-[#172B3A]">Important Observations</p>
                <ul className="list-disc pl-4 space-y-1 text-[#64748B]">
                  {(reportData.observations || []).map((o, idx) => (
                    <li key={idx}>{o}</li>
                  ))}
                </ul>
              </div>
              <div className="p-3.5 rounded-xl bg-[#F7FAFA] border border-[#E2E8F0] space-y-1.5">
                <p className="font-bold text-[#172B3A]">Administrative Recommendations</p>
                <ul className="list-disc pl-4 space-y-1 text-[#64748B]">
                  {(reportData.recommendations || []).map((r, idx) => (
                    <li key={idx}>{r}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {/* Scoped Table */}
          <div className="overflow-x-auto border border-[#E2E8F0] rounded-xl max-h-72">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 bg-[#F7FAFA]">
                <tr className="border-b border-[#E2E8F0] text-[11px] font-semibold uppercase text-[#64748B]">
                  {reportData.headers.map((h) => (
                    <th key={h} className="py-2.5 px-3">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {reportData.rows.map((r, idx) => (
                  <tr key={idx}>
                    <td className="py-2 px-3 font-semibold text-[#172B3A] tabular-nums">{r[0]}</td>
                    <td className="py-2 px-3 text-[#172B3A]">{r[1]}</td>
                    <td className="py-2 px-3 text-[#64748B]">{r[2]}</td>
                    <td className="py-2 px-3 text-[#64748B]">{r[3]}</td>
                    <td className="py-2 px-3">
                      {['Booked', 'Confirmed', 'Completed', 'Pending', 'Cancelled', 'Missed', 'Available'].includes(r[4]) ? (
                        <StatusBadge status={r[4]} />
                      ) : (
                        <span className="font-semibold text-[#172B3A] tabular-nums">{r[4]}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="text-[11px] text-[#64748B] flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-[#0D9488]" />
            Operational &amp; Administrative Support Only – Non-Clinical System. Patient contact details omitted from downloadable reports.
          </p>
        </div>
      </Modal>
    </div>
  );
}
