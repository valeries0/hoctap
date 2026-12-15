import axios from 'axios';

const api = axios.create({ baseURL: '/api', timeout: 8000 });
const storageKey = 'hoctap.token';
let token = sessionStorage.getItem(storageKey);
let generation = 0;
const listeners = new Set();

export const hasSession = () => Boolean(token);
export const sessionVersion = () => generation;

export function onSessionExpired(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function setSessionToken(nextToken) {
  if (nextToken) {
    sessionStorage.removeItem('hoctap.expired');
    sessionStorage.setItem(storageKey, nextToken);
  } else {
    sessionStorage.removeItem(storageKey);
  }
  token = nextToken || null;
  generation += 1;
}

function expireSession() {
  setSessionToken(null);
  for (const listener of listeners) listener();
}

function isPublicAuth(url) {
  return url === '/auth/reset-password' || url === '/auth/replace-session' || url === '/auth/login' || url === '/auth/register';
}

// Gắn phiên ngay lúc gọi API để yêu cầu cũ không dùng token vừa đăng nhập.
api.interceptors.request.use(config => {
  config.sessionVersion = generation;
  config.withSession = Boolean(token) && !isPublicAuth(config.url);
  if (config.withSession) {
    config.headers.set('Authorization', `Bearer ${token}`);
  } else {
    config.headers.delete('Authorization');
  }
  return config;
}, undefined, { synchronous: true });

function discardCredentials(config) {
  if (!config) return;
  config.headers?.delete?.('Authorization');
  if (isPublicAuth(config.url) || config.url === '/me/password' || config.url === '/me/profile' ||
      config.url?.endsWith('/qr') ||
      (config.url === '/admin/users' && config.method === 'post')) {
    delete config.data;
  }
}

function rejectStaleResponse(config) {
  discardCredentials(config);
  if (config && config.sessionVersion !== generation) {
    throw new axios.CanceledError('Phiên làm việc đã thay đổi.');
  }
}

api.interceptors.response.use(response => {
  const { config } = response;
  rejectStaleResponse(config);
  if (config.withSession && config.method === 'put' && config.url === '/me/password') {
    expireSession();
  }
  return response;
}, error => {
  const config = error.config || error.response?.config;
  rejectStaleResponse(config);
  if (config?.withSession && error.response?.status === 401) {
    sessionStorage.setItem('hoctap.expired', '1');
    expireSession();
  }
  return Promise.reject(error);
});

export const get = (url, params) => api.get(url, { params }).then(r => r.data);
export const errMsg = err => err?.response?.data?.message || 'Không thể kết nối máy chủ';
export default api;
