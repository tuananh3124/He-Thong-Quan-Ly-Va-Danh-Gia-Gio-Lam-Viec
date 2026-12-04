import { useAuth, useGlobal } from '@/hooks';
import { BellOutlined, MenuFoldOutlined, MenuUnfoldOutlined } from '@ant-design/icons';
import axios from 'axios';
import { useEffect, useRef, useState } from 'react';
import {
  Badge,
  Button,
  Empty,
  Flex,
  List,
  Popover,
  Tag,
  Typography,
  notification as antdNotification,
} from 'antd';
import { useLocation, useNavigate } from 'react-router-dom';
import { ROLE, STAFF_CATEGORY } from '@projectname/shared';

type AppNotification = {
  id: string;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
  declarationId?: string | null;
};

const pageMeta: Record<string, { title: string }> = {
  '/dashboard': { title: 'Tổng quan' },
  '/declarations': { title: 'Kê khai hoạt động' },
  '/manager/declarations': { title: 'Kê khai & kiểm tra' },
  '/settings/general': { title: 'Hồ sơ cá nhân' },
  '/help': { title: 'Hướng dẫn sử dụng' },
  '/admin/dashboard': { title: 'Tổng quan quản trị' },
  '/admin/users': { title: 'Người dùng & phân quyền' },
  '/admin/academic-years': { title: 'Quản lý năm học' },
  '/admin/publication-sources': { title: 'Quản lý nguồn công bố' },
  '/admin/conversion-rules': { title: 'Quản lý luật quy đổi giờ' },
};

export const Header = () => {
  const { collapsed, actions, user, apiBaseUrl } = useGlobal();
  const { token } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const knownIds = useRef<Set<string> | null>(null);
  const [notificationApi, contextHolder] = antdNotification.useNotification();
  const meta = pageMeta[pathname] ?? pageMeta['/dashboard'];

  useEffect(() => {
    knownIds.current = null;
    if (!token) {
      setNotifications([]);
      setUnreadCount(0);
      return;
    }

    let disposed = false;
    const fetchNotifications = async () => {
      try {
        const response = await axios.get(`${apiBaseUrl}/notifications`, {
          params: { limit: 30 },
          headers: { Authorization: `Bearer ${token}` },
        });
        if (disposed) return;
        const payload = response.data?.data ?? response.data;
        const items = (payload?.notifications ?? []) as AppNotification[];
        const previousIds = knownIds.current;
        if (previousIds) {
          items
            .filter((item) => !previousIds.has(item.id))
            .reverse()
            .forEach((item) => {
              notificationApi.info({
                message: item.title,
                description: item.message,
                placement: 'topRight',
                duration: 5,
              });
            });
        }
        knownIds.current = new Set(items.map((item) => item.id));
        setNotifications(items);
        setUnreadCount(Number(payload?.unreadCount ?? items.filter((item) => !item.isRead).length));
      } catch {
        // Notifications are supplementary; a temporary failure must not block the page.
      }
    };

    void fetchNotifications();
    const timer = window.setInterval(fetchNotifications, 5000);
    return () => {
      disposed = true;
      window.clearInterval(timer);
    };
  }, [apiBaseUrl, notificationApi, token]);

  const markRead = async (item: AppNotification) => {
    if (!item.isRead) {
      await axios.patch(
        `${apiBaseUrl}/notifications/${item.id}/read`,
        undefined,
        { headers: { Authorization: `Bearer ${token}` } },
      ).catch(() => undefined);
      setNotifications((current) =>
        current.map((notification) =>
          notification.id === item.id ? { ...notification, isRead: true } : notification,
        ),
      );
      setUnreadCount((count) => Math.max(0, count - 1));
    }
  };

  const markAllRead = async () => {
    await axios.patch(`${apiBaseUrl}/notifications/read-all`, undefined, {
      headers: { Authorization: `Bearer ${token}` },
    }).catch(() => undefined);
    setNotifications((current) => current.map((item) => ({ ...item, isRead: true })));
    setUnreadCount(0);
  };

  const notificationContent = (
    <div style={{ width: 360, maxWidth: '80vw' }}>
      <Flex justify="flex-end" style={{ marginBottom: 8 }}>
        <Button type="link" size="small" disabled={!unreadCount} onClick={() => void markAllRead()}>
          Đánh dấu đã đọc
        </Button>
      </Flex>
      {notifications.length ? (
        <List
          size="small"
          dataSource={notifications}
          renderItem={(item) => (
            <List.Item
              onClick={() => {
                void markRead(item);
                navigate('/declarations');
              }}
              style={{
                cursor: 'pointer',
                padding: '10px 8px',
                background: item.isRead ? undefined : '#f0f7ff',
                borderRadius: 6,
              }}
            >
              <List.Item.Meta
                title={
                  <Typography.Text strong={!item.isRead} style={{ fontSize: 13 }}>
                    {item.title}
                  </Typography.Text>
                }
                description={
                  <Flex vertical gap={2}>
                    <Typography.Text style={{ fontSize: 12 }}>{item.message}</Typography.Text>
                    <Typography.Text type="secondary" style={{ fontSize: 11 }}>
                      {new Date(item.createdAt).toLocaleString('vi-VN')}
                    </Typography.Text>
                  </Flex>
                }
              />
            </List.Item>
          )}
        />
      ) : (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có thông báo" />
      )}
    </div>
  );

  return (
    <>
      {contextHolder}
    <Flex
      justify="space-between"
      align="center"
      style={{
        width: '100%',
      }}
    >
      <Flex align="center" gap="middle">
        <Button
          type="text"
          icon={collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
          onClick={() => actions.set({ collapsed: !collapsed })}
          size="large"
        />
        <Typography.Text strong>{meta.title}</Typography.Text>
      </Flex>
      <Flex align="center" gap="small">
        <Popover title="Thông báo" content={notificationContent} trigger="click" placement="bottomRight">
          <Badge count={unreadCount} size="small" overflowCount={99}>
            <Button type="text" icon={<BellOutlined />} size="large" aria-label="Thông báo" />
          </Badge>
        </Popover>
        <Tag color="blue">
          {user?.role === ROLE.Admin
            ? 'Quản trị viên'
            : user?.role === ROLE.Manager
              ? 'Quản lý'
              : user?.staffCategory === STAFF_CATEGORY.LecturerResearcher
                ? 'Giảng viên & nghiên cứu viên'
                : user?.staffCategory === STAFF_CATEGORY.Researcher
                  ? 'Nghiên cứu viên'
                  : user?.staffCategory === STAFF_CATEGORY.Lecturer
                    ? 'Giảng viên'
                  : 'Cán bộ'}
        </Tag>
        <Typography.Text type="secondary" ellipsis style={{ maxWidth: 180 }}>
          {user?.name}
        </Typography.Text>
      </Flex>
    </Flex>
    </>
  );
};
