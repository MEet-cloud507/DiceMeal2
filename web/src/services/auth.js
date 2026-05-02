import axios from 'axios';
import { AUTH_URL } from './config';
import { getAuthHeader } from './http';

export const register = async (userData) => {
  const response = await axios.post(`${AUTH_URL}/register`, userData);
  return response.data;
};

export const login = async (userData) => {
  const response = await axios.post(`${AUTH_URL}/login`, userData);
  return response.data;
};

export const logout = () => {
  sessionStorage.removeItem('token')
  sessionStorage.removeItem('user')
  localStorage.removeItem('token')
  localStorage.removeItem('user')
}

function readStoredUserRaw() {
  return sessionStorage.getItem('user') || localStorage.getItem('user')
}

export const getCurrentUser = () => {
  try {
    const raw = readStoredUserRaw()
    return raw ? JSON.parse(raw) : null
  } catch (error) {
    console.error('解析本地用户信息失败:', error)
    sessionStorage.removeItem('user')
    localStorage.removeItem('user')
    return null
  }
}

export const getProfile = async () => {
  const response = await axios.get(`${AUTH_URL}/me`, {
    headers: getAuthHeader()
  });
  return response.data;
};

export const updatePreferences = async (preferences) => {
  const response = await axios.put(`${AUTH_URL}/preferences`, preferences, {
    headers: getAuthHeader()
  });
  return response.data;
};