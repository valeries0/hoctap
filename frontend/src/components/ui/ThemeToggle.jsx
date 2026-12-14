import { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import Button from './Button';

const STORAGE_KEY = 'hoctap-theme';

function getSavedTheme() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    return null;
  }
  return null;
}

function getSystemTheme() {
  if (typeof window === 'undefined' || !window.matchMedia) return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function getInitialTheme() {
  if (typeof document !== 'undefined') {
    const attr = document.documentElement.dataset.theme;
    if (attr === 'dark' || attr === 'light') return attr;
  }
  return getSavedTheme() || getSystemTheme();
}

function applyTheme(theme) {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
}

export default function ThemeToggle({ className, showLabel = false }) {
  const [theme, setTheme] = useState(getInitialTheme);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onMediaChange = event => {
      if (!getSavedTheme()) {
        const next = event.matches ? 'dark' : 'light';
        setTheme(next);
        applyTheme(next);
      }
    };
    const onStorage = event => {
      if (event.key === STORAGE_KEY && (event.newValue === 'dark' || event.newValue === 'light')) {
        setTheme(event.newValue);
        applyTheme(event.newValue);
      }
    };
    mq.addEventListener?.('change', onMediaChange);
    window.addEventListener('storage', onStorage);
    return () => {
      mq.removeEventListener?.('change', onMediaChange);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const isDark = theme === 'dark';
  const label = isDark ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối';

  function handleToggle() {
    const next = isDark ? 'light' : 'dark';
    setTheme(next);
    applyTheme(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Bỏ qua khi trình duyệt chặn bộ nhớ cục bộ.
    }
  }

  return (
    <Button
      variant="ghost"
      size={showLabel ? 'md' : 'icon'}
      icon={isDark ? Sun : Moon}
      onClick={handleToggle}
      aria-label={label}
      aria-pressed={isDark}
      title={label}
      className={className}
    >
      {showLabel ? (isDark ? 'Giao diện sáng' : 'Giao diện tối') : null}
    </Button>
  );
}
