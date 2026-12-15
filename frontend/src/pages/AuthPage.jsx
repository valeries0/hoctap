import { useEffect, useRef, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { GraduationCap } from 'lucide-react';
import { useAuth } from '../auth/AuthProvider';
import Button from '../components/ui/Button';
import { FormField } from '../components/ui/Feedback';
import AcademicSelect from '../components/AcademicSelect';
import ThemeToggle from '../components/ui/ThemeToggle';
import { errMsg } from '../lib/api';
import { cn } from '../lib/cn';

const passwordHint = 'Ít nhất 8 ký tự và tối đa 72 byte UTF-8.';
const fields = {
  identifier: { label: 'Email hoặc mã số', autoComplete: 'username' },
  code: { label: 'Mã số sinh viên', autoComplete: 'username', hint: 'Dùng 3–32 chữ cái không dấu, chữ số, dấu gạch ngang hoặc gạch dưới.' },
  fullName: { label: 'Họ và tên', autoComplete: 'name', hint: 'Từ 2 đến 100 ký tự.' },
  email: { label: 'Email', type: 'email', autoComplete: 'email' },
  phone: { label: 'Số điện thoại', type: 'tel', autoComplete: 'tel', hint: 'Không bắt buộc. Nhập ít nhất 8 chữ số hoặc để trống để xóa.' },
  password: { label: 'Mật khẩu', type: 'password', autoComplete: 'current-password' },
  currentPassword: { label: 'Mật khẩu hiện tại', type: 'password', autoComplete: 'current-password' },
  newPassword: { label: 'Mật khẩu mới', type: 'password', autoComplete: 'new-password', hint: passwordHint },
};

const formFields = {
  login: ['identifier', 'password'],
  register: ['code', 'fullName', 'email', 'password'],
  profile: ['fullName', 'email', 'phone'],
  password: ['currentPassword', 'newPassword'],
};

const errorFields = {
  EMAIL_TAKEN: 'email',
  CODE_TAKEN: 'code',
  WRONG_PASSWORD: 'currentPassword',
};

function validate(name, value, mode) {
  if (name === 'phone' && !value) return '';
  if (!value) return `Vui lòng nhập ${fields[name].label.toLowerCase()}.`;
  if (name === 'identifier' && value.length > 254) return 'Email hoặc mã số không được vượt quá 254 ký tự.';
  if (name === 'code' && !/^[A-Za-z0-9_-]{3,32}$/.test(value)) return 'Mã số sinh viên không đúng định dạng.';
  if (name === 'fullName' && (value.length < 2 || value.length > 100)) return 'Họ và tên phải có từ 2 đến 100 ký tự.';
  if (name === 'email' && (value.length > 254 || !/^(?!\.)(?!.*\.\.)[a-z0-9_'+.\-]*[a-z0-9_+\-]@(?:[a-z0-9][a-z0-9\-]*\.)+[a-z]{2,}$/i.test(value))) {
    return 'Vui lòng nhập email hợp lệ, tối đa 254 ký tự.';
  }
  if (name === 'phone' && (!/^[0-9 +()-]{8,20}$/.test(value) || value.replace(/\D/g, '').length < 8)) {
    return 'Số điện thoại cần 8–20 ký tự, có ít nhất 8 chữ số và chỉ thêm khoảng trắng, dấu +, gạch ngang hoặc dấu ngoặc.';
  }
  if (fields[name].type === 'password') {
    if ((mode === 'register' || name === 'newPassword') && Array.from(value).length < 8) return 'Mật khẩu phải có ít nhất 8 ký tự.';
    if (new TextEncoder().encode(value).length > 72) return 'Mật khẩu không được vượt quá 72 byte UTF-8.';
  }
  return '';
}

export function AccountForm({ mode, initial = {}, submitLabel, onSave, disabled = false }) {
  const formRef = useRef(null);
  const submitting = useRef(false);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState({});
  const [failure, setFailure] = useState('');
  const [notice, setNotice] = useState('');
  const names = formFields[mode];

  useEffect(() => {
    if (!busy && Object.keys(errors).length) {
      formRef.current?.querySelector('[aria-invalid=true]')?.focus();
    }
  }, [errors, busy]);

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitting.current || disabled) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const input = {};
    const invalid = {};
    setFailure('');
    setNotice('');
    for (const name of names) {
      const raw = String(data.get(name) ?? '');
      const value = fields[name].type === 'password' ? raw : raw.trim();
      const error = validate(name, value, mode);
      if (error) invalid[name] = error;
      if (name === 'email') input[name] = value.toLowerCase();
      else if (name === 'code') input[name] = value.toUpperCase();
      else if (name === 'phone') input[name] = value || null;
      else input[name] = value;
    }
    if (mode === 'register') {
      input.majorId = data.get('majorId');
      if (!input.majorId) invalid.majorId = 'Hãy chọn ngành đào tạo.';
    }
    setErrors(invalid);
    if (Object.keys(invalid).length) return;
    submitting.current = true;
    setBusy(true);
    try {
      const message = await onSave(input);
      if (message) setNotice(message);
    } catch (error) {
      const field = errorFields[error.response?.data?.code];
      const message = errMsg(error);
      if (names.includes(field)) setErrors({ [field]: message });
      else setFailure(message);
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  function handleInput(event) {
    const name = event.target.name;
    if (errors[name]) {
      setErrors(previous => {
        const next = { ...previous };
        delete next[name];
        return next;
      });
    }
    setFailure('');
    setNotice('');
  }

  return (
    <form ref={formRef} noValidate onSubmit={handleSubmit} onInput={handleInput} aria-busy={busy} className='space-y-4'>
      <fieldset disabled={busy || disabled} className='min-w-0 space-y-4'>
        {names.map(name => {
          const field = fields[name];
          const creatingPassword = mode === 'register' && name === 'password';
          return (
            <FormField key={name} id={`${mode}-${name}`} label={field.label} required={name !== 'phone'} hint={creatingPassword ? passwordHint : field.hint} error={errors[name]}>
              <input
                name={name}
                type={field.type || 'text'}
                required={name !== 'phone'}
                defaultValue={field.type === 'password' ? undefined : initial[name] ?? ''}
                autoComplete={creatingPassword ? 'new-password' : field.autoComplete}
                autoCapitalize={name === 'fullName' ? 'words' : 'none'}
                spellCheck={false}
                className={cn('min-h-11 w-full min-w-0 rounded-input border bg-raised px-3 py-2 text-base text-fg disabled:opacity-70', errors[name] ? 'border-danger' : 'border-line-2')}
              />
            </FormField>
          );
        })}
        {mode === 'register' && <AcademicSelect role='STUDENT' error={errors.majorId} />}
      </fieldset>
      {failure && <p role='alert' className='rounded-input border border-danger/40 bg-danger/5 p-3 text-sm text-danger'>{failure}</p>}
      <div aria-live='polite' className='empty:hidden'>
        {busy ? <p className='text-sm text-fg-2'>Đang xử lý…</p> : notice && <p className='text-sm font-medium text-success'>{notice}</p>}
      </div>
      <Button type='submit' variant='brand' loading={busy} disabled={disabled} className='w-full'>{submitLabel}</Button>
    </form>
  );
}

export default function AuthPage({ mode = 'login' }) {
  const [conflict, setConflict] = useState(null);
  const [message, setMessage] = useState('');
  const { user, login, register, replaceSession } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const registering = mode === 'register';
  const [pending, setPending] = useState(false);

  const from = location.state?.from;
  const destination = from?.pathname === '/diem-danh' ? { pathname: '/diem-danh', hash: from.hash } : '/';
  if (user) return <Navigate to={destination} replace />;

  async function authenticate(input) {
    setPending(true);
    try {
      setMessage('');
      if (registering) {
        await register(input);
        navigate('/dang-nhap', { replace: true, state: { registered: true } });
        return;
      }
      const account = await login(input);
      if (account) navigate(destination, { replace: true });
    } catch (error) {
      if (error.response?.data?.code !== 'SESSION_CONFLICT') throw error;
      setConflict(error.response.data);
    } finally {
      setPending(false);
    }
  }

  async function switchSession() {
    setPending(true);
    try {
      await replaceSession(conflict.challenge);
    } catch (error) {
      setMessage(errMsg(error));
      setConflict(null);
    } finally {
      setPending(false);
    }
  }

  return (
    <main className='mx-auto flex min-h-dvh max-w-6xl flex-col px-4 py-4 sm:px-6'>
      <header className='flex items-center justify-between'>
        <div className='flex items-center gap-2 text-xl font-bold tracking-tight'>
          <span className='grid size-11 place-items-center rounded-button bg-brand text-brand-fg'><GraduationCap aria-hidden='true' strokeWidth={1.75} /></span>
          hoctap
        </div>
        <ThemeToggle />
      </header>
      <div className='flex flex-1 items-center justify-center py-6 sm:py-10'>
        <section aria-labelledby='auth-title' className='w-full max-w-md space-y-6 rounded-card border border-line bg-raised p-5 shadow-card sm:p-8'>
          <div className='space-y-2'>
            <h1 id='auth-title'>{registering ? 'Đăng ký sinh viên' : 'Đăng nhập'}</h1>
            <p className='text-sm text-fg-2'>{registering ? 'Quản trị viên sẽ xét duyệt đăng ký trước khi bạn có thể đăng nhập.' : 'Dùng email hoặc mã số để truy cập lớp học phần và kết quả học tập.'}</p>
          </div>
          {!registering && location.state?.passwordChanged && <p role='status' className='rounded-input bg-success/10 p-3 text-sm text-success'>Đã đổi mật khẩu và đăng xuất mọi phiên. Vui lòng đăng nhập bằng mật khẩu mới.</p>}
          {!registering && location.state?.registered && <p role='status' className='rounded-input bg-success/10 p-3 text-sm text-success'>Đã gửi đăng ký. Tài khoản đang chờ quản trị viên xét duyệt.</p>}
          {!registering && !location.state?.registered && sessionStorage.getItem('hoctap.expired') && <p role='status' className='text-sm text-fg-2'>Phiên đã hết hạn hoặc bị thu hồi do đăng nhập ở nơi khác. Vui lòng đăng nhập lại.</p>}
          {message && <p role='status' className='text-sm text-fg-2'>{message}</p>}
          {conflict && !registering ? (
            <section aria-label='Chọn phiên đăng nhập' className='space-y-3'>
              <div role='alert' className='space-y-2 rounded-card border border-line bg-canvas p-4 text-sm'>
                <h2 className='font-semibold'>Tài khoản đang đăng nhập ở phiên khác</h2>
                <p>Phiên bắt đầu lúc {new Date(conflict.startedAt).toLocaleString('vi-VN')}. Nếu tiếp tục ở đây, phiên đó sẽ đăng xuất.</p>
              </div>
              <Button className='w-full' variant='brand' loading={pending} onClick={switchSession}>Đăng nhập tại đây</Button>
              <Button className='w-full' variant='outline' disabled={pending} onClick={() => {
                setConflict(null);
                setMessage('Đã giữ phiên trước. Trình duyệt này chưa đăng nhập.');
              }}>Giữ phiên trước</Button>
            </section>
          ) : <AccountForm key={mode} mode={mode} submitLabel={registering ? 'Đăng ký' : 'Đăng nhập'} onSave={authenticate} />}
          {!conflict && <div className='flex flex-wrap items-center justify-center gap-x-1 border-t border-line pt-3 text-sm text-fg-2'>
            <span>{registering ? 'Đã có tài khoản?' : 'Chưa có tài khoản?'}</span>
            <Button variant='ghost' to={registering ? '/dang-nhap' : '/dang-ky'} disabled={pending} className='px-2 text-brand hover:text-brand-hover'>
              {registering ? 'Đăng nhập' : 'Đăng ký sinh viên'}
            </Button>
          </div>}
        </section>
      </div>
    </main>
  );
}
