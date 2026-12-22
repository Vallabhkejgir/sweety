import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { doctorApi } from '../../api/doctor.js';
import { queryKeys } from '../../queryKeys.js';
import { useCurrentUser } from '../auth/useAuth.js';

export function useDoctorPatients() {
  const { data: user } = useCurrentUser();
  const userId = user?.id;

  return useQuery({
    queryKey: queryKeys.doctor.patients(userId),
    queryFn: ({ signal }) => doctorApi.getPatients({ signal }),
    enabled: Boolean(userId),
  });
}

export function useDoctorPatientDailyReport(patientId, date, enabled = true) {
  const { data: user } = useCurrentUser();
  const userId = user?.id;

  return useQuery({
    queryKey: queryKeys.doctor.patientReport(userId, patientId, 'daily', date),
    queryFn: ({ signal }) =>
      doctorApi.getPatientDailyReport(patientId, date, { signal }),
    enabled: Boolean(userId && patientId && date) && enabled,
  });
}

export function useDoctorPatientMonthToDateReport(patientId, date, enabled = true) {
  const { data: user } = useCurrentUser();
  const userId = user?.id;

  return useQuery({
    queryKey: queryKeys.doctor.patientReport(
      userId,
      patientId,
      'month-to-date',
      date
    ),
    queryFn: ({ signal }) =>
      doctorApi.getPatientMonthToDateReport(patientId, date, { signal }),
    enabled: Boolean(userId && patientId && date) && enabled,
  });
}

export function useDoctorPatientMonthlyReport(patientId, date, enabled = true) {
  const { data: user } = useCurrentUser();
  const userId = user?.id;

  return useQuery({
    queryKey: queryKeys.doctor.patientReport(userId, patientId, 'monthly', date),
    queryFn: ({ signal }) =>
      doctorApi.getPatientMonthlyReport(patientId, date, { signal }),
    enabled: Boolean(userId && patientId && date) && enabled,
  });
}

export function useDoctorReminders() {
  const { data: user } = useCurrentUser();
  const userId = user?.id;

  return useQuery({
    queryKey: queryKeys.doctor.reminders(userId),
    queryFn: ({ signal }) => doctorApi.getReminders({ signal }),
    enabled: Boolean(userId),
  });
}

export function useRunDoctorReminders() {
  const queryClient = useQueryClient();
  const { data: user } = useCurrentUser();

  return useMutation({
    mutationFn: (date) => doctorApi.runReminders(date),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.doctor.reminders(user?.id),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.doctor.patients(user?.id),
      });
    },
  });
}
