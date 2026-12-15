import { useEffect, useState } from 'react';
import { Button, Card, Col, Descriptions, Empty, Flex, Form, Input, Modal, Progress, Row, Select, Space, Statistic, Table, Tabs, Tag, Typography } from 'antd';
import { DownloadOutlined, EditOutlined } from '@ant-design/icons';
import { BarChart3 } from 'lucide-react';
import { Page } from '@/components/ui';
import { useAcademicYears, useManagerSummary, useUpdateUser } from '@/services';
import type { ManagerSummary } from '@/services';
import { downloadCsv, formatHours } from '@/utils';
import { STAFF_CATEGORY } from '@projectname/shared';
import { academicDegreeOptions } from '@/constants';

const activityLabels: Record<string, string> = {
  TEACHING: 'Giảng dạy',
  RESEARCH: 'Nghiên cứu khoa học',
  KNOWLEDGE_TRANSFER: 'Chuyển giao tri thức',
  OTHER: 'Hoạt động khác',
};

const statusLabels: Record<string, string> = {
  DRAFT: 'Bản nháp',
  SUBMITTED: 'Chờ duyệt',
  APPROVED: 'Đã duyệt',
  REJECTED: 'Cần bổ sung',
};

const staffCategoryLabel = (value?: string | null) => value === STAFF_CATEGORY.LecturerResearcher
  ? 'Giảng viên & nghiên cứu viên'
  : value === STAFF_CATEGORY.Researcher
    ? 'Nghiên cứu viên'
    : 'Giảng viên';

