import { useEffect, useState } from 'react';
import axios from 'axios';
import {
  Alert,
  Button,
  Descriptions,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Select,
  Space,
  Table,
  Tag,
  Typography,
  Upload,
  type UploadFile,
  type UploadProps,
} from 'antd';
import {
  DeleteOutlined,
  DownloadOutlined,
  EditOutlined,
  PlusOutlined,
  ReloadOutlined,
  UploadOutlined,
} from '@ant-design/icons';
import { ACTIVITY_TYPE, ROLE, STAFF_CATEGORY } from '@projectname/shared';
import { Page } from '@/components/ui';
import { useGlobal, useMessage } from '@/hooks';
import { downloadCsv } from '@/utils';
import {
  useAcademicYears,
  useCalculateDeclaration,
  useCreateDeclaration,
  useDeleteDeclaration,
  useConversionRules,
  useDeclarations,
  usePublicationSources,
  useReviewDeclaration,
  useSubmitDeclarationFeedback,
  useManagerAdjustDeclaration,
  useSubmitDeclaration,
  useUpdateDeclaration,
  type CreateDeclarationRequest,
  type Declaration,
  type ConversionRule,
  type DeclarationFeedbackRequest,
  type ManagerAdjustDeclarationRequest,
  type ReviewDeclarationRequest,
} from '@/services';

const activityOptions = [
  { value: ACTIVITY_TYPE.TEACHING, label: 'Giảng dạy' },
  { value: ACTIVITY_TYPE.RESEARCH, label: 'Nghiên cứu khoa học' },
  { value: ACTIVITY_TYPE.KNOWLEDGE_TRANSFER, label: 'Chuyển giao tri thức' },
  { value: ACTIVITY_TYPE.OTHER, label: 'Hoạt động khác' },
];

const statusColor: Record<string, string> = {
  DRAFT: 'default',
  SUBMITTED: 'blue',
  APPROVED: 'green',
  REJECTED: 'red',
};

const statusLabel: Record<string, string> = {
  DRAFT: 'Bản nháp',
  SUBMITTED: 'Đã gửi',
  APPROVED: 'Đã duyệt',
  REJECTED: 'Từ chối',
};

const formatHours = (value: number | null | undefined) =>
  value == null ? 'Chưa tính' : Number(value.toFixed(2)).toString();

