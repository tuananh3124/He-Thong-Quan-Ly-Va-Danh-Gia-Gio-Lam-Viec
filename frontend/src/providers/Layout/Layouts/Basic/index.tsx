import { Flex, Layout, Typography } from 'antd';
import { LAYOUT } from '@/config';
import { Footer } from '../../Footer';
import { useMobile } from '@/hooks';
import logo from '@/assets/logo/logo.svg';

type IPropsType = {
  children: React.ReactNode;
};

export const BasicLayout = ({ children }: IPropsType) => {
  const mobile = useMobile();

  return (
    <Layout className="auth-layout" style={{ minHeight: '100vh' }}>
      <aside className="auth-identity">
        <div className="auth-brand-row">
          <img src={logo} alt="Workload Hub" />
          <Typography.Title level={1}>Workload Hub</Typography.Title>
        </div>
        <Typography.Text>
          Trung tâm quản lý, kê khai và theo dõi khối lượng công việc.
        </Typography.Text>
      </aside>
      <div className="auth-main">
        <Layout.Content className="auth-content" style={{ padding: mobile ? LAYOUT.PADDING : 32 }}>
          <Flex justify="center" align="center" style={{ width: '100%' }}>
            {children}
          </Flex>
        </Layout.Content>
        <Layout.Footer style={{ padding: LAYOUT.PADDING, background: 'transparent' }}>
          <Footer />
        </Layout.Footer>
      </div>
    </Layout>
  );
};
