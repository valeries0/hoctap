import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertCircle, Calendar, CheckCircle2, Clock, FileText, MapPin, Plus, RefreshCw, Search, Users, X, XCircle } from 'lucide-react';
import { useAuth } from '../auth/AuthProvider';
import { errMsg, get } from '../lib/api';
import { fold } from '../lib/search';
import ExamDialog from '../components/ExamDialog';
import Button from '../components/ui/Button';

const T = {
  sky: 'bg-sky-500/12 text-brand ring-sky-500/25',
  amber: 'bg-amber-500/12 text-warning ring-amber-500/25',
  zinc: 'bg-zinc-500/12 text-fg-2 ring-zinc-500/25',
  green: 'bg-emerald-500/12 text-success ring-emerald-500/25',
  red: 'bg-rose-500/12 text-danger ring-rose-500/25',
};
const STATUS = { 'Đang chờ': [T.sky, Clock], 'Hôm nay': [T.amber, AlertCircle], 'Đã qua': [T.zinc, CheckCircle2] };
const INP = 'h-11 w-full min-w-0 rounded-input border border-line bg-canvas px-2.5 text-sm text-fg placeholder:text-fg-2 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/25';
const fmtDate = (d) => (d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d.split('-').reverse().join('/') : d || '—');
const fmtSem = (s) => (/^\d+$/.test(String(s)) ? `Học kỳ ${s}` : String(s));

