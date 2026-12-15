export default function ClassFilters({ terms = [], values, onChange, disabled }) {
  const { academicYear, semester, isOpen } = values;
  const years = new Set(terms.map(term => term.academicYear));
  if (academicYear) years.add(academicYear);
  const semestersFor = year => new Set(
    terms.filter(term => !year || term.academicYear === year).map(term => term.semester)
  );
  const semesters = semestersFor(academicYear);
  if (semester) semesters.add(semester);

  function changeYear(year) {
    const available = semestersFor(year);
    onChange({
      academicYear: year,
      semester: !year || !available.size || available.has(semester) ? semester : '',
    });
  }

  const selectClass = 'min-h-11 w-full min-w-0 rounded-input border border-line-2 bg-canvas px-3 py-2 text-sm text-fg focus:border-brand';
  const labelClass = 'grid min-w-0 gap-1 text-xs font-medium text-fg-2';
  return (
    <>
      <label className={labelClass}>
        Năm học
        <select value={academicYear} disabled={disabled} className={selectClass}
          onChange={event => changeYear(event.target.value)}>
          <option value=''>Tất cả năm học</option>
          {[...years].sort().reverse().map(year => <option key={year} value={year}>{year}</option>)}
        </select>
      </label>
      <label className={labelClass}>
        Học kỳ
        <select value={semester} disabled={disabled} className={selectClass}
          onChange={event => onChange({ semester: event.target.value })}>
          <option value=''>Tất cả học kỳ</option>
          {[...semesters].sort((a, b) => a.localeCompare(b, 'vi')).map(term => (
            <option key={term} value={term}>{term}</option>
          ))}
        </select>
      </label>
      <label className={labelClass}>
        Trạng thái đăng ký
        <select value={isOpen} className={selectClass} onChange={event => onChange({ isOpen: event.target.value })}>
          <option value=''>Tất cả trạng thái</option>
          <option value='true'>Đang mở</option>
          <option value='false'>Đã đóng</option>
        </select>
      </label>
    </>
  );
}
