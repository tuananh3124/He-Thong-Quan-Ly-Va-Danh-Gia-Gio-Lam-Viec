import { Button, Card, Form, Input } from 'antd';
import { Page } from '@/components/ui';
import { useChangePassword } from '@/services';

type ChangePasswordValues = {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
};

export const ChangePassword: React.FC = () => {
  const [form] = Form.useForm<ChangePasswordValues>();
  const changePassword = useChangePassword({
    success: {
      message: 'Đổi mật khẩu thành công',
      action: () => form.resetFields(),
    },
  });

  return (
    <Page>
      <div className="settings-content-container password-page-content">
        <Card className="settings-card password-card">
        <Form
          form={form}
          layout="vertical"
          onFinish={(values) =>
            changePassword.fetchData({
              data: {
                currentPassword: values.currentPassword,
                newPassword: values.newPassword,
              },
            })
          }
        >
          <Form.Item
            name="currentPassword"
            label="Mật khẩu hiện tại"
            rules={[{ required: true, message: 'Vui lòng nhập mật khẩu hiện tại' }]}
          >
            <Input.Password />
          </Form.Item>
          <Form.Item
            name="newPassword"
            label="Mật khẩu mới"
            rules={[{ required: true, min: 8, message: 'Mật khẩu mới phải có ít nhất 8 ký tự' }]}
          >
            <Input.Password />
          </Form.Item>
          <Form.Item
            name="confirmPassword"
            label="Nhập lại mật khẩu mới"
            dependencies={['newPassword']}
            rules={[
              { required: true, message: 'Vui lòng nhập lại mật khẩu mới' },
              ({ getFieldValue }) => ({
                validator(_, value) {
                  return !value || getFieldValue('newPassword') === value
                    ? Promise.resolve()
                    : Promise.reject(new Error('Hai mật khẩu mới không trùng nhau'));
                },
              }),
            ]}
          >
            <Input.Password />
          </Form.Item>
          <Button type="primary" htmlType="submit" loading={changePassword.loading}>
            Đổi mật khẩu
          </Button>
        </Form>
        </Card>
      </div>
    </Page>
  );
};
