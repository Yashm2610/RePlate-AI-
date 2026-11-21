import React, { useState } from 'react';
import { FoodDonation } from './types';
import { Navigation } from './components/Navigation';
import { LandingPage } from './pages/LandingPage';
import { DonorDashboard } from './pages/DonorDashboard';
import { NgoDashboard } from './pages/NgoDashboard';
import { DonationDetails } from './pages/DonationDetails';
import { RescueTracking } from './pages/RescueTracking';
import { ImpactDashboard } from './pages/ImpactDashboard';
import { AdminDashboard } from './pages/AdminDashboard';
import { RescueRadarDashboard } from './pages/RescueRadarDashboard';
import { CreateDonationModal } from './components/CreateDonationModal';
import { ToastContainer } from './components/ToastContainer';
import { AiAssistantDrawer } from './components/AiAssistantDrawer';
import { useApp } from './context/AppContext';

export function AppContent() {
  const { donations } = useApp();
  const [currentRoute, setCurrentRoute] = useState<string>('landing');
  const [selectedDonation, setSelectedDonation] = useState<FoodDonation | null>(null);
  const [trackingDonation, setTrackingDonation] = useState<FoodDonation | null>(null);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState<boolean>(false);
  const [isMobileNavOpen, setIsMobileNavOpen] = useState<boolean>(false);
  const [isAiAssistantOpen, setIsAiAssistantOpen] = useState<boolean>(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(false);

  // Handlers
  const handleSelectDonation = (donation: FoodDonation) => {
    setSelectedDonation(donation);
    setCurrentRoute('donation-details');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleTrackRescue = (donation: FoodDonation) => {
    setTrackingDonation(donation);
    setCurrentRoute('rescue-tracking');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCreatedSuccess = (donation: FoodDonation) => {
    setSelectedDonation(donation);
    setCurrentRoute('donation-details');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-[#faf9f6] text-forest-950 flex flex-col font-sans selection:bg-forest-100 selection:text-forest-900">
      {/* Toast Notifications */}
      <ToastContainer />

      {/* AI Assistant Drawer Component */}
      <AiAssistantDrawer
        isOpen={isAiAssistantOpen}
        onClose={() => setIsAiAssistantOpen(false)}
        activeDonation={selectedDonation}
        onSelectDonation={handleSelectDonation}
      />

      {/* Top Navigation & Persistent Desktop Sidebar */}
      <Navigation
        currentRoute={currentRoute}
        onNavigate={(route) => {
          setCurrentRoute(route);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onOpenCreateDonation={() => setIsCreateModalOpen(true)}
        onToggleAiAssistant={() => setIsAiAssistantOpen(!isAiAssistantOpen)}
        isMobileOpen={isMobileNavOpen}
        setIsMobileOpen={setIsMobileNavOpen}
        isCollapsed={isSidebarCollapsed}
        setIsCollapsed={setIsSidebarCollapsed}
      />

      {/* Main Container Aligned With Sidebar */}
      <div className={`flex-1 flex flex-col transition-all duration-300 ${
        isSidebarCollapsed ? 'lg:pl-20' : 'lg:pl-64'
      }`}>
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-6">
        {currentRoute === 'landing' && (
          <LandingPage
            onNavigate={(route) => setCurrentRoute(route)}
            onOpenCreateDonation={() => setIsCreateModalOpen(true)}
            onSelectDonation={handleSelectDonation}
          />
        )}

        {currentRoute === 'rescue-radar' && (
          <RescueRadarDashboard
            onSelectDonation={handleSelectDonation}
            onTrackRescue={handleTrackRescue}
          />
        )}

        {currentRoute === 'donor-dashboard' && (
          <DonorDashboard
            onOpenCreateModal={() => setIsCreateModalOpen(true)}
            onSelectDonation={handleSelectDonation}
            onTrackRescue={handleTrackRescue}
          />
        )}

        {currentRoute === 'ngo-dashboard' && (
          <NgoDashboard
            onSelectDonation={handleSelectDonation}
            onTrackRescue={handleTrackRescue}
          />
        )}

        {currentRoute === 'donation-details' && (
          <DonationDetails
            donation={selectedDonation || donations[0]}
            onBack={() => setCurrentRoute('rescue-radar')}
            onTrackRescue={handleTrackRescue}
          />
        )}

        {currentRoute === 'rescue-tracking' && (
          <RescueTracking
            donation={trackingDonation || selectedDonation || donations[0]}
            onBack={() => setCurrentRoute('rescue-radar')}
          />
        )}

        {currentRoute === 'impact-dashboard' && (
          <ImpactDashboard />
        )}

        {currentRoute === 'admin-dashboard' && (
          <AdminDashboard
            onSelectDonation={handleSelectDonation}
            onTrackRescue={handleTrackRescue}
          />
        )}
      </main>

      {/* Global Minimal Footer */}
      <footer className="border-t border-warm-200 bg-white/60 py-8 px-4 sm:px-8 mt-16 text-xs text-warm-600">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <span className="font-display font-bold text-forest-900">RePlate AI</span>
            <span>— Intelligent Autonomous Food Rescue & Redistribution Network</span>
          </div>
          <div className="flex items-center gap-4 text-warm-500">
            <span>Rescue Radar™ Engine v2.0</span>
            <span>•</span>
            <span>Bill Emerson Compliance</span>
            <span>•</span>
            <span>Transparent Opportunity Scoring</span>
          </div>
        </div>
      </footer>
      </div>

      {/* Create Donation Modal Dialog */}
      <CreateDonationModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onCreatedSuccess={handleCreatedSuccess}
      />
    </div>
  );
}

export default AppContent;