const normalizePersonName = (value?: string | null) =>
  (value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\b(?:gs|pgs|ts|ths|dr|prof)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const personNameMatches = (accountName?: string | null, authorName?: string | null) => {
  const account = normalizePersonName(accountName);
  const author = normalizePersonName(authorName);
  if (!account || !author) return false;
  if (account === author || author.includes(account)) return true;
  return account.split(' ').sort().join(' ') === author.split(' ').sort().join(' ');
};

export const Declarations = () => {
  const { role, apiBaseUrl, token, user } = useGlobal();
  const toast = useMessage();
  const isManager = role === ROLE.Manager;
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingEvidenceName, setEditingEvidenceName] = useState<string | null>(null);
  const [evidenceFileList, setEvidenceFileList] = useState<UploadFile[]>([]);
  const [evidenceUploading, setEvidenceUploading] = useState(false);
  const [evidenceAnalyzing, setEvidenceAnalyzing] = useState(false);
  const [reviewing, setReviewing] = useState<Declaration | null>(null);
  const [feedbacking, setFeedbacking] = useState<Declaration | null>(null);
  const [rejecting, setRejecting] = useState(false);
  const [action, setAction] = useState<{ id: string; type: 'calculate' | 'submit' } | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [managerStatus, setManagerStatus] = useState<
    'ALL' | 'SUBMITTED' | 'APPROVED' | 'REJECTED' | 'FEEDBACK'
  >('SUBMITTED');
  const [selectedYearId, setSelectedYearId] = useState<string>();
  const [form] = Form.useForm<CreateDeclarationRequest>();
  const [reviewForm] = Form.useForm<ReviewDeclarationRequest>();
  const [feedbackForm] = Form.useForm<DeclarationFeedbackRequest>();
  const [managerAdjustForm] = Form.useForm<ManagerAdjustDeclarationRequest>();
  const declarations = useDeclarations({
    params: {
      ...(isManager ? { status: managerStatus === 'ALL' ? undefined : managerStatus } : {}),
      academicYearId: selectedYearId,
    },
  });
  const academicYears = useAcademicYears({ params: { activeOnly: false } });
  const sources = usePublicationSources();
  const conversionRules = useConversionRules({
    params: selectedYearId ? { academicYearId: selectedYearId } : undefined,
  });
  const watchedActivityType = Form.useWatch('activityType', form);
  const watchedSourceId = Form.useWatch('sourceId', form);
  const watchedUrl = Form.useWatch('url', form);
  const selectedSource = (sources.data ?? []).find((item) => item.id === watchedSourceId);
  const selectedAcademicYear =
    academicYears.data?.find((year) => year.id === selectedYearId) ??
    academicYears.data?.find((year) => year.isActive) ??
    academicYears.data?.[0];
  const availableConversionRules = (conversionRules.data ?? []).filter(
    (rule) =>
      rule.activityType === watchedActivityType &&
      (!rule.classificationId || rule.classificationId === selectedSource?.classificationId),
  );
  const teachingConversionRules = (conversionRules.data ?? []).filter(
    (rule) => rule.activityType === ACTIVITY_TYPE.TEACHING,
  );
  const fixedPublicationQuantity =
    watchedActivityType === ACTIVITY_TYPE.RESEARCH &&
    (Boolean(watchedUrl?.trim()) || evidenceFileList.length > 0);
  const visibleActivityOptions =
    user?.staffCategory === STAFF_CATEGORY.Researcher
      ? activityOptions.filter((item) => item.value === ACTIVITY_TYPE.RESEARCH)
      : [STAFF_CATEGORY.Lecturer, STAFF_CATEGORY.LecturerResearcher].includes(
            user?.staffCategory as any,
          )
        ? activityOptions.filter((item) =>
            [ACTIVITY_TYPE.RESEARCH, ACTIVITY_TYPE.TEACHING].includes(item.value as any),
          )
        : activityOptions;

  const closeEditor = () => {
    setOpen(false);
    setEditingId(null);
    setEditingEvidenceName(null);
    setEvidenceFileList([]);
    form.resetFields();
  };

  const handleSaved = async (declaration: Declaration) => {
    const file = evidenceFileList[0]?.originFileObj;
    if (file && form.getFieldValue('activityType') !== ACTIVITY_TYPE.TEACHING) {
      setEvidenceUploading(true);
      const body = new FormData();
      body.append('file', file);
      try {
        await axios.post(`${apiBaseUrl}/declarations/${declaration.id}/evidence`, body, {
          headers: { Authorization: `Bearer ${token}` },
        });
      } catch {
        setEditingId(declaration.id);
        toast.error('Bản kê khai đã lưu nhưng tải tệp chưa thành công. Vui lòng thử lưu lại.');
        declarations.fetchData();
        setEvidenceUploading(false);
        return;
      }
      setEvidenceUploading(false);
    }

    toast.success('Bản kê khai đã được lưu');
    closeEditor();
    declarations.fetchData();
  };

  const createDeclaration = useCreateDeclaration({
    showLoading: false,
    success: { message: null, action: ({ data }) => void handleSaved(data) },
  });
  const updateDeclaration = useUpdateDeclaration(editingId ?? '', {
    showLoading: false,
    success: { message: null, action: ({ data }) => void handleSaved(data) },
  });
  const calculateDeclaration = useCalculateDeclaration(action?.id ?? '', { showLoading: false });
  const submitDeclaration = useSubmitDeclaration(action?.id ?? '', { showLoading: false });
  const deleteDeclaration = useDeleteDeclaration(deletingId ?? '', { showLoading: false });
  const reviewDeclaration = useReviewDeclaration(reviewing?.id ?? '', {
    showLoading: false,
    success: {
      message: 'Đã cập nhật quyết định duyệt',
      action: () => {
        setReviewing(null);
        setRejecting(false);
        reviewForm.resetFields();
        declarations.fetchData();
      },
    },
  });
  const submitFeedback = useSubmitDeclarationFeedback(feedbacking?.id ?? '', {
    showLoading: false,
    success: {
      message: 'Đã gửi phản hồi cho quản lý',
      action: () => {
        setFeedbacking(null);
        feedbackForm.resetFields();
        declarations.fetchData();
      },
    },
  });
  const managerAdjust = useManagerAdjustDeclaration(reviewing?.id ?? '', {
    showLoading: false,
    success: {
      message: 'Đã cập nhật và xử lý phản hồi',
      action: () => {
        setReviewing(null);
        managerAdjustForm.resetFields();
        declarations.fetchData();
      },
    },
  });

  const loadData = () => {
    declarations.fetchData();
    academicYears.fetchData();
    conversionRules.fetchData();
    if (!isManager) {
      sources.fetchData();
    }
  };

  useEffect(() => {
    loadData();
  }, [isManager, managerStatus, selectedYearId]);

  useEffect(() => {
    if (!selectedYearId && academicYears.data?.length) {
      const activeYear = academicYears.data.find((year) => year.isActive) ?? academicYears.data[0];
      setSelectedYearId(activeYear.id);
    }
  }, [academicYears.data, selectedYearId]);

  useEffect(() => {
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
  }, [isManager, managerStatus, selectedYearId]);

  useEffect(() => {
    if (isManager || editingId || !selectedAcademicYear) return;
    form.setFieldsValue({ academicYearId: selectedAcademicYear.id });
  }, [selectedAcademicYear?.id, editingId, isManager]);

  useEffect(() => {
    if (!action) return;

    const request = action.type === 'calculate' ? calculateDeclaration : submitDeclaration;
    request.fetchData().finally(() => {
      setAction(null);
      declarations.fetchData();
    });
  }, [action]);

  useEffect(() => {
    if (!deletingId) return;

    deleteDeclaration
      .fetchData()
      .then(() => {
        toast.success('Đã xóa bản kê khai');
      })
      .catch(() => {
        toast.error('Không thể xóa bản kê khai');
      })
      .finally(() => {
        setDeletingId(null);
        declarations.fetchData();
      });
  }, [deletingId]);

  const persistDeclaration = (values: CreateDeclarationRequest) => {
    if (editingId) {
      updateDeclaration.fetchData({ data: values });
    } else {
      createDeclaration.fetchData({ data: values });
    }
  };

  const handleSave = async (values: CreateDeclarationRequest) => {
    if (
      values.activityType === ACTIVITY_TYPE.RESEARCH &&
      !values.authors?.some((author) => personNameMatches(user?.name, author.authorName))
    ) {
      toast.error('Tên tác giả phải trùng với tên tài khoản của người kê khai');
      return;
    }
    try {
      const response = await axios.get(`${apiBaseUrl}/declarations/duplicate-check`, {
        headers: { Authorization: `Bearer ${token}` },
        params: {
          name: values.name,
          doi: values.doi,
          url: values.url,
          academicYearId: values.academicYearId,
          excludeId: editingId ?? undefined,
        },
      });
      const duplicateResult = response.data?.data ?? response.data;
      if (duplicateResult?.hasDuplicates) {
        const firstMatch = duplicateResult.matches?.[0];
        Modal.confirm({
          title: 'Phát hiện kê khai có thể bị trùng',
          content: `Đã có bản ghi “${firstMatch?.name ?? 'cùng thông tin'}” trong năm học này. Bạn vẫn muốn lưu bản kê khai?`,
          okText: 'Vẫn lưu',
          cancelText: 'Kiểm tra lại',
          onOk: () => persistDeclaration(values),
        });
        return;
      }
    } catch {
      // Duplicate checking is advisory; saving remains available if the check service is unavailable.
    }
    persistDeclaration(values);
  };

  const handleCalculate = async (record: Declaration) => {
    setAction({ id: record.id, type: 'calculate' });
  };

  const handleSubmit = async (record: Declaration) => {
    setAction({ id: record.id, type: 'submit' });
  };

  const handleEdit = (record: Declaration) => {
    setEditingId(record.id);
    setEditingEvidenceName(
      record.hasEvidence ? (record.evidenceOriginalName ?? 'Minh chứng PDF') : null,
    );
    setEvidenceFileList([]);
    form.setFieldsValue({
      activityType: record.activityType,
      name: record.name,
      academicYearId: record.academicYearId,
      sourceId: record.sourceId ?? undefined,
      conversionRuleCode: record.conversionRuleCode ?? undefined,
      quantity: record.quantity ?? 1,
      url: record.url ?? undefined,
      publicationYear: record.publicationYear ?? undefined,
      doi: record.doi ?? undefined,
      authors: record.authors?.map((author) => ({
        authorName: author.authorName,
        roleType: author.roleType as 'MAIN_AUTHOR' | 'CO_AUTHOR',
        allocationPercentage: author.allocationPercentage ?? undefined,
      })),
    });
    setOpen(true);
  };

  const applyEvidenceMetadata = (metadata: any) => {
    const current = form.getFieldsValue();
    const fields: Partial<CreateDeclarationRequest> = {};
    if (!current.activityType && metadata.activity_type) {
      fields.activityType = metadata.activity_type as CreateDeclarationRequest['activityType'];
    }
    if (!current.name && metadata.title) fields.name = metadata.title;
    if (!current.publicationYear && metadata.publication_year) {
      fields.publicationYear = metadata.publication_year;
    }
    if (!current.doi && metadata.doi) fields.doi = metadata.doi;
    if (!current.conversionRuleCode && metadata.suggested_rule_code) {
      fields.conversionRuleCode = metadata.suggested_rule_code;
    }
    if (metadata.activity_type === ACTIVITY_TYPE.RESEARCH || metadata.publication_item_code) {
      fields.quantity = 1;
    }
    if (!current.authors?.length && Array.isArray(metadata.authors) && metadata.authors.length) {
      fields.authors = metadata.authors.map((author: string, index: number) => ({
        authorName: author,
        roleType: index === 0 ? 'MAIN_AUTHOR' : 'CO_AUTHOR',
      }));
    }
    if (!current.sourceId && metadata.source_name) {
      const normalizedSource = String(metadata.source_name).toLowerCase();
      const source = (sources.data ?? []).find((item) => {
        const candidate = item.name.toLowerCase();
        return (
          candidate === normalizedSource ||
          candidate.includes(normalizedSource) ||
          normalizedSource.includes(candidate)
        );
      });
      if (source) {
        fields.sourceId = source.id;
        if (!current.conversionRuleCode && !metadata.suggested_rule_code && source.quartile) {
          fields.conversionRuleCode = `RESEARCH_ARTICLE_WOS_SCOPUS_${source.quartile}`;
        }
      }
    }
    form.setFieldsValue(fields);
    return fields;
  };

  const handleEvidenceChange: UploadProps['onChange'] = async ({ fileList }) => {
    setEvidenceFileList(fileList.slice(-1));
    const file = fileList[fileList.length - 1]?.originFileObj;
    if (!file) return;

    setEvidenceAnalyzing(true);
    try {
      const body = new FormData();
      body.append('file', file);
      const response = await axios.post(`${apiBaseUrl}/declarations/analyze-evidence`, body, {
        headers: { Authorization: `Bearer ${token}` },
        timeout: 120_000,
      });
      let metadata = response.data?.data ?? response.data;
      if (metadata?.doi) {
        try {
          const doiResponse = await axios.post(
            `${apiBaseUrl}/declarations/metadata-from-url`,
            { url: `https://doi.org/${metadata.doi}` },
            { headers: { Authorization: `Bearer ${token}` }, timeout: 30_000 },
          );
          metadata = { ...metadata, ...(doiResponse.data?.data ?? doiResponse.data) };
        } catch {
          // Keep the fields extracted directly from the PDF when DOI metadata is unavailable.
        }
      }
      const fields = applyEvidenceMetadata(metadata);
      const filledCount = Object.keys(fields).filter((key) => key !== 'quantity').length;
      const modelSummary = [
        metadata.language ? `Ngôn ngữ: ${metadata.language}` : '',
        metadata.document_label ? `Loại tài liệu: ${metadata.document_label}` : '',
      ]
        .filter(Boolean)
        .join(' · ');
      if (filledCount) {
        toast.success(
          `Đã tự điền ${filledCount} trường từ PDF${modelSummary ? ` (${modelSummary})` : ''}`,
        );
      } else {
        toast.warning('Đã đọc PDF nhưng chưa tìm thấy thông tin có thể tự điền');
      }
    } catch (error) {
      const detail = axios.isAxiosError(error)
        ? error.response?.data?.message || error.response?.data?.detail
        : undefined;
      toast.error(
        detail ? `Không thể phân tích PDF: ${detail}` : 'Không thể phân tích PDF minh chứng',
      );
    } finally {
      setEvidenceAnalyzing(false);
    }
  };

  const downloadEvidence = async (record: Declaration) => {
    try {
      const response = await axios.get(`${apiBaseUrl}/declarations/${record.id}/evidence`, {
        headers: { Authorization: `Bearer ${token}` },
        responseType: 'blob',
      });
      const objectUrl = URL.createObjectURL(response.data);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = record.evidenceOriginalName ?? 'evidence.pdf';
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch {
      toast.error('Không thể tải tệp minh chứng');
    }
  };

  const exportDeclarations = () => {
    downloadCsv(
      `ke-khai-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Tên hoạt động', 'Loại hoạt động', 'Trạng thái', 'Giờ quy đổi', 'Năm học', 'DOI', 'URL'],
      (declarations.data ?? []).map((record) => [
        record.name,
        activityOptions.find((item) => item.value === record.activityType)?.label ??
          record.activityType,
        statusLabel[record.status] ?? record.status,
        record.calculatedHours ?? '',
        record.academicYear?.name ?? '',
        record.doi ?? '',
        record.url ?? '',
      ]),
    );
  };

  const openCreate = () => {
    setEditingId(null);
    setEditingEvidenceName(null);
    setEvidenceFileList([]);
    form.resetFields();
    form.setFieldsValue({
      quantity: 1,
      academicYearId: selectedAcademicYear?.id,
    });
    setOpen(true);
  };

  const saving =
    createDeclaration.loading ||
    updateDeclaration.loading ||
    evidenceUploading ||
    evidenceAnalyzing;

  const handlePublicationUrlBlur = async () => {
    const url = form.getFieldValue('url')?.trim();
    if (!url || !/^https?:\/\//i.test(url)) return;
    try {
      const response = await axios.post(
        `${apiBaseUrl}/declarations/metadata-from-url`,
        { url },
        { headers: { Authorization: `Bearer ${token}` } },
      );
      const metadata = response.data?.data ?? response.data;
      if (!metadata) return;
      const current = form.getFieldsValue();
      const fields: Partial<CreateDeclarationRequest> = {};
      if (!current.activityType && metadata.activity_type) {
        fields.activityType = metadata.activity_type as CreateDeclarationRequest['activityType'];
      }
      if (!current.name && metadata.title) fields.name = metadata.title;
      if (!current.publicationYear && metadata.publication_year) {
        fields.publicationYear = metadata.publication_year;
      }
      if (!current.doi && metadata.doi) fields.doi = metadata.doi;
      if (!current.conversionRuleCode && metadata.suggested_rule_code) {
        fields.conversionRuleCode = metadata.suggested_rule_code;
      }
      if (metadata.activity_type === ACTIVITY_TYPE.RESEARCH || metadata.publication_item_code) {
        fields.quantity = 1;
      }
      if (!current.authors?.length && Array.isArray(metadata.authors) && metadata.authors.length) {
        fields.authors = metadata.authors.map((author: string, index: number) => ({
          authorName: author,
          roleType: index === 0 ? 'MAIN_AUTHOR' : 'CO_AUTHOR',
        }));
      }
      if (!current.sourceId && metadata.source_name) {
        const sourceMatches = (sources.data ?? []).filter(
          (item) => item.name.toLowerCase() === String(metadata.source_name).toLowerCase(),
        );
        const source =
          sourceMatches.find((item) => item.quartile === metadata.quartile) || sourceMatches[0];
        if (source) {
          fields.sourceId = source.id;
          if (!current.conversionRuleCode && !metadata.suggested_rule_code && source.quartile) {
            fields.conversionRuleCode = `RESEARCH_ARTICLE_WOS_SCOPUS_${source.quartile}`;
          }
        }
      }
      form.setFieldsValue(fields);
      const item = metadata.publication_item_code
        ? ` Mục tham chiếu: ${metadata.publication_item_code}${metadata.publication_item_label ? ` - ${metadata.publication_item_label}` : ''}.`
        : '';
      const quartile = metadata.quartile ? ` Quartile: ${metadata.quartile}.` : '';
      const modelSummary = [
        metadata.language ? `Ngôn ngữ: ${metadata.language}` : '',
        metadata.document_label ? `Loại tài liệu: ${metadata.document_label}` : '',
      ]
        .filter(Boolean)
        .join(' · ');
      if (metadata.quartile_status && metadata.quartile_status !== 'verified') {
        toast.warning(
          `Đã lấy metadata${metadata.issn ? ` (ISSN ${metadata.issn})` : ''}, nhưng chưa xác minh được Quartile từ cơ sở dữ liệu xếp hạng.`,
        );
      } else {
        toast.success(
          `Đã tự động lấy thông tin từ liên kết bài báo.${quartile}${item}${modelSummary ? ` ${modelSummary}.` : ''}`,
        );
      }
    } catch (error) {
      const detail = axios.isAxiosError(error)
        ? error.response?.data?.message || error.response?.data?.detail
        : undefined;
      toast.error(
        detail ? `Không thể lấy metadata: ${detail}` : 'Không thể lấy metadata từ liên kết này',
      );
    }
  };

  const handleApprove = () => {
    reviewDeclaration.fetchData({ data: { decision: 'APPROVED' } });
  };

  const handleReject = (values: ReviewDeclarationRequest) => {
    reviewDeclaration.fetchData({
      data: { decision: 'REJECTED', reason: values.reason?.trim() },
    });
  };

  const handleFeedback = (values: DeclarationFeedbackRequest) => {
    submitFeedback.fetchData({ data: { message: values.message.trim() } });
  };

  const openManagerAdjustment = (record: Declaration) => {
    setReviewing(record);
    setRejecting(false);
    managerAdjustForm.setFieldsValue({
      name: record.name,
      quantity: record.quantity ?? 1,
      conversionRuleCode: record.conversionRuleCode ?? undefined,
      response: record.managerResponse ?? '',
    });
  };

  const handleManagerAdjustment = (values: ManagerAdjustDeclarationRequest) => {
    managerAdjust.fetchData({
      data: {
        ...values,
        name: values.name?.trim(),
        response: values.response.trim(),
      },
    });
  };

  const closeReview = () => {
    setReviewing(null);
    setRejecting(false);
    reviewForm.resetFields();
    managerAdjustForm.resetFields();
  };

  return (
    <Page
      title={isManager ? 'Duyệt kê khai' : 'Kê khai hoạt động'}
      actions={
        <Space wrap>
          <Button title="Làm mới trạng thái" icon={<ReloadOutlined />} onClick={loadData} />
          <Button icon={<DownloadOutlined />} onClick={exportDeclarations}>
            Xuất báo cáo
          </Button>
          <Select
            value={selectedYearId}
            loading={academicYears.loading}
            placeholder="Chọn năm học"
            style={{ width: 170 }}
            options={(academicYears.data ?? []).map((year) => ({
              label: year.name,
              value: year.id,
            }))}
            onChange={(value) => {
              setReviewing(null);
              setSelectedYearId(value);
            }}
          />
          {isManager ? (
            <Select
              value={managerStatus}
              style={{ width: 170 }}
              onChange={setManagerStatus}
              options={[
                { value: 'SUBMITTED', label: 'Chờ kiểm tra' },
                { value: 'FEEDBACK', label: 'Có phản hồi' },
                { value: 'ALL', label: 'Tất cả hồ sơ' },
                { value: 'APPROVED', label: 'Đã duyệt' },
                { value: 'REJECTED', label: 'Từ chối' },
              ]}
            />
          ) : null}
          {!isManager ? (
            <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
              Tạo kê khai
            </Button>
          ) : null}
        </Space>
      }
    >
      {isManager ? (
        <Typography.Paragraph type="secondary">
          Hồ sơ đã gửi từ cán bộ trong đơn vị của bạn.
        </Typography.Paragraph>
      ) : null}
      <Table<Declaration>
        rowKey="id"
        loading={declarations.loading}
        dataSource={declarations.data ?? []}
        columns={[
          ...(isManager
            ? [
                {
                  title: 'Người kê khai',
                  key: 'submitter',
                  render: (_: unknown, record: Declaration) => (
                    <Space direction="vertical" size={0}>
                      <Typography.Text>{record.user?.name ?? 'Không rõ'}</Typography.Text>
                      <Typography.Text type="secondary">{record.user?.email}</Typography.Text>
                    </Space>
                  ),
                },
              ]
            : []),
          { title: 'Tên hoạt động', dataIndex: 'name', key: 'name' },
          {
            title: 'Loại',
            dataIndex: 'activityType',
            key: 'activityType',
            render: (value: string) =>
              visibleActivityOptions.find((item) => item.value === value)?.label ?? value,
          },
          {
            title: 'Trạng thái duyệt',
            dataIndex: 'status',
            key: 'status',
            render: (value: string) => (
              <Tag color={statusColor[value]}>{statusLabel[value] ?? value}</Tag>
            ),
          },
          {
            title: 'Giờ quy đổi',
            dataIndex: 'calculatedHours',
            key: 'calculatedHours',
            render: (value: number | null) => formatHours(value),
          },
          {
            title: 'Phân tích minh chứng',
            key: 'ai',
            render: (_: unknown, record: Declaration) =>
              record.aiConfidence == null ? (
                <Tag>Chưa phân tích</Tag>
              ) : (
                <Tag color={record.aiRawResult?.needs_review ? 'orange' : 'green'}>
                  {record.aiRawResult?.needs_review ? 'Cần kiểm tra' : 'Đã phân tích'} (
                  {Math.round(record.aiConfidence * 100)}%)
                </Tag>
              ),
          },
          {
            title: 'Thao tác',
            key: 'actions',
            render: (_: unknown, record: Declaration) =>
              isManager ? (
                record.feedbackStatus === 'OPEN' ? (
                  <Button size="small" type="primary" onClick={() => openManagerAdjustment(record)}>
                    Xử lý phản hồi
                  </Button>
                ) : record.status === 'SUBMITTED' ? (
                  <Button size="small" type="primary" onClick={() => setReviewing(record)}>
                    Xem xét
                  </Button>
                ) : (
                  <Tag color={statusColor[record.status]}>
                    {statusLabel[record.status] ?? 'Đã xử lý'}
                  </Tag>
                )
              ) : (
                <Space>
                  {record.status === 'DRAFT' || record.status === 'REJECTED' ? (
                    <Button size="small" icon={<EditOutlined />} onClick={() => handleEdit(record)}>
                      Sửa
                    </Button>
                  ) : null}
                  {record.activityType === ACTIVITY_TYPE.TEACHING &&
                  record.status === 'APPROVED' ? (
                    record.feedbackStatus === 'OPEN' ? (
                      <Tag color="orange">Đã gửi phản hồi</Tag>
                    ) : record.feedbackStatus === 'RESOLVED' ? (
                      <Tag color="green">Đã xử lý phản hồi</Tag>
                    ) : (
                      <Button size="small" onClick={() => setFeedbacking(record)}>
                        Phản hồi
                      </Button>
                    )
                  ) : null}
                  {record.status === 'DRAFT' || record.status === 'REJECTED' ? (
                    <Popconfirm
                      title="Xóa bản kê khai?"
                      description="Thao tác này không thể hoàn tác."
                      okText="Xóa"
                      cancelText="Hủy"
                      onConfirm={() => setDeletingId(record.id)}
                    >
                      <Button
                        size="small"
                        danger
                        loading={deletingId === record.id}
                        icon={<DeleteOutlined />}
                      >
                        Xóa
                      </Button>
                    </Popconfirm>
                  ) : null}
                  {record.hasEvidence ? (
                    <Button
                      size="small"
                      icon={<DownloadOutlined />}
                      onClick={() => downloadEvidence(record)}
                    >
                      PDF
                    </Button>
                  ) : null}
                  <Button size="small" onClick={() => handleCalculate(record)}>
                    Tính giờ
                  </Button>
                  {record.status === 'DRAFT' || record.status === 'REJECTED' ? (
                    <Button size="small" type="primary" onClick={() => handleSubmit(record)}>
                      Gửi duyệt
                    </Button>
                  ) : null}
                </Space>
              ),
          },
        ]}
      />

      {!isManager ? (
        <Modal
          title={editingId ? 'Chỉnh sửa bản kê khai' : 'Tạo bản kê khai'}
          open={open}
          okText={editingId ? 'Lưu thay đổi' : 'Lưu bản nháp'}
          cancelText="Hủy"
          confirmLoading={saving}
          onCancel={closeEditor}
          onOk={() => form.submit()}
        >
          <Form form={form} layout="vertical" onFinish={handleSave}>
            <Form.Item name="activityType" label="Loại hoạt động" rules={[{ required: true }]}>
              <Select
                options={visibleActivityOptions}
                placeholder="Chọn loại hoạt động"
                onChange={(value) => {
                  form.setFieldsValue({ conversionRuleCode: undefined, quantity: 1 });
                  if (value !== ACTIVITY_TYPE.RESEARCH) {
                    form.setFieldsValue({
                      publicationYear: undefined,
                      doi: undefined,
                      authors: [],
                    });
                  }
                }}
              />
            </Form.Item>
            <Form.Item name="conversionRuleCode" label="Quy tắc quy đổi">
              <Select
                showSearch
                optionFilterProp="label"
                loading={conversionRules.loading}
                placeholder="Tự động điền từ liên kết hoặc tệp minh chứng nếu có"
                options={availableConversionRules.map((rule: ConversionRule) => ({
                  value: rule.code ?? rule.id,
                  label: `${rule.label ?? rule.code ?? 'Quy tắc'}${rule.classification?.name ? ` (${rule.classification.name})` : ''} · ${rule.minHours != null || rule.maxHours != null ? `${rule.minHours ?? rule.hours}–${rule.maxHours ?? rule.hours}` : rule.hours} giờ${rule.unit ? `/${rule.unit}` : ''}`,
                }))}
              />
            </Form.Item>
            <Form.Item
              name="quantity"
              label="Số lượng"
              rules={[{ required: true, message: 'Nhập số lượng' }]}
              extra={
                fixedPublicationQuantity
                  ? 'Ấn phẩm khoa học từ link/PDF luôn có số lượng cố định là 1.'
                  : availableConversionRules.length
                    ? 'Giờ quy đổi = định mức của rule × số lượng.'
                    : 'Chưa có rule cho loại hoạt động này.'
              }
            >
              <InputNumber
                min={fixedPublicationQuantity ? 1 : 0.01}
                max={fixedPublicationQuantity ? 1 : undefined}
                precision={fixedPublicationQuantity ? 0 : 2}
                disabled={fixedPublicationQuantity}
                style={{ width: '100%' }}
              />
            </Form.Item>
            <Form.Item name="name" label="Tên hoạt động / bài nghiên cứu">
              <Input placeholder="Tự động lấy từ URL nếu để trống" />
            </Form.Item>
            <Form.Item name="academicYearId" hidden rules={[{ required: true }]} />
            <Form.Item name="sourceId" label="Nguồn công bố">
              <Select
                allowClear
                placeholder="Chọn nếu là hoạt động nghiên cứu"
                onChange={() => form.setFieldsValue({ conversionRuleCode: undefined })}
                options={(sources.data ?? []).map((source) => ({
                  value: source.id,
                  label: `${source.name} - ${source.classification?.name ?? ''}${source.quartile ? ` · ${source.quartile}` : ''}`,
                }))}
              />
            </Form.Item>
            <Form.Item name="url" label="URL minh chứng">
              <Input
                placeholder="https://... (rời ô để tự lấy metadata)"
                onBlur={handlePublicationUrlBlur}
              />
            </Form.Item>
            {editingEvidenceName ? (
              <Form.Item label="Tệp minh chứng hiện tại">
                <Space>
                  <Typography.Text>{editingEvidenceName}</Typography.Text>
                  {editingId ? (
                    <Button
                      size="small"
                      icon={<DownloadOutlined />}
                      onClick={() =>
                        downloadEvidence({
                          id: editingId,
                          evidenceOriginalName: editingEvidenceName,
                        } as Declaration)
                      }
                    >
                      Tải PDF
                    </Button>
                  ) : null}
                </Space>
              </Form.Item>
            ) : null}
            <Form.Item
              noStyle
              shouldUpdate={(previous, current) => previous.activityType !== current.activityType}
            >
              {({ getFieldValue }) =>
                getFieldValue('activityType') === ACTIVITY_TYPE.TEACHING ? (
                  <Alert
                    type="info"
                    showIcon
                    message="Phân công giảng dạy do quản lý nhập từ file tổng hợp"
                    description="Bạn không cần tải file phân công riêng. Kết quả sẽ xuất hiện trong danh sách sau khi quản lý xử lý file."
                    style={{ marginBottom: 16 }}
                  />
                ) : (
                  <Form.Item label="Tệp minh chứng PDF">
                    <Upload
                      accept=".pdf,application/pdf"
                      maxCount={1}
                      fileList={evidenceFileList}
                      beforeUpload={() => false}
                      onChange={handleEvidenceChange}
                      onRemove={() => {
                        setEvidenceFileList([]);
                        return true;
                      }}
                    >
                      <Button icon={<UploadOutlined />} loading={evidenceAnalyzing}>
                        Chọn PDF
                      </Button>
                    </Upload>
                  </Form.Item>
                )
              }
            </Form.Item>
            <Form.Item
              noStyle
              shouldUpdate={(previous, current) => previous.activityType !== current.activityType}
            >
              {({ getFieldValue }) =>
                getFieldValue('activityType') === ACTIVITY_TYPE.RESEARCH ? (
                  <>
                    <Form.Item name="publicationYear" label="Năm xuất bản" preserve={false}>
                      <InputNumber min={1900} max={2100} precision={0} style={{ width: '100%' }} />
                    </Form.Item>
                    <Form.Item name="doi" label="DOI" preserve={false}>
                      <Input placeholder="10.xxxx/..." />
                    </Form.Item>
                    <Form.List
                      name="authors"
                      rules={[
                        {
                          validator: async (
                            _,
                            authors: CreateDeclarationRequest['authors'] = [],
                          ) => {
                            const specified = authors.filter(
                              (author) => author?.allocationPercentage != null,
                            );
                            if (!specified.length) return;
                            if (specified.length !== authors.length) {
                              throw new Error(
                                'Nhập tỷ lệ cho tất cả tác giả hoặc để trống toàn bộ',
                              );
                            }
                            const total = specified.reduce(
                              (sum, author) => sum + (author.allocationPercentage ?? 0),
                              0,
                            );
                            if (Math.abs(total - 100) > 0.01) {
                              throw new Error('Tổng tỷ lệ đóng góp phải bằng 100%');
                            }
                          },
                        },
                      ]}
                    >
                      {(fields, { add, remove }, { errors }) => (
                        <div>
                          <Typography.Text strong>Tác giả và tỷ lệ đóng góp</Typography.Text>
                          {fields.map(({ key, name, ...restField }) => (
                            <Space
                              key={key}
                              align="baseline"
                              wrap
                              style={{ display: 'flex', marginTop: 8 }}
                            >
                              <Form.Item
                                {...restField}
                                name={[name, 'authorName']}
                                rules={[{ required: true, message: 'Nhập tên tác giả' }]}
                              >
                                <Input placeholder="Tên tác giả" />
                              </Form.Item>
                              <Form.Item
                                {...restField}
                                name={[name, 'roleType']}
                                rules={[{ required: true, message: 'Chọn vai trò' }]}
                              >
                                <Select
                                  placeholder="Vai trò"
                                  style={{ width: 150 }}
                                  options={[
                                    { value: 'MAIN_AUTHOR', label: 'Tác giả chính' },
                                    { value: 'CO_AUTHOR', label: 'Đồng tác giả' },
                                    { value: 'AUTHOR', label: 'Tác giả sách' },
                                    { value: 'EDITOR', label: 'Chủ biên' },
                                    { value: 'CO_EDITOR', label: 'Đồng chủ biên' },
                                  ]}
                                />
                              </Form.Item>
                              <Form.Item {...restField} name={[name, 'allocationPercentage']}>
                                <InputNumber
                                  min={0}
                                  max={100}
                                  precision={2}
                                  placeholder="Tự động"
                                  addonAfter="%"
                                  style={{ width: 130 }}
                                />
                              </Form.Item>
                              <Button
                                danger
                                type="text"
                                aria-label="Xóa tác giả"
                                icon={<DeleteOutlined />}
                                onClick={() => remove(name)}
                              />
                            </Space>
                          ))}
                          <Form.ErrorList errors={errors} />
                          <Button
                            type="dashed"
                            icon={<PlusOutlined />}
                            onClick={() => add({ roleType: 'CO_AUTHOR' })}
                          >
                            Thêm tác giả
                          </Button>
                        </div>
                      )}
                    </Form.List>
                  </>
                ) : null
              }
            </Form.Item>
            <Typography.Text type="secondary">
              Bản nháp sẽ được tính giờ sau khi bạn bấm “Tính giờ”.
            </Typography.Text>
          </Form>
        </Modal>
      ) : null}

      {!isManager ? (
        <Modal
          title="Phản hồi bản phân công"
          open={!!feedbacking}
          width={620}
          okText="Gửi phản hồi"
          cancelText="Hủy"
          confirmLoading={submitFeedback.loading}
          onCancel={() => {
            setFeedbacking(null);
            feedbackForm.resetFields();
          }}
          onOk={() => feedbackForm.submit()}
        >
          {feedbacking ? (
            <Space direction="vertical" size="middle" style={{ width: '100%' }}>
              <Descriptions column={1} bordered size="small">
                <Descriptions.Item label="Hoạt động">{feedbacking.name}</Descriptions.Item>
                <Descriptions.Item label="Giờ hiện tại">
                  {formatHours(feedbacking.calculatedHours)}
                </Descriptions.Item>
                <Descriptions.Item label="Trạng thái">
                  <Tag color="green">Đã duyệt</Tag>
                </Descriptions.Item>
              </Descriptions>
              {feedbacking.managerResponse ? (
                <Alert
                  type="success"
                  message="Phản hồi gần nhất của quản lý"
                  description={feedbacking.managerResponse}
                />
              ) : null}
              <Form form={feedbackForm} layout="vertical" onFinish={handleFeedback}>
                <Form.Item
                  name="message"
                  label="Nội dung phản hồi"
                  rules={[
                    {
                      required: true,
                      whitespace: true,
                      message: 'Vui lòng nhập nội dung phản hồi',
                    },
                    { min: 3, message: 'Nội dung phản hồi cần ít nhất 3 ký tự' },
                  ]}
                >
                  <Input.TextArea
                    rows={5}
                    maxLength={2000}
                    showCount
                    placeholder="Mô tả nội dung chưa chính xác và đề xuất điều chỉnh"
                  />
                </Form.Item>
              </Form>
            </Space>
          ) : null}
        </Modal>
      ) : null}

      <Modal
        title={
          reviewing?.feedbackStatus === 'OPEN' ? 'Xử lý phản hồi phân công' : 'Xem xét kê khai'
        }
        open={isManager && !!reviewing}
        width={720}
        onCancel={closeReview}
        footer={
          reviewing?.feedbackStatus === 'OPEN' ? (
            <Space>
              <Button onClick={closeReview}>Đóng</Button>
              <Button
                type="primary"
                loading={managerAdjust.loading}
                onClick={() => managerAdjustForm.submit()}
              >
                Lưu thay đổi và phản hồi
              </Button>
            </Space>
          ) : (
            <Space>
              <Button onClick={closeReview}>Đóng</Button>
              {rejecting ? (
                <>
                  <Button onClick={() => setRejecting(false)}>Quay lại</Button>
                  <Button
                    danger
                    type="primary"
                    loading={reviewDeclaration.loading}
                    onClick={() => reviewForm.submit()}
                  >
                    Từ chối kê khai
                  </Button>
                </>
              ) : (
                <>
                  <Button danger onClick={() => setRejecting(true)}>
                    Từ chối
                  </Button>
                  <Button
                    type="primary"
                    loading={reviewDeclaration.loading}
                    onClick={handleApprove}
                  >
                    Phê duyệt
                  </Button>
                </>
              )}
            </Space>
          )
        }
      >
        {reviewing ? (
          <Space direction="vertical" size="large" style={{ width: '100%' }}>
            <Descriptions column={1} bordered size="small">
              <Descriptions.Item label="Người kê khai">
                {reviewing.user?.name ?? 'Không rõ'} ({reviewing.user?.email ?? 'Không có email'})
              </Descriptions.Item>
              <Descriptions.Item label="Hoạt động">{reviewing.name}</Descriptions.Item>
              <Descriptions.Item label="Loại hoạt động">
                {activityOptions.find((item) => item.value === reviewing.activityType)?.label ??
                  reviewing.activityType}
              </Descriptions.Item>
              <Descriptions.Item label="Năm học">
                {reviewing.academicYear?.name ?? 'Chưa xác định'}
              </Descriptions.Item>
              <Descriptions.Item label="Năm xuất bản">
                {reviewing.publicationYear ?? 'Chưa cập nhật'}
              </Descriptions.Item>
              <Descriptions.Item label="DOI">{reviewing.doi ?? 'Chưa cập nhật'}</Descriptions.Item>
              <Descriptions.Item label="Nguồn công bố">
                {reviewing.source
                  ? `${reviewing.source.name} - ${reviewing.source.classification?.name ?? ''}`
                  : 'Không áp dụng'}
              </Descriptions.Item>
              <Descriptions.Item label="Giờ quy đổi">
                {formatHours(reviewing.calculatedHours)}
              </Descriptions.Item>
              <Descriptions.Item label="Minh chứng">
                <Space wrap>
                  {reviewing.url ? (
                    <Typography.Link href={reviewing.url} target="_blank" rel="noreferrer">
                      Mở liên kết minh chứng
                    </Typography.Link>
                  ) : null}
                  {reviewing.hasEvidence ? (
                    <Button
                      size="small"
                      icon={<DownloadOutlined />}
                      onClick={() => downloadEvidence(reviewing)}
                    >
                      {reviewing.evidenceOriginalName ?? 'Tải PDF'}
                    </Button>
                  ) : null}
                  {!reviewing.url && !reviewing.hasEvidence ? 'Chưa có minh chứng' : null}
                </Space>
              </Descriptions.Item>
            </Descriptions>
            {reviewing.staffFeedback ? (
              <Alert
                type="warning"
                showIcon
                message="Phản hồi của giảng viên"
                description={reviewing.staffFeedback}
              />
            ) : null}
            {reviewing.managerResponse ? (
              <Alert
                type="success"
                showIcon
                message="Phản hồi của quản lý"
                description={reviewing.managerResponse}
              />
            ) : null}
            {reviewing.feedbackStatus === 'OPEN' ? (
              <Form form={managerAdjustForm} layout="vertical" onFinish={handleManagerAdjustment}>
                <Form.Item name="name" label="Tên hoạt động">
                  <Input maxLength={500} />
                </Form.Item>
                <Form.Item
                  name="quantity"
                  label="Số lượng"
                  rules={[{ required: true, message: 'Vui lòng nhập số lượng' }]}
                >
                  <InputNumber min={0.01} precision={2} style={{ width: '100%' }} />
                </Form.Item>
                <Form.Item name="conversionRuleCode" label="Quy tắc quy đổi">
                  <Select
                    showSearch
                    optionFilterProp="label"
                    loading={conversionRules.loading}
                    placeholder="Chọn quy tắc giảng dạy"
                    options={teachingConversionRules.map((rule: ConversionRule) => ({
                      value: rule.code ?? rule.id,
                      label: `${rule.label ?? rule.code ?? 'Quy tắc'} · ${rule.minHours != null || rule.maxHours != null ? `${rule.minHours ?? rule.hours}–${rule.maxHours ?? rule.hours}` : rule.hours} giờ${rule.unit ? `/${rule.unit}` : ''}`,
                    }))}
                  />
                </Form.Item>
                <Form.Item
                  name="response"
                  label="Nội dung trả lời giảng viên"
                  rules={[
                    { required: true, whitespace: true, message: 'Vui lòng nhập nội dung trả lời' },
                    { min: 3, message: 'Nội dung trả lời cần ít nhất 3 ký tự' },
                  ]}
                >
                  <Input.TextArea
                    rows={4}
                    maxLength={2000}
                    showCount
                    placeholder="Giải thích thay đổi hoặc lý do giữ nguyên kết quả"
                  />
                </Form.Item>
              </Form>
            ) : null}
            {reviewing.authors?.length ? (
              <div>
                <Typography.Text strong>Tác giả và phân bổ</Typography.Text>
                <Table
                  rowKey="id"
                  size="small"
                  pagination={false}
                  dataSource={reviewing.authors}
                  columns={[
                    { title: 'Tác giả', dataIndex: 'authorName', key: 'authorName' },
                    { title: 'Vai trò', dataIndex: 'roleType', key: 'roleType' },
                    {
                      title: 'Tỷ lệ',
                      dataIndex: 'allocationPercentage',
                      key: 'allocationPercentage',
                      render: (value: number | null | undefined) =>
                        value == null ? '—' : `${value}%`,
                    },
                    {
                      title: 'Giờ phân bổ',
                      dataIndex: 'allocatedHours',
                      key: 'allocatedHours',
                      render: (value: number | null) => value ?? '—',
                    },
                  ]}
                />
              </div>
            ) : null}
            {rejecting ? (
              <Form form={reviewForm} layout="vertical" onFinish={handleReject}>
                <Form.Item
                  name="reason"
                  label="Lý do từ chối"
                  rules={[
                    { required: true, whitespace: true, message: 'Vui lòng nhập lý do từ chối' },
                  ]}
                >
                  <Input.TextArea rows={4} maxLength={1000} showCount />
                </Form.Item>
              </Form>
            ) : null}
          </Space>
        ) : null}
      </Modal>
    </Page>
  );
};
