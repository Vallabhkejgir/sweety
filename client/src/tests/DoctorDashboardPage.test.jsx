import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { authApi } from '../api/auth.js';
import { doctorApi } from '../api/doctor.js';
import { DoctorDashboardPage } from '../features/doctor/DoctorDashboardPage.jsx';

vi.mock('../api/auth.js', () => ({
  authApi: {
    me: vi.fn(),
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
  },
}));

vi.mock('../api/doctor.js', () => ({
  doctorApi: {
    getPatients: vi.fn(),
    getReminders: vi.fn(),
    runReminders: vi.fn(),
  },
}));

function renderDoctorDashboard() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <DoctorDashboardPage />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('DoctorDashboardPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authApi.me.mockResolvedValue({
      user: {
        id: 'doc-1',
        name: 'Dr. Meera Kulkarni',
        email: 'doctor@sweety.app',
        role: 'DOCTOR',
      },
    });
    doctorApi.getPatients.mockResolvedValue({
      date: '2026-12-21',
      patients: [
        {
          id: 'p-1',
          name: 'Aarav Sharma',
          email: 'demo@sweety.app',
          todayCount: 2,
          todayAverage: 121,
          recentAverage: 132.5,
          latestReading: {
            readingDate: '2026-12-21',
            timeSlot: 'AFTER_BREAKFAST',
            glucoseValue: 138,
          },
        },
        {
          id: 'p-2',
          name: 'Priya Nair',
          email: 'priya@sweety.app',
          todayCount: 4,
          todayAverage: 128,
          recentAverage: 126.4,
          latestReading: {
            readingDate: '2026-12-21',
            timeSlot: 'AFTER_DINNER',
            glucoseValue: 130,
          },
        },
      ],
      summary: {
        totalPatients: 2,
        completedToday: 1,
        needsReminderToday: 1,
        cohortAverage: 129.5,
      },
    });
    doctorApi.getReminders.mockResolvedValue({ reminders: [] });
    doctorApi.runReminders.mockResolvedValue({
      mode: 'inline',
      date: '2026-12-21',
      result: {
        incompletePatients: 1,
        remindersLogged: 1,
        skippedExisting: 0,
      },
    });
  });

  it('renders assigned patients, supports search filtering, and triggers daily reminder checks', async () => {
    const user = userEvent.setup();
    renderDoctorDashboard();

    expect(await screen.findByText('Aarav Sharma')).toBeInTheDocument();
    expect(screen.getByText('Priya Nair')).toBeInTheDocument();
    expect(screen.getByText('2/4 today')).toBeInTheDocument();
    expect(screen.getByText('4/4 today')).toBeInTheDocument();

    // Filter patients by name
    const searchInput = screen.getByLabelText(/search assigned patients/i);
    await user.type(searchInput, 'Priya');
    expect(screen.queryByText('Aarav Sharma')).not.toBeInTheDocument();
    expect(screen.getByText('Priya Nair')).toBeInTheDocument();

    // Trigger daily reminder check
    await user.click(screen.getByRole('button', { name: /run daily reminder check/i }));
    await waitFor(() => {
      expect(doctorApi.runReminders).toHaveBeenCalledTimes(1);
    });
    expect(await screen.findByRole('status')).toHaveTextContent(/1 new reminder\(s\) logged/i);
  });
});
