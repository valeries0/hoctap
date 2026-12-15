import { fold } from '../lib/search';

const JEWEL = [
  ['#0b3d5c', '#1b6ca8', '#0a2540'],
  ['#3b0a45', '#7b2d8e', '#2a0630'],
  ['#064e3b', '#0f9d76', '#03302a'],
  ['#ab1b4a', '#c83258', '#3a0611'],
  ['#5b328b', '#8444bd', '#35165f'],
  ['#1a2f6b', '#3454c9', '#0e1a3d'],
  ['#4a0a06', '#c2410c', '#2e0503'],
  ['#056fa2', '#0079b2', '#06222c'],
  ['#2e0a4a', '#9333ea', '#1c0630'],
  ['#247839', '#458722', '#052a1a'],
];

function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

const PATTERNS = [
  (c) => (
    <g fill="none" stroke={c} strokeWidth="1.5" opacity="0.9">
      {[0, 1, 2, 3].map((i) => (
        <circle key={i} cx="70" cy="70" r={18 + i * 14} />
      ))}
      <path d="M0 140 L140 0" />
      <path d="M0 0 L140 140" />
    </g>
  ),
  (c) => (
    <g fill={c} opacity="0.85">
      {[0, 1, 2].map((r) =>
        [0, 1, 2, 3, 4, 5].map((col) => (
          <rect
            key={`${r}-${col}`}
            x={col * 26 + (r % 2) * 13}
            y={r * 26}
            width="13"
            height="13"
            transform="rotate(45 70 70)"
          />
        ))
      )}
    </g>
  ),
  (c) => (
    <g stroke={c} strokeWidth="2" fill="none" opacity="0.9">
      {[0, 1, 2, 3, 4].map((i) => (
        <path key={i} d={`M${i * 35 - 70} 140 L${i * 35} 0`} />
      ))}
    </g>
  ),
  (c) => (
    <g fill="none" stroke={c} strokeWidth="1.5" opacity="0.85">
      {[0, 1, 2, 3].map((i) => (
        <rect key={i} x={10 + i * 16} y={10 + i * 16} width={120 - i * 32} height={120 - i * 32} />
      ))}
    </g>
  ),
  (c) => (
    <g fill={c} opacity="0.85">
      {Array.from({ length: 28 }).map((_, i) => (
        <circle key={i} cx={(i % 7) * 23 + 12} cy={Math.floor(i / 7) * 35 + 15} r="4" />
      ))}
    </g>
  ),
];

export function BookCover({ item }) {
  const title = item?.title || 'Không tiêu đề';
  const author = item?.author?.fullName || 'Không rõ';
  const year = item?.createdAt ? new Date(item.createdAt).getFullYear() : '';
  const seed = hashStr(title);
  const [c1, c2, c3] = JEWEL[(seed >>> 13) % JEWEL.length];
  const Pattern = PATTERNS[(seed >>> 4) % PATTERNS.length];
  const accent = seed % 2 ? 'rgba(255,255,255,0.28)' : 'rgba(255,255,255,0.18)';
  const format = (item?.fileName || '').split('.').pop()?.toUpperCase() || 'Link';

  return (
    <div aria-hidden="true" className="relative flex min-w-0 overflow-hidden" style={{ height: 220 }}>
      <div
        className="relative flex-1 overflow-hidden rounded-r-md rounded-l-sm shadow-sm"
        style={{ background: `linear-gradient(135deg, ${c2} 0%, ${c1} 55%, ${c3} 100%)` }}
      >
        <div
          className="absolute inset-y-0 left-0 w-3"
          style={{ background: `linear-gradient(90deg, ${c3} 0%, ${c1} 60%, rgba(255,255,255,0.15) 100%)` }}
        />
        <div
          className="absolute inset-y-0 left-3 w-px bg-white/20"
        />
        <svg
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-28 w-full"
          viewBox="0 0 140 140"
          preserveAspectRatio="none"
        >
          {Pattern(accent)}
        </svg>
        <div className="relative flex h-full flex-col justify-between p-4 pl-6">
          <div
            aria-hidden="true"
            className="text-base font-bold leading-snug text-white drop-shadow"
            style={{
              display: '-webkit-box',
              WebkitLineClamp: 3,
              WebkitBoxOrient: 'vertical',
              overflow: 'hidden',
            }}
          >
            {title}
          </div>
          <div>
            <div className="truncate text-xs font-semibold text-white">{author}</div>
            <div className="mt-1 flex items-center justify-between">
              {year ? <span className="text-[10px] text-white/90">{year}</span> : <span />}
              <span className="rounded bg-white/20 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-white">
                {format}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

const CATEGORY_KEYWORDS = [
  ['Giáo trình', ['giáo trình', 'giáo trinh', 'textbook', 'nhập môn', 'lý thuyết']],
  ['Bài tập', ['bài tập', 'bai tap', 'thực hành', 'exercise', 'sách bài tập']],
  ['Biểu mẫu', ['biểu mẫu', 'bieu mau', 'form', 'mẫu', 'template']],
  ['Tham khảo', ['tham khảo', 'reference']],
  ['Bài giảng', ['bài giảng', 'bai giang', 'lecture', 'slide']],
];

const CATEGORY_ORDER = ['Giáo trình', 'Bài tập', 'Biểu mẫu', 'Bài giảng', 'Tham khảo', 'Khác'];

export function categoryOf(item) {
  const t = fold(item.title);
  for (const [cat, kws] of CATEGORY_KEYWORDS) {
    if (kws.some((k) => t.includes(fold(k)))) return cat;
  }
  return 'Khác';
}

export function CatalogFilters({ items, category, setCategory }) {
  const counts = { '': items.length };
  for (const cat of CATEGORY_ORDER) counts[cat] = 0;
  for (const it of items) counts[categoryOf(it)] = (counts[categoryOf(it)] || 0) + 1;

  const rows = [['', 'Mọi danh mục'], ...CATEGORY_ORDER.map((c) => [c, c])];

  return (
    <aside className="w-full shrink-0 lg:w-48">
      <div className="rounded-lg border border-line bg-raised p-3">
        <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-fg/60">Danh mục</div>
        <nav className="flex flex-wrap gap-1 lg:flex-col">
          {rows.map(([value, label]) => {
            const active = category === value;
            return (
              <button
                aria-pressed={active} key={value || 'all'}
                type="button"
                onClick={() => setCategory(value)}
                className={
                  'flex items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-sm transition ' +
                  (active
                    ? 'bg-brand/10 text-brand font-medium'
                    : 'text-fg hover:bg-fg/5')
                }
              >
                <span className="truncate">{label}</span>
                <span
                  className={
                    'rounded px-1.5 py-0.5 text-[11px] tabular-nums ' +
                    (active ? 'bg-brand/15 text-brand' : 'bg-fg/5 text-fg/60')
                  }
                >
                  {counts[value] ?? 0}
                </span>
              </button>
            );
          })}
        </nav>
      </div>
    </aside>
  );
}
