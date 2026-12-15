import { fold } from '../lib/search';
import { useAuth } from '../auth/AuthProvider';
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Wallet, ReceiptText, CreditCard, CalendarDays, CheckCircle2, XCircle,
  Clock, Search, Percent, Save, ArrowUpRight, ArrowDownRight, BookOpen,
} from 'lucide-react';
import api, { errMsg } from '../lib/api';
import Modal from '../components/ui/Modal';
import Button from '../components/ui/Button';

const fmt = (n) => Number(n ?? 0).toLocaleString('vi-VN');
const money = (n) => `${fmt(n)} đ`;
const dt = (s) => {
  if (!s) return '—';
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString('vi-VN');
};
const termKey = (t) => `${t.academicYear}::${t.semester}`;
const termLabel = (t) => `${t.academicYear} · ${t.semester}`;

const TX_STATUS = {
  PENDING: { label: 'Chờ thanh toán', cls: 'text-amber-600 dark:text-amber-400 bg-amber-500/10', Icon: Clock },
  PAID: { label: 'Đã thanh toán', cls: 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10', Icon: CheckCircle2 },
  CANCELLED: { label: 'Đã hủy', cls: 'text-fg-2 bg-canvas', Icon: XCircle },
};

const TERM_STATUS = {
  PAID: { label: 'Đã thanh toán', cls: 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10', Icon: CheckCircle2 },
  PARTIAL: { label: 'Thanh toán một phần', cls: 'text-amber-600 dark:text-amber-400 bg-amber-500/10', Icon: Clock },
  UNPAID: { label: 'Chưa thanh toán', cls: 'text-amber-600 dark:text-amber-400 bg-amber-500/10', Icon: Clock },
  NONE: { label: 'Không phát sinh', cls: 'text-fg-2 bg-canvas', Icon: CheckCircle2 },
};

function getTermStatus(term) {
  const paid = Number(term?.paid ?? 0);
  const due = Number(term?.due ?? 0);
  if (due > 0) return paid > 0 ? 'PARTIAL' : 'UNPAID';
  return paid > 0 ? 'PAID' : 'NONE';
}

function Badge({ config }) {
  const Icon = config.Icon;
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${config.cls}`}>
      <Icon size={12} /> {config.label}
    </span>
  );
}

function StatusBadge({ status }) {
  return <Badge config={TX_STATUS[status] ?? TX_STATUS.CANCELLED} />;
}

function TermStatusBadge({ term }) {
  return <Badge config={TERM_STATUS[getTermStatus(term)]} />;
}

function StatCard({ icon: Icon, label, value, sub, tone = 'brand' }) {
  const toneCls =
    tone === 'brand'
      ? 'text-brand'
      : tone === 'due'
        ? 'text-amber-600 dark:text-amber-400'
        : 'text-fg';
  return (
    <div className='min-w-0 rounded-card border border-line bg-raised p-4'>
      <div className='flex items-center gap-2 text-xs font-medium text-fg-2'>
        <Icon size={15} className='shrink-0' />
        <span className='truncate'>{label}</span>
      </div>
      <div className={`mt-1.5 break-words text-xl font-semibold tabular-nums sm:text-2xl ${toneCls}`}>{value}</div>
      {sub && <div className='mt-1 text-xs text-fg-2'>{sub}</div>}
    </div>
  );
}

function Tabs({ history }) {
  const base = 'inline-flex items-center gap-1.5 rounded-card border px-3 py-1.5 text-sm font-medium transition-colors';
  return (
    <div className='flex flex-wrap gap-2'>
      <Link
        to='/tai-chinh/cong-no'
        className={`${base} ${!history ? 'bg-brand text-brand-fg border-transparent' : 'bg-raised border-line text-fg-2 hover:text-fg'}`}
      >
        <Wallet size={15} /> Công nợ
      </Link>
      <Link
        to='/tai-chinh/lich-su'
        className={`${base} ${history ? 'bg-brand text-brand-fg border-transparent' : 'bg-raised border-line text-fg-2 hover:text-fg'}`}
      >
        <ReceiptText size={15} /> Lịch sử giao dịch
      </Link>
    </div>
  );
}

function TermSelect({ terms, value, onChange }) {
  return (
    <select aria-label='Học kỳ'
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className='w-full rounded-card border border-line bg-raised px-3 py-1.5 text-sm text-fg outline-none focus:border-brand sm:w-auto'
    >
      {terms.map((t) => (
        <option key={termKey(t)} value={termKey(t)}>
          {termLabel(t)}
        </option>
      ))}
    </select>
  );
}

function CoursesTable({ term, onPay, busy }) {
  if (!term) return null;
  const items = term.items ?? [];
  const activeItems = items.filter((it) => !it.withdrawn);
  const totalCredits = activeItems.reduce((a, it) => a + Number(it.credits || 0), 0);
  const totalAmount = items.reduce((a, it) => a + Number(it.amount || 0), 0);
  const paid = Number(term.paid ?? 0);
  const due = Number(term.due ?? 0);

  return (
    <div className='min-w-0 overflow-hidden rounded-card border border-line bg-raised'>
      <div className='flex flex-wrap items-center justify-between gap-3 border-b border-line p-3 sm:p-4'>
        <div className='min-w-0'>
          <div className='flex items-center gap-2 font-medium text-fg'>
            <BookOpen size={16} className='shrink-0' />
            <span>{termLabel(term)}</span>
          </div>
          <div className='mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-fg-2 tabular-nums'>
            <span>Đã nộp: <strong className='font-medium text-fg'>{money(paid)}</strong></span>
            <span>Còn nợ: <strong className='font-medium text-amber-600 dark:text-amber-400'>{money(due)}</strong></span>
          </div>
        </div>
        <Button variant='brand' disabled={busy || due <= 0} onClick={onPay}>
          <CreditCard size={15} />
          {due > 0 ? `Thanh toán ${money(due)}` : paid > 0 ? 'Đã thanh toán' : 'Không có công nợ'}
        </Button>
      </div>
      <div className='w-full overflow-x-auto'>
        <table className='w-full min-w-[600px] text-sm'>
          <thead className='bg-canvas text-xs text-fg-2'>
            <tr>
              <th className='px-3 py-2 text-left font-medium sm:px-4'>Mã</th>
              <th className='px-3 py-2 text-left font-medium sm:px-4'>Tên môn</th>
              <th className='px-3 py-2 text-right font-medium sm:px-4'>TC</th>
              <th className='px-3 py-2 text-right font-medium sm:px-4'>Đơn giá</th>
              <th className='px-3 py-2 text-right font-medium sm:px-4'>Thành tiền</th>
              <th className='px-3 py-2 text-center font-medium sm:px-4'>Trạng thái</th>
            </tr>
          </thead>
          <tbody>
            {items.length === 0 && (
              <tr>
                <td colSpan={6} className='px-4 py-6 text-center text-fg-2'>Không có môn học nào trong học kỳ này.</td>
              </tr>
            )}
            {items.map((it, i) => (
              <tr key={`${it.code}-${i}`} className={`border-t border-line ${it.withdrawn ? 'opacity-60' : ''}`}>
                <td className='whitespace-nowrap px-3 py-2 font-mono text-xs text-fg-2 sm:px-4'>{it.code}</td>
                <td className={`px-3 py-2 text-fg sm:px-4 ${it.withdrawn ? 'line-through text-fg-2' : ''}`}>{it.name}</td>
                <td className='whitespace-nowrap px-3 py-2 text-right tabular-nums text-fg-2 sm:px-4'>{it.credits}</td>
                <td className='whitespace-nowrap px-3 py-2 text-right tabular-nums text-fg-2 sm:px-4'>{fmt(it.rate)}</td>
                <td className='whitespace-nowrap px-3 py-2 text-right tabular-nums text-fg sm:px-4'>{money(it.amount)}</td>
                <td className='px-3 py-2 text-center sm:px-4'>
                  {it.withdrawn ? (
                    <span className='inline-flex items-center whitespace-nowrap rounded-full bg-canvas px-2 py-0.5 text-xs font-medium text-fg-2'>
                      Đã rút · Đã thanh toán
                    </span>
                  ) : it.paid ? (
                    <StatusBadge status='PAID' />
                  ) : (
                    <Badge config={TERM_STATUS.UNPAID} />
                  )}
                </td>
              </tr>
            ))}
          </tbody>
          {items.length > 0 && (
            <tfoot className='border-t border-line bg-canvas font-medium'>
              <tr>
                <td className='px-3 py-2 text-fg-2 sm:px-4' colSpan={2}>Tổng cộng (không tính môn đã rút)</td>
                <td className='whitespace-nowrap px-3 py-2 text-right tabular-nums text-fg sm:px-4'>{totalCredits}</td>
                <td />
                <td className='whitespace-nowrap px-3 py-2 text-right tabular-nums text-fg sm:px-4'>{money(totalAmount)}</td>
                <td />
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  );
}

function TermsSummary({ terms }) {
  return (
    <div className='min-w-0 overflow-hidden rounded-card border border-line bg-raised'>
      <div className='border-b border-line p-3 font-medium text-fg sm:p-4'>Tổng hợp công nợ các học kỳ</div>
      <div className='w-full overflow-x-auto'>
        <table className='w-full min-w-[520px] text-sm'>
          <thead className='bg-canvas text-xs text-fg-2'>
            <tr>
              <th className='px-3 py-2 text-left font-medium sm:px-4'>Năm học</th>
              <th className='px-3 py-2 text-left font-medium sm:px-4'>Học kỳ</th>
              <th className='px-3 py-2 text-right font-medium sm:px-4'>Đã nộp</th>
              <th className='px-3 py-2 text-right font-medium sm:px-4'>Còn nợ</th>
              <th className='px-3 py-2 text-center font-medium sm:px-4'>Trạng thái</th>
            </tr>
          </thead>
          <tbody>
            {terms.length === 0 && (
              <tr>
                <td colSpan={5} className='px-4 py-6 text-center text-fg-2'>Chưa có dữ liệu học kỳ.</td>
              </tr>
            )}
            {terms.map((t) => (
              <tr key={termKey(t)} className='border-t border-line'>
                <td className='whitespace-nowrap px-3 py-2 text-fg sm:px-4'>{t.academicYear}</td>
                <td className='whitespace-nowrap px-3 py-2 text-fg-2 sm:px-4'>{t.semester}</td>
                <td className='whitespace-nowrap px-3 py-2 text-right tabular-nums text-fg sm:px-4'>{money(t.paid)}</td>
                <td className='whitespace-nowrap px-3 py-2 text-right tabular-nums text-fg sm:px-4'>{money(t.due)}</td>
                <td className='px-3 py-2 text-center sm:px-4'><TermStatusBadge term={t} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function TransactionsTable({ transactions, onPay, onCancel, busy }) {
  const [q, setQ] = useState('');
  const filtered = useMemo(() => {
    const s = fold(q);
    if (!s) return transactions;
    return transactions.filter(t => fold([t.id, t.fullName, 'Học phí', t.academicYear, t.semester].join(' ')).includes(s));
  }, [transactions, q]);

  return (
    <div className='min-w-0 overflow-hidden rounded-card border border-line bg-raised'>
      <div className='flex flex-wrap items-center justify-between gap-3 border-b border-line p-3 sm:p-4'>
        <div className='flex items-center gap-2 font-medium text-fg'>
          <ReceiptText size={16} /> Lịch sử giao dịch
        </div>
        <div className='relative w-full sm:w-64'>
          <Search size={15} className='pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-fg-2' />
          <input
            aria-label='Tìm giao dịch' value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder='Tìm mã, học kỳ, người nộp…'
            className='w-full rounded-card border border-line bg-canvas py-1.5 pl-8 pr-3 text-sm text-fg outline-none focus:border-brand'
          />
        </div>
      </div>
      <div className='w-full overflow-x-auto'>
        <table className='w-full min-w-[740px] text-sm'>
          <thead className='bg-canvas text-xs text-fg-2'>
            <tr>
              <th className='px-3 py-2 text-left font-medium sm:px-4'>Mã</th>
              <th className='px-3 py-2 text-left font-medium sm:px-4'>Nội dung</th>
              <th className='px-3 py-2 text-right font-medium sm:px-4'>Số tiền</th>
              <th className='px-3 py-2 text-center font-medium sm:px-4'>Trạng thái</th>
              <th className='px-3 py-2 text-left font-medium sm:px-4'>Hình thức</th>
              <th className='px-3 py-2 text-left font-medium sm:px-4'>Người nộp</th>
              <th className='px-3 py-2 text-left font-medium sm:px-4'>Thời gian</th>
              <th className='px-3 py-2 text-right font-medium sm:px-4'>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 && (
              <tr>
                <td colSpan={8} className='px-4 py-8 text-center text-fg-2'>Chưa có giao dịch</td>
              </tr>
            )}
            {filtered.map((t) => (
              <tr key={t.id} className='border-t border-line'>
                <td className='whitespace-nowrap px-3 py-2 font-mono text-xs text-fg-2 sm:px-4'>
                  {String(t.id ?? '').slice(0, 8)}
                </td>
                <td className='whitespace-nowrap px-3 py-2 text-fg sm:px-4'>
                  Học phí {termLabel(t)}
                </td>
                <td className='whitespace-nowrap px-3 py-2 text-right font-medium tabular-nums text-fg sm:px-4'>
                  {money(t.amount)}
                </td>
                <td className='px-3 py-2 text-center sm:px-4'>
                  <StatusBadge status={t.status} />
                </td>
                <td className='whitespace-nowrap px-3 py-2 text-fg-2 sm:px-4'>Giả lập</td>
                <td className='whitespace-nowrap px-3 py-2 text-fg-2 sm:px-4'>{t.fullName || '—'}</td>
                <td className='whitespace-nowrap px-3 py-2 text-xs text-fg-2 sm:px-4'>
                  <div className='flex flex-col'>
                    <span>Tạo: {dt(t.createdAt)}</span>
                    {t.finishedAt && <span>Xong: {dt(t.finishedAt)}</span>}
                  </div>
                </td>
                <td className='whitespace-nowrap px-3 py-2 text-right sm:px-4'>
                  {t.status === 'PENDING' && (
                    <div className='flex justify-end gap-1.5'>
                      <Button variant='brand' disabled={busy} onClick={() => onPay(t.id)}>
                        <CreditCard size={14} /> Thanh toán
                      </Button>
                      <Button variant='ghost' disabled={busy} onClick={() => onCancel(t.id)}>
                        <XCircle size={14} /> Hủy
                      </Button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function StudentView({ history }) {
  const qc = useQueryClient();
  const { user } = useAuth();
  const [selectedTermKey, setSelectedTermKey] = useState('');
  const [pending, setPending] = useState(null);
  const [error, setError] = useState('');

  const { data, isLoading, isError } = useQuery({
    queryKey: [user.id, 'finance', 'student'],
    queryFn: async () => (await api.get('/finance')).data,
  });

  const invalidate = () => qc.invalidateQueries({ queryKey: [user.id, 'finance'] });

  const createMut = useMutation({
    mutationFn: async ({ academicYear, semester }) =>
      (await api.post('/finance', { academicYear, semester })).data,
    onMutate: () => setError(''),
    onSuccess: (res) => setPending(res),
    onError: (e) => setError(errMsg(e)),
    onSettled: invalidate,
  });

  const payMut = useMutation({
    mutationFn: async (id) => (await api.post(`/finance/${id}/pay`, {})).data,
    onMutate: () => setError(''),
    onSuccess: () => setPending(null),
    onError: (e) => {
      setPending(null);
      setError(errMsg(e));
    },
    onSettled: invalidate,
  });

  const cancelMut = useMutation({
    mutationFn: async (id) => (await api.post(`/finance/${id}/cancel`, {})).data,
    onMutate: () => setError(''),
    onSuccess: () => setPending(null),
    onError: (e) => {
      setPending(null);
      setError(errMsg(e));
    },
    onSettled: invalidate,
  });

  if (isLoading) return <div className='p-6 text-sm text-fg-2'>Đang tải…</div>;
  if (isError) return <div className='p-6 text-sm text-rose-600'>Không tải được dữ liệu tài chính.</div>;

  const terms = data?.terms ?? [];
  const transactions = data?.transactions ?? [];
  const totalPaid = terms.reduce((a, t) => a + Number(t.paid || 0), 0);
  const totalDue = terms.reduce((a, t) => a + Number(t.due || 0), 0);
  const activeTerm = terms.find((t) => termKey(t) === selectedTermKey) ?? terms[0] ?? null;
  const busy = createMut.isPending || payMut.isPending || cancelMut.isPending;
  const modalBusy = payMut.isPending || cancelMut.isPending;

  return (
    <div className='mx-auto w-full min-w-0 space-y-3'>
      <div className='flex flex-wrap items-center justify-between gap-3'>
        <h1 className='text-xl font-semibold text-fg'>Tài chính</h1>
        <Tabs history={history} />
      </div>

      <div className='grid gap-3 sm:grid-cols-2'>
        <StatCard
          icon={ArrowUpRight}
          label='Tổng đã thanh toán'
          value={money(totalPaid)}
          sub={data?.rate ? `Đơn giá hiện tại: ${money(data.rate)}/TC` : 'Tất cả học kỳ'}
        />
        <StatCard
          icon={ArrowDownRight}
          label='Tổng còn nợ'
          value={money(totalDue)}
          sub='Tất cả học kỳ'
          tone='due'
        />
      </div>

      {!history ? (
        <div className='space-y-4'>
          {terms.length > 0 ? (
            <>
              <div className='flex flex-wrap items-center gap-2'>
                <CalendarDays size={16} className='shrink-0 text-fg-2' />
                <TermSelect
                  terms={terms}
                  value={activeTerm ? termKey(activeTerm) : ''}
                  onChange={setSelectedTermKey}
                />
              </div>
              <CoursesTable
                term={activeTerm}
                busy={busy}
                onPay={() =>
                  activeTerm
                  && createMut.mutate({ academicYear: activeTerm.academicYear, semester: activeTerm.semester })
                }
              />
            </>
          ) : (
            <div className='rounded-card border border-line bg-raised p-4 text-sm text-fg-2'>
              Chưa có học kỳ nào.
            </div>
          )}
          <TermsSummary terms={terms} />
        </div>
      ) : (
        <TransactionsTable
          transactions={transactions}
          busy={busy}
          onPay={(id) => setPending(transactions.find(t => t.id === id))}
          onCancel={(id) => cancelMut.mutate(id)}
        />
      )}

      {pending && (
        <Modal
          title='Xác nhận thanh toán'
          description='Giao dịch giả lập. Đóng hộp thoại sẽ giữ giao dịch ở trạng thái chờ thanh toán.'
          busy={modalBusy}
          close={() => {
            if (!modalBusy) setPending(null);
          }}
        >
          <div className='space-y-4'>
            <div className='space-y-2 rounded-card border border-line bg-canvas p-3 text-sm'>
              <div className='flex items-center justify-between gap-3'>
                <span className='text-fg-2'>Học kỳ</span>
                <span className='font-medium text-fg'>{termLabel(pending)}</span>
              </div>
              <div className='flex items-center justify-between gap-3'>
                <span className='text-fg-2'>Số tiền</span>
                <span className='font-semibold tabular-nums text-fg'>{money(pending.amount)}</span>
              </div>
              <div className='flex items-center justify-between gap-3'>
                <span className='text-fg-2'>Mã giao dịch</span>
                <span className='font-mono text-xs text-fg-2'>{String(pending.id ?? '').slice(0, 8)}</span>
              </div>
            </div>
            <div className='flex flex-wrap justify-end gap-2'>
              <Button variant='ghost' disabled={modalBusy} onClick={() => setPending(null)}>
                Đóng
              </Button>
              <Button variant='ghost' disabled={modalBusy} onClick={() => cancelMut.mutate(pending.id)}>
                <XCircle size={15} /> Hủy giao dịch
              </Button>
              <Button variant='brand' disabled={modalBusy} onClick={() => payMut.mutate(pending.id)}>
                <CreditCard size={15} /> Thanh toán
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {error && (
        <Modal title='Có lỗi xảy ra' description={error} close={() => setError('')}>
          <div className='flex justify-end'>
            <Button variant='brand' onClick={() => setError('')}>Đóng</Button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function AdminView() {
  const qc = useQueryClient();
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [rateInput, setRateInput] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const yearParam = searchParams.get('year') ?? '';
  const semParam = searchParams.get('semester') ?? '';

  const { data, isLoading, isError } = useQuery({
    queryKey: [user.id, 'finance', 'admin'],
    queryFn: async () => (await api.get('/admin/finance')).data,
  });

  const rateMut = useMutation({
    mutationFn: async (rate) => (await api.put('/admin/finance', { rate })).data,
    onMutate: () => {
      setError('');
      setNotice('');
    },
    onSuccess: () => {
      setRateInput('');
      setNotice('Đã lưu đơn giá tín chỉ.');
    },
    onError: (e) => setError(errMsg(e)),
    onSettled: () => qc.invalidateQueries({ queryKey: [user.id, 'finance'] }),
  });

  if (isLoading) return <div className='p-6 text-sm text-fg-2'>Đang tải…</div>;
  if (isError) return <div className='p-6 text-sm text-rose-600'>Không tải được dữ liệu tài chính.</div>;

  const terms = data?.terms ?? [];
  const rate = Number(data?.rate ?? 0);
  const years = [...new Set(terms.map((t) => t.academicYear))].sort((a, b) =>
    String(b).localeCompare(String(a), 'vi', { numeric: true }),
  );
  const semesters = [...new Set(terms.map((t) => t.semester))].sort((a, b) =>
    String(a).localeCompare(String(b), 'vi', { numeric: true }),
  );

  const yearFilter = yearParam && years.includes(yearParam) ? yearParam : '';
  const semFilter = semParam && semesters.includes(semParam) ? semParam : '';

  const filtered = terms.filter(
    (t) => (!yearFilter || t.academicYear === yearFilter) && (!semFilter || String(t.semester) === semFilter),
  );

  const setParam = (key, val) => {
    const next = new URLSearchParams(searchParams);
    if (val) next.set(key, val);
    else next.delete(key);
    setSearchParams(next, { replace: true });
  };

  const totalPaid = filtered.reduce((a, t) => a + Number(t.paid || 0), 0);
  const totalDue = filtered.reduce((a, t) => a + Number(t.due || 0), 0);
  const totalExpected = totalPaid + totalDue;

  const handleRateSubmit = (e) => {
    e.preventDefault();
    const raw = rateInput.trim();
    const v = Number(raw);
    if (!raw || !/^\d+$/.test(raw) || !Number.isSafeInteger(v) || v <= 0 || v > 100000000) {
      setError('Đơn giá phải là số nguyên từ 1 đến 100.000.000.');
      return;
    }
    rateMut.mutate(v);
  };

  return (
    <div className='mx-auto w-full min-w-0 space-y-3'>
      <h1 className='text-xl font-semibold text-fg'>Quản lý tài chính</h1>

      <div className='grid gap-3 sm:grid-cols-3'>
        <StatCard icon={ArrowUpRight} label='Đã thu' value={money(totalPaid)} sub='Theo bộ lọc hiện tại' />
        <StatCard icon={ArrowDownRight} label='Còn nợ' value={money(totalDue)} sub='Theo bộ lọc hiện tại' tone='due' />
        <StatCard
          icon={Wallet}
          label='Tổng phải thu'
          value={money(totalExpected)}
          sub={`Đơn giá hiện tại: ${money(rate)}/TC`}
          tone='neutral'
        />
      </div>

      <div className='rounded-card border border-line bg-raised p-4'>
        <div className='flex items-center gap-2 font-medium text-fg'>
          <Percent size={16} /> Đơn giá tín chỉ
        </div>
        <p className='mt-1 text-xs text-fg-2'>
          Thay đổi đơn giá sẽ tự động hủy các giao dịch đang chờ thanh toán. Các khoản đã thanh toán vẫn được giữ nguyên.
        </p>
        <form onSubmit={handleRateSubmit} className='mt-3 flex flex-wrap items-center gap-2'>
          <input
            type='number'
            min={1}
            max={100000000}
            step={1}
            inputMode='numeric'
            disabled={rateMut.isPending}
            aria-label='Đơn giá mỗi tín chỉ' value={rateInput}
            onChange={(e) => {
              setRateInput(e.target.value);
              if (notice) setNotice('');
            }}
            placeholder={String(rate)}
            className='w-full rounded-card border border-line bg-canvas px-3 py-1.5 text-sm text-fg outline-none focus:border-brand sm:w-48'
          />
          <Button type='submit' variant='brand' disabled={rateMut.isPending}>
            <Save size={15} /> Lưu đơn giá
          </Button>
        </form>
        {notice && <p className='mt-2 text-xs text-emerald-600 dark:text-emerald-400'>{notice}</p>}
      </div>

      <div className='flex flex-wrap items-center gap-2'>
        <select
          aria-label='Năm học' value={yearFilter}
          onChange={(e) => setParam('year', e.target.value)}
          className='w-full rounded-card border border-line bg-raised px-3 py-1.5 text-sm text-fg outline-none focus:border-brand sm:w-auto'
        >
          <option value=''>Tất cả năm học</option>
          {years.map((y) => (
            <option key={y} value={y}>{y}</option>
          ))}
        </select>
        <select
          aria-label='Học kỳ' value={semFilter}
          onChange={(e) => setParam('semester', e.target.value)}
          className='w-full rounded-card border border-line bg-raised px-3 py-1.5 text-sm text-fg outline-none focus:border-brand sm:w-auto'
        >
          <option value=''>Tất cả học kỳ</option>
          {semesters.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
        {(yearFilter || semFilter) && (
          <Button
            variant='ghost'
            onClick={() => {
              const next = new URLSearchParams(searchParams);
              next.delete('year');
              next.delete('semester');
              setSearchParams(next, { replace: true });
            }}
          >
            Xóa lọc
          </Button>
        )}
      </div>

      <div className='min-w-0 overflow-hidden rounded-card border border-line bg-raised'>
        <div className='border-b border-line p-3 font-medium text-fg sm:p-4'>Thống kê theo học kỳ</div>
        <div className='w-full overflow-x-auto'>
          <table className='w-full min-w-[540px] text-sm'>
            <thead className='bg-canvas text-xs text-fg-2'>
              <tr>
                <th className='px-3 py-2 text-left font-medium sm:px-4'>Năm học</th>
                <th className='px-3 py-2 text-left font-medium sm:px-4'>Học kỳ</th>
                <th className='px-3 py-2 text-right font-medium sm:px-4'>Đã thu</th>
                <th className='px-3 py-2 text-right font-medium sm:px-4'>Còn nợ</th>
                <th className='px-3 py-2 text-right font-medium sm:px-4'>Tổng phải thu</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={5} className='px-4 py-8 text-center text-fg-2'>Không có dữ liệu</td>
                </tr>
              )}
              {filtered.map((t) => {
                const paid = Number(t.paid || 0);
                const due = Number(t.due || 0);
                return (
                  <tr key={termKey(t)} className='border-t border-line'>
                    <td className='whitespace-nowrap px-3 py-2 text-fg sm:px-4'>{t.academicYear}</td>
                    <td className='whitespace-nowrap px-3 py-2 text-fg-2 sm:px-4'>{t.semester}</td>
                    <td className='whitespace-nowrap px-3 py-2 text-right tabular-nums text-fg sm:px-4'>{money(paid)}</td>
                    <td className='whitespace-nowrap px-3 py-2 text-right tabular-nums text-amber-600 dark:text-amber-400 sm:px-4'>{money(due)}</td>
                    <td className='whitespace-nowrap px-3 py-2 text-right font-medium tabular-nums text-fg sm:px-4'>{money(paid + due)}</td>
                  </tr>
                );
              })}
            </tbody>
            {filtered.length > 0 && (
              <tfoot className='border-t border-line bg-canvas font-medium'>
                <tr>
                  <td className='px-3 py-2 text-fg-2 sm:px-4' colSpan={2}>Tổng cộng</td>
                  <td className='whitespace-nowrap px-3 py-2 text-right tabular-nums text-fg sm:px-4'>{money(totalPaid)}</td>
                  <td className='whitespace-nowrap px-3 py-2 text-right tabular-nums text-amber-600 dark:text-amber-400 sm:px-4'>{money(totalDue)}</td>
                  <td className='whitespace-nowrap px-3 py-2 text-right tabular-nums text-fg sm:px-4'>{money(totalExpected)}</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {error && (
        <Modal title='Có lỗi xảy ra' description={error} close={() => setError('')}>
          <div className='flex justify-end'>
            <Button variant='brand' onClick={() => setError('')}>Đóng</Button>
          </div>
        </Modal>
      )}
    </div>
  );
}

export default function FinancePage({ admin = false, history = false }) {
  return admin ? <AdminView /> : <StudentView history={history} />;
}
