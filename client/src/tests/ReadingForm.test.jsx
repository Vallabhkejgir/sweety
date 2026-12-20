import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ReadingForm } from '../features/readings/ReadingForm.jsx';

describe('ReadingForm', () => {
  const today = '2026-12-20';

  it('shows required error when glucose value is empty', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();

    render(<ReadingForm today={today} onSubmit={onSubmit} />);

    await user.click(screen.getByRole('button', { name: /save reading/i }));

    expect(screen.getByText('Please enter a glucose value.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('shows range error for values below 40 or above 600', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();

    render(<ReadingForm today={today} onSubmit={onSubmit} />);

    const valueInput = screen.getByLabelText(/glucose value/i);
    await user.type(valueInput, '35');
    await user.click(screen.getByRole('button', { name: /save reading/i }));
    expect(screen.getByText('Value must be between 40 and 600 mg/dl.')).toBeInTheDocument();

    await user.clear(valueInput);
    await user.type(valueInput, '650');
    await user.click(screen.getByRole('button', { name: /save reading/i }));
    expect(screen.getByText('Value must be between 40 and 600 mg/dl.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('shows whole-number error for decimal glucose values', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();

    render(<ReadingForm today={today} onSubmit={onSubmit} />);

    await user.type(screen.getByLabelText(/glucose value/i), '125.5');
    await user.click(screen.getByRole('button', { name: /save reading/i }));

    expect(screen.getByText('Please enter a whole number.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('shows future-date error when date is after today', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();

    render(<ReadingForm today={today} onSubmit={onSubmit} />);

    const dateInput = screen.getByLabelText(/date/i);
    fireEvent.change(dateInput, { target: { value: '2026-12-21' } });
    await user.type(screen.getByLabelText(/glucose value/i), '120');
    await user.click(screen.getByRole('button', { name: /save reading/i }));

    expect(screen.getByText('Date cannot be in the future.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('submits valid integer payload when all fields pass validation', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();

    render(<ReadingForm today={today} onSubmit={onSubmit} />);

    await user.selectOptions(screen.getByLabelText(/time slot/i), 'AFTER_LUNCH');
    await user.type(screen.getByLabelText(/glucose value/i), '148');
    await user.click(screen.getByRole('button', { name: /save reading/i }));

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith({
      readingDate: today,
      timeSlot: 'AFTER_LUNCH',
      glucoseValue: 148,
    });
  });

  it('displays server conflict error alerts such as duplicate slot or daily limit', () => {
    render(
      <ReadingForm
        today={today}
        onSubmit={vi.fn()}
        serverError="You already have an After lunch reading for this date."
      />
    );

    expect(screen.getByRole('alert')).toHaveTextContent(
      'You already have an After lunch reading for this date.'
    );
  });
});
