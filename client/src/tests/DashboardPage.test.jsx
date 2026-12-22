import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { authApi } from '../api/auth.js';
import { readingsApi } from '../api/readings.js';
import { remindersApi } from '../api/reminders.js';
import { reportsApi } from '../api/reports.js';
import { ToastProvider } from '../components/ToastProvider.jsx';
import { DashboardPage } from '../features/readings/DashboardPage.jsx';

vi.mock('../api/auth.js', () => ({
  authApi: { me: vi.fn() },
}));
vi.mock('../api/reports.js', () => ({
  reportsApi: {
    daily: vi.fn(),
    monthToDate: vi.fn(),
    monthly: vi.fn(),
  },
}));
vi.mock('../api/reminders.js', () => ({
  remindersApi: { getMyReminders: vi.fn() },
}));
vi.mock('../api/readings.js', () => ({
  readingsApi: {
    create: vi.fn(),
    update: vi.fn(),
    remove: vi.fn(),
  },
}));

function renderDashboard() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <MemoryRouter>
          <DashboardPage />
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>
  );
}

describe('DashboardPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authApi.me.mockResolvedValue({
      user: { id: 'u-1', name: 'Aarav Sharma', email: 'demo@sweety.app', role: 'PATIENT' },
    });
    remindersApi.getMyReminders.mockResolvedValue({ reminders: [] });
    reportsApi.monthToDate.mockResolvedValue({
      type: 'month-to-date',
      startDate: '2026-12-01',
      endDate: '2026-12-22',
      stats: { count: 2, highest: 140, lowest: 100, average: 120 },
      dailySeries: [],
    });
    reportsApi.monthly.mockResolvedValue({
      type: 'monthly',
      startDate: '2026-11-01',
      endDate: '2026-11-30',
      stats: { count: 0, highest: null, lowest: null, average: null },
      dailySeries: [],
    });
  });

  it('shows Today’s Progress, formats 1-decimal averages, opens preselected create on empty slot, opens edit on completed slot, and renders 7-day trend', async () => {
    const user = userEvent.setup();
    reportsApi.daily.mockResolvedValue({
      type: 'daily',
      startDate: '2026-12-22',
      endDate: '2026-12-22',
      stats: { count: 2, highest: 140, lowest: 100, average: 120 },
      readings: [
        {
          id: 'r-1',
          readingDate: '2026-12-22',
          timeSlot: 'MORNING_FASTING',
          glucoseValue: 100,
        },
        {
          id: 'r-2',
          readingDate: '2026-12-22',
          timeSlot: 'AFTER_BREAKFAST',
          glucoseValue: 140,
        },
      ],
    });

    renderDashboard();

    expect(await screen.findByText('2 / 4 completed')).toBeInTheDocument();
    expect(screen.getByText("Today's Progress")).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: "Today's Progress" })).toHaveAttribute(
      'aria-valuenow',
      '2'
    );
    // Average 120 formatted to 120.0
    expect(screen.getAllByText('120.0').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/7-day glucose trend/i)).toBeInTheDocument();

    // Clicking empty After dinner card opens modal with AFTER_DINNER preselected
    await user.click(
      screen.getByRole('button', { name: /add reading for after dinner/i })
    );
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByLabelText(/time slot/i)).toHaveValue('AFTER_DINNER');

    await user.click(screen.getByRole('button', { name: /cancel/i }));

    // Clicking completed Morning (fasting) card opens edit mode with value 100
    await user.click(
      screen.getByRole('button', { name: /edit morning \(fasting\) reading/i })
    );
    expect(screen.getByRole('heading', { name: /edit reading/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/glucose value/i)).toHaveValue('100');
  });

  it('disables additional reading creation when all 4 slots are occupied while keeping editing available', async () => {
    const user = userEvent.setup();
    reportsApi.daily.mockResolvedValue({
      type: 'daily',
      startDate: '2026-12-22',
      endDate: '2026-12-22',
      stats: { count: 4, highest: 160, lowest: 98, average: 130 },
      readings: [
        { id: 'r-1', readingDate: '2026-12-22', timeSlot: 'MORNING_FASTING', glucoseValue: 98 },
        { id: 'r-2', readingDate: '2026-12-22', timeSlot: 'AFTER_BREAKFAST', glucoseValue: 132 },
        { id: 'r-3', readingDate: '2026-12-22', timeSlot: 'AFTER_LUNCH', glucoseValue: 160 },
        { id: 'r-4', readingDate: '2026-12-22', timeSlot: 'AFTER_DINNER', glucoseValue: 130 },
      ],
    });

    renderDashboard();

    expect(await screen.findByText('4 / 4 completed')).toBeInTheDocument();
    const addBtn = screen.getByRole('button', { name: /^add reading$/i });
    expect(addBtn).toBeDisabled();

    // Editing still opens cleanly
    await user.click(
      screen.getByRole('button', { name: /edit after lunch reading/i })
    );
    expect(screen.getByRole('heading', { name: /edit reading/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/glucose value/i)).toHaveValue('160');
  });
});
