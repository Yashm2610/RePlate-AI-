import React, { createContext, useContext, useState, useEffect } from 'react';
import { FoodDonation, RescueStatus, UserRole, ToastMessage } from '../types';
import { INITIAL_DONATIONS } from '../data/mockData';
import { api } from '../services/api';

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
  const [donations, setDonations] = useState<FoodDonation[]>(INITIAL_DONATIONS);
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

  // Fetch from FastAPI Backend on Mount
  const refreshDonations = async () => {
    try {
      const backendDonations = await api.getDonations();
      if (backendDonations && backendDonations.length > 0) {
        setDonations(backendDonations);
        setIsBackendConnected(true);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(backendDonations));
      }
    } catch (err) {
      console.warn('Backend API not responding; falling back to persistent local storage:', err);
      setIsBackendConnected(false);
      try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved) setDonations(JSON.parse(saved));
      } catch (e) {
        console.error(e);
      }
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    refreshDonations();
  }, []);

  const setUserRole = (role: UserRole) => {
    setUserRoleState(role);
    try {
      localStorage.setItem(ROLE_STORAGE_KEY, role);
    } catch (e) {
      console.error('Failed to save role to localStorage', e);
    }
    addToast('info', 'Demo Role Switched', `Operating as: ${role.toUpperCase()}`);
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
      setDonations(prev => [created, ...prev]);
      localStorage.setItem(STORAGE_KEY, JSON.stringify([created, ...donations]));
      addToast('success', 'Donation Created!', `"${created.foodName}" saved to SQLite database and published.`);
      return { success: true, donation: created };
    } catch (err) {
      console.warn('API call failed, saving locally:', err);
      // Fallback
      const fallbackDonation: FoodDonation = {
        id: `DON-${Math.floor(1000 + Math.random() * 9000)}`,
        foodName: data.foodName.trim(),
        category: data.category || 'Cooked Meals',
        quantity: Number(data.quantity),
        unit: data.unit.trim(),
        donorName: "L'Atelier Culinary & Banquet Group",
        donorType: 'Bakery',
        donorAvatar: 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=120&h=120&q=80',
        location: {
          address: data.location?.address || '450 North Michigan Ave',
          area: data.location?.area || 'Downtown',
          city: 'Metro City',
          distanceMiles: 1.8
        },
        pickupDeadline: data.pickupDeadline,
        createdAt: new Date().toISOString(),
        description: data.description || '',
        storageDetails: data.storageDetails || '',
        dietaryTags: ['Inspected Safe'],
        temperatureRequirement: data.temperatureRequirement || 'ambient',
        urgency: data.urgency || 'medium',
        estimatedMeals: Math.round(Number(data.quantity) * 1.5),
        status: 'available',
        imageUrl: data.imageUrl || 'https://images.unsplash.com/photo-1555244162-803834f70033?auto=format&fit=crop&w=600&q=80'
      };
      setDonations(prev => [fallbackDonation, ...prev]);
      addToast('success', 'Donation Created (Local)', `"${fallbackDonation.foodName}" saved to local session.`);
      return { success: true, donation: fallbackDonation };
    }
  };

  // 2. Accept Donation (NGO Workflow with Backend API)
  const acceptDonation = async (donationId: string) => {
    try {
      const updated = await api.acceptDonation(donationId, 'NGO-102');
      setDonations(prev => prev.map(d => d.id === donationId ? updated : d));
      addToast('success', 'Donation Accepted!', 'Backend database updated. Assigned to City Bread & Shelter Relief.');
    } catch (err) {
      console.warn('Backend accept failed, executing local state update:', err);
      setDonations(prev => prev.map(d => {
        if (d.id === donationId) {
          return {
            ...d,
            status: 'accepted',
            claimedByNGO: {
              id: 'NGO-102',
              name: 'City Bread & Shelter Relief',
              contactPerson: 'David Chen, Logistics Lead',
              phone: '+1 (555) 349-8812',
              avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=120&h=120&q=80',
              fleetAssigned: 'Transit Van #04 (Refrigerated)'
            }
          };
        }
        return d;
      }));
      addToast('success', 'Donation Accepted (Local)', 'Assigned to City Bread & Shelter Relief.');
    }
  };

  // 3. Update Status (Workflow Progression via Backend API)
  const updateDonationStatus = async (donationId: string, nextStatus: RescueStatus) => {
    try {
      const updated = await api.updateStatus(donationId, nextStatus);
      setDonations(prev => prev.map(d => d.id === donationId ? updated : d));
      addToast('info', 'Status Updated (Backend)', `Mission ${donationId} advanced to ${nextStatus.replace('_', ' ').toUpperCase()}`);
    } catch (err) {
      console.warn('Backend status update failed, updating local state:', err);
      setDonations(prev => prev.map(d => d.id === donationId ? { ...d, status: nextStatus } : d));
      addToast('info', 'Status Updated (Local)', `Status changed to ${nextStatus.replace('_', ' ').toUpperCase()}`);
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
