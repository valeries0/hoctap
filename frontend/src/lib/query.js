import axios from 'axios';
import { QueryClient } from '@tanstack/react-query';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 20_000,
      refetchOnWindowFocus: false,
      retry: (count, err) => {
        const status = err?.response?.status;
        if (axios.isCancel(err) || (status >= 400 && status < 500)) return false;
        return count < 2;
      },
    },
    mutations: {
      retry: false,
      gcTime: 0,
    },
  },
});

export function clearPrivateData() {
  // Hủy đồng bộ trước khi xóa cả query và mutation trong cùng lượt đổi phiên.
  const cancelled = queryClient.cancelQueries({}, { silent: true });
  queryClient.clear();
  return cancelled;
}

export const refreshForUser = clearPrivateData;
