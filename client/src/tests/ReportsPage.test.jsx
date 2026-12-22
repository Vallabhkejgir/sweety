import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { authApi } from '../api/auth.js';
import { reportsApi } from '../api/reports.js';
import { ToastProvider } from '../components/ToastProvider.jsx';
import { CustomTrendTooltip } from '../features/reports/MonthlyTrendChart.jsx';
import { ReportsPage } from '../features/reports/ReportsPage.jsx';
import { queryKeys } from '../queryKeys.js';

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

function renderReports() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <MemoryRouter>
          <ReportsPage />
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>
  );
}

describe('ReportsPage & queryKeys', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authApi.me.mockResolvedValue({
      user: { id: 'u-42', name: 'Priya Nair', email: 'priya@sweety.app', role: 'PATIENT' },
    });
  });

  it('includes authenticated user IDs in query keys to prevent cross-account cache bleed', () => {
    expect(queryKeys.reports.monthly('user-a', '2026-10-15')).not.toEqual(
      queryKeys.reports.monthly('user-b', '2026-10-15')
    );
    expect(queryKeys.readings.list('user-a', { page: 1 })).toContain('user-a');
  });

  it('renames Monthly to Previous Month, shows exact start and end dates, and formats 120 as 120.0', async () => {
    const user = userEvent.setup();

    reportsApi.daily.mockResolvedValue({
      type: 'daily',
      startDate: '2026-12-22',
      endDate: '2026-12-22',
      stats: { count: 0, highest: null, lowest: null, average: null },
      readings: [],
    });
    reportsApi.monthly.mockResolvedValue({
      type: 'monthly',
      startDate: '2026-11-01',
      endDate: '2026-11-30',
      stats: { count: 4, highest: 145, lowest: 95, average: 120 },
      dailySeries: [
        {
          date: '2026-11-01',
          average: 120,
          highest: 145,
          lowest: 95,
          count: 2,
          slots: {
            MORNING_FASTING: 95,
            AFTER_BREAKFAST: null,
            AFTER_LUNCH: 145,
            AFTER_DINNER: null,
          },
        },
      ],
    });

    renderReports();

    // Daily report is empty -> meaningful empty state with Add reading action
    expect(await screen.findByText('No readings for this period')).toBeInTheDocument();
    expect(screen.getByTestId('report-date-range')).toHaveTextContent(
      'Start: 22 Dec 2026 · End: 22 Dec 2026'
    );
    expect(
      screen.getByRole('button', { name: /add reading/i })
    ).toBeInTheDocument();

    // Switch to Previous Month tab
    const prevMonthTab = screen.getByRole('tab', { name: 'Previous Month' });
    await user.click(prevMonthTab);

    expect(await screen.findByText('120.0')).toBeInTheDocument();
    expect(screen.getByTestId('report-date-range')).toHaveTextContent(
      'Start: 1 Nov 2026 · End: 30 Nov 2026'
    );
  });

  it('renders chart tooltips with formatted date, 1-decimal average, meal slot labels, and mg/dl units', () => {
    render(
      <CustomTrendTooltip
        active={true}
        payload={[
          {
            payload: {
              date: '2026-11-12',
              count: 2,
              average: 120,
              lowest: 98,
              highest: 142,
              slots: {
                MORNING_FASTING: 98,
                AFTER_BREAKFAST: 142,
                AFTER_LUNCH: null,
                AFTER_DINNER: null,
              },
            },
          },
        ]}
      />
    );

    expect(screen.getByText('12 Nov 2026')).toBeInTheDocument();
    expect(screen.getByText(/Daily average: 120\.0 mg\/dl/i)).toBeInTheDocument();
    expect(screen.getByText('Morning (fasting)')).toBeInTheDocument();
    expect(screen.getByText('98 mg/dl')).toBeInTheDocument();
    expect(screen.getByText('After breakfast')).toBeInTheDocument();
    expect(screen.getByText('142 mg/dl')).toBeInTheDocument();
  });
});
