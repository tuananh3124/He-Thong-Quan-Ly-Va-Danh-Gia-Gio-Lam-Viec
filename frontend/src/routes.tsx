import { Navigate } from 'react-router-dom';
import { ChangePassword, Dashboard, Declarations, ForgotPassword, Login, ManagerDashboard, ManagerTeachingAssignments, ResetPassword, Settings as SettingPage } from '@/pages';
import type { IRouteType } from '@/types';
import { ClipboardCheck, ClipboardList, KeyRound, LayoutDashboard, Settings, UserRound } from 'lucide-react';
import { ROLE } from '@projectname/shared';

const NotFound = () => {
  throw new Response('Not Found', {
    status: 404,
    statusText: 'Not Found',
  });
};

export const routes: IRouteType[] = [
  {
    id: '/',
    path: '/',
    element: <Navigate to="/login" />,
    handle: {
      auth: false,
      layout: 'BASIC',
    },
  },
  {
    id: 'login',
    path: '/login',
    element: <Login />,
    handle: {
      auth: false,
      layout: 'BASIC',
    },
  },
  {
    id: 'forgot-password',
    path: '/forgot-password',
    element: <ForgotPassword />,
    handle: {
      auth: false,
      layout: 'BASIC',
    },
  },
  {
    id: 'reset-password',
    path: '/reset-password',
    element: <ResetPassword />,
    handle: {
      auth: false,
      layout: 'BASIC',
    },
  },
  {
    id: 'dashboard',
    path: '/dashboard',
    element: <Dashboard />,
    handle: {
      menu: {
        label: 'Tổng quan',
        icon: <LayoutDashboard size={18} />,
      },
    },
  },
  {
    id: 'declarations',
    path: '/declarations',
    element: <Declarations />,
    handle: {
      role: [ROLE.Staff, ROLE.Admin],
      menu: {
        label: 'Kê khai hoạt động',
        icon: <ClipboardList size={18} />,
      },
    },
  },
  {
    id: 'manager-declarations',
    path: '/manager/declarations',
    element: <Declarations />,
    handle: {
      role: [ROLE.Manager],
      menu: {
        label: 'Kê khai & kiểm tra',
        icon: <ClipboardCheck size={18} />,
      },
    },
  },
  {
    id: 'manager-dashboard',
    path: '/manager/dashboard',
    element: <ManagerDashboard />,
    handle: {
      role: [ROLE.Manager],
    },
  },
  {
    id: 'manager-teaching-assignments',
    path: '/manager/teaching-assignments',
    element: <ManagerTeachingAssignments />,
    handle: {
      role: [ROLE.Manager],
      menu: {
        label: 'Nhập phân công giảng dạy',
        icon: <ClipboardList size={18} />,
      },
    },
  },
  {
    id: 'settings',
    path: '/settings',
    handle: {
      menu: {
        label: 'Cài đặt',
        icon: <Settings size={18} />,
      },
    },
    children: [
      {
        id: 'general',
        path: 'general',
        element: <SettingPage />,
        handle: {
          menu: {
            label: 'Hồ sơ cá nhân',
            icon: <UserRound size={18} />,
          },
        },
      },
      {
        id: 'password',
        path: 'password',
        element: <ChangePassword />,
        handle: {
          menu: {
            label: 'Đổi mật khẩu',
            icon: <KeyRound size={18} />,
          },
        },
      },
    ],
  },
  {
    id: 'not-found',
    path: '*',
    element: <NotFound />,
  },
];
