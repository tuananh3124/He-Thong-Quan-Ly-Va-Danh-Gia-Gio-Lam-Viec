import { useEffect, useState } from 'react';
import { Card, Col, Empty, Flex, Progress, Row, Select, Space, Statistic, Table, Tag, Typography } from 'antd';
import { CheckCircleOutlined, ClockCircleOutlined, FileProtectOutlined, SettingOutlined } from '@ant-design/icons';
import { Page } from '@/components/ui';
import { useAcademicYears, useManagerSummary } from '@/services';
import { formatHours } from '@/utils';
import { STAFF_CATEGORY } from '@projectname/shared';

const activityLabels: Record<string, string> = {
  TEACHING: 'Giảng dạy',
  RESEARCH: 'Nghiên cứu khoa học',
  KNOWLEDGE_TRANSFER: 'Chuyển giao tri thức',
  OTHER: 'Hoạt động khác',
};

const staffCategoryLabel = (value?: string | null) => value === STAFF_CATEGORY.LecturerResearcher
  ? 'Giảng viên & nghiên cứu viên'
  : value === STAFF_CATEGORY.Researcher
    ? 'Nghiên cứu viên'
    : 'Giảng viên';

export const AdminDashboard = () => {
  const academicYears = useAcademicYears({ params: { activeOnly: false } });
  const [selectedYearId, setSelectedYearId] = useState<string>();
  const summary = useManagerSummary({
    params: selectedYearId ? { academicYearId: selectedYearId } : undefined,
  });

  useEffect(() => {
    academicYears.fetchData();
  }, []);

  useEffect(() => {
    if (!selectedYearId && academicYears.data?.length) {
      const activeYear = academicYears.data.find((year) => year.isActive) ?? academicYears.data[0];
      setSelectedYearId(activeYear.id);
    }
  }, [academicYears.data, selectedYearId]);

  useEffect(() => {
    summary.fetchData();
  }, [selectedYearId]);

  const totals = summary.data?.totals;
  const staff = summary.data?.staff ?? [];
  const reviewed = (totals?.approved ?? 0) + (totals?.rejected ?? 0);
  const reviewRate = totals?.total ? Math.round((reviewed / totals.total) * 100) : 0;
  const approvedHoursTotal = staff.reduce((total, item) => total + item.approvedHours, 0);
  const targetHoursTotal = staff.reduce((total, item) => total + item.targetHours, 0);
  const unitProgress = targetHoursTotal
    ? Math.min(Math.round((approvedHoursTotal / targetHoursTotal) * 100), 100)
    : 0;
  const activities = summary.data?.activities ?? [];
  const topStaff = [...staff]
    .sort((first, second) => second.approvedHours - first.approvedHours)
    .slice(0, 5);
  const topStaffMaxHours = Math.max(...topStaff.map((item) => item.approvedHours), 0);

  return (
    <Page
      actions={
        <Space>
          <Typography.Text type="secondary">Năm học</Typography.Text>
          <Select
            value={selectedYearId}
            loading={academicYears.loading}
            placeholder="Chọn năm học"
            style={{ width: 170 }}
            options={(academicYears.data ?? []).map((year) => ({ label: year.name, value: year.id }))}
            onChange={setSelectedYearId}
          />
        </Space>
      }
    >
      <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
        <Col xs={24} sm={12} lg={6}>
          <Card className="dashboard-card"><Statistic title="Tổng bản kê khai" value={totals?.total ?? 0} prefix={<FileProtectOutlined />} /></Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card className="dashboard-card"><Statistic title="Chờ duyệt" value={totals?.submitted ?? 0} prefix={<ClockCircleOutlined />} valueStyle={{ color: 'var(--info)' }} /></Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card className="dashboard-card"><Statistic title="Đã duyệt" value={totals?.approved ?? 0} prefix={<CheckCircleOutlined />} valueStyle={{ color: 'var(--success)' }} /></Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card className="dashboard-card"><Statistic title="Tổng giờ quy đổi" value={formatHours(totals?.calculatedHours)} suffix={totals?.calculatedHours == null ? undefined : 'giờ'} prefix={<SettingOutlined />} /></Card>
        </Col>
      </Row>

      <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
        <Col xs={24} xl={8}>
          <Card title="Tình trạng xử lý" className="dashboard-card">
            <Flex align="center" gap="large" wrap="wrap">
              <Progress type="circle" percent={reviewRate} strokeColor="var(--primary)" />
              <Space direction="vertical" size="small">
                <Typography.Text strong>{reviewed}/{totals?.total ?? 0} bản kê khai đã xử lý</Typography.Text>
                <Typography.Text>Chờ duyệt: {totals?.submitted ?? 0}</Typography.Text>
                <Typography.Text type="warning">Cần bổ sung: {totals?.rejected ?? 0}</Typography.Text>
                <Typography.Text type="secondary">Bản nháp: {totals?.draft ?? 0}</Typography.Text>
              </Space>
            </Flex>
          </Card>
        </Col>
        <Col xs={24} xl={16}>
          <Card title="Cần xử lý" className="dashboard-card">
            <Row gutter={[24, 16]}>
              <Col xs={12} md={6}><Statistic title="Chờ duyệt" value={totals?.submitted ?? 0} valueStyle={{ color: 'var(--info)' }} /></Col>
              <Col xs={12} md={6}><Statistic title="Cần bổ sung" value={totals?.rejected ?? 0} valueStyle={{ color: 'var(--warning)' }} /></Col>
              <Col xs={12} md={6}><Statistic title="Bản nháp" value={totals?.draft ?? 0} /></Col>
              <Col xs={12} md={6}><Statistic title="Đã duyệt" value={totals?.approved ?? 0} valueStyle={{ color: 'var(--success)' }} /></Col>
            </Row>
          </Card>
        </Col>
      </Row>

      <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
        <Col xs={24} xl={12}>
          <Card title="Giờ quy đổi theo loại hoạt động" className="dashboard-card">
            <Table
              rowKey="activityType"
              pagination={false}
              loading={summary.loading}
              dataSource={activities}
              columns={[
                { title: 'Loại hoạt động', render: (_: unknown, item: { activityType: string }) => activityLabels[item.activityType] ?? item.activityType },
                { title: 'Số lượng', dataIndex: 'declarationCount' },
                { title: 'Giờ quy đổi', dataIndex: 'calculatedHours', render: (value: number) => formatHours(value) },
              ]}
            />
          </Card>
        </Col>
        <Col xs={24} xl={12}>
          <Card title="Tiến độ khối lượng công việc" className="dashboard-card">
            <Row gutter={[24, 16]} align="middle">
              <Col xs={24} sm={10}>
                <Flex vertical align="center" gap="small">
                  <Progress type="circle" percent={unitProgress} strokeColor="var(--primary)" />
                  <Typography.Text strong>{formatHours(approvedHoursTotal)} / {formatHours(targetHoursTotal)} giờ</Typography.Text>
                </Flex>
              </Col>
              <Col xs={24} sm={14}>
                <Typography.Text strong>Nhân viên có nhiều giờ đã duyệt</Typography.Text>
                <Space direction="vertical" style={{ width: '100%', marginTop: 12 }} size="small">
                  {topStaff.length ? topStaff.map((item) => (
                    <div key={item.id}>
                      <Flex justify="space-between" align="center">
                        <Typography.Text>{item.name}</Typography.Text>
                        <Typography.Text strong>{formatHours(item.approvedHours)} giờ</Typography.Text>
                      </Flex>
                      <Progress percent={topStaffMaxHours ? Math.round((item.approvedHours / topStaffMaxHours) * 100) : 0} showInfo={false} strokeColor="var(--success)" />
                    </div>
                  )) : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có dữ liệu" />}
                </Space>
              </Col>
            </Row>
          </Card>
        </Col>
      </Row>

      <Card title="Tổng hợp theo cán bộ" className="dashboard-card">
        <Table
          rowKey="id"
          loading={summary.loading}
          dataSource={staff}
          scroll={{ x: 900 }}
          pagination={{ pageSize: 8, showSizeChanger: false }}
          columns={[
            {
              title: 'Cán bộ',
              render: (_: unknown, item: (typeof staff)[number]) => <>
                <Typography.Text strong>{item.name}</Typography.Text><br />
                <Typography.Text type="secondary">{item.email}</Typography.Text>
              </>,
            },
            {
              title: 'Nhóm',
              dataIndex: 'staffCategory',
              render: (value: string | null) => <Tag color={value === STAFF_CATEGORY.LecturerResearcher ? 'purple' : value === STAFF_CATEGORY.Researcher ? undefined : 'blue'}>{staffCategoryLabel(value)}</Tag>,
            },
            { title: 'Bản kê khai', dataIndex: 'declarationCount' },
            { title: 'Chờ duyệt', dataIndex: 'submittedCount' },
            { title: 'Đã duyệt', dataIndex: 'approvedCount' },
            { title: 'Giờ đã duyệt', dataIndex: 'approvedHours', render: (value: number) => `${formatHours(value)} giờ` },
            { title: 'Còn thiếu', dataIndex: 'remainingHours', render: (value: number) => `${formatHours(value)} giờ` },
            { title: 'Tiến độ', dataIndex: 'progressPercent', render: (value: number) => `${value}%` },
          ]}
        />
      </Card>
    </Page>
  );
};
