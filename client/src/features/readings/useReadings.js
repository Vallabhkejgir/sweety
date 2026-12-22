import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { readingsApi } from '../../api/readings.js';
import { remindersApi } from '../../api/reminders.js';
import { queryKeys } from '../../queryKeys.js';
import { useCurrentUser } from '../auth/useAuth.js';

export function useReadingsList(filters) {
  const { data: user } = useCurrentUser();
  const userId = user?.id;

  return useQuery({
    queryKey: queryKeys.readings.list(userId, filters),
    queryFn: ({ signal }) => readingsApi.list(filters, { signal }),
    enabled: Boolean(userId),
  });
}

export function useMyReminders() {
  const { data: user } = useCurrentUser();
  const userId = user?.id;

  return useQuery({
    queryKey: queryKeys.reminders.mine(userId),
    queryFn: ({ signal }) => remindersApi.getMyReminders({ signal }),
    enabled: Boolean(userId),
  });
}

function invalidatePatientQueries(queryClient, userId) {
  queryClient.invalidateQueries({ queryKey: queryKeys.readings.all(userId) });
  queryClient.invalidateQueries({ queryKey: queryKeys.reports.all(userId) });
  queryClient.invalidateQueries({ queryKey: queryKeys.reminders.all(userId) });
}

export function useCreateReading() {
  const queryClient = useQueryClient();
  const { data: user } = useCurrentUser();

  return useMutation({
    mutationFn: readingsApi.create,
    onSuccess: () => {
      invalidatePatientQueries(queryClient, user?.id);
    },
  });
}

export function useUpdateReading() {
  const queryClient = useQueryClient();
  const { data: user } = useCurrentUser();

  return useMutation({
    mutationFn: ({ id, payload }) => readingsApi.update(id, payload),
    onSuccess: () => {
      invalidatePatientQueries(queryClient, user?.id);
    },
  });
}

export function useDeleteReading() {
  const queryClient = useQueryClient();
  const { data: user } = useCurrentUser();

  return useMutation({
    mutationFn: readingsApi.remove,
    onSuccess: () => {
      invalidatePatientQueries(queryClient, user?.id);
    },
  });
}
