import { useEffect } from 'react';
import {
  Button,
  Card,
  Col,
  Empty,
  Flex,
  List,
  Row,
  Statistic,
  Tag,
  Typography,
} from 'antd';
import {
  CheckCircleOutlined,
  ClockCircleOutlined,
  FileTextOutlined,
} from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { ROLE } from '@projectname/shared';
import { Page } from '@/components/ui';
import { useGlobal } from '@/hooks';
import { useAcademicYears, useDeclarations } from '@/services';
import { formatHours } from '@/utils';
import { ManagerDashboard } from '@/pages/ManagerDashboard';

const statusLabel: Record<string, string> = {
  DRAFT: 'Bản nháp',
  SUBMITTED: 'Chờ duyệt',
  APPROVED: 'Đã duyệt',
  REJECTED: 'Cần bổ sung',
};

const ANNUAL_TARGET_HOURS = 1760;
const roundHours = (value: number) => Number(value.toFixed(2));
const formatDashboardHours = (value: number | null | undefined) => formatHours(value ?? 0);

const StaffDashboard = () => {
  const navigate = useNavigate();
  const declarations = useDeclarations();
  const academicYears = useAcademicYears();

  useEffect(() => {
    declarations.fetchData();
    academicYears.fetchData();

    const refreshVisibleData = () => {
      if (document.visibilityState === 'visible') declarations.fetchData();
    };
    const interval = window.setInterval(refreshVisibleData, 15000);
    window.addEventListener('focus', refreshVisibleData);
    document.addEventListener('visibilitychange', refreshVisibleData);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', refreshVisibleData);
      document.removeEventListener('visibilitychange', refreshVisibleData);
    };
  }, []);

  const items = declarations.data ?? [];
  const approvedHours = roundHours(
    items
      .filter((item) => item.status === 'APPROVED')
      .reduce((total, item) => total + (item.calculatedHours ?? 0), 0),
  );
  const pendingHours = roundHours(
    items
      .filter((item) => item.status === 'SUBMITTED')
      .reduce((total, item) => total + (item.calculatedHours ?? 0), 0),
  );
  const submittedCount = items.filter((item) => item.status === 'SUBMITTED').length;
  const approvedCount = items.filter((item) => item.status === 'APPROVED').length;
  const remainingHours = roundHours(Math.max(ANNUAL_TARGET_HOURS - approvedHours, 0));
  const completedPercent = ANNUAL_TARGET_HOURS
    ? Math.min((approvedHours / ANNUAL_TARGET_HOURS) * 100, 100)
    : 0;
  const pendingPercent = ANNUAL_TARGET_HOURS
    ? Math.min(
      (pendingHours / ANNUAL_TARGET_HOURS) * 100,
      Math.max(100 - completedPercent, 0),
    )
    : 0;
  const missingPercent = Math.max(100 - completedPercent - pendingPercent, 0);
  const workProgressBackground = `conic-gradient(var(--success) 0 ${completedPercent}%, var(--danger) ${completedPercent}% ${completedPercent + missingPercent}%, var(--info) ${completedPercent + missingPercent}% ${completedPercent + missingPercent + pendingPercent}%)`;

  return (
    <div className="dashboard-page">
      <Page>
        <Flex vertical gap={4} style={{ marginBottom: 16 }}>
          <Typography.Title level={2} style={{ margin: 0 }}>
            Tổng quan công việc
          </Typography.Title>
          <Typography.Text type="secondary">
            {academicYears.data?.[0]?.name ?? 'Năm học hiện tại'}
          </Typography.Text>
        </Flex>

        <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
          <Col xs={24} sm={12} lg={6}>
            <Card className="stat-card">
              <Statistic title="Tổng kê khai" value={items.length} prefix={<FileTextOutlined />} />
            </Card>
          </Col>
          <Col xs={24} sm={12} lg={6}>
            <Card className="stat-card">
              <Statistic
                title="Giờ đã duyệt"
                value={approvedHours}
                suffix="giờ"
                prefix={<ClockCircleOutlined />}
              />
            </Card>
          </Col>
          <Col xs={24} sm={12} lg={6}>
            <Card className="stat-card">
              <Statistic
                title="Chờ duyệt"
                value={submittedCount}
                prefix={<ClockCircleOutlined />}
              />
            </Card>
          </Col>
          <Col xs={24} sm={12} lg={6}>
            <Card className="stat-card">
              <Statistic
                title="Đã duyệt"
                value={approvedCount}
                prefix={<CheckCircleOutlined />}
                styles={{ content: { color: 'var(--success)' } }}
              />
            </Card>
          </Col>
        </Row>

        <Card className="section-card" title="Tiến độ giờ làm việc" style={{ marginBottom: 16 }}>
          <Row gutter={[32, 24]} align="middle">
            <Col xs={24} md={10}>
              <div className="work-progress-visual">
                <div
                  className="work-progress-pie"
                  role="img"
                  aria-label={`Đã hoàn thành ${approvedHours} giờ, đang chờ duyệt ${pendingHours} giờ, còn thiếu ${remainingHours} giờ`}
                  style={{ background: workProgressBackground }}
                >
                  <div className="work-progress-pie-center">
                    <Typography.Text strong>{Math.round(completedPercent)}%</Typography.Text>
                    <Typography.Text type="secondary" style={{ whiteSpace: 'nowrap', fontSize: 12 }}>
                      đã duyệt
                    </Typography.Text>
                  </div>
                </div>
                <div className="work-progress-legend">
                  <Flex justify="space-between" align="center">
                    <span><i className="status-dot status-dot-success" />Đã hoàn thành</span>
                    <Typography.Text strong>{formatDashboardHours(approvedHours)} giờ</Typography.Text>
                  </Flex>
                  <Flex justify="space-between" align="center">
                    <span><i className="status-dot status-dot-info" />Đang chờ duyệt</span>
                    <Typography.Text strong>{formatDashboardHours(pendingHours)} giờ</Typography.Text>
                  </Flex>
                  <Flex justify="space-between" align="center">
                    <span><i className="status-dot status-dot-danger" />Còn thiếu</span>
                    <Typography.Text strong>{formatDashboardHours(remainingHours)} giờ</Typography.Text>
                  </Flex>
                </div>
              </div>
            </Col>
            <Col xs={24} md={14}>
              <Row gutter={[16, 20]}>
                <Col xs={24} sm={8}>
                  <Statistic title="Đã duyệt" value={formatDashboardHours(approvedHours)} suffix="giờ" />
                </Col>
                <Col xs={24} sm={8}>
                  <Statistic title="Định mức năm học" value={ANNUAL_TARGET_HOURS} suffix="giờ" />
                </Col>
                <Col xs={24} sm={8}>
                  <Statistic
                    title="Còn thiếu để hoàn thành"
                    value={formatDashboardHours(remainingHours)}
                    suffix="giờ"
                    styles={{ content: { color: remainingHours ? 'var(--warning)' : 'var(--success)' } }}
                  />
                </Col>
              </Row>
              <Typography.Text type="secondary" className="work-progress-note">
                Tổng hợp theo định mức {ANNUAL_TARGET_HOURS} giờ của năm học hiện tại.
              </Typography.Text>
            </Col>
          </Row>
        </Card>

        <Row gutter={[16, 16]}>
          <Col xs={24}>
            <Card
              className="section-card"
              title="Kê khai gần đây"
              extra={
                <Button type="link" onClick={() => navigate('/declarations')}>
                  Xem tất cả
                </Button>
              }
            >
              {items.length ? (
                <List
                  dataSource={items.slice(0, 5)}
                  renderItem={(item) => (
                    <List.Item>
                      <List.Item.Meta title={item.name} description={item.activityType} />
                      <Flex align="center" gap="middle">
                        <Typography.Text strong>{formatDashboardHours(item.calculatedHours)} giờ</Typography.Text>
                        <Tag
                          color={
                            item.status === 'APPROVED'
                              ? 'green'
                              : item.status === 'REJECTED'
                                ? 'red'
                                : 'blue'
                          }
                        >
                          {statusLabel[item.status] ?? item.status}
                        </Tag>
                      </Flex>
                    </List.Item>
                  )}
                />
              ) : (
                <Empty description="Chưa có bản kê khai" />
              )}
            </Card>
          </Col>
        </Row>
      </Page>
    </div>
  );
};

export const Dashboard = () => {
  const { role } = useGlobal();
  return role === ROLE.Manager ? <ManagerDashboard /> : <StaffDashboard />;
};
