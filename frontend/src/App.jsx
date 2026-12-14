import { useQuery } from '@tanstack/react-query';
import { Activity, RefreshCw } from 'lucide-react';
import { get, errMsg } from './lib/api';
import Button from './components/ui/Button';

export default function App() {
  const api = useQuery({ queryKey: ['health'], queryFn: () => get('/health'), retry: false });
  const db = useQuery({ queryKey: ['health', 'db'], queryFn: () => get('/health/db'), retry: false, enabled: false });

  return (
    <main className="mx-auto max-w-xl px-6 py-20">
      <Activity className="mb-6 size-10 text-brand" aria-hidden />
      <h1 className="text-3xl font-semibold tracking-tight">Kiểm tra kết nối</h1>
      <p className="mt-3 text-fg-2">Chạy API trước. Khi PostgreSQL đã khởi động, hãy kiểm tra cả cơ sở dữ liệu.</p>
      <dl className="my-8 divide-y divide-line rounded-2xl border border-line bg-raised px-5" aria-live="polite">
        {[['API', api], ['PostgreSQL', db]].map(([name, query]) => (
          <div key={name} className="flex flex-wrap justify-between gap-2 py-5">
            <dt className="font-medium">{name}</dt>
            <dd className="text-fg-2">{query.isFetching ? 'Đang kiểm tra…' : query.isError ? errMsg(query.error)
              : query.isPending ? 'Chưa kiểm tra' : query.data?.ok ? 'Đã kết nối' : 'Phản hồi không hợp lệ'}</dd>
          </div>
        ))}
      </dl>
      <Button variant="primary" icon={RefreshCw} loading={api.isFetching || db.isFetching}
        onClick={() => Promise.all([api.refetch(), db.refetch()])}>Kiểm tra cả hai</Button>
    </main>
  );
}
