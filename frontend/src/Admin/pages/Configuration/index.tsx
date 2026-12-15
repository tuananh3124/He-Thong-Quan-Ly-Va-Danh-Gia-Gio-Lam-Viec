import { useEffect, useState } from 'react';
import axios from 'axios';
import {
  Button,
  Card,
  Form,
  Input,
  InputNumber,
  Popconfirm,
  Select,
  Space,
  Table,
  Tabs,
  Tag,
  Typography,
  Upload,
  type UploadFile,
} from 'antd';
import { DeleteOutlined, EditOutlined, MinusCircleOutlined, PlusOutlined, UploadOutlined } from '@ant-design/icons';
import { ACTIVITY_TYPE } from '@projectname/shared';
import { Page } from '@/components/ui';
import { useAuth, useGlobal, useMessage } from '@/hooks';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  useAcademicYears,
  useConversionRules,
  useCreateAcademicYear,
  useCreateConversionRule,
  useDeleteAcademicYear,
  useDeleteConversionRule,
  useUpdateAcademicYearStatus,
  useUpdateConversionRule,
  usePublicationClassifications,
  type ConversionRule,
  type AcademicYear,
} from '@/services';

const activityOptions = [
  { value: ACTIVITY_TYPE.TEACHING, label: 'Giảng dạy' },
  { value: ACTIVITY_TYPE.RESEARCH, label: 'Nghiên cứu khoa học' },
  { value: ACTIVITY_TYPE.KNOWLEDGE_TRANSFER, label: 'Chuyển giao tri thức' },
  { value: ACTIVITY_TYPE.OTHER, label: 'Hoạt động khác' },
];

type AcademicYearValues = {
  name: string;
  startDate: string;
  endDate: string;
};

type RuleValues = {
  code?: string;
  label?: string;
  activityType: string;
  unit?: string;
  classificationId?: string;
  academicYearId?: string;
  hours: number;
  minHours?: number;
  maxHours?: number;
  priority?: number;
  conditions?: string;
  conditionEntries?: Array<{ key: string; value: string; valueType: 'text' | 'number' | 'boolean' }>;
  effectiveFrom?: string;
  effectiveTo?: string;
};

const DeleteAcademicYearButton = ({ year, onDeleted }: { year: AcademicYear; onDeleted: () => void }) => {
  const deleteYear = useDeleteAcademicYear(year.id, {
    showLoading: false,
    success: {
      message: 'Đã xóa năm học',
      action: onDeleted,
    },
  });

  return (
    <Popconfirm
      title="Xóa năm học này?"
      description="Các luật quy đổi và định mức chưa sử dụng của năm học cũng sẽ bị xóa."
      okText="Xóa"
      cancelText="Hủy"
      okButtonProps={{ danger: true, loading: deleteYear.loading }}
      onConfirm={() => deleteYear.fetchData()}
    >
      <Button danger size="small" icon={<DeleteOutlined />} loading={deleteYear.loading}>
        Xóa
      </Button>
    </Popconfirm>
  );
};

const AcademicYearStatusSelect = ({ year, onUpdated }: { year: AcademicYear; onUpdated: () => void }) => {
  const updateStatus = useUpdateAcademicYearStatus(year.id, {
    showLoading: false,
    success: {
      message: 'Đã cập nhật trạng thái năm học',
      action: onUpdated,
    },
  });

  return (
    <Select
      size="small"
      value={year.isActive ? 'active' : 'inactive'}
      loading={updateStatus.loading}
      style={{ width: 116 }}
      options={[
        { value: 'active', label: 'Đang dùng' },
        { value: 'inactive', label: 'Tắt' },
      ]}
      onChange={(value) => updateStatus.fetchData({ data: { isActive: value === 'active' } })}
    />
  );
};

const conditionOptions = [
  { value: 'referenceItem', label: 'Mục quy định tham chiếu' },
  { value: 'maxTotalHours', label: 'Giới hạn tổng giờ' },
  { value: 'minimumHours', label: 'Số giờ tối thiểu' },
  { value: 'capGroup', label: 'Nhóm giới hạn' },
  { value: 'scoreCap', label: 'Giới hạn điểm' },
  { value: 'language', label: 'Ngôn ngữ' },
  { value: 'allocationRole', label: 'Vai trò phân bổ' },
  { value: 'requiresManualApproval', label: 'Cần duyệt thủ công' },
];

