import React from 'react';
import {
  LayoutDashboard,
  Compass,
  BookOpen,
  Mic,
  TrendingUp,
  Settings,
  FileCode2,
} from 'lucide-react';
import { StudentPage } from '../../types';
import { PortalSidebar, SidebarNavItem } from '../common/PortalSidebar';

interface StudentSidebarProps {
  currentPage: StudentPage;
  onNavigate: (page: StudentPage) => void;
  onLogout: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  studentName: string;
  studentRoll: string;
}

const studentNavItems: SidebarNavItem<StudentPage>[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'compass', label: 'Compass', icon: Compass },
  { id: 'knowledge', label: 'Knowledge Hub', icon: BookOpen },
  { id: 'exams', label: 'Assigned Exams', icon: FileCode2, matchPages: ['take-exam'] },
  { id: 'practice', label: 'Interview Prep', icon: Mic, matchPages: ['results', 'history'] },
  { id: 'performance', label: 'Leaderboard', icon: TrendingUp },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export const StudentSidebar: React.FC<StudentSidebarProps> = ({
  currentPage,
  onNavigate,
  onLogout,
  mobileOpen,
  onCloseMobile,
  studentName,
  studentRoll,
}) => {
  return (
    <PortalSidebar
      portalLabel="Student Portal"
      portalAccentColor="bg-[#3B82F6]"
      navItems={studentNavItems}
      currentPage={currentPage}
      onNavigate={onNavigate}
      onLogout={onLogout}
      mobileOpen={mobileOpen}
      onCloseMobile={onCloseMobile}
      userTitle={studentName}
      userSubtitle={studentRoll}
    />
  );
};
