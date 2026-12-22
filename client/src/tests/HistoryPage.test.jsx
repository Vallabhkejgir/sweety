import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { authApi } from '../api/auth.js';
import { readingsApi } from '../api/readings.js';
import { reportsApi } from '../api/reports.js';
import { ToastProvider } from '../components/ToastProvider.jsx';
import { HistoryPage } from '../features/readings/HistoryPage.jsx';

vi.mock('../api/auth.js', () => ({
  authApi: { me: vi.fn() },
}));
vi.mock('../api/readings.js', () => ({
  readingsApi: {
    list: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    remove: vi.fn(),
  },
}));
vi.mock('../api/reports.js', () => ({
  reportsApi: {
    daily: vi.fn(),
  },
}));

function renderHistory() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <MemoryRouter>
          <HistoryPage />
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>
  );
}

describe('HistoryPage', () => {
  let items;

  beforeEach(() => {
    vi.clearAllMocks();
    authApi.me.mockResolvedValue({
      user: { id: 'u-1', name: 'Aarav Sharma', email: 'demo@sweety.app', role: 'PATIENT' },
    });
    reportsApi.daily.mockResolvedValue({ readings: [] });

    items = Array.from({ length: 21 }, (_, idx) => ({
      id: `item-${idx + 1}`,
      readingDate: `2026-12-${String(22 - Math.min(idx, 20)).padStart(2, '0')}`,
      timeSlot: 'MORNING_FASTING',
      glucoseValue: 100 + idx,
    }));

    readingsApi.list.mockImplementation(async ({ page = 1, slot } = {}) => {
      const filtered = slot ? items.filter((i) => i.timeSlot === slot) : items;
      const start = (page - 1) * 20;
      const slice = filtered.slice(start, start + 20);
      return {
        data: slice,
        pagination: {
          page,
          limit: 20,
          totalItems: filtered.length,
          totalPages: filtered.length === 0 ? 0 : Math.ceil(filtered.length / 20),
        },
      };
    });

    readingsApi.remove.mockImplementation(async (id) => {
      items = items.filter((i) => i.id !== id);
      return null;
    });
  });

  it('uses an accessible deletion modal, shows toast feedback, preserves filters, and navigates to the previous page when deleting the last item on page 2', async () => {
    const user = userEvent.setup();
    renderHistory();

    expect(await screen.findByText(/Page 1 of 2/i)).toBeInTheDocument();
    expect(screen.getByTestId('history-mobile-cards')).toBeInTheDocument();

    // Apply slot filter and verify it stays active
    await user.selectOptions(screen.getByLabelText(/time slot/i), 'MORNING_FASTING');
    expect(await screen.findByText(/Page 1 of 2/i)).toBeInTheDocument();

    // Move to page 2 (which has 1 item: item-21)
    await user.click(screen.getByRole('button', { name: /next/i }));
    expect(await screen.findByText(/Page 2 of 2/i)).toBeInTheDocument();

    // Click Delete -> opens accessible confirmation modal instead of window.confirm
    const deleteButtons = screen.getAllByRole('button', {
      name: /delete reading on/i,
    });
    await user.click(deleteButtons[0]);

    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent(/permanently delete/i);

    await user.click(screen.getByRole('button', { name: /^delete$/i }));

    // Automatically navigates back to Page 1 of 1 with filter preserved and toast shown
    await waitFor(() => {
      expect(screen.getByText(/Page 1 of 1 \(20 readings\)/i)).toBeInTheDocument();
    });
    expect(screen.getByLabelText(/time slot/i)).toHaveValue('MORNING_FASTING');
    expect(screen.getByTestId('toast-success')).toHaveTextContent(
      'Glucose reading deleted.'
    );
  });
});