const parseConditionEntries = (value?: string | null) => {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value) as Record<string, unknown>;
    return Object.entries(parsed).map(([key, item]) => ({
      key,
      value: String(item),
      valueType: typeof item === 'boolean' ? 'boolean' : typeof item === 'number' ? 'number' : 'text',
    })) as RuleValues['conditionEntries'];
  } catch {
    return [];
  }
};

const serializeConditionEntries = (entries?: RuleValues['conditionEntries']) => {
  const conditions = (entries ?? []).reduce<Record<string, string | number | boolean>>((result, item) => {
    if (!item?.key || item.value === undefined || item.value === '') return result;
    result[item.key] = item.valueType === 'number'
      ? Number(item.value)
      : item.valueType === 'boolean'
        ? item.value === 'true'
        : item.value;
    return result;
  }, {});
  return Object.keys(conditions).length ? JSON.stringify(conditions) : undefined;
};

const DeleteConversionRuleButton = ({ rule, onDeleted }: { rule: ConversionRule; onDeleted: () => void }) => {
  const deleteRule = useDeleteConversionRule(rule.id, {
    showLoading: false,
    success: {
      message: 'Đã xóa luật quy đổi',
      action: onDeleted,
    },
  });

  return (
    <Popconfirm
      title="Xóa luật quy đổi này?"
      description="Chỉ luật chưa được bản kê khai nào sử dụng mới có thể xóa."
      okText="Xóa"
      cancelText="Hủy"
      okButtonProps={{ danger: true, loading: deleteRule.loading }}
      onConfirm={() => deleteRule.fetchData()}
    >
      <Button danger size="small" icon={<DeleteOutlined />} loading={deleteRule.loading}>
        Xóa
      </Button>
    </Popconfirm>
  );
};

