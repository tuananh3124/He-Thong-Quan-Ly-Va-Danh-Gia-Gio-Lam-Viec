import { useNavigate } from 'react-router-dom';
import { Button, type FlexProps, Typography, Flex } from 'antd';
import { LeftOutlined } from '@ant-design/icons';

type IPropsType = {
  backTo?: string;
  children: React.ReactNode;
  title?: React.ReactNode;
  actions?: React.ReactNode;
  contentProps?: FlexProps | null;
};

const { Title } = Typography;

export const Page = ({
  backTo,
  children,
  title,
  actions,
  contentProps = {
    vertical: true,
    gap: 'middle',
  },
}: IPropsType) => {
  const navigate = useNavigate();
  const showHeader = Boolean(backTo || title || actions);
  return (
    <div className="page-shell">
      {showHeader && (
        <Flex
          className="page-header"
          style={{
            marginBottom: 20,
          }}
          justify="space-between"
          align="center"
        >
          <Flex className="page-heading" gap="8px" align="center">
            {backTo && (
              <Button
                type="text"
                onClick={() => {
                  navigate(backTo);
                }}
                style={{
                  marginTop: 4,
                }}
                icon={<LeftOutlined />}
              />
            )}
            {title && (
              <Title
                level={3}
                className="page-title"
                style={{
                  margin: 0,
                  minWidth: 80,
                }}
              >
                {title}
              </Title>
            )}
          </Flex>
          <Flex className="page-actions" gap="12px">{actions}</Flex>
        </Flex>
      )}
      {contentProps ? <Flex className="page-content" {...contentProps}>{children}</Flex> : <div className="page-content">{children}</div>}
    </div>
  );
};
