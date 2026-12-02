import { Alert, Button, Card, Form, Input, Typography, Flex } from 'antd';
import { Link } from 'react-router-dom';
import { useForgotPassword } from '@/services';
import logo from '@/assets/logo/logo.svg';
import { useState } from 'react';

export const ForgotPassword = () => {
  const [form] = Form.useForm<{ email: string }>();
  const [developmentLink, setDevelopmentLink] = useState<string>();
  const forgotPassword = useForgotPassword({
    showLoading: true,
    success: {
      message: null,
      action: ({ data }) => {
        setDevelopmentLink(data?.developmentResetUrl);
      },
    },
  });

  return (
    <Card variant="borderless" style={{ width: 420, boxShadow: '0 18px 50px rgba(23, 105, 170, .12)' }}>
      <Flex vertical align="center" gap="small" style={{ marginBottom: 28 }}>
        <img src={logo} alt="Giờ chuẩn" style={{ width: 56, height: 56 }} />
        <Typography.Title level={2} style={{ margin: 0, textAlign: 'center' }}>
          Quên mật khẩu
        </Typography.Title>
        <Typography.Text type="secondary" style={{ textAlign: 'center' }}>
          Nhập email tài khoản để nhận liên kết đặt lại mật khẩu.
        </Typography.Text>
      </Flex>

      <Form
        form={form}
        layout="vertical"
        onFinish={(values) => forgotPassword.fetchData({ data: values })}
      >
        <Form.Item
          name="email"
          label="Email tài khoản"
          rules={[
            { required: true, message: 'Vui lòng nhập email' },
            { type: 'email', message: 'Email không hợp lệ' },
          ]}
        >
          <Input placeholder="m@example.com" />
        </Form.Item>
        <Button type="primary" htmlType="submit" loading={forgotPassword.loading} block>
          Gửi liên kết đặt lại mật khẩu
        </Button>
        {developmentLink && (
          <Alert
            type="warning"
            showIcon
            style={{ marginTop: 16 }}
            message="Môi trường local chưa cấu hình dịch vụ gửi email"
            description={(
              <Typography.Link href={developmentLink}>
                Mở liên kết đặt lại mật khẩu để kiểm thử
              </Typography.Link>
            )}
          />
        )}
        <Typography.Paragraph type="secondary" style={{ margin: '16px 0 0', textAlign: 'center' }}>
          Nếu email tồn tại, hệ thống sẽ gửi liên kết đặt lại mật khẩu.
        </Typography.Paragraph>
        <Typography.Paragraph style={{ marginBottom: 0, textAlign: 'center' }}>
          <Link to="/login">Quay lại đăng nhập</Link>
        </Typography.Paragraph>
      </Form>
    </Card>
  );
};
