import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { doctorApi } from '../../api/doctor.js';

export function useDoctorPatients() {
  return useQuery({
    queryKey: ['doctor', 'patients'],
    queryFn: () => doctorApi.getPatients(),
  });
}

export function useDoctorPatientDailyReport(patientId, date, enabled = true) {
  return useQuery({
    queryKey: ['doctor', 'patient', patientId, 'reports', 'daily', date],
    queryFn: () => doctorApi.getPatientDailyReport(patientId, date),
    enabled: Boolean(patientId && date) && enabled,
  });
}

export function useDoctorPatientMonthToDateReport(patientId, date, enabled = true) {
  return useQuery({
    queryKey: ['doctor', 'patient', patientId, 'reports', 'month-to-date', date],
    queryFn: () => doctorApi.getPatientMonthToDateReport(patientId, date),
    enabled: Boolean(patientId && date) && enabled,
  });
}

export function useDoctorPatientMonthlyReport(patientId, date, enabled = true) {
  return useQuery({
    queryKey: ['doctor', 'patient', patientId, 'reports', 'monthly', date],
    queryFn: () => doctorApi.getPatientMonthlyReport(patientId, date),
    enabled: Boolean(patientId && date) && enabled,
  });
}

export function useDoctorReminders() {
  return useQuery({
    queryKey: ['doctor', 'reminders'],
    queryFn: () => doctorApi.getReminders(),
  });
}

export function useRunDoctorReminders() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (date) => doctorApi.runReminders(date),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['doctor', 'reminders'] });
      queryClient.invalidateQueries({ queryKey: ['doctor', 'patients'] });
    },
  });
}