export const Configuration = ({ defaultTab = 'years' }: { defaultTab?: 'years' | 'catalog' | 'rules' }) => {
  const { apiBaseUrl } = useGlobal();
  const { token } = useAuth();
  const toast = useMessage();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [yearForm] = Form.useForm<AcademicYearValues>();
  const [ruleForm] = Form.useForm<RuleValues>();
  const [selectedRuleYear, setSelectedRuleYear] = useState<string | undefined>();
  const [editingRule, setEditingRule] = useState<ConversionRule | null>(null);
  const [rankingFileList, setRankingFileList] = useState<UploadFile[]>([]);
  const [rankingUploading, setRankingUploading] = useState(false);
  const routeTab = pathname.endsWith('/publication-sources')
    ? 'catalog'
    : pathname.endsWith('/conversion-rules')
      ? 'rules'
      : defaultTab;

  const years = useAcademicYears<{
    request: { activeOnly?: boolean };
    response: AcademicYear[];
  }>({
    params: { activeOnly: false },
  });
  const classifications = usePublicationClassifications();
  const rules = useConversionRules<{
    request: { activityType?: string; academicYearId?: string };
    response: ConversionRule[];
  }>({
    params: selectedRuleYear ? { academicYearId: selectedRuleYear } : undefined,
  });

  const refresh = () => {
    years.fetchData();
    classifications.fetchData();
    rules.fetchData();
  };

  const importRankingCsv = async (file: File) => {
    setRankingUploading(true);
    const body = new FormData();
    body.append('file', file);
    try {
      const response = await axios.post(`${apiBaseUrl}/publication-catalog/rankings/import`, body, {
        headers: { Authorization: `Bearer ${token}` },
        timeout: 120_000,
      });
      const result = response.data?.data ?? response.data;
      toast.success(`Đã cập nhật dữ liệu xếp hạng năm ${result?.year ?? ''}`.trim());
      setRankingFileList([]);
      refresh();
    } catch (error) {
      const detail = axios.isAxiosError(error)
        ? error.response?.data?.message ||
          error.response?.data?.meta?.message ||
          error.response?.data?.detail
        : undefined;
      toast.error(detail || 'Không thể cập nhật file xếp hạng CSV');
    } finally {
      setRankingUploading(false);
    }
  };

  const createYear = useCreateAcademicYear({
    showLoading: false,
    success: {
      message: 'Đã tạo năm học',
      action: () => {
        yearForm.resetFields();
        refresh();
      },
    },
  });
  const createRule = useCreateConversionRule({
    showLoading: false,
    success: {
      message: 'Đã tạo luật quy đổi',
      action: () => {
        ruleForm.resetFields();
        refresh();
      },
    },
  });
  const updateRule = useUpdateConversionRule(editingRule?.id ?? '', {
    showLoading: false,
    success: {
      message: 'Đã cập nhật luật quy đổi',
      action: () => {
        setEditingRule(null);
        ruleForm.resetFields();
        refresh();
      },
    },
  });

  const handleRuleSubmit = (values: RuleValues) => {
    const { conditionEntries, ...ruleValues } = values;
    const data = { ...ruleValues, conditions: serializeConditionEntries(conditionEntries) };
    if (editingRule) {
      updateRule.fetchData({ data });
      return;
    }
    createRule.fetchData({ data });
  };

  const startEditingRule = (rule: ConversionRule) => {
    setEditingRule(rule);
    ruleForm.setFieldsValue({
      code: rule.code ?? undefined,
      label: rule.label ?? undefined,
      activityType: rule.activityType,
      unit: rule.unit ?? undefined,
      hours: rule.hours,
      minHours: rule.minHours ?? undefined,
      maxHours: rule.maxHours ?? undefined,
      priority: rule.priority ?? 0,
      conditionEntries: parseConditionEntries(rule.conditions),
      academicYearId: rule.academicYearId ?? undefined,
      classificationId: rule.classificationId ?? undefined,
      effectiveFrom: rule.effectiveFrom ? rule.effectiveFrom.slice(0, 10) : undefined,
      effectiveTo: rule.effectiveTo ? rule.effectiveTo.slice(0, 10) : undefined,
    });
  };

  const cancelEditingRule = () => {
    setEditingRule(null);
    ruleForm.resetFields();
  };

  useEffect(() => {
    refresh();
  }, [selectedRuleYear]);

  return (
    <Page title="Cấu hình hệ thống">
      <Tabs
        activeKey={routeTab}
        onChange={(key) => {
          const paths = {
            years: '/admin/academic-years',
            catalog: '/admin/publication-sources',
            rules: '/admin/conversion-rules',
          } as const;
          navigate(paths[key as keyof typeof paths]);
        }}
        items={[
          {
            key: 'years',
            label: 'Năm học',
            children: (
              <Space className="settings-section" direction="vertical" size="large" style={{ width: '100%' }}>
                <Card title="Thêm năm học">
                  <Form
                    form={yearForm}
                    layout="inline"
                    onFinish={(values) => createYear.fetchData({ data: { ...values, isActive: true } })}
                  >
                    <Form.Item name="name" label="Tên" rules={[{ required: true }]}>
                      <Input placeholder="2026-2027" />
                    </Form.Item>
                    <Form.Item name="startDate" label="Từ ngày" rules={[{ required: true }]}>
                      <Input type="date" />
                    </Form.Item>
                    <Form.Item name="endDate" label="Đến ngày" rules={[{ required: true }]}>
                      <Input type="date" />
                    </Form.Item>
                    <Button type="primary" htmlType="submit" icon={<PlusOutlined />} loading={createYear.loading}>
                      Thêm
                    </Button>
                  </Form>
                </Card>
                <Table
                  rowKey="id"
                  loading={years.loading}
                  dataSource={years.data ?? []}
                  columns={[
                    { title: 'Tên năm học', dataIndex: 'name' },
                    { title: 'Bắt đầu', dataIndex: 'startDate', render: (value: string) => value.slice(0, 10) },
                    { title: 'Kết thúc', dataIndex: 'endDate', render: (value: string) => value.slice(0, 10) },
                    {
                      title: 'Trạng thái',
                      dataIndex: 'isActive',
                      render: (_value: boolean, year: AcademicYear) => (
                        <Space size="small">
                          <Tag color={year.isActive ? 'green' : 'default'}>
                            {year.isActive ? 'Đang dùng' : 'Tắt'}
                          </Tag>
                          <AcademicYearStatusSelect year={year} onUpdated={refresh} />
                        </Space>
                      ),
                    },
                    {
                      title: 'Thao tác',
                      key: 'actions',
                      render: (_: unknown, year: AcademicYear) => (
                        <DeleteAcademicYearButton year={year} onDeleted={refresh} />
                      ),
                    },
                  ]}
                />
              </Space>
            ),
          },
          {
            key: 'catalog',
            label: 'Nguồn công bố',
            children: (
              <Space className="settings-section" direction="vertical" size="large" style={{ width: '100%' }}>
                <Card title="Cập nhật xếp hạng tạp chí bằng CSV">
                  <Upload
                    accept=".csv,text/csv"
                    maxCount={1}
                    fileList={rankingFileList}
                    beforeUpload={(file) => {
                      void importRankingCsv(file);
                      return false;
                    }}
                    onChange={({ fileList }) => setRankingFileList(fileList.slice(-1))}
                    onRemove={() => {
                      setRankingFileList([]);
                      return true;
                    }}
                  >
                    <Button icon={<UploadOutlined />} loading={rankingUploading}>
                      Chọn file CSV xếp hạng
                    </Button>
                  </Upload>
                </Card>
              </Space>
            ),
          },
          {
            key: 'rules',
            label: 'Luật quy đổi',
            children: (
              <Space className="settings-section" direction="vertical" size="large" style={{ width: '100%' }}>
                <Card title={editingRule ? 'Sửa luật quy đổi' : 'Thêm luật quy đổi'}>
                  <Form
                    form={ruleForm}
                    layout="vertical"
                    onFinish={handleRuleSubmit}
                  >
                    <Space wrap align="start">
                      <Form.Item name="code" label="Mã luật">
                        <Input placeholder="RESEARCH_ARTICLE_ISI_SCOPUS" />
                      </Form.Item>
                      <Form.Item name="label" label="Tên luật" rules={[{ required: true }]}>
                        <Input placeholder="Bài báo ISI/Scopus" />
                      </Form.Item>
                      <Form.Item name="activityType" label="Loại hoạt động" rules={[{ required: true }]}>
                        <Select style={{ width: 190 }} options={activityOptions} />
                      </Form.Item>
                      <Form.Item name="unit" label="Đơn vị">
                        <Input placeholder="bài báo" />
                      </Form.Item>
                      <Form.Item name="hours" label="Giờ" rules={[{ required: true }]}>
                        <InputNumber min={0} style={{ width: 110 }} />
                      </Form.Item>
                      <Form.Item name="minHours" label="Tối thiểu">
                        <InputNumber min={0} style={{ width: 110 }} />
                      </Form.Item>
                      <Form.Item name="maxHours" label="Tối đa">
                        <InputNumber min={0} style={{ width: 110 }} />
                      </Form.Item>
                      <Form.Item name="priority" label="Ưu tiên" initialValue={0}>
                        <InputNumber min={0} style={{ width: 100 }} />
                      </Form.Item>
                      <Form.Item name="academicYearId" label="Năm học">
                        <Select
                          allowClear
                          style={{ width: 170 }}
                          options={(years.data ?? []).map((year) => ({ value: year.id, label: year.name }))}
                        />
                      </Form.Item>
                      <Form.Item name="classificationId" label="Phân loại">
                        <Select
                          allowClear
                          style={{ width: 170 }}
                          options={(classifications.data ?? []).map((item) => ({ value: item.id, label: item.name }))}
                        />
                      </Form.Item>
                      <Form.Item name="effectiveFrom" label="Hiệu lực từ">
                        <Input type="date" />
                      </Form.Item>
                      <Form.Item name="effectiveTo" label="Hiệu lực đến">
                        <Input type="date" />
                      </Form.Item>
                    </Space>
                    <Form.Item label="Điều kiện áp dụng">
                      <Typography.Paragraph type="secondary" style={{ marginBottom: 12 }}>
                        Chọn từng điều kiện từ danh sách. Hệ thống sẽ tự tạo dữ liệu điều kiện, không cần nhập JSON thủ công.
                      </Typography.Paragraph>
                      <Form.List name="conditionEntries">
                        {(fields, { add, remove }) => (
                          <Space direction="vertical" style={{ width: '100%' }}>
                            {fields.map((field) => (
                              <Space key={field.key} align="start" wrap>
                                <Form.Item {...field} name={[field.name, 'key']} rules={[{ required: true, message: 'Chọn điều kiện' }]}>
                                  <Select placeholder="Chọn điều kiện" options={conditionOptions} style={{ width: 230 }} />
                                </Form.Item>
                                <Form.Item {...field} name={[field.name, 'valueType']} initialValue="text">
                                  <Select
                                    aria-label="Kiểu giá trị"
                                    options={[
                                      { value: 'text', label: 'Văn bản' },
                                      { value: 'number', label: 'Số' },
                                      { value: 'boolean', label: 'Đúng/Sai' },
                                    ]}
                                    style={{ width: 120 }}
                                  />
                                </Form.Item>
                                <Form.Item {...field} name={[field.name, 'value']} rules={[{ required: true, message: 'Nhập giá trị' }]}>
                                  <Input placeholder="Giá trị" style={{ width: 220 }} />
                                </Form.Item>
                                <Button type="text" danger icon={<MinusCircleOutlined />} aria-label="Xóa điều kiện" onClick={() => remove(field.name)} />
                              </Space>
                            ))}
                            <Button type="dashed" onClick={() => add({ key: 'referenceItem', valueType: 'text' })} icon={<PlusOutlined />}>
                              Thêm điều kiện
                            </Button>
                          </Space>
                        )}
                      </Form.List>
                    </Form.Item>
                    <Space>
                      <Button
                        type="primary"
                        htmlType="submit"
                        icon={editingRule ? <EditOutlined /> : <PlusOutlined />}
                        loading={createRule.loading || updateRule.loading}
                      >
                        {editingRule ? 'Lưu thay đổi' : 'Thêm luật'}
                      </Button>
                      {editingRule ? <Button onClick={cancelEditingRule}>Hủy sửa</Button> : null}
                    </Space>
                  </Form>
                </Card>
                <Table<ConversionRule>
                  rowKey="id"
                  loading={rules.loading}
                  dataSource={rules.data ?? []}
                  scroll={{ x: 1100 }}
                  title={() => (
                    <Space>
                      <Typography.Text strong>Lọc theo năm học:</Typography.Text>
                      <Select
                        allowClear
                        value={selectedRuleYear}
                        placeholder="Tất cả năm học"
                        style={{ width: 220 }}
                        options={(years.data ?? []).map((year) => ({ value: year.id, label: year.name }))}
                        onChange={setSelectedRuleYear}
                      />
                    </Space>
                  )}
                  columns={[
                    { title: 'Mã', dataIndex: 'code' },
                    { title: 'Tên luật', dataIndex: 'label' },
                    { title: 'Loại', dataIndex: 'activityType' },
                    { title: 'Định mức', render: (_: unknown, record) => `${record.hours} ${record.unit ?? ''}` },
                    { title: 'Khoảng', render: (_: unknown, record) => `${record.minHours ?? '—'} – ${record.maxHours ?? '—'}` },
                    { title: 'Năm học', render: (_: unknown, record) => record.academicYear?.name ?? 'Mặc định' },
                    { title: 'Ưu tiên', dataIndex: 'priority' },
                    {
                      title: 'Thao tác',
                      key: 'actions',
                      render: (_: unknown, record) => (
                        <Space>
                          <Button icon={<EditOutlined />} onClick={() => startEditingRule(record)}>
                            Sửa
                          </Button>
                          <DeleteConversionRuleButton rule={record} onDeleted={refresh} />
                        </Space>
                      ),
                    },
                  ]}
                />
              </Space>
            ),
          },
        ]}
      />
    </Page>
  );
};
