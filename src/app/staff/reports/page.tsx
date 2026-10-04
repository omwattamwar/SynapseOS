"use client";

import { useState } from "react";
import { FileText, Download, Copy, Loader2, Calendar } from "lucide-react";
import jsPDF from "jspdf";

export default function ReportsPage() {
  const [month, setMonth] = useState("September");
  const [year, setYear] = useState(new Date().getFullYear());
  const [loading, setLoading] = useState(false);
  const [reportData, setReportData] = useState<{ report: string; generatedAt: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const months = [
    "January", "February", "March", "April", "May", "June", 
    "July", "August", "September", "October", "November", "December"
  ];
  const years = [new Date().getFullYear(), new Date().getFullYear() - 1];

  const handleGenerate = async () => {
    setLoading(true);
    setError(null);
    setReportData(null);
    
    try {
      const res = await fetch("/api/generate-report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ month, year })
      });
      
      const data = await res.json();
      
      if (!res.ok) {
        throw new Error(data.details || data.error || "Failed to generate report");
      }
      
      setReportData(data);
    } catch (err: any) {
      console.error(err);
      setError(err.message || "An unexpected error occurred");
    } finally {
      setLoading(false);
    }
  };

  const downloadPDF = () => {
    if (!reportData) return;
    const doc = new jsPDF();
    
    doc.setFont("helvetica", "bold");
    doc.setFontSize(16);
    doc.text(`Executive Report — ${month} ${year}`, 20, 20);
    
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.text(`Generated on: ${new Date(reportData.generatedAt).toLocaleString()}`, 20, 28);
    
    doc.setFontSize(12);
    const splitText = doc.splitTextToSize(reportData.report, 170);
    doc.text(splitText, 20, 40);
    
    doc.save(`SynapseOS_Report_${month}_${year}.pdf`);
  };

  const copyToClipboard = () => {
    if (reportData) {
      navigator.clipboard.writeText(reportData.report);
      alert("Report copied to clipboard!");
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-8 pb-12">
      <div>
        <h2 className="text-2xl font-bold leading-7 text-slate-900 dark:text-white sm:truncate sm:text-3xl sm:tracking-tight">
          AI Executive Reports
        </h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Generate monthly infrastructure analysis and recommendations.
        </p>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row gap-4 items-end">
          <div className="flex-1 w-full">
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Month</label>
            <select
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="mt-1 block w-full rounded-md border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-50 shadow-sm focus:border-blue-500 focus:ring-blue-500 sm:text-sm h-10 px-3 border"
            >
              {months.map(m => <option key={m} value={m}>{m}</option>)}
            </select>
          </div>
          
          <div className="flex-1 w-full">
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Year</label>
            <select
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
              className="mt-1 block w-full rounded-md border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-50 shadow-sm focus:border-blue-500 focus:ring-blue-500 sm:text-sm h-10 px-3 border"
            >
              {years.map(y => <option key={y} value={y}>{y}</option>)}
            </select>
          </div>

          <button
            onClick={handleGenerate}
            disabled={loading}
            className="w-full sm:w-auto flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white font-medium py-2 px-4 rounded-md h-10 transition-colors disabled:opacity-50"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Calendar className="h-4 w-4" />}
            {loading ? "Generating..." : "Generate Report"}
          </button>
        </div>
      </div>

      {error && (
        <div className="bg-red-50 dark:bg-red-900/20 border-l-4 border-red-500 p-4">
          <p className="text-sm font-medium text-red-800 dark:text-red-300">Generation Failed</p>
          <p className="text-sm text-red-700 dark:text-red-400 mt-1">{error}</p>
        </div>
      )}

      {loading && !error && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-12 shadow-sm text-center">
          <Loader2 className="h-10 w-10 animate-spin text-blue-500 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-slate-900 dark:text-white">AI is analyzing the data...</h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-2">This may take a few moments as the AI processes the complaints.</p>
        </div>
      )}

      {!loading && !reportData && !error && (
        <div className="bg-slate-50 dark:bg-slate-900/50 border border-dashed border-slate-300 dark:border-slate-700 rounded-lg p-12 text-center">
          <FileText className="h-12 w-12 text-slate-400 mx-auto mb-4" />
          <p className="text-sm font-medium text-slate-600 dark:text-slate-400">Select a month and click Generate to create an AI-powered report.</p>
        </div>
      )}

      {reportData && !loading && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-sm overflow-hidden">
          <div className="border-b border-slate-200 dark:border-slate-800 p-6 bg-slate-50 dark:bg-slate-900/80 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">Executive Report — {month} {year}</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Generated on {new Date(reportData.generatedAt).toLocaleString()}</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={copyToClipboard}
                className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700"
              >
                <Copy className="h-4 w-4" /> Copy
              </button>
              <button
                onClick={downloadPDF}
                className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-md shadow-sm"
              >
                <Download className="h-4 w-4" /> PDF
              </button>
            </div>
          </div>
          
          <div className="p-8 prose dark:prose-invert max-w-none">
            {reportData.report.split('\n').map((line, i) => (
              <p key={i} className="mb-2 text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-wrap">{line}</p>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

