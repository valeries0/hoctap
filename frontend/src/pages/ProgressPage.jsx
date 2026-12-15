import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import api, { get } from '../lib/api';
import { useAuth } from '../auth/AuthProvider';
import Button from '../components/ui/Button';
import Feedback from '../components/ui/Feedback';

export default function ProgressPage() {
  const { user } = useAuth();
  const [tab, setTab] = useState('framework');
  const [semester, setSemester] = useState('');
  const [courseId, setCourseId] = useState('');
  const [downloading, setDownloading] = useState(false);
  const [dlError, setDlError] = useState(null);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: [user.id, 'progress'],
    queryFn: () => get('/progress'),
  });

  if (isLoading) return <Feedback loading />;
  if (error) return <Feedback error={error} onRetry={() => refetch()} />;

  const {
    homeroom,
    faculty,
    major,
    completedCredits,
    totalCredits,
    courses = [],
  } = data;

  const pct = totalCredits ? Math.min(100, Math.round((completedCredits / totalCredits) * 100)) : 0;

  const groups = courses.reduce((acc, c) => {
    const key = `${c.academicYear}||${c.semester}`;
    if (!acc[key]) acc[key] = { academicYear: c.academicYear, semester: c.semester, items: [] };
    acc[key].items.push(c);
    return acc;
  }, {});
  const groupList = Object.values(groups).sort((a, b) =>
    a.academicYear === b.academicYear
      ? String(a.semester).localeCompare(String(b.semester))
      : a.academicYear.localeCompare(b.academicYear)
  );

  const terms = groupList.filter(g => g.items.some(c => c.finalScore !== null));
  const key = g => g.academicYear + '|' + g.semester;
  const term = terms.find(g => key(g) === semester);
  const endedCourses = term?.items.filter(c => c.finalScore !== null) || [];

  const handleDownload = async () => {
    setDownloading(true);
    setDlError(null);
    try {
      const params = courseId
        ? { classId: courseId }
        : { academicYear: term.academicYear, semester: term.semester };
      const res = await api.get('/progress/recognition', {
        params,
        responseType: 'blob',
      });
      const url = window.URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'ket-qua.pdf';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => window.URL.revokeObjectURL(url), 1000);
    } catch {
      setDlError('Không thể tải phiếu kết quả. Vui lòng thử lại.');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className='min-w-0 space-y-panel [overflow-wrap:anywhere]'>
      <h1>Tiến trình học tập</h1>
      <div className='bg-raised border border-line rounded-card shadow-card p-4 space-y-panel'>
        <div className='grid grid-cols-1 sm:grid-cols-3 gap-panel'>
          <div>
            <div className='text-sm text-fg-2'>Lớp hành chính</div>
            <div className='font-medium'>{homeroom || '—'}</div>
          </div>
          <div>
            <div className='text-sm text-fg-2'>Khoa</div>
            <div className='font-medium'>{faculty || '—'}</div>
          </div>
          <div>
            <div className='text-sm text-fg-2'>Ngành</div>
            <div className='font-medium'>{major || '—'}</div>
          </div>
        </div>
        <div>
          <div className='flex justify-between text-sm mb-1'>
            <span className='font-semibold text-brand'>{completedCredits} / {totalCredits ?? '—'} tín chỉ đã tích lũy</span>
            <span>{totalCredits ? pct + '%' : 'Chưa gán ngành'}</span>
          </div>
          <div className='h-3 bg-brand/10 rounded-input overflow-hidden'>
            <div className='h-full bg-brand rounded-input' style={{ width: `${pct}%` }} />
          </div>
        </div>
      </div>

      <div className='flex flex-wrap gap-2'>
        <Button variant={tab === 'framework' ? 'brand' : 'outline'} aria-pressed={tab === 'framework'} onClick={() => setTab('framework')}>
          Tiến trình khung
        </Button>
        <Button variant={tab === 'recognition' ? 'brand' : 'outline'} aria-pressed={tab === 'recognition'} onClick={() => setTab('recognition')}>
          Công nhận kết quả học tập
        </Button>
      </div>

      {tab === 'framework' && (
        <div className='space-y-panel'>
          <p className='text-sm text-fg-2'>{courses.length ? 'Các lớp đã kết thúc. Chỉ tích lũy tín chỉ khi có kết quả đạt đã công bố.' : 'Chưa có lớp học phần đã kết thúc.'}</p>
          {groupList.map((g) => (
            <div key={`${g.academicYear}-${g.semester}`} className='space-y-3'>
              <h2 className='font-semibold text-brand'>
                {g.semester} · {g.academicYear}
                <span className='ml-2 rounded bg-brand/10 px-2 py-1 text-xs'>{g.items.reduce((sum, c) => sum + c.credits, 0)} tín chỉ</span>
              </h2>
              <div className='grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-panel'>
                {g.items.map((c) => (
                  <div
                    key={c.id}
                    className='bg-raised border border-line rounded-card shadow-card p-4 space-y-1'
                  >
                    <div className='font-semibold'>{c.name}</div>
                    <div className='text-sm text-fg-2'>{c.code} • {c.credits} tín chỉ</div>
                    <div className='border-t border-line pt-2 text-sm'>
                      Điểm tổng kết · {c.finalScore?.toFixed(1).replace('.', ',') ?? '—'}
                    </div>
                    <div className='text-sm'>
                      {c.passed === true && <span className='text-success font-medium'>Đạt</span>}
                      {c.passed === false && <span className='text-danger font-medium'>Không đạt</span>}
                      {c.passed === null && <span className='text-fg-2'>Chưa có điểm tổng kết</span>}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'recognition' && (
        <div className='bg-raised border border-line rounded-card shadow-card p-4 space-y-panel'>
          <div>
            <p className='mb-4 text-sm text-fg-2'>{terms.length ? 'Phiếu PDF chỉ gồm kết quả đã công bố của các lớp đã kết thúc. Đây là mẫu tham khảo cần nhà trường xác nhận.' : 'Chưa có kết quả đã công bố của lớp đã kết thúc để xuất PDF.'}</p>
            <label htmlFor='progress-term' className='block text-sm mb-1'>Học kỳ</label>
            <select
              className='w-full min-w-0 max-w-full rounded-input border border-line min-h-11 px-3 bg-raised'
              id='progress-term' value={semester}
              onChange={(e) => {
                setSemester(e.target.value);
                setDlError(null);
                setCourseId('');
              }}
            >
              <option value=''>Chọn học kỳ</option>
              {terms.map((g) => (
                <option key={key(g)} value={key(g)}>
                  {g.semester} · {g.academicYear}
                </option>
              ))}
            </select>
          </div>
          {term && (
            <div>
              <label htmlFor='progress-class' className='block text-sm mb-1'>Môn học (tùy chọn)</label>
              <select
                className='w-full min-w-0 max-w-full rounded-input border border-line min-h-11 px-3 bg-raised'
                id='progress-class' value={courseId}
                onChange={(e) => setCourseId(e.target.value)}
              >
                <option value=''>Toàn bộ học kỳ</option>
                {endedCourses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} — {c.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          {dlError && <Feedback error={dlError} />}
          <Button
            variant='brand'
            loading={downloading}
            onClick={handleDownload}
            disabled={!term || downloading}
          >
            Tải kết quả (PDF)
          </Button>
        </div>
      )}
    </div>
  );
}
