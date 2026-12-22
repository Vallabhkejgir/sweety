import { ArrowLeft, BarChart3, Calendar, Eye } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { EmptyState } from '../../components/EmptyState.jsx';
import { ErrorState } from '../../components/ErrorState.jsx';
import { ChartSkeleton, StatCardsSkeleton } from '../../components/Skeleton.jsx';
import { StatCard } from '../../components/StatCard.jsx';
import { TIME_SLOT_LABELS } from '../../constants/readings.js';
import { formatDisplayDate, getLocalToday } from '../../utils/date.js';
import { MonthlyTrendChart } from '../reports/MonthlyTrendChart.jsx';
import {
  useDoctorPatientDailyReport,
  useDoctorPatientMonthToDateReport,
  useDoctorPatientMonthlyReport,
} from './useDoctor.js';

const TABS = [
  { id: 'daily', label: 'Daily' },
  { id: 'mtd', label: 'Month-to-Date' },
  { id: 'monthly', label: 'Previous Month' },
];

export function DoctorPatientReportPage() {
  const { patientId } = useParams();
  const today = getLocalToday();
  const [selectedDate, setSelectedDate] = useState(today);
  const [activeTab, setActiveTab] = useState('daily');

  const dailyQuery = useDoctorPatientDailyReport(
    patientId,
    selectedDate,
    activeTab === 'daily'
  );
  const mtdQuery = useDoctorPatientMonthToDateReport(
    patientId,
    selectedDate,
    activeTab === 'mtd'
  );
  const monthlyQuery = useDoctorPatientMonthlyReport(
    patientId,
    selectedDate,
    activeTab === 'monthly'
  );

  const activeQuery =
    activeTab === 'daily'
      ? dailyQuery
      : activeTab === 'mtd'
        ? mtdQuery
        : monthlyQuery;

  const report = activeQuery.data;
  const patient = report?.patient;
  const stats = report?.stats || {
    count: 0,
    highest: null,
    lowest: null,
    average: null,
  };
  const isEmpty = !activeQuery.isLoading && report && stats.count === 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <Link
            to="/doctor"
            className="inline-flex items-center gap-1 text-xs font-medium text-teal-800 hover:text-teal-900 mb-2"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to assigned patients
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold text-slate-900">
              {patient ? `${patient.name} — Reports` : 'Patient Reports'}
            </h1>
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
              <Eye className="h-3 w-3" />
              Read-only
            </span>
          </div>
          {patient && <p className="text-sm text-slate-600 mt-0.5">{patient.email}</p>}
        </div>

        <div className="relative flex items-center self-start sm:self-auto">
          <Calendar className="h-4 w-4 text-slate-500 pointer-events-none absolute left-3" />
          <input
            type="date"
            aria-label="Reference date for patient reports"
            max={today}
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value || today)}
            className="rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
          />
        </div>
      </div>

      {/* Report tabs and explicit date range */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Patient report period">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`rounded-lg px-3.5 py-2 text-sm font-medium transition-colors cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-teal-700 text-white'
                  : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {report && (
          <span
            data-testid="doctor-report-date-range"
            className="inline-flex items-center rounded-full bg-slate-100 border border-slate-200 px-3 py-1 text-xs font-medium text-slate-700"
          >
            Start: {formatDisplayDate(report.startDate)} · End:{' '}
            {formatDisplayDate(report.endDate)}
          </span>
        )}
      </div>

      {activeQuery.error && (
        <ErrorState
          message={activeQuery.error.message || 'Unable to load patient report.'}
          onRetry={() => activeQuery.refetch()}
        />
      )}

      {activeQuery.isLoading ? (
        <div className="space-y-6">
          <StatCardsSkeleton />
          {activeTab !== 'daily' && <ChartSkeleton />}
        </div>
      ) : isEmpty ? (
        <EmptyState
          icon={BarChart3}
          title="No readings for this period"
          description={
            report.startDate === report.endDate
              ? `No blood glucose readings were recorded on ${formatDisplayDate(report.startDate)}.`
              : `No readings were recorded between ${formatDisplayDate(report.startDate)} and ${formatDisplayDate(report.endDate)}.`
          }
        />
      ) : (
        report && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
              <StatCard label="Highest" value={stats.highest} accent="high" />
              <StatCard label="Lowest" value={stats.lowest} accent="low" />
              <StatCard label="Average" value={stats.average} accent="avg" decimals={1} />
              <StatCard label="Total Readings" value={stats.count} unit="readings" />
            </div>

            {activeTab === 'daily' ? (
              <div className="sweety-card overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200 bg-slate-50">
                  <h2 className="text-sm font-semibold text-slate-900">
                    Individual readings — {formatDisplayDate(report.startDate)}
                  </h2>
                </div>
                <ul className="divide-y divide-slate-100">
                  {report.readings.map((reading) => (
                    <li
                      key={reading.id}
                      className="flex items-center justify-between px-4 py-3 text-sm"
                    >
                      <span className="font-medium text-slate-700">
                        {TIME_SLOT_LABELS[reading.timeSlot]}
                      </span>
                      <span className="font-semibold text-slate-900 tabular-nums">
                        {reading.glucoseValue}{' '}
                        <span className="text-xs font-normal text-slate-600">mg/dl</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <MonthlyTrendChart
                dailySeries={report.dailySeries}
                title={
                  activeTab === 'mtd'
                    ? 'Month-to-Date glucose trend'
                    : 'Previous Month glucose trend'
                }
              />
            )}
          </div>
        )
      )}
    </div>
  );
}
