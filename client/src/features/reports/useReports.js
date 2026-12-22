import { useQuery } from '@tanstack/react-query';
import { reportsApi } from '../../api/reports.js';
import { queryKeys } from '../../queryKeys.js';
import { useCurrentUser } from '../auth/useAuth.js';

export function useDailyReport(date, enabled = true) {
  const { data: user } = useCurrentUser();
  const userId = user?.id;

  return useQuery({
    queryKey: queryKeys.reports.daily(userId, date),
    queryFn: ({ signal }) => reportsApi.daily(date, { signal }),
    enabled: Boolean(userId && date) && enabled,
  });
}

export function useMonthToDateReport(date, enabled = true) {
  const { data: user } = useCurrentUser();
  const userId = user?.id;

  return useQuery({
    queryKey: queryKeys.reports.monthToDate(userId, date),
    queryFn: ({ signal }) => reportsApi.monthToDate(date, { signal }),
    enabled: Boolean(userId && date) && enabled,
  });
}

export function useMonthlyReport(date, enabled = true) {
  const { data: user } = useCurrentUser();
  const userId = user?.id;

  return useQuery({
    queryKey: queryKeys.reports.monthly(userId, date),
    queryFn: ({ signal }) => reportsApi.monthly(date, { signal }),
    enabled: Boolean(userId && date) && enabled,
  });
}