const Badge = ({ tone, Icon, children }) => <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset ${tone}`}><Icon className='h-3.5 w-3.5 shrink-0' />{children}</span>;
const StatusBadge = ({ status }) => { const [tone, Icon] = STATUS[status] || STATUS['Đã qua']; return <Badge tone={tone} Icon={Icon}>{status}</Badge>; };
const ResultBadge = ({ passed }) => passed == null ? <span className='text-xs text-fg-2'>Chưa có kết quả</span> : <Badge tone={passed ? T.green : T.red} Icon={passed ? CheckCircle2 : XCircle}>{passed ? 'Đạt' : 'Không đạt'}</Badge>;
const PaidBadge = ({ paid }) => <Badge tone={paid ? T.green : T.amber} Icon={paid ? CheckCircle2 : AlertCircle}>{paid ? 'Đã thanh toán' : 'Chưa thanh toán'}</Badge>;

export default function ExamsPage() {
  const { user } = useAuth();
  const isStudent = user?.role === 'STUDENT', isTeacher = user?.role === 'TEACHER';
  const { data, isPending, isFetching, error, refetch } = useQuery({ queryKey: [user?.id, 'exams'], queryFn: () => get('/exams'), staleTime: 0, refetchOnWindowFocus: true, refetchInterval: 60000 });
  const [filters, setF] = useState({ q: '', date: '' });
  const f = {
    year: data?.currentTerm?.academicYear ?? '',
    semester: data?.currentTerm?.semester ?? '',
    ...filters,
  };
  const [open, setOpen] = useState(false);
  const setField = k => e => {
    const value = e.target.value;
    setF(p => ({ ...p, [k]: value }));
  };

  const items = useMemo(() => (data?.items ?? []).map(item =>
    item.status === 'Đã qua' && item.score != null
      ? item
      : { ...item, score: null, passed: null }
  ), [data]);
  const { years, semesters } = useMemo(() => {
    const ys = new Set(), ss = new Set();
    const add = (x) => { if (x?.academicYear) ys.add(String(x.academicYear)); if (x?.semester != null && x.semester !== '') ss.add(String(x.semester)); };
    add(data?.currentTerm); (data?.classes ?? []).forEach(add); items.forEach(add);
    return { years: [...ys].sort((a, b) => b.localeCompare(a, 'vi')), semesters: [...ss].sort((a, b) => a.localeCompare(b, 'vi', { numeric: true })) };
  }, [data, items]);

  const filtered = useMemo(() => {
    const needle = fold(f.q.trim());
    return items.filter((it) => (!f.year || String(it.academicYear) === f.year) && (!f.semester || String(it.semester) === f.semester) && (!f.date || it.date === f.date) && (!needle || fold(it.code || '').includes(needle) || fold(it.name || '').includes(needle)));
  }, [items, f]);

  const hasFilters = Boolean(f.q || f.date || f.year || f.semester);
  const clearAll = () => setF({ q: '', date: '', year: '', semester: '' });
  const closeDialog = () => setOpen(false);
  const onCreated = (item) => {
    setOpen(false);
    setF({ q: '', date: '', year: item?.academicYear ? String(item.academicYear) : '', semester: item?.semester != null && item.semester !== '' ? String(item.semester) : '' });
    refetch();
  };

  const cols = [
    ['TT', 'text-center'], ['Ngày thi'], ['Giờ thi'], ['Mã HP'], ['Tên học phần'], ['Hình thức thi'], ['Phòng thi'], ['Số SV', 'text-right'],
    ...(isStudent ? [['Điểm thi', 'text-right'], ['KQHT'], ['Công nợ']] : []), ['Trạng thái thi'], ['Đợt thi'],
  ];

  return (
    <div className='@container min-h-full bg-canvas text-fg'>
      <div className='min-w-0 space-y-3'>
        <div className='flex flex-wrap items-center justify-between gap-3'>
          <div className='min-w-0'>
            <h1 className='text-xl font-semibold tracking-tight sm:text-2xl'>Lịch thi học kỳ</h1>
            <p className='mt-0.5 text-xs text-fg-2 sm:text-sm'>
              Tổng số: <span className='font-semibold tabular-nums text-fg'>{filtered.length}</span>
              {filtered.length !== items.length && <span className='tabular-nums'> / {items.length}</span>} lịch thi
              {data?.today && <span className='ml-2 border-l border-line pl-2'>Hôm nay: {fmtDate(data.today)}</span>}
            </p>
          </div>
          <div className='flex flex-wrap items-center gap-2'>
            <Button type='button' variant='secondary' onClick={() => refetch()} disabled={isFetching} className='inline-flex items-center gap-1.5'>
              <RefreshCw className={`h-4 w-4 ${isFetching ? 'animate-spin' : ''}`} />Tải lại
            </Button>
            {isTeacher && <Button type='button' variant='brand' onClick={() => setOpen(true)} disabled={!data?.classes?.length} className='inline-flex items-center gap-1.5'><Plus className='h-4 w-4' />Tạo lịch thi</Button>}
          </div>
        </div>

        <div className='grid grid-cols-1 gap-2.5 rounded-card border border-line bg-raised p-3 shadow-xs sm:grid-cols-2 lg:grid-cols-12'>
          <div className='relative lg:col-span-4'>
            <Search className='pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-2' />
            <input aria-label='Tìm học phần' value={f.q} onChange={setField('q')} placeholder='Tìm theo mã HP hoặc tên học phần...' className={`${INP} pl-8`} />
          </div>
          <input type='date' value={f.date} onChange={setField('date')} aria-label='Ngày thi' className={`${INP} lg:col-span-2`} />
          <select value={f.year} onChange={setField('year')} aria-label='Năm học' className={`${INP} lg:col-span-2`}>
            <option value=''>Tất cả năm học</option>
            {years.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
          <select value={f.semester} onChange={setField('semester')} aria-label='Học kỳ' className={`${INP} lg:col-span-2`}>
            <option value=''>Tất cả học kỳ</option>
            {semesters.map((s) => <option key={s} value={s}>{fmtSem(s)}</option>)}
          </select>
          <Button type='button' variant='secondary' onClick={clearAll} disabled={!hasFilters} className='inline-flex h-11 w-full items-center justify-center gap-1.5 text-sm lg:col-span-2'>
            <X className='h-4 w-4' />Xóa bộ lọc
          </Button>
        </div>

        {error ? (
          <div className='flex flex-wrap items-center justify-between gap-3 rounded-card border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-danger'>
            <div className='flex items-center gap-2'><AlertCircle className='h-4 w-4 shrink-0' /><span>{errMsg(error)}</span></div>
            <Button type='button' variant='secondary' onClick={() => refetch()}>Thử lại</Button>
          </div>
        ) : isPending ? (
          <div className='rounded-card border border-line bg-raised p-8 text-center text-sm text-fg-2'>Đang tải lịch thi...</div>
        ) : filtered.length === 0 ? (
          <div className='rounded-card border border-line bg-raised p-10 text-center'>
            <FileText className='mx-auto h-8 w-8 text-fg-2/60' />
            <p className='mt-2 text-sm font-medium'>Không có lịch thi phù hợp</p>
            <p className='mt-1 text-xs text-fg-2'>{hasFilters ? 'Thử điều chỉnh hoặc xóa bộ lọc để xem thêm.' : 'Chưa có dữ liệu lịch thi.'}</p>
          </div>
        ) : (
          <>
            <div className='hidden overflow-x-auto rounded-card border border-line bg-raised shadow-xs @min-[1130px]:block'>
              <table className='w-full border-collapse text-left text-xs'>
                <thead className='border-b border-line bg-canvas/80 text-[11px] font-semibold uppercase tracking-wide text-fg-2'>
                  <tr>{cols.map(([l, a = '']) => <th key={l} className={`whitespace-nowrap px-2 py-3 ${a}`}>{l}</th>)}</tr>
                </thead>
                <tbody className='divide-y divide-line'>
                  {filtered.map((it, i) => (
                    <tr key={it.id} className='transition-colors hover:bg-canvas/60'>
                      <td className='px-2 py-3 text-center tabular-nums text-fg-2'>{i + 1}</td>
                      <td className='whitespace-nowrap px-2 py-3 font-medium tabular-nums'>{fmtDate(it.date)}</td>
                      <td className='whitespace-nowrap px-2 py-3 tabular-nums text-fg-2'>{it.time || '—'}</td>
                      <td className='whitespace-nowrap px-2 py-3 font-mono font-semibold text-brand'>{it.code}</td>
                      <td className='min-w-[135px] max-w-[240px] break-words px-2 py-3 font-medium'>{it.name}<div className='mt-1 text-xs text-fg-2'>{it.semester} · {it.academicYear}</div></td>
                      <td className='px-2 py-3 text-fg-2'>{it.method || '—'}</td>
                      <td className='whitespace-nowrap px-2 py-3 font-medium'>{it.room || '—'}</td>
                      <td className='px-2 py-3 text-right tabular-nums'>{it.studentCount ?? '—'}</td>
                      {isStudent && <td className='whitespace-nowrap px-2 py-3 text-right tabular-nums'>{it.score == null ? <span className='text-fg-2'>Chưa có kết quả</span> : <span className='font-semibold'>{it.score}</span>}</td>}
                      {isStudent && <td className='min-w-24 px-2 py-3'><ResultBadge passed={it.passed} /></td>}
                      {isStudent && <td className='px-2 py-3'><PaidBadge paid={it.paid} /></td>}
                      <td className='px-2 py-3'><StatusBadge status={it.status} /></td>
                      <td className='whitespace-nowrap px-2 py-3 text-fg-2'>{it.round || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className='grid grid-cols-1 gap-3 @min-[660px]:grid-cols-2 @min-[1130px]:hidden'>
              {filtered.map((it, i) => (
                <article key={it.id} className='min-w-0 space-y-2.5 rounded-card border border-line bg-raised p-3.5 shadow-xs'>
                  <div className='flex items-start justify-between gap-2'>
                    <div className='min-w-0'>
                      <div className='flex flex-wrap items-center gap-1.5 text-xs'>
                        <span className='rounded bg-canvas px-1.5 py-0.5 font-semibold tabular-nums text-fg-2'>#{i + 1}</span>
                        <span className='break-all font-mono font-semibold text-brand'>{it.code}</span>
                      </div>
                      <h2 className='mt-1 break-words text-sm font-semibold'>{it.name}</h2><p className='text-xs text-fg-2'>{it.semester} · {it.academicYear}</p>
                    </div>
                    <StatusBadge status={it.status} />
                  </div>
                  <div className='grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs text-fg-2'>
                    <div className='flex min-w-0 items-center gap-1.5'><Calendar className='h-3.5 w-3.5 shrink-0' /><span className='truncate text-fg tabular-nums'>{fmtDate(it.date)}</span></div>
                    <div className='flex min-w-0 items-center gap-1.5'><Clock className='h-3.5 w-3.5 shrink-0' /><span className='truncate text-fg tabular-nums'>{it.time || '—'}</span></div>
                    <div className='flex min-w-0 items-center gap-1.5'><MapPin className='h-3.5 w-3.5 shrink-0' /><span className='truncate text-fg'>Phòng: {it.room || '—'}</span></div>
                    <div className='flex min-w-0 items-center gap-1.5'><Users className='h-3.5 w-3.5 shrink-0' /><span className='truncate text-fg tabular-nums'>Số SV: {it.studentCount ?? '—'}</span></div>
                    <div className='truncate'>Hình thức: <span className='text-fg'>{it.method || '—'}</span></div>
                    <div className='truncate'>Đợt thi: <span className='text-fg'>{it.round || '—'}</span></div>
                  </div>
                  {isStudent && (
                    <div className='flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2.5 text-xs'>
                      <div>Điểm thi: {it.score == null ? <span className='text-fg-2'>Chưa có kết quả</span> : <span className='font-semibold tabular-nums text-fg'>{it.score}</span>}</div>
                      <div className='flex flex-wrap items-center gap-1.5'><ResultBadge passed={it.passed} /><PaidBadge paid={it.paid} /></div>
                    </div>
                  )}
                </article>
              ))}
            </div>
          </>
        )}
      </div>
      {isTeacher && open && <ExamDialog courses={data?.classes ?? []} close={closeDialog} onCreated={onCreated} />}
    </div>
  );
}