export const ManagerDashboard = () => {
  const academicYears = useAcademicYears({ params: { activeOnly: false } });
  const [selectedYearId, setSelectedYearId] = useState<string>();
  const summary = useManagerSummary({
    params: selectedYearId ? { academicYearId: selectedYearId } : undefined,
  });
  const [selectedStaff, setSelectedStaff] = useState<ManagerSummary['staff'][number] | null>(null);
  const [editingStaff, setEditingStaff] = useState<ManagerSummary['staff'][number] | null>(null);
  const [staffForm] = Form.useForm();
  const updateStaff = useUpdateUser(editingStaff?.id ?? '', {
    success: {
      message: 'Đã cập nhật thông tin nhân viên',
      action: () => {
        setEditingStaff(null);
        setSelectedStaff(null);
        staffForm.resetFields();
        summary.fetchData();
      },
    },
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
  const reviewed = (totals?.approved ?? 0) + (totals?.rejected ?? 0);
  const reviewRate = totals?.total ? Math.round((reviewed / totals.total) * 100) : 0;
  const staff = summary.data?.staff ?? [];
  const approvedHoursTotal = staff.reduce((total, item) => total + item.approvedHours, 0);
  const targetHoursTotal = staff.reduce((total, item) => total + item.targetHours, 0);
  const unitProgress = targetHoursTotal
    ? Math.min(Math.round((approvedHoursTotal / targetHoursTotal) * 100), 100)
    : 0;
  const activities = summary.data?.activities ?? [];
  const activityHoursTotal = activities.reduce((total, item) => total + item.calculatedHours, 0);
  const topStaff = [...staff]
    .sort((first, second) => second.approvedHours - first.approvedHours)
    .slice(0, 6);
  const topStaffMaxHours = Math.max(...topStaff.map((item) => item.approvedHours), 0);
  const selectedDeclarations = selectedStaff?.declarations ?? [];
  const selectedStatusCounts = selectedDeclarations.reduce<Record<string, number>>((counts, item) => {
    counts[item.status] = (counts[item.status] ?? 0) + 1;
    return counts;
  }, {});
  const selectedActivityHours = selectedDeclarations
    .filter((item) => item.status === 'APPROVED')
    .reduce<Record<string, number>>((hours, item) => {
      hours[item.activityType] = (hours[item.activityType] ?? 0) + (item.calculatedHours ?? 0);
      return hours;
    }, {});
  const selectedActivityTotal = Object.values(selectedActivityHours).reduce((total, value) => total + value, 0);
  const selectedCompletedHours = selectedStaff?.approvedHours ?? 0;
  const selectedPendingHours = selectedStaff?.pendingHours ?? 0;
  const selectedTargetHours = selectedStaff?.targetHours ?? 0;
  const selectedMissingHours = selectedStaff
    ? Math.max(selectedTargetHours - selectedCompletedHours, 0)
    : 0;
  // The donut represents progress against the annual target. Pending hours can
  // cover the remaining target, but must not make the chart exceed 100%.
  const selectedCompletedPercent = selectedTargetHours
    ? Math.min((selectedCompletedHours / selectedTargetHours) * 100, 100)
    : 0;
  const selectedPendingPercent = selectedTargetHours
    ? Math.min(
      (selectedPendingHours / selectedTargetHours) * 100,
      Math.max(100 - selectedCompletedPercent, 0),
    )
    : 0;
  const selectedMissingPercent = Math.max(100 - selectedCompletedPercent - selectedPendingPercent, 0);
  const selectedMissingEnd = selectedCompletedPercent + selectedMissingPercent;
  const selectedPieBackground = `conic-gradient(var(--success) 0 ${selectedCompletedPercent}%, var(--danger) ${selectedCompletedPercent}% ${selectedMissingEnd}%, var(--info) ${selectedMissingEnd}% 100%)`;
  const statusChart = [
    { key: 'APPROVED', label: 'Đã duyệt', color: 'var(--success)' },
    { key: 'SUBMITTED', label: 'Chờ duyệt', color: 'var(--info)' },
    { key: 'REJECTED', label: 'Cần bổ sung', color: 'var(--danger)' },
    { key: 'DRAFT', label: 'Bản nháp', color: 'var(--text-tertiary)' },
  ];

  const exportSummary = () => {
    downloadCsv(
      `bao-cao-don-vi-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Cán bộ', 'Email', 'Nhóm', 'Số bản kê khai', 'Chờ duyệt', 'Đã duyệt', 'Bị từ chối', 'Giờ quy đổi'],
      (summary.data?.staff ?? []).map((item) => [
        item.name,
        item.email,
        staffCategoryLabel(item.staffCategory),
        item.declarationCount,
        item.submittedCount,
        item.approvedCount,
        item.rejectedCount,
        item.calculatedHours,
      ]),
    );
  };

  return (
    <Page
      title="Tổng quan đơn vị"
      actions={
        <Space wrap>
          <Typography.Text type="secondary">Năm học</Typography.Text>
          <Select
            value={selectedYearId}
            loading={academicYears.loading}
            placeholder="Chọn năm học"
            style={{ width: 170 }}
            options={(academicYears.data ?? []).map((year) => ({ label: year.name, value: year.id }))}
            onChange={(value) => {
              setSelectedStaff(null);
              setSelectedYearId(value);
            }}
          />
          <Button icon={<DownloadOutlined />} onClick={exportSummary}>
            Xuất báo cáo
          </Button>
          <BarChart3 size={22} />
        </Space>
      }
    >
      <Typography.Paragraph type="secondary" style={{ marginTop: -8 }}>
        Đang xem dữ liệu năm học: <Typography.Text strong>{summary.data?.academicYear?.name ?? 'Chưa có năm học'}</Typography.Text>
      </Typography.Paragraph>
      <Row gutter={[16, 16]}>
        <Col xs={24} sm={12} lg={6}><Card><Statistic title="Tổng bản kê khai" value={totals?.total ?? 0} /></Card></Col>
        <Col xs={24} sm={12} lg={6}><Card><Statistic title="Chờ duyệt" value={totals?.submitted ?? 0} valueStyle={{ color: 'var(--info)' }} /></Card></Col>
        <Col xs={24} sm={12} lg={6}><Card><Statistic title="Đã duyệt" value={totals?.approved ?? 0} valueStyle={{ color: 'var(--success)' }} /></Card></Col>
        <Col xs={24} sm={12} lg={6}><Card><Statistic title="Tổng giờ quy đổi" value={formatHours(totals?.calculatedHours)} suffix={totals?.calculatedHours == null ? undefined : 'giờ'} /></Card></Col>
      </Row>

      <Tabs
        className="dashboard-tabs"
        defaultActiveKey="processing"
        items={[{
          key: 'processing',
          label: 'Xử lý kê khai',
          children: <Row gutter={[16, 16]}>
        <Col xs={24} lg={8}>
          <Card title="Tiến độ xử lý">
            <Progress type="circle" percent={reviewRate} />
            <Typography.Paragraph type="secondary" style={{ marginTop: 16 }}>
              Đã xử lý {reviewed}/{totals?.total ?? 0} bản kê khai
            </Typography.Paragraph>
            <Typography.Text>Nháp: {totals?.draft ?? 0}</Typography.Text><br />
            <Typography.Text type="warning">Từ chối: {totals?.rejected ?? 0}</Typography.Text>
          </Card>
        </Col>
        <Col xs={24} lg={16}>
          <Card title="Giờ quy đổi theo loại hoạt động">
            <Table
              rowKey="activityType"
              pagination={false}
              loading={summary.loading}
              dataSource={summary.data?.activities ?? []}
              columns={[
                { title: 'Loại hoạt động', render: (_: unknown, item: { activityType: string }) => activityLabels[item.activityType] ?? item.activityType },
                { title: 'Số lượng', dataIndex: 'declarationCount' },
                { title: 'Giờ quy đổi', dataIndex: 'calculatedHours', render: (value: number) => formatHours(value) },
              ]}
            />
          </Card>
        </Col>
          </Row>,
        }, {
          key: 'analysis',
          label: 'Phân tích khối lượng công việc',
          children: <Row gutter={[16, 16]}>
        <Col xs={24} md={8}>
          <Card title="Tiến độ định mức toàn đơn vị">
            <Flex vertical align="center" gap="small">
              <Progress type="circle" percent={unitProgress} strokeColor="var(--primary)" />
              <Typography.Text strong>
                {formatHours(approvedHoursTotal)} / {formatHours(targetHoursTotal)} giờ đã duyệt
              </Typography.Text>
            </Flex>
          </Card>
        </Col>
        <Col xs={24} md={8}>
          <Card title="Phân bố giờ theo hoạt động">
            <Space direction="vertical" style={{ width: '100%' }}>
              {activities.length ? activities.map((activity) => {
                const percent = activityHoursTotal
                  ? Math.round((activity.calculatedHours / activityHoursTotal) * 100)
                  : 0;
                return (
                  <div key={activity.activityType}>
                    <Flex justify="space-between" align="center">
                      <Typography.Text>{activityLabels[activity.activityType] ?? activity.activityType}</Typography.Text>
                      <Typography.Text strong>{formatHours(activity.calculatedHours)} giờ</Typography.Text>
                    </Flex>
                    <Progress percent={percent} showInfo={false} strokeColor="var(--primary)" />
                  </div>
                );
              }) : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có dữ liệu" />}
            </Space>
          </Card>
        </Col>
        <Col xs={24} md={8}>
          <Card title="Nhân viên có nhiều giờ đã duyệt nhất">
            <Space direction="vertical" style={{ width: '100%' }}>
              {topStaff.length ? topStaff.map((item) => (
                <div key={item.id}>
                  <Flex justify="space-between" align="center">
                    <Typography.Link onClick={() => setSelectedStaff(item)}>{item.name}</Typography.Link>
                    <Typography.Text strong>{formatHours(item.approvedHours)} giờ</Typography.Text>
                  </Flex>
                  <Progress
                    percent={topStaffMaxHours ? Math.round((item.approvedHours / topStaffMaxHours) * 100) : 0}
                    showInfo={false}
                    strokeColor="var(--success)"
                  />
                </div>
              )) : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có dữ liệu" />}
            </Space>
          </Card>
        </Col>
          </Row>,
        }, {
          key: 'staff',
          label: 'Thống kê theo cán bộ',
          children: <Card
            title="Danh sách cán bộ"
            extra={<Typography.Text type="secondary">Chọn một nhân viên để xem chi tiết</Typography.Text>}
          >
        <Table
          rowKey="id"
          loading={summary.loading}
          dataSource={summary.data?.staff ?? []}
          scroll={{ x: 900 }}
          onRow={(item) => ({
            onClick: () => setSelectedStaff(item),
            style: { cursor: 'pointer' },
          })}
          columns={[
            {
              title: 'Cán bộ',
              render: (_: unknown, item: ManagerSummary['staff'][number]) => <>
                <Typography.Text strong>{item.name}</Typography.Text><br />
                <Typography.Text type="secondary">{item.email}</Typography.Text>
              </>,
            },
            {
              title: 'Nhóm',
              dataIndex: 'staffCategory',
              render: (value: string | null) => <Tag color={value === STAFF_CATEGORY.LecturerResearcher ? 'purple' : value === STAFF_CATEGORY.Researcher ? undefined : 'blue'}>{staffCategoryLabel(value)}</Tag>,
            },
            { title: 'Số bản kê khai', dataIndex: 'declarationCount' },
            { title: 'Chờ duyệt', dataIndex: 'submittedCount' },
            { title: 'Đã duyệt', dataIndex: 'approvedCount' },
            { title: 'Giờ đã duyệt', dataIndex: 'approvedHours', render: (value: number) => formatHours(value) },
            { title: 'Còn thiếu', dataIndex: 'remainingHours', render: (value: number) => `${formatHours(value)} giờ` },
            { title: 'Tiến độ', dataIndex: 'progressPercent', render: (value: number) => `${value}%` },
          ]}
        />
          </Card>,
        }]}
      />

      <Modal
        open={Boolean(selectedStaff)}
        title={selectedStaff ? `Tiến độ của ${selectedStaff.name}` : 'Chi tiết nhân viên'}
        footer={null}
        width={1080}
        centered
        onCancel={() => setSelectedStaff(null)}
      >
        {selectedStaff ? (
          <Space direction="vertical" size="large" style={{ width: '100%' }}>
            <Flex justify="end">
              <Button
                icon={<EditOutlined />}
                onClick={() => {
                  staffForm.setFieldsValue({
                    name: selectedStaff.name,
                    academicTitle: selectedStaff.academicTitle ?? undefined,
                    degree: selectedStaff.degree ?? undefined,
                    managementRole: selectedStaff.managementRole ?? undefined,
                    department: selectedStaff.department ?? undefined,
                    room: selectedStaff.room ?? undefined,
                  });
                  setEditingStaff(selectedStaff);
                }}
              >
                Sửa thông tin
              </Button>
            </Flex>
            <Descriptions bordered column={{ xs: 1, sm: 2 }}>
              <Descriptions.Item label="Nhóm">{staffCategoryLabel(selectedStaff.staffCategory)}</Descriptions.Item>
              <Descriptions.Item label="Email">{selectedStaff.email}</Descriptions.Item>
              <Descriptions.Item label="Định mức">{formatHours(selectedStaff.targetHours)} giờ</Descriptions.Item>
              <Descriptions.Item label="Đã duyệt">{formatHours(selectedStaff.approvedHours)} giờ</Descriptions.Item>
              <Descriptions.Item label="Còn thiếu">{formatHours(selectedStaff.remainingHours)} giờ</Descriptions.Item>
              <Descriptions.Item label="Tiến độ">{selectedStaff.progressPercent}%</Descriptions.Item>
            </Descriptions>
            <Row gutter={[16, 16]}>
              <Col xs={24} md={12}>
                <Typography.Text strong>Phân bổ giờ theo tiến độ</Typography.Text>
                <Flex align="center" justify="center" gap="large" wrap="wrap" style={{ marginTop: 12 }}>
                  <div
                    role="img"
                    aria-label={`Đã hoàn thành ${formatHours(selectedCompletedHours)} giờ, còn thiếu ${formatHours(selectedMissingHours)} giờ, đang chờ duyệt ${formatHours(selectedPendingHours)} giờ`}
                    style={{
                      width: 156,
                      height: 156,
                      borderRadius: '50%',
                      background: selectedPieBackground,
                      position: 'relative',
                      flex: '0 0 auto',
                    }}
                  >
                    <Flex
                      vertical
                      align="center"
                      justify="center"
                      style={{
                        position: 'absolute',
                        inset: 22,
                        borderRadius: '50%',
                        background: 'var(--surface)',
                      }}
                    >
                      <Typography.Text strong style={{ fontSize: 20 }}>
                        {Math.round(selectedCompletedPercent)}%
                      </Typography.Text>
                      <Typography.Text type="secondary" style={{ whiteSpace: 'nowrap', fontSize: 12 }}>
                        đã duyệt
                      </Typography.Text>
                    </Flex>
                  </div>
                  <Space direction="vertical" size="small">
                    <Flex align="center" gap="small">
                      <span style={{ width: 10, height: 10, borderRadius: '50%', background: 'var(--success)' }} />
                      <Typography.Text>Đã hoàn thành: {formatHours(selectedCompletedHours)} giờ</Typography.Text>
                    </Flex>
                    <Flex align="center" gap="small">
                      <span style={{ width: 10, height: 10, borderRadius: '50%', background: 'var(--danger)' }} />
                      <Typography.Text>Còn thiếu: {formatHours(selectedMissingHours)} giờ</Typography.Text>
                    </Flex>
                    <Flex align="center" gap="small">
                      <span style={{ width: 10, height: 10, borderRadius: '50%', background: 'var(--info)' }} />
                      <Typography.Text>Đang chờ duyệt: {formatHours(selectedPendingHours)} giờ</Typography.Text>
                    </Flex>
                  </Space>
                </Flex>
              </Col>
              <Col xs={24} md={12}>
                <Space direction="vertical" size="large" style={{ width: '100%' }}>
                  <div>
                    <Typography.Text strong>Trạng thái bản kê khai</Typography.Text>
                    <Space direction="vertical" style={{ width: '100%', marginTop: 8 }} size="small">
                      {statusChart.map((status) => {
                        const count = selectedStatusCounts[status.key] ?? 0;
                        const percent = selectedDeclarations.length
                          ? Math.round((count / selectedDeclarations.length) * 100)
                          : 0;
                        return (
                          <Flex key={status.key} align="center" gap="small">
                            <Typography.Text style={{ width: 88 }}>{status.label}</Typography.Text>
                            <Progress percent={percent} showInfo={false} strokeColor={status.color} style={{ flex: 1 }} />
                            <Typography.Text>{count}</Typography.Text>
                          </Flex>
                        );
                      })}
                    </Space>
                  </div>
                  <div>
                    <Typography.Text strong>Giờ đã duyệt theo loại hoạt động</Typography.Text>
                    <Space direction="vertical" style={{ width: '100%', marginTop: 8 }}>
                      {Object.entries(selectedActivityHours).length ? Object.entries(selectedActivityHours).map(([activityType, hours]) => (
                        <div key={activityType}>
                          <Flex justify="space-between">
                            <Typography.Text>{activityLabels[activityType] ?? activityType}</Typography.Text>
                            <Typography.Text strong>{formatHours(hours)} giờ</Typography.Text>
                          </Flex>
                          <Progress
                            percent={selectedActivityTotal ? Math.round((hours / selectedActivityTotal) * 100) : 0}
                            showInfo={false}
                            strokeColor="var(--primary)"
                          />
                        </div>
                      )) : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có giờ được duyệt" />}
                    </Space>
                  </div>
                </Space>
              </Col>
            </Row>
            <div>
              <Typography.Text strong>Cần xử lý</Typography.Text>
              {selectedStaff.needsAttention.length ? selectedStaff.needsAttention.map((item) => (
                <Typography.Paragraph key={item} type="warning" style={{ margin: '8px 0 0' }}>• {item}</Typography.Paragraph>
              )) : <Typography.Paragraph type="success">Đã hoàn thành định mức.</Typography.Paragraph>}
            </div>
            {selectedStaff.declarations.length ? (
              <Table
                size="small"
                rowKey="id"
                pagination={false}
                dataSource={selectedStaff.declarations}
                columns={[
                  { title: 'Hoạt động', dataIndex: 'name' },
                  { title: 'Loại', render: (_: unknown, item: { activityType: string }) => activityLabels[item.activityType] ?? item.activityType },
                  { title: 'Trạng thái', dataIndex: 'status', render: (value: string) => <Tag color={value === 'APPROVED' ? 'green' : value === 'REJECTED' ? 'red' : 'blue'}>{statusLabels[value] ?? value}</Tag> },
                  { title: 'Giờ', dataIndex: 'calculatedHours', render: (value: number | null) => formatHours(value) },
                ]}
              />
            ) : <Empty description="Nhân viên chưa có bản kê khai" />}
          </Space>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(editingStaff)}
        title={editingStaff ? `Sửa thông tin ${editingStaff.name}` : 'Sửa thông tin nhân viên'}
        okText="Lưu thay đổi"
        cancelText="Hủy"
        confirmLoading={updateStaff.loading}
        onCancel={() => {
          setEditingStaff(null);
          staffForm.resetFields();
        }}
        onOk={() => staffForm.submit()}
      >
        <Form
          form={staffForm}
          layout="vertical"
          onFinish={(values) => updateStaff.fetchData({ data: values })}
        >
          <Form.Item name="name" label="Họ và tên" rules={[{ required: true, message: 'Nhập họ và tên' }]}>
            <Input />
          </Form.Item>
          <Form.Item name="academicTitle" label="Chức danh">
            <Input />
          </Form.Item>
          <Form.Item name="degree" label="Trình độ">
            <Select placeholder="Chọn trình độ" options={academicDegreeOptions} />
          </Form.Item>
          <Form.Item name="managementRole" label="Chức vụ quản lý">
            <Input />
          </Form.Item>
          <Form.Item name="department" label="Khoa">
            <Input />
          </Form.Item>
          <Form.Item name="room" label="Phòng/Bộ môn">
            <Input />
          </Form.Item>
        </Form>
      </Modal>

    </Page>
  );
};
