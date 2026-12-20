export const TIME_SLOTS = [
  'MORNING_FASTING',
  'AFTER_BREAKFAST',
  'AFTER_LUNCH',
  'AFTER_DINNER',
];

export const TIME_SLOT_META = {
  MORNING_FASTING: {
    label: 'Morning (fasting)',
    articleLabel: 'a Morning (fasting)',
    order: 1,
  },
  AFTER_BREAKFAST: {
    label: 'After breakfast',
    articleLabel: 'an After breakfast',
    order: 2,
  },
  AFTER_LUNCH: {
    label: 'After lunch',
    articleLabel: 'an After lunch',
    order: 3,
  },
  AFTER_DINNER: {
    label: 'After dinner',
    articleLabel: 'an After dinner',
    order: 4,
  },
};

export const GLUCOSE_MIN = 40;
export const GLUCOSE_MAX = 600;
export const MAX_READINGS_PER_DAY = 4;

export function formatDuplicateSlotMessage(timeSlot) {
  const meta = TIME_SLOT_META[timeSlot];
  if (!meta) {
    return 'You already have a reading for this time slot and date.';
  }
  return `You already have ${meta.articleLabel} reading for this date.`;
}
