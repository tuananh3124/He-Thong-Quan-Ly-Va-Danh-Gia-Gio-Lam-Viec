import { Avatar, Button, Card, Flex, Form, Input, Select, Typography } from 'antd';
import { UserOutlined } from '@ant-design/icons';
import { Page } from '@/components/ui';
import { useGlobal } from '@/hooks';
import { useUpdateProfile } from '@/services';
import { ROLE } from '@projectname/shared';
import { academicDegreeOptions } from '@/constants';

export const Settings: React.FC = () => {
  const { user, actions } = useGlobal();
  const [form] = Form.useForm();
  const isStaff = user?.role === ROLE.Staff;
  const updateProfile = useUpdateProfile({
    success: {
      message: 'Đã cập nhật hồ sơ',
      action: ({ data }) => actions.set({ user: data.user }),
    },
  });

  return (
    <Page>
      <div className="settings-stack settings-content-container">
        <Card className="settings-card profile-card">
          <Flex vertical align="center" style={{ marginBottom: 24 }}>
            <Avatar size={72} icon={<UserOutlined />} style={{ marginBottom: 12 }} />
            <Typography.Title level={4} style={{ margin: 0, textAlign: 'center' }}>
              {user?.name ?? 'Người dùng'}
            </Typography.Title>
          </Flex>
          <Form
          form={form}
          layout="vertical"
          initialValues={{
            name: user?.name,
            academicTitle: user?.academicTitle ?? undefined,
            degree: user?.degree ?? undefined,
            managementRole: user?.managementRole ?? undefined,
            department: user?.department ?? undefined,
            room: user?.room ?? undefined,
          }}
          onFinish={(values) => updateProfile.fetchData({ data: values })}
        >
          <Form.Item name="name" label="Họ và tên" rules={[{ required: true }]}><Input disabled={isStaff} /></Form.Item>
          <Form.Item name="academicTitle" label="Chức danh"><Input disabled={isStaff} /></Form.Item>
          <Form.Item name="degree" label="Trình độ">
            <Select disabled={isStaff} placeholder="Chọn trình độ" options={academicDegreeOptions} />
          </Form.Item>
          <Form.Item name="managementRole" label="Chức vụ quản lý"><Input disabled={isStaff} /></Form.Item>
          <Form.Item name="department" label="Khoa"><Input disabled={isStaff} /></Form.Item>
          <Form.Item name="room" label="Phòng/Bộ môn"><Input disabled={isStaff} /></Form.Item>
          <Flex justify="end">
            <Button type="primary" htmlType="submit" loading={updateProfile.loading}>Lưu hồ sơ</Button>
          </Flex>
          </Form>
        </Card>

      </div>
    </Page>
  );
};
