import React from 'react';
import {
  LayoutDashboard,
  Compass,
  Users,
  Layers,
  FileCheck2,
  FileCode2,
  FileBarChart,
  Settings,
  FileText,
} from 'lucide-react';
import { AdminPage } from '../../types';
import { PortalSidebar, SidebarNavItem } from '../common/PortalSidebar';

interface AdminSidebarProps {
  currentPage: AdminPage;
  onNavigate: (page: AdminPage) => void;
  onLogout: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  adminName?: string;
  institutionName?: string;
}

const adminNavItems: SidebarNavItem<AdminPage>[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'compass', label: 'Cohort Compass', icon: Compass },
  { id: 'pdf-materials', label: 'PDF Interview Hub', icon: FileText },
  { id: 'papers', label: 'Coding Papers', icon: FileCode2, matchPages: ['review-submission'] },
  { id: 'students', label: 'Students', icon: Users, matchPages: ['student-detail'] },
  { id: 'batches', label: 'Batches', icon: Layers },
  { id: 'assessments', label: 'Assessments', icon: FileCheck2, matchPages: ['previva'] },
  { id: 'reports', label: 'Reports', icon: FileBarChart },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export const AdminSidebar: React.FC<AdminSidebarProps> = ({
  currentPage,
  onNavigate,
  onLogout,
  mobileOpen,
  onCloseMobile,
  adminName = 'Dr. Marcus Vance',
}) => {
  return (
    <PortalSidebar
      portalLabel="Placement Cell"
      portalAccentColor="bg-[#14B8A6]"
      navItems={adminNavItems}
      currentPage={currentPage}
      onNavigate={onNavigate}
      onLogout={onLogout}
      mobileOpen={mobileOpen}
      onCloseMobile={onCloseMobile}
      userTitle={adminName}
      userSubtitle="Director of Placements"
    />
  );
};
