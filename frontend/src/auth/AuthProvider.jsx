import { createContext, Fragment, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import api, { errMsg, get, hasSession, onSessionExpired, sessionVersion, setSessionToken } from '../lib/api';
import { clearPrivateData } from '../lib/query';

const AuthContext = createContext(null);

export function useAuth() {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error('Cần đặt thành phần bên trong AuthProvider.');
  return auth;
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(hasSession);
  const [failure, setFailure] = useState(null);
  const [treeKey, setTreeKey] = useState(sessionVersion);
  const requestId = useRef(0);
  const pendingLogout = useRef(null);
  const pendingAuth = useRef(false);

  const resetTree = useCallback(nextUser => {
    requestId.current += 1;
    clearPrivateData();
    setUser(nextUser);
    setFailure(null);
    setLoading(false);
    setTreeKey(sessionVersion());
  }, []);

  const refresh = useCallback(async () => {
    if (!hasSession() || pendingLogout.current) return null;
    const version = sessionVersion();
    const id = ++requestId.current;
    const current = () => version === sessionVersion() && id === requestId.current;
    try {
      const profile = await get('/me');
      if (!current()) return null;
      setUser(profile);
      setFailure(null);
      return profile;
    } catch (error) {
      if (!current()) return null;
      throw error;
    } finally {
      if (current()) setLoading(false);
    }
  }, []);

  const restore = useCallback(async () => {
    if (!hasSession()) return;
    const version = sessionVersion();
    setLoading(true);
    setFailure(null);
    try {
      await refresh();
    } catch (error) {
      if (version === sessionVersion()) {
        setFailure({ action: 'restore', message: `Không thể khôi phục phiên. ${errMsg(error)}` });
      }
    }
  }, [refresh]);

  useEffect(() => {
    const unsubscribe = onSessionExpired(() => resetTree(null));
    restore();
    return () => {
      requestId.current += 1;
      unsubscribe();
    };
  }, [resetTree, restore]);

  // Phát hiện phiên bị thu hồi ngay cả khi người dùng không thao tác.
  useEffect(() => {
    if (!user) return;
    let running = false;
    async function check() {
      if (running || !hasSession() || pendingLogout.current) return;
      running = true;
      try {
        await get('/auth/session');
      } catch {
        // Interceptor xử lý 401. Không đăng xuất khi mất mạng.
      } finally {
        running = false;
      }
    }
    const timer = setInterval(check, 5000);
    window.addEventListener('focus', check);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', check);
    };
  }, [user]);

  const authenticate = useCallback(async (url, input) => {
    if (pendingAuth.current || pendingLogout.current) {
      throw new Error('Đang xử lý tài khoản. Vui lòng chờ.');
    }
    const version = sessionVersion();
    pendingAuth.current = true;
    try {
      const { data } = await api.post(url, input);
      if (version !== sessionVersion()) return null;
      setSessionToken(data.token);
      resetTree(data.user);
      return data.user;
    } finally {
      pendingAuth.current = false;
    }
  }, [resetTree]);

  const login = useCallback(input => authenticate('/auth/login', input), [authenticate]);
  const register = useCallback(input => api.post('/auth/register', input), []);
  const replaceSession = useCallback(challenge => authenticate('/auth/replace-session', { challenge }), [authenticate]);

  const logout = useCallback(() => {
    if (pendingLogout.current) return pendingLogout.current;
    if (!hasSession()) return Promise.resolve(true);
    const version = sessionVersion();
    requestId.current += 1;
    setLoading(true);
    setFailure(null);
    setUser(null);
    clearPrivateData();
    // Giữ token cho lần thử lại đến khi máy chủ xác nhận hoặc trả 401.
    const operation = api.post('/auth/logout').then(() => {
      if (version === sessionVersion()) {
        setSessionToken(null);
        resetTree(null);
      }
      return true;
    }).catch(() => {
      if (version !== sessionVersion()) return !hasSession();
      setFailure({
        action: 'logout',
        message: 'Chưa xác nhận được việc thu hồi phiên đăng nhập. Vui lòng kiểm tra kết nối và thử đăng xuất lại.',
      });
      setLoading(false);
      return false;
    }).finally(() => {
      if (pendingLogout.current === operation) pendingLogout.current = null;
    });
    pendingLogout.current = operation;
    return operation;
  }, [resetTree]);

  const value = useMemo(() => ({ user, loading, login, register, replaceSession, logout, refresh }),
    [user, loading, login, register, replaceSession, logout, refresh]);

  return (
    <AuthContext.Provider value={value}>
      {failure ? (
        <main className='mx-auto max-w-md space-y-4 p-6'>
          <p role='alert'>{failure.message}</p>
          <button
            type='button'
            className='min-h-11 rounded-lg border px-4 py-2 font-medium focus-visible:outline-2 focus-visible:outline-offset-4'
            onClick={failure.action === 'logout' ? logout : restore}
          >
            {failure.action === 'logout' ? 'Thử đăng xuất lại' : 'Thử lại'}
          </button>
        </main>
      ) : loading ? (
        <p className='p-6 text-center' role='status'>
          {pendingLogout.current ? 'Đang đăng xuất…' : 'Đang kiểm tra phiên đăng nhập…'}
        </p>
      ) : (
        <Fragment key={treeKey}>{children}</Fragment>
      )}
    </AuthContext.Provider>
  );
}
