import { useQuery } from '@tanstack/react-query';
import { reportsApi } from '../../api/reports.js';

export function useDailyReport(date, enabled = true) {
  return useQuery({
    queryKey: ['reports', 'daily', date],
    queryFn: () => reportsApi.daily(date),
    enabled: Boolean(date) && enabled,
  });
}

export function useMonthToDateReport(date, enabled = true) {
  return useQuery({
    queryKey: ['reports', 'month-to-date', date],
    queryFn: () => reportsApi.monthToDate(date),
    enabled: Boolean(date) && enabled,
  });
}

export function useMonthlyReport(date, enabled = true) {
  return useQuery({
    queryKey: ['reports', 'monthly', date],
    queryFn: () => reportsApi.monthly(date),
    enabled: Boolean(date) && enabled,
  });
}
