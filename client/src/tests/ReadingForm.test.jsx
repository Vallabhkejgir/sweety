import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ReadingForm } from '../features/readings/ReadingForm.jsx';

describe('ReadingForm', () => {
  const today = '2026-12-20';

  it('shows required error when glucose value is empty or whitespace-only', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();

    render(<ReadingForm today={today} onSubmit={onSubmit} />);

    await user.click(screen.getByRole('button', { name: /save reading/i }));
    expect(screen.getByText('Please enter a glucose value.')).toBeInTheDocument();

    const valueInput = screen.getByLabelText(/glucose value/i);
    await user.type(valueInput, '   ');
    expect(screen.getByText('Please enter a glucose value.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /save reading/i }));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('enforces exact boundaries 39 (invalid), 40 (valid), 600 (valid), and 601 (invalid)', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();

    render(<ReadingForm today={today} onSubmit={onSubmit} />);

    const valueInput = screen.getByLabelText(/glucose value/i);

    await user.type(valueInput, '39');
    expect(
      screen.getByText('Value must be between 40 and 600 mg/dl.')
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /save reading/i }));
    expect(onSubmit).not.toHaveBeenCalled();

    await user.clear(valueInput);
    await user.type(valueInput, '601');
    expect(
      screen.getByText('Value must be between 40 and 600 mg/dl.')
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /save reading/i }));
    expect(onSubmit).not.toHaveBeenCalled();

    await user.clear(valueInput);
    await user.type(valueInput, '40');
    await user.click(screen.getByRole('button', { name: /save reading/i }));
    expect(onSubmit).toHaveBeenLastCalledWith({
      readingDate: today,
      timeSlot: 'MORNING_FASTING',
      glucoseValue: 40,
    });

    await user.clear(valueInput);
    await user.type(valueInput, '600');
    await user.click(screen.getByRole('button', { name: /save reading/i }));
    expect(onSubmit).toHaveBeenLastCalledWith({
      readingDate: today,
      timeSlot: 'MORNING_FASTING',
      glucoseValue: 600,
    });
  });

  it('shows whole-number error immediately for decimal glucose values', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();

    render(<ReadingForm today={today} onSubmit={onSubmit} />);

    await user.type(screen.getByLabelText(/glucose value/i), '125.5');
    expect(screen.getByText('Please enter a whole number.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /save reading/i }));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('shows future-date error when date is after today', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();

    render(<ReadingForm today={today} onSubmit={onSubmit} />);

    const dateInput = screen.getByLabelText(/date/i);
    fireEvent.change(dateInput, { target: { value: '2026-12-21' } });
    expect(screen.getByText('Date cannot be in the future.')).toBeInTheDocument();

    await user.type(screen.getByLabelText(/glucose value/i), '120');
    await user.click(screen.getByRole('button', { name: /save reading/i }));

    expect(screen.getByText('Date cannot be in the future.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('automatically selects the next available slot and disables occupied slots while excluding the edited slot', () => {
    const { rerender } = render(
      <ReadingForm
        mode="create"
        today={today}
        occupiedSlots={['MORNING_FASTING', 'AFTER_BREAKFAST']}
        onSubmit={vi.fn()}
      />
    );

    const slotSelect = screen.getByLabelText(/time slot/i);
    expect(slotSelect.value).toBe('AFTER_LUNCH');
    expect(
      screen.getByRole('option', { name: /morning \(fasting\)/i })
    ).toBeDisabled();
    expect(
      screen.getByRole('option', { name: /after breakfast/i })
    ).toBeDisabled();
    expect(
      screen.getByRole('option', { name: /after lunch/i })
    ).not.toBeDisabled();

    // In edit mode, the reading's own slot must remain enabled while other occupied slots stay disabled
    rerender(
      <ReadingForm
        mode="edit"
        today={today}
        occupiedSlots={['MORNING_FASTING', 'AFTER_BREAKFAST']}
        initialValues={{
          readingDate: today,
          timeSlot: 'AFTER_BREAKFAST',
          glucoseValue: 138,
        }}
        onSubmit={vi.fn()}
      />
    );

    expect(screen.getByLabelText(/time slot/i).value).toBe('AFTER_BREAKFAST');
    expect(
      screen.getByRole('option', { name: /morning \(fasting\)/i })
    ).toBeDisabled();
    expect(
      screen.getByRole('option', { name: /after breakfast/i })
    ).not.toBeDisabled();
  });

  it('preserves entered values on API error and disables duplicate submission while pending', async () => {
    const user = userEvent.setup();
    let resolveSubmit;
    const onSubmit = vi.fn(
      () =>
        new Promise((resolve) => {
          resolveSubmit = resolve;
        })
    );

    const { rerender } = render(
      <ReadingForm
        today={today}
        initialValues={{ readingDate: today, timeSlot: 'AFTER_LUNCH', glucoseValue: '' }}
        onSubmit={onSubmit}
      />
    );

    const valueInput = screen.getByLabelText(/glucose value/i);
    await user.type(valueInput, '148');

    const submitBtn = screen.getByRole('button', { name: /save reading/i });
    await user.click(submitBtn);
    expect(submitBtn).toBeDisabled();

    // Second click while pending must not invoke onSubmit again
    await user.click(submitBtn);
    expect(onSubmit).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveSubmit();
    });

    // Re-rendering with a server conflict error preserves the user's entered glucose value
    rerender(
      <ReadingForm
        today={today}
        initialValues={{ readingDate: today, timeSlot: 'AFTER_LUNCH', glucoseValue: '' }}
        serverError="You already have an After lunch reading for this date."
        onSubmit={onSubmit}
      />
    );

    expect(screen.getByRole('alert')).toHaveTextContent(
      'You already have an After lunch reading for this date.'
    );
    expect(screen.getByLabelText(/glucose value/i)).toHaveValue('148');
  });
});
