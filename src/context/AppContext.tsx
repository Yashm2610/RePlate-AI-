import React, { createContext, useContext, useState, useEffect } from 'react';
import { FoodDonation, RescueStatus, UserRole, ToastMessage } from '../types';
import { INITIAL_DONATIONS } from '../data/mockData';
import { api, auth, getSession, onSessionChange } from '../services/api';

interface AppContextType {
  donations: FoodDonation[];
  userRole: UserRole;
  setUserRole: (role: UserRole) => void;
  toasts: ToastMessage[];
  addToast: (type: 'success' | 'error' | 'info', title: string, message: string) => void;
  removeToast: (id: string) => void;
  createDonation: (donationData: Partial<FoodDonation>) => Promise<{ success: boolean; donation?: FoodDonation; error?: string }>;
  acceptDonation: (donationId: string) => Promise<void>;
  updateDonationStatus: (donationId: string, nextStatus: RescueStatus) => Promise<void>;
  resetToSampleData: () => Promise<void>;
  refreshDonations: () => Promise<void>;
  isLoading: boolean;
  isBackendConnected: boolean;
}

const STORAGE_KEY = 'replate_ai_donations_v1';
const ROLE_STORAGE_KEY = 'replate_ai_role_v1';

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [donations, setDonations] = useState<FoodDonation[]>([]);
  const [isBackendConnected, setIsBackendConnected] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const [userRole, setUserRoleState] = useState<UserRole>(() => {
    try {
      const savedRole = localStorage.getItem(ROLE_STORAGE_KEY) as UserRole;
      if (savedRole && ['donor', 'ngo', 'admin'].includes(savedRole)) {
        return savedRole;
      }
    } catch (e) {
      console.error('Failed to load role', e);
    }
    return 'donor';
  });

  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Fetch directly from FastAPI Backend on Mount
  const refreshDonations = async () => {
    setIsLoading(true);
    try {
      const backendDonations = await api.getDonations();
      if (backendDonations && backendDonations.length > 0) {
        setDonations(backendDonations);
        setIsBackendConnected(true);
      } else {
        setDonations([]);
        setIsBackendConnected(true);
      }
    } catch (err: any) {
      console.error('Failed to fetch donations from backend API:', err);
      setIsBackendConnected(false);
      addToast('error', 'Backend Connection Error', 'Unable to reach RePlate backend API. Please check network connectivity.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    refreshDonations();
    // Writes require a bearer token; in demo deployments sign in as the saved role's demo account.
    const session = getSession();
    if (!session || (session.demo && session.user.role !== userRole)) {
      auth.demoLogin(userRole).catch((err) => console.warn('Demo sign-in unavailable:', err));
    }
    return onSessionChange((_session, reason) => {
      if (reason === 'expired') addToast('error', 'Session expired', 'Please sign in again.');
    });
  }, []);

  const setUserRole = (role: UserRole) => {
    setUserRoleState(role);
    try {
      localStorage.setItem(ROLE_STORAGE_KEY, role);
    } catch (e) {
      console.error('Failed to save role to localStorage', e);
    }
    auth.demoLogin(role)
      .then(() => addToast('info', 'Demo Role Switched', `Operating as: ${role.toUpperCase()}`))
      .catch((err) => addToast('error', 'Sign-in Failed', err?.message || 'Could not sign in as the demo account.'));
  };

  const addToast = (type: 'success' | 'error' | 'info', title: string, message: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    setToasts(prev => [...prev, { id, type, title, message }]);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 4500);
  };

  const removeToast = (id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  };

  // 1. Create Donation (Connected to Backend API)
  const createDonation = async (data: Partial<FoodDonation>) => {
    if (!data.foodName?.trim()) {
      addToast('error', 'Validation Error', 'Food name is required.');
      return { success: false, error: 'Food name is required' };
    }
    if (!data.quantity || Number(data.quantity) <= 0) {
      addToast('error', 'Validation Error', 'Quantity must be a positive number greater than 0.');
      return { success: false, error: 'Quantity must be greater than 0' };
    }
    if (!data.unit?.trim()) {
      addToast('error', 'Validation Error', 'Unit of measure is required.');
      return { success: false, error: 'Unit is required' };
    }
    if (!data.pickupDeadline) {
      addToast('error', 'Validation Error', 'Pickup deadline is required.');
      return { success: false, error: 'Deadline is required' };
    }

    try {
      const created = await api.createDonation(data);
      // Immediately refresh live records from backend to ensure state consistency
      await refreshDonations();
      addToast('success', 'Donation Created!', `"${created.foodName}" saved to database and published.`);
      return { success: true, donation: created };
    } catch (err: any) {
      console.error('API create donation failed:', err);
      const errMsg = err?.message || 'Failed to publish donation to backend.';
      addToast('error', 'Creation Failed', errMsg);
      return { success: false, error: errMsg };
    }
  };

  // 2. Accept Donation (NGO Workflow with Backend API)
  const acceptDonation = async (donationId: string) => {
    try {
      const updated = await api.acceptDonation(donationId, 'NGO-102');
      setDonations(prev => prev.map(d => d.id === donationId ? updated : d));
      addToast('success', 'Donation Accepted!', 'Backend database updated. Assigned to City Bread & Shelter Relief.');
    } catch (err: any) {
      console.error('Backend accept failed:', err);
      addToast('error', 'Acceptance Failed', err?.message || 'Could not claim donation on backend.');
    }
  };

  // 3. Update Status (Workflow Progression via Backend API)
  const updateDonationStatus = async (donationId: string, nextStatus: RescueStatus) => {
    try {
      const updated = await api.updateStatus(donationId, nextStatus);
      setDonations(prev => prev.map(d => d.id === donationId ? updated : d));
      addToast('info', 'Status Updated', `Mission ${donationId} advanced to ${nextStatus.replace('_', ' ').toUpperCase()}`);
    } catch (err: any) {
      console.error('Backend status update failed:', err);
      addToast('error', 'Status Update Failed', err?.message || 'Could not advance status on backend.');
    }
  };

  // 4. Reset Data
  const resetToSampleData = async () => {
    try {
      await refreshDonations();
      addToast('info', 'Data Synchronized', 'Synchronized live records with backend database.');
    } catch (e) {
      setDonations(INITIAL_DONATIONS);
      addToast('info', 'Data Reset', 'Reset to standard initial mock dataset.');
    }
  };

  return (
    <AppContext.Provider
      value={{
        donations,
        userRole,
        setUserRole,
        toasts,
        addToast,
        removeToast,
        createDonation,
        acceptDonation,
        updateDonationStatus,
        resetToSampleData,
        refreshDonations,
        isLoading,
        isBackendConnected
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
