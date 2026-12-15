import { Flex, Layout, theme } from 'antd';
import { useEffect, useState } from 'react';
import { LAYOUT } from '@/config';
import type { IRouteType } from '@/types';
import { Banner } from '../../Banner';
import { Header } from '../../Header';
import { Footer } from '../../Footer';
import { useGlobal, useMobile } from '@/hooks';
import { UserProfile } from './Profile';
import { LayoutRouteMenu } from '../../Menu';

type IPropsType = {
  children: React.ReactNode;
  routes: IRouteType[];
};

export const DefaultLayout = ({ routes, children }: IPropsType) => {
  const isMobile = useMobile();
  const [isInit, setIsInit] = useState<boolean>(true);
  const {
    token: { colorBorderSecondary },
  } = theme.useToken();
  const { collapsed, actions } = useGlobal();

  const border = `1px solid ${colorBorderSecondary}`;
  useEffect(() => {
    if (!isInit) {
      actions.set({
        collapsed: isMobile,
      });
    }
    setIsInit(false);
  }, [isMobile]);

  return (
    <Layout className="app-shell">
      <Layout.Sider
        className="app-sidebar"
        collapsed={collapsed}
        collapsedWidth={isMobile ? 0 : 80}
        width={LAYOUT.SIDER_WIDTH}
        style={{
          height: '100vh',
          position: 'sticky',
          top: 0,
          insetInlineStart: 0,
          overflow: 'hidden',
          zIndex: 1000,
        }}
        theme="dark"
      >
        <Flex
          vertical
          style={{
            height: '100%',
          }}
        >
          <div
            className="app-brand"
            style={{
              height: LAYOUT.HEADER_HEIGHT,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              borderBottom: border,
              borderRight: border,
            }}
          >
            <Banner />
          </div>
          <div
            style={{
              flex: 1,
              overflow: 'auto',
              scrollbarWidth: 'thin',
            }}
          >
            <LayoutRouteMenu position="TOP" routes={routes} />
          </div>
          <UserProfile />
        </Flex>
      </Layout.Sider>

      <Layout
        className="app-main-layout"
        style={{
          minWidth: 0,
          flex: '1 1 auto',
        }}
      >
        <Layout.Header
          className="app-header"
          style={{
            padding: 0,
            position: 'sticky',
            top: 0,
            width: '100%',
            zIndex: 1000,
            height: LAYOUT.HEADER_HEIGHT,
            borderBottom: border,
            backdropFilter: 'blur(6px)',
          }}
        >
          <Flex
            className="app-header-inner"
            style={{
              height: '100%',
              padding: `${LAYOUT.SMALL_PADDING} ${LAYOUT.PADDING}`,
              boxSizing: 'border-box',
            }}
            align="center"
          >
            <Header />
          </Flex>
        </Layout.Header>

        <Layout
            className="app-content"
          style={{
            minWidth: 0,
              overflowX: 'hidden',
          }}
        >
          <Layout.Content
            style={{
              margin: `${LAYOUT.PADDING} var(--content-padding) 0`,
            }}
          >
            <div
              className="app-content-inner"
              style={{
                minWidth: 0,
              }}
            >
              {children}
            </div>
          </Layout.Content>

          <Layout.Footer
            style={{
              padding: LAYOUT.PADDING,
            }}
          >
            <Footer />
          </Layout.Footer>
        </Layout>
      </Layout>
    </Layout>
  );
};
