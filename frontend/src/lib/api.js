import axios from 'axios';

const api = axios.create({ baseURL: '/api', timeout: 8000 });
export const get = (url, params) => api.get(url, { params }).then(r => r.data);
export const errMsg = err => err?.response?.data?.message || 'Không thể kết nối máy chủ';
export default api;
