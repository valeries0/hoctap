import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { CheckCircle2, GraduationCap } from 'lucide-react';
import Button from '../components/ui/Button';
import { FormField } from '../components/ui/Feedback';
import ThemeToggle from '../components/ui/ThemeToggle';
import api, { errMsg } from '../lib/api';
import { cn } from '../lib/cn';

const PASSWORD_HINT = 'Ít nhất 8 ký tự và tối đa 72 byte UTF-8.';

function utf8ByteLength(value) {
  return new TextEncoder().encode(value).length;
}

function validateForm(newPassword, confirmPassword) {
  const errors = {};
  if (!newPassword) {
    errors.newPassword = 'Vui lòng nhập mật khẩu mới.';
  } else if (Array.from(newPassword).length < 8) {
    errors.newPassword = 'Mật khẩu phải có ít nhất 8 ký tự.';
  } else if (utf8ByteLength(newPassword) > 72) {
    errors.newPassword = 'Mật khẩu không được vượt quá 72 byte UTF-8.';
  }

  if (!confirmPassword) {
    errors.confirmPassword = 'Vui lòng xác nhận mật khẩu mới.';
  } else if (newPassword && confirmPassword !== newPassword) {
    errors.confirmPassword = 'Mật khẩu xác nhận không khớp.';
  }

  return errors;
}

export function ResetPage() {
  const location = useLocation();
  const formRef = useRef(null);
  const submitting = useRef(false);

  const [token, setToken] = useState(() => location.hash.slice(1));
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [failure, setFailure] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (window.location.hash) {
      setToken(window.location.hash.slice(1));
      setNewPassword('');
      setConfirmPassword('');
      setFailure('');
      setDone(false);
      window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
    }
  }, [location.hash]);

  useEffect(() => {
    if (!busy && Object.keys(errors).length) {
      formRef.current?.querySelector('[aria-invalid=true]')?.focus();
    }
  }, [errors, busy]);

  function clearFieldError(field) {
    if (errors[field]) {
      setErrors(prev => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
    if (failure) setFailure('');
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitting.current || done || !token) return;

    const invalid = validateForm(newPassword, confirmPassword);
    setErrors(invalid);
    setFailure('');
    if (Object.keys(invalid).length) return;

    submitting.current = true;
    setBusy(true);
    try {
      const { data } = await api.post('/auth/reset-password', { token, newPassword });
      if (data?.ok) {
        setToken('');
        setNewPassword('');
        setConfirmPassword('');
        setDone(true);
      } else {
        setFailure('Không thể đặt lại mật khẩu. Vui lòng thử lại.');
      }
    } catch (error) {
      setFailure(errMsg(error));
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  return (
    <main className='mx-auto flex min-h-dvh max-w-6xl flex-col px-4 py-4 sm:px-6'>
      <header className='flex items-center justify-between'>
        <div className='flex items-center gap-2 text-xl font-bold tracking-tight'>
          <span className='grid size-11 place-items-center rounded-button bg-brand text-brand-fg'>
            <GraduationCap aria-hidden='true' strokeWidth={1.75} />
          </span>
          hoctap
        </div>
        <ThemeToggle />
      </header>

      <div className='flex flex-1 items-center justify-center py-6 sm:py-10'>
        <section
          aria-labelledby='reset-title'
          className='w-full max-w-md space-y-6 rounded-card border border-line bg-raised p-5 shadow-card sm:p-8'
        >
          <div className='space-y-2'>
            <h1 id='reset-title'>Đặt lại mật khẩu</h1>
            <p className='text-sm text-fg-2'>
              {done
                ? 'Mật khẩu của bạn đã được cập nhật.'
                : 'Nhập mật khẩu mới cho tài khoản của bạn.'}
            </p>
          </div>

          {done ? (
            <div className='space-y-4'>
              <div
                role='status'
                className='flex items-start gap-2.5 rounded-input border border-success/40 bg-success/10 p-3.5 text-sm text-success'
              >
                <CheckCircle2 className='mt-0.5 h-5 w-5 shrink-0' strokeWidth={1.75} aria-hidden='true' />
                <span>
                  Đặt lại mật khẩu thành công. Bạn có thể đăng nhập lại bằng mật khẩu mới ngay bây giờ.
                </span>
              </div>
              <Button variant='brand' to='/dang-nhap' className='w-full'>
                Quay lại đăng nhập
              </Button>
            </div>
          ) : !token ? (
            <div className='space-y-4'>
              <p role='alert' className='rounded-input border border-danger/40 bg-danger/5 p-3 text-sm text-danger'>
                Liên kết đặt lại mật khẩu không hợp lệ hoặc thiếu mã xác nhận. Vui lòng liên hệ quản trị viên để được cấp liên kết mới.
              </p>
              <Button variant='brand' to='/dang-nhap' className='w-full'>
                Quay lại đăng nhập
              </Button>
            </div>
          ) : (
            <>
              <form
                ref={formRef}
                noValidate
                onSubmit={handleSubmit}
                aria-busy={busy}
                className='space-y-4'
              >
                <fieldset disabled={busy} className='min-w-0 space-y-4'>
                  <FormField
                    id='reset-newPassword'
                    label='Mật khẩu mới'
                    required
                    hint={PASSWORD_HINT}
                    error={errors.newPassword}
                  >
                    <input
                      name='newPassword'
                      type='password'
                      required
                      value={newPassword}
                      onChange={event => {
                        setNewPassword(event.target.value);
                        clearFieldError('newPassword');
                      }}
                      autoComplete='new-password'
                      spellCheck={false}
                      className={cn(
                        'min-h-11 w-full min-w-0 rounded-input border bg-raised px-3 py-2 text-base text-fg disabled:opacity-70',
                        errors.newPassword ? 'border-danger' : 'border-line-2'
                      )}
                    />
                  </FormField>

                  <FormField
                    id='reset-confirmPassword'
                    label='Xác nhận mật khẩu mới'
                    required
                    error={errors.confirmPassword}
                  >
                    <input
                      name='confirmPassword'
                      type='password'
                      required
                      value={confirmPassword}
                      onChange={event => {
                        setConfirmPassword(event.target.value);
                        clearFieldError('confirmPassword');
                      }}
                      autoComplete='new-password'
                      spellCheck={false}
                      className={cn(
                        'min-h-11 w-full min-w-0 rounded-input border bg-raised px-3 py-2 text-base text-fg disabled:opacity-70',
                        errors.confirmPassword ? 'border-danger' : 'border-line-2'
                      )}
                    />
                  </FormField>
                </fieldset>

                {failure && (
                  <p role='alert' className='rounded-input border border-danger/40 bg-danger/5 p-3 text-sm text-danger'>
                    {failure}
                  </p>
                )}

                <div aria-live='polite' className='empty:hidden'>
                  {busy && <p className='text-sm text-fg-2'>Đang xử lý…</p>}
                </div>

                <Button type='submit' variant='brand' loading={busy} className='w-full'>
                  Đặt lại mật khẩu
                </Button>
              </form>

              <div className='flex flex-wrap items-center justify-center gap-x-1 border-t border-line pt-3 text-sm text-fg-2'>
                <span>Đã nhớ mật khẩu?</span>
                <Button
                  variant='ghost'
                  to='/dang-nhap'
                  disabled={busy}
                  className='px-2 text-brand hover:text-brand-hover'
                >
                  Đăng nhập
                </Button>
              </div>
            </>
          )}
        </section>
      </div>
    </main>
  );
}

export default ResetPage;
