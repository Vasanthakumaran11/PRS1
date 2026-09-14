import React, { createContext, useContext, useState, useCallback, useEffect } from 'react';
import { authAPI } from '../services/api';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [isAuthenticated, setIsAuthenticated] = useState(
    !!localStorage.getItem('token') && localStorage.getItem('isAuthenticated') === 'true'
  );
  const [userName, setUserName] = useState(localStorage.getItem('userName') || '');
  const [userEmail, setUserEmail] = useState(localStorage.getItem('userEmail') || '');
  const [customerId, setCustomerId] = useState(localStorage.getItem('customerId') || '');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMessage, setModalMessage] = useState('');

  const login = useCallback(({ access_token, customerId: id, name, email }) => {
    localStorage.setItem('token', access_token);
    localStorage.setItem('customerId', id);
    localStorage.setItem('userName', name);
    localStorage.setItem('userEmail', email || '');
    localStorage.setItem('isAuthenticated', 'true');
    setCustomerId(id);
    setUserName(name);
    setUserEmail(email || '');
    setIsAuthenticated(true);
    setIsModalOpen(false);
    setModalMessage('');
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem('token');
    localStorage.removeItem('customerId');
    localStorage.removeItem('userName');
    localStorage.removeItem('userEmail');
    localStorage.removeItem('isAuthenticated');
    setIsAuthenticated(false);
    setUserName('');
    setUserEmail('');
    setCustomerId('');
  }, []);

  const openAuthModal = useCallback((message = '') => {
    setModalMessage(message);
    setIsModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setIsModalOpen(false);
    setModalMessage('');
  }, []);

  // Any API call that comes back 401 fires this instead of a hard redirect.
  useEffect(() => {
    const handler = () => {
      setIsAuthenticated(false);
      openAuthModal('Please sign in to continue.');
    };
    window.addEventListener('auth:required', handler);
    return () => window.removeEventListener('auth:required', handler);
  }, [openAuthModal]);

  // Keep the profile info fresh / validate the stored token on load.
  useEffect(() => {
    if (!isAuthenticated) return;
    authAPI.getMe()
      .then((res) => {
        setUserName(res.data.name);
        setUserEmail(res.data.email || '');
        setCustomerId(res.data.customerId);
        localStorage.setItem('userName', res.data.name);
        localStorage.setItem('userEmail', res.data.email || '');
        localStorage.setItem('customerId', res.data.customerId);
      })
      .catch(() => {
        // 401 interceptor already handles cleanup/opening the modal.
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <AuthContext.Provider
      value={{
        isAuthenticated,
        userName,
        userEmail,
        customerId,
        login,
        logout,
        openAuthModal,
        closeAuthModal,
        isModalOpen,
        modalMessage,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider');
  return ctx;
};
