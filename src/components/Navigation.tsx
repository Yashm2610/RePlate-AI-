import React, { useState } from 'react';
import { 
  Home, 
  Building2, 
  HeartHandshake, 
  TrendingUp, 
  ShieldCheck, 
  PlusCircle, 
  Sparkles, 
  Radar, 
  ChevronLeft, 
  ChevronRight,
  Menu,
  X,
  Bell
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { UserRole } from '../types';

interface NavigationProps {
  currentRoute: string;
  onNavigate: (route: string) => void;
  onOpenCreateDonation: () => void;
  onToggleAiAssistant: () => void;
  isMobileOpen: boolean;
  setIsMobileOpen: (open: boolean) => void;
  isCollapsed: boolean;
  setIsCollapsed: (collapsed: boolean) => void;
}

interface NavSectionItem {
  id: string;
  label: string;
  icon: any;
  badge?: string;
  badgeColor?: string;
}

export const Navigation: React.FC<NavigationProps> = ({
  currentRoute,
  onNavigate,
  onOpenCreateDonation,
  onToggleAiAssistant,
  isMobileOpen,
  setIsMobileOpen,
  isCollapsed,
  setIsCollapsed
}) => {
  const { userRole, setUserRole, donations } = useApp();

  // Calculate live count of available / urgent batches
  const availableCount = donations.filter(d => d.status === 'available').length;
  const criticalCount = donations.filter(d => d.status === 'available' && d.urgency === 'critical').length;

  const roles: { id: UserRole; label: string; desc: string }[] = [
    { id: 'donor', label: 'Donor', desc: 'Commercial Kitchen' },
    { id: 'ngo', label: 'NGO', desc: 'Food Relief Hub' },
    { id: 'admin', label: 'Admin', desc: 'Platform Ops' },
  ];

  const handleRoleSelect = (role: UserRole) => {
    setUserRole(role);
    if (role === 'donor') onNavigate('donor-dashboard');
    else if (role === 'ngo') onNavigate('ngo-dashboard');
    else if (role === 'admin') onNavigate('admin-dashboard');
  };

  const navSections: { title: string; items: NavSectionItem[] }[] = [
    {
      title: 'MAIN NAVIGATION',
      items: [
        { id: 'landing', label: 'Home', icon: Home },
        { 
          id: 'rescue-radar', 
          label: 'Rescue Radar™', 
          icon: Radar, 
          badge: criticalCount > 0 ? `${criticalCount} Urgent` : 'Live',
          badgeColor: criticalCount > 0 ? 'bg-amber-500 text-white' : 'bg-emerald-500/20 text-emerald-400'
        },
        { id: 'donor-dashboard', label: 'Donor Hub', icon: Building2 },
        { 
          id: 'ngo-dashboard', 
          label: 'NGO Radar', 
          icon: HeartHandshake,
          badge: availableCount > 0 ? `${availableCount}` : undefined,
          badgeColor: 'bg-forest-700 text-emerald-200'
        },
      ]
    },
    {
      title: 'ANALYTICS',
      items: [
        { id: 'impact-dashboard', label: 'Impact & ESG', icon: TrendingUp }
      ]
    },
    {
      title: 'MANAGEMENT',
      items: [
        { id: 'admin-dashboard', label: 'Admin Command', icon: ShieldCheck }
      ]
    }
  ];

  // Derive route title for top header breadcrumb
  const getRouteTitle = () => {
    switch (currentRoute) {
      case 'landing': return 'Overview & Mission';
      case 'rescue-radar': return 'Rescue Radar™ Real-Time Console';
      case 'donor-dashboard': return 'Donor Operations Hub';
      case 'ngo-dashboard': return 'NGO Food Distribution Radar';
      case 'impact-dashboard': return 'Verified ESG & Impact Metrics';
      case 'admin-dashboard': return 'Mission Command & Platform Admin';
      case 'donation-details': return 'Donation Telemetry & AI Inspection';
      case 'rescue-tracking': return 'Chain-of-Custody Live Tracking';
      default: return 'RePlate AI Platform';
    }
  };

  return (
    <>
      {/* ========================================================
          1. PERSISTENT DESKTOP SIDEBAR (Hidden on mobile/tablet)
         ======================================================== */}
      <aside 
        className={`hidden lg:flex flex-col fixed top-0 left-0 bottom-0 z-40 bg-[#132219] text-warm-100 border-r border-[#1e3428] transition-all duration-300 ease-in-out ${
          isCollapsed ? 'w-20' : 'w-64'
        }`}
      >
        {/* BRAND / LOGO */}
        <div className="h-16 flex items-center justify-between px-4 border-b border-[#1e3428]/80">
          <div 
            onClick={() => onNavigate('landing')}
            className="flex items-center gap-3 cursor-pointer group overflow-hidden select-none"
          >
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-forest-700 p-0.5 shadow-md flex items-center justify-center shrink-0">
              <div className="w-full h-full bg-[#132219] rounded-[10px] flex items-center justify-center">
                <Radar className="w-5 h-5 text-emerald-400 group-hover:rotate-45 transition-transform duration-300" />
              </div>
            </div>
            {!isCollapsed && (
              <div className="flex flex-col min-w-0 transition-opacity duration-200">
                <div className="flex items-center gap-1.5">
                  <span className="font-display font-black text-lg tracking-tight text-white">RePlate</span>
                  <span className="text-[10px] font-black uppercase px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">AI</span>
                </div>
                <span className="text-[10px] text-warm-400/80 font-medium tracking-wide uppercase truncate">
                  Food Rescue Network
                </span>
              </div>
            )}
          </div>

          {/* Sidebar Collapse Toggle Button */}
          <button
            onClick={() => setIsCollapsed(!isCollapsed)}
            title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="p-1.5 rounded-lg text-warm-400 hover:text-white hover:bg-[#1e3428] transition-colors"
          >
            {isCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>

        {/* NAVIGATION ITEMS LIST */}
        <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6 scrollbar-thin">
          {navSections.map((section, sIdx) => (
            <div key={sIdx} className="space-y-1">
              {!isCollapsed && (
                <div className="px-3 pb-1.5 text-[10px] font-bold tracking-wider text-warm-400/60 uppercase">
                  {section.title}
                </div>
              )}
              {section.items.map((item) => {
                const Icon = item.icon;
                const isActive = currentRoute === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => onNavigate(item.id)}
                    title={isCollapsed ? item.label : undefined}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold transition-all group relative ${
                      isActive 
                        ? 'bg-emerald-600 text-white shadow-sm font-bold' 
                        : 'text-warm-300/80 hover:text-white hover:bg-[#1a2e22]'
                    } ${isCollapsed ? 'justify-center px-0' : ''}`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 transition-transform ${isActive ? 'text-white' : 'text-warm-400 group-hover:text-emerald-400'}`} />
                    
                    {!isCollapsed && (
                      <span className="truncate flex-1 text-left">{item.label}</span>
                    )}

                    {!isCollapsed && item.badge && (
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${item.badgeColor || 'bg-emerald-500/20 text-emerald-300'}`}>
                        {item.badge}
                      </span>
                    )}

                    {/* Tooltip on collapse */}
                    {isCollapsed && (
                      <div className="absolute left-full ml-2 px-2.5 py-1 bg-forest-950 text-white text-xs rounded-md shadow-lg opacity-0 pointer-events-none group-hover:opacity-100 transition-opacity z-50 whitespace-nowrap border border-[#1e3428]">
                        {item.label}
                        {item.badge && ` (${item.badge})`}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          ))}

          {/* AI ASSISTANT SECTION */}
          <div className="pt-2 border-t border-[#1e3428]">
            {!isCollapsed && (
              <div className="px-3 pb-1.5 text-[10px] font-bold tracking-wider text-warm-400/60 uppercase">
                AI INTELLIGENCE
              </div>
            )}
            <button
              onClick={onToggleAiAssistant}
              title={isCollapsed ? 'Ask AI Assistant' : undefined}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold bg-gradient-to-r from-emerald-950/80 to-[#1a2e22] text-emerald-300 border border-emerald-500/30 hover:border-emerald-400/60 hover:text-white transition-all group ${
                isCollapsed ? 'justify-center px-0' : ''
              }`}
            >
              <Sparkles className="w-4 h-4 text-emerald-400 group-hover:rotate-12 transition-transform shrink-0" />
              {!isCollapsed && <span className="truncate flex-1 text-left">Ask AI Assistant</span>}
              {!isCollapsed && (
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  Ready
                </span>
              )}
            </button>
          </div>
        </div>

        {/* BOTTOM USER FOOTER */}
        <div className="p-3 border-t border-[#1e3428]/80 bg-[#0f1b14]">
          <div className={`flex items-center gap-3 ${isCollapsed ? 'justify-center' : ''}`}>
            <div className="w-8 h-8 rounded-lg bg-emerald-900/60 border border-emerald-500/30 flex items-center justify-center text-xs font-bold text-emerald-300 shrink-0">
              {userRole[0].toUpperCase()}
            </div>
            {!isCollapsed && (
              <div className="flex flex-col min-w-0">
                <span className="text-xs font-bold text-white truncate capitalize">
                  {userRole} Account
                </span>
                <span className="text-[10px] text-warm-400/80 truncate">
                  Role: {userRole.toUpperCase()} (Demo)
                </span>
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* ========================================================
          2. MINIMAL TOP HEADER (Aligned with sidebar on desktop)
         ======================================================== */}
      <header 
        className={`sticky top-0 z-30 bg-[#faf9f6]/95 backdrop-blur-md border-b border-warm-200/80 transition-all duration-300 ${
          isCollapsed ? 'lg:pl-20' : 'lg:pl-64'
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          
          {/* Left: Mobile hamburger + Page Breadcrumb */}
          <div className="flex items-center gap-3 min-w-0">
            {/* Hamburger for Mobile/Tablet */}
            <button
              onClick={() => setIsMobileOpen(true)}
              className="lg:hidden p-2 rounded-xl text-forest-900 hover:bg-warm-200/80 transition-colors"
              aria-label="Open mobile navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            {/* Mobile Logo Icon */}
            <div 
              onClick={() => onNavigate('landing')}
              className="lg:hidden flex items-center gap-2 cursor-pointer"
            >
              <div className="w-8 h-8 rounded-lg bg-forest-900 flex items-center justify-center text-emerald-400">
                <Radar className="w-4 h-4" />
              </div>
              <span className="font-display font-black text-forest-950 text-base">RePlate</span>
            </div>

            {/* Desktop Breadcrumb Header */}
            <div className="hidden sm:flex items-center gap-2 text-xs text-warm-500 font-medium truncate">
              <span className="text-warm-400 hover:text-forest-900 cursor-pointer" onClick={() => onNavigate('landing')}>Platform</span>
              <span>/</span>
              <span className="font-display font-bold text-forest-950 text-sm truncate">{getRouteTitle()}</span>
            </div>
          </div>

          {/* Right: Role Switcher Segmented Control + New Donation CTA */}
          <div className="flex items-center gap-2.5 sm:gap-3">
            
            {/* Judge Demo Role Switcher Segmented Control */}
            <div className="flex items-center p-1 bg-warm-200/70 rounded-xl border border-warm-300/80 text-xs font-semibold shadow-inner">
              <span className="hidden md:inline px-2 py-0.5 text-[10px] text-warm-600 uppercase tracking-wider font-bold">
                Role:
              </span>
              {roles.map((r) => (
                <button
                  key={r.id}
                  onClick={() => handleRoleSelect(r.id)}
                  title={`Switch active demo role to ${r.label}`}
                  className={`px-2.5 sm:px-3 py-1 rounded-lg text-xs transition-all ${
                    userRole === r.id
                      ? 'bg-white text-forest-950 font-bold shadow-sm border border-warm-300'
                      : 'text-warm-600 hover:text-forest-950 hover:bg-white/40'
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>

            {/* Notifications Indicator Icon */}
            <button 
              onClick={() => onNavigate('rescue-radar')}
              title={`${criticalCount} urgent actions in Rescue Radar`}
              className="relative p-2 rounded-xl text-warm-700 hover:text-forest-950 hover:bg-warm-200/80 transition-colors"
            >
              <Bell className="w-4 h-4" />
              {criticalCount > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-amber-500 animate-ping" />
              )}
              {criticalCount > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-amber-500" />
              )}
            </button>

            {/* Prominent but Compact New Donation CTA Button */}
            <button
              onClick={onOpenCreateDonation}
              className="px-3.5 sm:px-4 py-2 bg-forest-900 hover:bg-forest-950 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-sm transition-all hover:shadow active:scale-95 shrink-0"
            >
              <PlusCircle className="w-4 h-4 text-emerald-400" />
              <span className="hidden xs:inline">New Donation</span>
            </button>
          </div>
        </div>
      </header>

      {/* ========================================================
          3. MOBILE NAVIGATION DRAWER
         ======================================================== */}
      {isMobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          {/* Backdrop overlay */}
          <div 
            onClick={() => setIsMobileOpen(false)}
            className="fixed inset-0 bg-forest-950/60 backdrop-blur-sm transition-opacity" 
          />

          {/* Drawer content */}
          <div className="fixed inset-y-0 left-0 w-full max-w-xs bg-[#132219] text-warm-100 p-6 flex flex-col justify-between shadow-2xl border-r border-[#1e3428] animate-in slide-in-from-left duration-200">
            <div>
              {/* Drawer Top Header */}
              <div className="flex items-center justify-between pb-4 border-b border-[#1e3428]">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-forest-800 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                    <Radar className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="font-display font-black text-lg text-white">RePlate AI</span>
                    <span className="block text-[10px] text-warm-400 uppercase tracking-wide">Food Rescue Network</span>
                  </div>
                </div>
                <button
                  onClick={() => setIsMobileOpen(false)}
                  className="p-1.5 rounded-lg text-warm-400 hover:text-white hover:bg-[#1e3428]"
                  aria-label="Close navigation"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Mobile Role Switcher */}
              <div className="mt-4 p-3 bg-[#0f1b14] rounded-2xl border border-[#1e3428]">
                <span className="text-[10px] font-bold text-warm-400 uppercase block mb-2">
                  Select Judge Demo Role:
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {roles.map((r) => (
                    <button
                      key={r.id}
                      onClick={() => {
                        handleRoleSelect(r.id);
                        setIsMobileOpen(false);
                      }}
                      className={`py-1.5 rounded-xl text-xs font-bold text-center transition-colors ${
                        userRole === r.id
                          ? 'bg-emerald-600 text-white shadow-sm'
                          : 'bg-[#1a2e22] text-warm-300 hover:text-white'
                      }`}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Mobile Nav Links */}
              <div className="py-4 space-y-1">
                {navSections.map((section, sIdx) => (
                  <div key={sIdx} className="pt-2 first:pt-0">
                    <div className="px-3 pb-1 text-[10px] font-bold tracking-wider text-warm-400/60 uppercase">
                      {section.title}
                    </div>
                    {section.items.map((item) => {
                      const Icon = item.icon;
                      const isActive = currentRoute === item.id;
                      return (
                        <button
                          key={item.id}
                          onClick={() => {
                            onNavigate(item.id);
                            setIsMobileOpen(false);
                          }}
                          className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-between transition-colors ${
                            isActive 
                              ? 'bg-emerald-600 text-white font-bold' 
                              : 'text-warm-300 hover:text-white hover:bg-[#1a2e22]'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <Icon className={`w-4 h-4 ${isActive ? 'text-white' : 'text-warm-400'}`} />
                            <span>{item.label}</span>
                          </div>
                          {item.badge && (
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${item.badgeColor || 'bg-emerald-500/20 text-emerald-300'}`}>
                              {item.badge}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>

            {/* Mobile Bottom Actions: AI + New Donation */}
            <div className="pt-4 border-t border-[#1e3428] space-y-2">
              <button
                onClick={() => {
                  onToggleAiAssistant();
                  setIsMobileOpen(false);
                }}
                className="w-full py-2.5 bg-gradient-to-r from-emerald-950 to-[#1a2e22] border border-emerald-500/30 text-emerald-300 font-bold text-xs rounded-xl flex items-center justify-center gap-2 hover:text-white"
              >
                <Sparkles className="w-4 h-4 text-emerald-400" />
                Ask AI Assistant
              </button>
              <button
                onClick={() => {
                  onOpenCreateDonation();
                  setIsMobileOpen(false);
                }}
                className="w-full py-2.5 bg-forest-800 hover:bg-forest-900 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-2 shadow-md"
              >
                <PlusCircle className="w-4 h-4 text-emerald-400" />
                Create New Donation
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
