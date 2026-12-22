import { ArrowRight, Bell, Search, Stethoscope, Users } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../../components/Button.jsx';
import { EmptyState } from '../../components/EmptyState.jsx';
import { ErrorState } from '../../components/ErrorState.jsx';
import { StatCardsSkeleton } from '../../components/Skeleton.jsx';
import { StatCard } from '../../components/StatCard.jsx';
import { useToast } from '../../components/ToastProvider.jsx';
import { MAX_READINGS_PER_DAY, TIME_SLOT_LABELS } from '../../constants/readings.js';
import { formatDisplayDate, formatOneDecimal } from '../../utils/date.js';
import { useCurrentUser } from '../auth/useAuth.js';
import {
  useDoctorPatients,
  useDoctorReminders,
  useRunDoctorReminders,
} from './useDoctor.js';

export function DoctorDashboardPage() {
  const toast = useToast();
  const { data: user } = useCurrentUser();
  const patientsQuery = useDoctorPatients();
  const remindersQuery = useDoctorReminders();
  const runRemindersMutation = useRunDoctorReminders();

  const [search, setSearch] = useState('');
  const [runNotice, setRunNotice] = useState('');

  const patients = patientsQuery.data?.patients || [];
  const summary = patientsQuery.data?.summary || {
    totalPatients: 0,
    completedToday: 0,
    needsReminderToday: 0,
    cohortAverage: null,
  };
  const reminders = remindersQuery.data?.reminders || [];

  const filteredPatients = patients.filter((p) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return p.name.toLowerCase().includes(q) || p.email.toLowerCase().includes(q);
  });

  async function handleRunReminders() {
    setRunNotice('');
    try {
      const res = await runRemindersMutation.mutateAsync();
      let msg;
      if (res.mode === 'queued') {
        msg = `Daily reminder check queued on BullMQ (Job #${res.jobId}) for ${formatDisplayDate(res.date)}.`;
      } else {
        const { remindersLogged, skippedExisting, incompletePatients } = res.result;
        msg = `Reminder check completed for ${formatDisplayDate(res.date)}: ${incompletePatients} patient(s) under 4 readings, ${remindersLogged} new reminder(s) logged, ${skippedExisting} already logged.`;
      }
      setRunNotice(msg);
      toast.success('Daily reminder check finished.');
    } catch (err) {
      const errMsg = err.message || 'Unable to run daily reminder check.';
      setRunNotice(errMsg);
      toast.error(errMsg);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 border border-teal-200 px-2.5 py-0.5 text-xs font-medium text-teal-800 mb-1.5">
            <Stethoscope className="h-3.5 w-3.5" />
            Doctor Portal
          </div>
          <h1 className="text-2xl font-semibold text-slate-900">
            {user?.name || 'Assigned Patients'}
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Review glucose reports and daily adherence for patients assigned to you.
          </p>
        </div>

        <Button
          onClick={handleRunReminders}
          disabled={runRemindersMutation.isPending}
          className="self-start sm:self-auto"
        >
          <Bell className="h-4 w-4" />
          {runRemindersMutation.isPending ? 'Running check...' : 'Run daily reminder check'}
        </Button>
      </div>

      {runNotice && (
        <div
          role="status"
          className="rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-900"
        >
          {runNotice}
        </div>
      )}

      {/* Cohort KPI summary */}
      {patientsQuery.isLoading ? (
        <StatCardsSkeleton />
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <StatCard label="Assigned patients" value={summary.totalPatients} unit="active" />
          <StatCard
            label="Completed 4/4 today"
            value={summary.completedToday}
            unit="patients"
            accent="low"
          />
          <StatCard
            label="Under 4 today"
            value={summary.needsReminderToday}
            unit="patients"
            accent="high"
          />
          <StatCard
            label="7-day cohort avg"
            value={summary.cohortAverage}
            accent="avg"
            decimals={1}
          />
        </div>
      )}

      {patientsQuery.error && (
        <ErrorState
          message={patientsQuery.error.message || 'Unable to load assigned patients.'}
          onRetry={() => patientsQuery.refetch()}
        />
      )}

      {/* Patient roster */}
      <section aria-labelledby="assigned-patients-heading" className="space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <h2 id="assigned-patients-heading" className="text-base font-semibold text-slate-900">
            Assigned patients
          </h2>

          <div className="relative w-full sm:w-64">
            <Search className="h-4 w-4 text-slate-500 pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              aria-label="Search assigned patients"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name or email..."
              className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-1.5 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
            />
          </div>
        </div>

        {patientsQuery.isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4" aria-busy="true">
            {[1, 2].map((idx) => (
              <div
                key={idx}
                className="h-40 sweety-card animate-pulse"
              />
            ))}
          </div>
        ) : filteredPatients.length === 0 ? (
          <EmptyState
            icon={Users}
            title={patients.length === 0 ? 'No assigned patients yet' : 'No matching patients'}
            description={
              patients.length === 0
                ? 'Patients assigned to your doctor account will appear here for read-only report review.'
                : 'Try adjusting your search query.'
            }
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredPatients.map((patient) => (
              <div
                key={patient.id}
                className="sweety-card p-5 flex flex-col justify-between gap-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900">{patient.name}</h3>
                    <p className="text-xs text-slate-600">{patient.email}</p>
                  </div>
                  <span
                    className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium tabular-nums ${
                      patient.todayCount >= MAX_READINGS_PER_DAY
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        : 'bg-amber-50 text-amber-900 border border-amber-200'
                    }`}
                  >
                    {patient.todayCount}/{MAX_READINGS_PER_DAY} today
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 rounded-lg bg-slate-50 border border-slate-100 p-3 text-xs">
                  <div>
                    <p className="text-slate-600">Latest reading</p>
                    {patient.latestReading ? (
                      <p className="mt-0.5 font-semibold text-slate-900 tabular-nums">
                        {patient.latestReading.glucoseValue} mg/dl{' '}
                        <span className="font-normal text-slate-600">
                          ({TIME_SLOT_LABELS[patient.latestReading.timeSlot]})
                        </span>
                      </p>
                    ) : (
                      <p className="mt-0.5 text-slate-500">No readings</p>
                    )}
                  </div>
                  <div>
                    <p className="text-slate-600">7-day average</p>
                    <p className="mt-0.5 font-semibold text-slate-900 tabular-nums">
                      {patient.recentAverage !== null
                        ? `${formatOneDecimal(patient.recentAverage)} mg/dl`
                        : '—'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <span className="text-xs text-slate-600">
                    {patient.latestReading
                      ? `Last logged ${formatDisplayDate(patient.latestReading.readingDate)}`
                      : 'Awaiting first reading'}
                  </span>
                  <Link
                    to={`/doctor/patients/${patient.id}`}
                    className="inline-flex items-center gap-1 text-sm font-medium text-teal-800 hover:text-teal-900"
                  >
                    View reports
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Recent BullMQ daily reminder logs */}
      <section aria-labelledby="doctor-reminders-heading" className="space-y-3">
        <h2 id="doctor-reminders-heading" className="text-base font-semibold text-slate-900">
          Recent daily reminder logs
        </h2>

        {reminders.length === 0 ? (
          <div className="sweety-card px-4 py-5 text-sm text-slate-600">
            No reminder logs recorded yet for assigned patients. Use &ldquo;Run daily reminder check&rdquo; above or let the scheduled BullMQ worker run.
          </div>
        ) : (
          <div className="sweety-card overflow-hidden">
            <ul className="divide-y divide-slate-100">
              {reminders.map((log) => (
                <li
                  key={log.id}
                  className="px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-sm"
                >
                  <div>
                    <p className="font-medium text-slate-800">{log.message}</p>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {log.patientName} ({log.patientEmail})
                    </p>
                  </div>
                  <span className="inline-flex items-center self-start sm:self-auto rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700 tabular-nums">
                    {formatDisplayDate(log.reminderDate)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}
