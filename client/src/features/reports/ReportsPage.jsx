import { BarChart3, Calendar, Plus } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../../components/Button.jsx';
import { EmptyState } from '../../components/EmptyState.jsx';
import { ErrorState } from '../../components/ErrorState.jsx';
import { ChartSkeleton, StatCardsSkeleton } from '../../components/Skeleton.jsx';
import { StatCard } from '../../components/StatCard.jsx';
import { useToast } from '../../components/ToastProvider.jsx';
import { TIME_SLOT_LABELS } from '../../constants/readings.js';
import { formatDisplayDate, getLocalToday } from '../../utils/date.js';
import { ReadingFormModal } from '../readings/ReadingFormModal.jsx';
import { useCreateReading } from '../readings/useReadings.js';
import { MonthlyTrendChart } from './MonthlyTrendChart.jsx';
import {
  useDailyReport,
  useMonthToDateReport,
  useMonthlyReport,
} from './useReports.js';

const TABS = [
  { id: 'daily', label: 'Daily' },
  { id: 'mtd', label: 'Month-to-Date' },
  { id: 'monthly', label: 'Previous Month' },
];

export function ReportsPage() {
  const today = getLocalToday();
  const toast = useToast();
  const [selectedDate, setSelectedDate] = useState(today);
  const [activeTab, setActiveTab] = useState('daily');

  const dailyQuery = useDailyReport(selectedDate, activeTab === 'daily');
  const mtdQuery = useMonthToDateReport(selectedDate, activeTab === 'mtd');
  const monthlyQuery = useMonthlyReport(selectedDate, activeTab === 'monthly');
  const createMutation = useCreateReading();

  const [modalState, setModalState] = useState(null);
  const [serverError, setServerError] = useState('');
  const [serverFieldErrors, setServerFieldErrors] = useState(null);

  const activeQuery =
    activeTab === 'daily'
      ? dailyQuery
      : activeTab === 'mtd'
        ? mtdQuery
        : monthlyQuery;

  const report = activeQuery.data;
  const stats = report?.stats || {
    count: 0,
    highest: null,
    lowest: null,
    average: null,
  };
  const isEmpty = !activeQuery.isLoading && report && stats.count === 0;

  function openAddReadingForReport() {
    const targetDate =
      report?.endDate && report.endDate <= today ? report.endDate : selectedDate;
    setServerError('');
    setServerFieldErrors(null);
    setModalState({
      mode: 'create',
      initialValues: {
        readingDate: targetDate,
        timeSlot: null,
        glucoseValue: '',
      },
    });
  }

  async function handleFormSubmit(payload) {
    setServerError('');
    setServerFieldErrors(null);
    try {
      await createMutation.mutateAsync(payload);
      toast.success('Glucose reading saved.');
      setModalState(null);
    } catch (err) {
      const msg = err.message || 'Unable to save reading.';
      setServerError(msg);
      setServerFieldErrors(err.fieldErrors || null);
      toast.error(msg);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Reports</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Inspect daily, month-to-date, and previous calendar month statistics.
          </p>
        </div>

        <div className="relative flex items-center self-start sm:self-auto">
          <Calendar className="h-4 w-4 text-slate-500 pointer-events-none absolute left-3" />
          <input
            type="date"
            aria-label="Reference date for reports"
            max={today}
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value || today)}
            className="rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
          />
        </div>
      </div>

      {/* Report tabs and explicit date range */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Report period">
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
            data-testid="report-date-range"
            className="inline-flex items-center rounded-full bg-slate-100 border border-slate-200 px-3 py-1 text-xs font-medium text-slate-700"
          >
            Start: {formatDisplayDate(report.startDate)} · End:{' '}
            {formatDisplayDate(report.endDate)}
          </span>
        )}
      </div>

      {activeQuery.error && (
        <ErrorState
          message={activeQuery.error.message || 'Unable to load report.'}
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
              ? `You have not recorded any blood glucose readings on ${formatDisplayDate(report.startDate)}.`
              : `No readings were recorded between ${formatDisplayDate(report.startDate)} and ${formatDisplayDate(report.endDate)}.`
          }
          action={
            <Button onClick={openAddReadingForReport}>
              <Plus className="h-4 w-4" />
              Add reading
            </Button>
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

      <ReadingFormModal
        modalState={modalState}
        today={today}
        isSubmitting={createMutation.isPending}
        serverError={serverError}
        serverFieldErrors={serverFieldErrors}
        onSubmit={handleFormSubmit}
        onClose={() => setModalState(null)}
      />
    </div>
  );
}
