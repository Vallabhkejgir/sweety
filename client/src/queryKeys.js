function scopeUser(userId) {
  return userId || 'anonymous';
}

export const queryKeys = {
  auth: {
    all: () => ['auth'],
    me: () => ['auth', 'me'],
  },
  userScope: (userId) => ['user', scopeUser(userId)],
  readings: {
    all: (userId) => ['user', scopeUser(userId), 'readings'],
    lists: (userId) => ['user', scopeUser(userId), 'readings', 'list'],
    list: (userId, filters = {}) => [
      'user',
      scopeUser(userId),
      'readings',
      'list',
      filters,
    ],
  },
  reports: {
    all: (userId) => ['user', scopeUser(userId), 'reports'],
    daily: (userId, date) => ['user', scopeUser(userId), 'reports', 'daily', date],
    monthToDate: (userId, date) => [
      'user',
      scopeUser(userId),
      'reports',
      'month-to-date',
      date,
    ],
    monthly: (userId, date) => [
      'user',
      scopeUser(userId),
      'reports',
      'monthly',
      date,
    ],
  },
  reminders: {
    all: (userId) => ['user', scopeUser(userId), 'reminders'],
    mine: (userId) => ['user', scopeUser(userId), 'reminders', 'mine'],
  },
  doctor: {
    all: (userId) => ['user', scopeUser(userId), 'doctor'],
    patients: (userId) => ['user', scopeUser(userId), 'doctor', 'patients'],
    reminders: (userId) => ['user', scopeUser(userId), 'doctor', 'reminders'],
    patientReports: (userId, patientId) => [
      'user',
      scopeUser(userId),
      'doctor',
      'patient',
      patientId,
      'reports',
    ],
    patientReport: (userId, patientId, type, date) => [
      'user',
      scopeUser(userId),
      'doctor',
      'patient',
      patientId,
      'reports',
      type,
      date,
    ],
  },
};
