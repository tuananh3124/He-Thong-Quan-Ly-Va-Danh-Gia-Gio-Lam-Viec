import { Button, Card, Form, Input, Typography, Flex } from 'antd';
import { Link, useSearchParams } from 'react-router-dom';
import { useResetPassword } from '@/services';
import logo from '@/assets/logo/logo.svg';

export const ResetPassword = () => {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const [form] = Form.useForm<{ newPassword: string; confirmPassword: string }>();
  const resetPassword = useResetPassword({
    showLoading: true,
    success: {
      message: 'Đặt lại mật khẩu thành công',
      action: () => form.resetFields(),
    },
  });

  return (
    <Card variant="borderless" style={{ width: 420, border: '1px solid #e3e7ed', boxShadow: 'none' }}>
      <Flex vertical align="center" gap="small" style={{ marginBottom: 28 }}>
        <img src={logo} alt="Workload Hub" style={{ width: 56, height: 56 }} />
        <Typography.Title level={2} style={{ margin: 0, textAlign: 'center' }}>
          Đặt lại mật khẩu
        </Typography.Title>
      </Flex>

      {!token ? (
        <Typography.Paragraph type="danger">
          Liên kết đặt lại mật khẩu không hợp lệ hoặc bị thiếu mã xác thực.
        </Typography.Paragraph>
      ) : (
        <Form
          form={form}
          layout="vertical"
          onFinish={(values) => resetPassword.fetchData({ data: { token, newPassword: values.newPassword } })}
        >
          <Form.Item
            name="newPassword"
            label="Mật khẩu mới"
            rules={[{ required: true, min: 8, message: 'Mật khẩu phải có ít nhất 8 ký tự' }]}
          >
            <Input.Password />
          </Form.Item>
          <Form.Item
            name="confirmPassword"
            label="Nhập lại mật khẩu"
            dependencies={['newPassword']}
            rules={[
              { required: true, message: 'Vui lòng nhập lại mật khẩu' },
              ({ getFieldValue }) => ({
                validator(_, value) {
                  return !value || getFieldValue('newPassword') === value
                    ? Promise.resolve()
                    : Promise.reject(new Error('Mật khẩu nhập lại không khớp'));
                },
              }),
            ]}
          >
            <Input.Password />
          </Form.Item>
          <Button type="primary" htmlType="submit" loading={resetPassword.loading} block>
            Lưu mật khẩu mới
          </Button>
        </Form>
      )}

      <Typography.Paragraph style={{ margin: '16px 0 0', textAlign: 'center' }}>
        <Link to="/login">Quay lại đăng nhập</Link>
      </Typography.Paragraph>
    </Card>
  );
};
