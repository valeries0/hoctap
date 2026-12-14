import { QueryClient } from '@tanstack/react-query';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 20_000,
      refetchOnWindowFocus: false,
      // Không thử lại lỗi 4xx (sai quyền, không tìm thấy...)
      retry: (count, err) => (err?.response?.status >= 400 && err?.response?.status < 500 ? false : count < 2),
    },
  },
});

// Khi đăng nhập/đăng xuất: bỏ dữ liệu đang không dùng (có thể là dữ liệu riêng của người cũ), tải lại các truy vấn đang hiển thị
export const refreshForUser = () => {
  queryClient.removeQueries({ type: 'inactive' });
  queryClient.invalidateQueries({ type: 'active' });
};
