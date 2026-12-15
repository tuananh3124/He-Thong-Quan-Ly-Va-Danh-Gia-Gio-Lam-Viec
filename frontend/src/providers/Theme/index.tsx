import { ConfigProvider } from 'antd';
import viVN from 'antd/locale/vi_VN';

type IPropsType = {
  children: React.ReactNode;
};

export const ThemeProvider = ({ children }: IPropsType) => (
  <>
    <ConfigProvider
      locale={viVN}
      theme={{
        token: {
          colorPrimary: '#2454c6',
          colorInfo: '#2454c6',
          colorLink: '#2454c6',
          colorBgLayout: '#f5f7fa',
          colorBgContainer: '#ffffff',
          colorText: '#182230',
          colorTextSecondary: '#667085',
          colorBorder: '#cbd5e1',
          colorBorderSecondary: '#e1e6ed',
          borderRadius: 7,
          borderRadiusLG: 8,
          controlHeight: 36,
          controlItemBgActive: '#edf3ff',
          fontFamily:
            "Inter, 'Noto Sans', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
        },
        components: {
          Layout: {
            headerBg: '#ffffff',
            siderBg: '#172b49',
          },
          Menu: {
            darkItemBg: '#172b49',
            darkSubMenuItemBg: '#172b49',
            darkItemColor: '#d3deed',
            darkItemHoverBg: '#243c5d',
            darkItemHoverColor: '#ffffff',
            darkItemSelectedBg: '#30496c',
            darkItemSelectedColor: '#ffffff',
            itemBorderRadius: 6,
            itemHeight: 38,
          },
          Card: {
            headerFontSize: 16,
            headerHeight: 52,
            bodyPadding: 20,
          },
          Table: {
            headerBg: '#fbfcfe',
            headerColor: '#667085',
            borderColor: '#e4e7ec',
            rowHoverBg: '#f8fafc',
          },
          Button: {
            borderRadius: 6,
            controlHeight: 36,
          },
          Input: {
            activeShadow: '0 0 0 2px rgb(36 84 198 / 14%)',
          },
          Select: {
            activeOutlineColor: 'rgb(36 84 198 / 14%)',
          },
        },
      }}
    >
      {children}
    </ConfigProvider>
  </>
);
