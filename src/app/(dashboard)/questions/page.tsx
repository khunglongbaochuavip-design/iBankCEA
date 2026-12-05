'use client';
import React, { useEffect, useState } from 'react';
import {
  Table, Button, Tag, Space, Input, Select, Modal, Form, message,
  Popconfirm, Upload, Image, AutoComplete, Tabs, Tooltip, Descriptions,
} from 'antd';
import {
  PlusOutlined, SearchOutlined, EditOutlined, DeleteOutlined, EyeOutlined,
  SendOutlined, CheckOutlined, CloseOutlined, ExportOutlined, UploadOutlined,
  BookOutlined, CheckCircleFilled, FileTextOutlined,
} from '@ant-design/icons';
import { api } from '@/lib/api-client';
import { useAuth } from '@/components/providers/AuthProvider';
import {
  QUESTION_STATUS_LABELS, QUESTION_STATUS_COLORS,
  BLOOM_LEVELS, BLOOM_LEVEL_MAP, getBloomLabel,
} from '@/lib/constants';
import dynamic from 'next/dynamic';

const MathEditor = dynamic(() => import('@/components/MathEditor'), { ssr: false });
const MathRenderer = dynamic(() => import('@/components/MathRenderer'), { ssr: false });

interface QuestionFacets {
  contentDomains: string[];
  sourceReferences: string[];
}

interface ItemStatBucket {
  assignedCount: number;
  answeredCount: number;
  blankCount: number;
  countA: number;
  countB: number;
  countC: number;
  countD: number;
  correctCount: number;
  pValue: number | null;
}

interface QuestionStatsResponse {
  questionId: string;
  cumulative: ItemStatBucket;
  bySession: (ItemStatBucket & { sessionId: string; sessionName: string; examMode: string })[];
}

export default function QuestionsPage() {
  const { user } = useAuth();
  const [data, setData] = useState<{ total: number; data: Record<string, unknown>[]; facets?: QuestionFacets }>({
    total: 0,
    data: [],
    facets: { contentDomains: [], sourceReferences: [] },
  });
  const [loading, setLoading] = useState(true);

  const [filters, setFilters] = useState({
    search: '',
    contentDomain: '',
    sourceReference: '',
    bloomLevel: '',
    status: '',
    page: 1,
    pageSize: 20,
  });

  const [modalOpen, setModalOpen] = useState(false);
  const [modalTab, setModalTab] = useState<'edit' | 'preview'>('edit');
  const [editItem, setEditItem] = useState<Record<string, unknown> | null>(null);
  const [previewItem, setPreviewItem] = useState<Record<string, unknown> | null>(null);
  const [previewStats, setPreviewStats] = useState<QuestionStatsResponse | null>(null);
  const [previewSessionFilter, setPreviewSessionFilter] = useState<string>('ALL');
  const [loadingStats, setLoadingStats] = useState(false);
  const [form] = Form.useForm();

  useEffect(() => {
    if (!previewItem?.id) {
      setPreviewStats(null);
      setPreviewSessionFilter('ALL');
      return;
    }
    setLoadingStats(true);
    setPreviewSessionFilter('ALL');
    api
      .get<QuestionStatsResponse>(`/questions/stats?questionId=${previewItem.id}`)
      .then(setPreviewStats)
      .catch(() => setPreviewStats(null))
      .finally(() => setLoadingStats(false));
  }, [previewItem]);
  const [questionImage, setQuestionImage] = useState<string | null>(null);

  // Watch form values for live preview inside modal
  const watchedValues = Form.useWatch([], form);

  const buildFilterParams = (includePagination = false) => {
    const qs = new URLSearchParams();
    if (filters.search) qs.set('search', filters.search);
    if (filters.contentDomain) qs.set('contentDomain', filters.contentDomain);
    if (filters.sourceReference) qs.set('sourceReference', filters.sourceReference);
    if (filters.bloomLevel) qs.set('bloomLevel', filters.bloomLevel);
    if (filters.status) qs.set('status', filters.status);
    if (includePagination) {
      qs.set('page', String(filters.page));
      qs.set('pageSize', String(filters.pageSize));
    }
    return qs;
  };

  const load = () => {
    setLoading(true);
    const qs = buildFilterParams(true);
    api
      .get(`/questions?${qs}`)
      .then((d) => setData(d as typeof data))
      .catch(console.error)
      .finally(() => setLoading(false));
  };

  useEffect(load, [filters]);

  const onExport = () => {
    const qs = buildFilterParams(false);
    api.download(`/questions/export?${qs}`, 'qbank_vnu_cea_export.xlsx');
  };

  const openCreate = () => {
    setEditItem(null);
    setModalTab('edit');
    form.resetFields();
    form.setFieldsValue({ correctOption: 'A' });
    setQuestionImage(null);
    setModalOpen(true);
  };

  const openEdit = (rec: Record<string, unknown>) => {
    setEditItem(rec);
    setModalTab('edit');
    const domainFallback = (rec.contentDomain as string) || ((rec.domain as Record<string, unknown>)?.name as string) || '';
    form.setFieldsValue({
      questionCode: rec.questionCode || '',
      contentDomain: domainFallback,
      sourceReference: rec.sourceReference || '',
      bloomLevel: rec.bloomLevel || undefined,
      contextText: rec.contextText || '',
      questionText: rec.questionText || '',
      optionA: rec.optionA || '',
      optionB: rec.optionB || '',
      optionC: rec.optionC || '',
      optionD: rec.optionD || '',
      correctOption: (rec.correctOption as string) || 'A',
      explanation: rec.explanation || '',
    });
    setQuestionImage((rec.questionImage as string) || null);
    setModalOpen(true);
  };

  const onSave = async () => {
    try {
      const values = await form.validateFields();
      const payload = {
        ...values,
        correctOption: values.correctOption || 'A',
        questionImage: questionImage || null,
      };
      if (editItem) {
        await api.patch(`/questions/${(editItem as Record<string, unknown>).id}`, payload);
        message.success('Đã cập nhật câu hỏi.');
      } else {
        await api.post('/questions', payload);
        message.success('Đã tạo câu hỏi mới.');
      }
      setModalOpen(false);
      load();
    } catch (err: unknown) {
      if ((err as { errorFields?: unknown })?.errorFields) return;
      message.error((err as Error).message || 'Không thể lưu câu hỏi.');
    }
  };

  const onSubmitReview = async (id: string) => {
    try { await api.post(`/questions/${id}/submit-review`); message.success('Đã gửi phê duyệt.'); load(); }
    catch (err: unknown) { message.error((err as Error).message); }
  };
  const onApprove = async (id: string) => {
    try { await api.post(`/questions/${id}/approve`, {}); message.success('Đã phê duyệt.'); load(); }
    catch (err: unknown) { message.error((err as Error).message); }
  };
  const onReject = async (id: string) => {
    try { await api.post(`/questions/${id}/reject`, { comment: 'Cần chỉnh sửa' }); message.success('Đã từ chối.'); load(); }
    catch (err: unknown) { message.error((err as Error).message); }
  };
  const onDelete = async (id: string) => {
    try { await api.del(`/questions/${id}`); message.success('Đã xóa câu hỏi hoàn toàn.'); load(); }
    catch (err: unknown) { message.error((err as Error).message); }
  };

  const renderBloomTag = (code?: string | null) => {
    if (!code) return <span style={{ color: 'var(--text-muted)' }}>—</span>;
    const b = BLOOM_LEVEL_MAP[code];
    if (!b) return <Tag>{code}</Tag>;
    return (
      <span
        className="bloom-pill"
        style={{ background: b.bg, color: b.color }}
      >
        {b.label}
      </span>
    );
  };

  const renderQuestionPreviewBody = (q: Record<string, unknown>, img?: string | null) => {
    const correct = (q.correctOption as string) || 'A';
    const domainDisplay = (q.contentDomain as string) || ((q.domain as Record<string, unknown>)?.name as string) || '—';
    return (
      <div className="q-preview-shell">
        <div className="q-preview-meta">
          <div className="q-meta-chip">
            <span className="q-meta-label">ID câu hỏi</span>
            <strong>{(q.questionCode as string) || 'Tự động sinh'}</strong>
          </div>
          <div className="q-meta-chip">
            <span className="q-meta-label">Nội dung / Lĩnh vực</span>
            <strong>{domainDisplay}</strong>
          </div>
          <div className="q-meta-chip">
            <span className="q-meta-label">Số Văn bản căn cứ</span>
            <strong>{(q.sourceReference as string) || '—'}</strong>
          </div>
          <div className="q-meta-chip">
            <span className="q-meta-label">Bloom</span>
            <div>{renderBloomTag(q.bloomLevel as string)}</div>
          </div>
        </div>

        {(q.contextText as string) && (
          <div className="q-preview-context">
            <div className="q-preview-section-label">Ngữ cảnh câu hỏi</div>
            <MathRenderer content={q.contextText as string} />
          </div>
        )}

        <div className="q-preview-stem">
          <div className="q-preview-section-label">Nội dung câu hỏi</div>
          {(q.questionText as string) ? (
            <MathRenderer content={q.questionText as string} />
          ) : (
            <span style={{ color: 'var(--text-muted)' }}>Chưa nhập nội dung câu hỏi...</span>
          )}
        </div>

        {img && (
          <div style={{ textAlign: 'center', marginBottom: 16 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={img}
              alt="Minh họa câu hỏi"
              style={{ maxWidth: '100%', maxHeight: 260, borderRadius: 10, border: '1px solid var(--border-color)', objectFit: 'contain' }}
            />
          </div>
        )}

        <div className="q-preview-options">
          {(['A', 'B', 'C', 'D'] as const).map((opt) => {
            const isCorrect = correct === opt;
            const text = (q[`option${opt}`] as string) || '';
            return (
              <div key={opt} className={`q-preview-option ${isCorrect ? 'is-correct' : ''}`}>
                <div className="q-preview-opt-head">
                  <span className="q-opt-letter">{opt}</span>
                  {isCorrect && (
                    <span className="q-opt-badge">
                      <CheckCircleFilled /> Đáp án đúng
                    </span>
                  )}
                </div>
                <div className="q-preview-opt-body">
                  {text ? <MathRenderer content={text} /> : <span style={{ color: 'var(--text-muted)' }}>Chưa nhập...</span>}
                </div>
              </div>
            );
          })}
        </div>

        {(q.explanation as string) && (
          <div className="q-preview-explanation">
            <div className="q-preview-section-label">Giải thích</div>
            <MathRenderer content={q.explanation as string} />
          </div>
        )}
      </div>
    );
  };

  const facets = data.facets || { contentDomains: [], sourceReferences: [] };

  const columns = [
    {
      title: 'ID câu hỏi',
      dataIndex: 'questionCode',
      width: 135,
      render: (code: string) => <span className="code-badge">{code}</span>,
    },
    {
      title: 'Nội dung / Lĩnh vực',
      dataIndex: 'contentDomain',
      width: 185,
      ellipsis: true,
      render: (v: string, rec: Record<string, unknown>) =>
        v || ((rec.domain as Record<string, unknown>)?.name as string) || <span style={{ color: 'var(--text-muted)' }}>—</span>,
    },
    {
      title: 'Số Văn bản căn cứ',
      dataIndex: 'sourceReference',
      width: 170,
      ellipsis: true,
      render: (v: string) => v ? (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 13 }}>
          <FileTextOutlined style={{ color: 'var(--accent-primary)' }} />
          {v}
        </span>
      ) : <span style={{ color: 'var(--text-muted)' }}>—</span>,
    },
    {
      title: 'Bloom',
      dataIndex: 'bloomLevel',
      width: 130,
      render: (code: string) => renderBloomTag(code),
    },
    {
      title: 'Nội dung câu hỏi',
      dataIndex: 'questionText',
      ellipsis: true,
      render: (t: string, rec: Record<string, unknown>) => (
        <div>
          {(rec.contextText as string) && (
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              Ngữ cảnh: {(rec.contextText as string).replace(/<[^>]*>/g, '')}
            </div>
          )}
          <MathRenderer content={t || ''} style={{ fontWeight: 500, maxHeight: 46, overflow: 'hidden' }} />
        </div>
      ),
    },
    {
      title: 'Đáp án',
      dataIndex: 'correctOption',
      width: 80,
      align: 'center' as const,
      render: (opt: string) => (
        <Tag color="success" style={{ fontWeight: 700, borderRadius: 6, margin: 0 }}>{opt || 'A'}</Tag>
      ),
    },
    {
      title: 'Độ khó (p)',
      dataIndex: 'itemStats',
      width: 105,
      align: 'center' as const,
      render: (st: { assignedCount: number; answeredCount: number; pValue: number | null } | null) => {
        if (!st || st.assignedCount === 0) return <span style={{ color: 'var(--text-muted)' }}>—</span>;
        if (st.pValue === null) return <Tag>0/{st.assignedCount}</Tag>;
        const color = st.pValue >= 0.8 ? 'cyan' : st.pValue >= 0.3 ? 'green' : 'volcano';
        return (
          <Tooltip title={`Độ khó thực nghiệm p = ${st.pValue.toFixed(2)} (${st.answeredCount} lượt trả lời / ${st.assignedCount} lượt giao)`}>
            <Tag color={color} style={{ fontWeight: 700, margin: 0 }}>
              {st.pValue.toFixed(2)} ({st.answeredCount})
            </Tag>
          </Tooltip>
        );
      },
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      width: 110,
      render: (s: string) => <Tag color={QUESTION_STATUS_COLORS[s]}>{QUESTION_STATUS_LABELS[s]}</Tag>,
    },
    {
      title: 'Thao tác',
      width: 215,
      render: (_: unknown, rec: Record<string, unknown>) => (
        <Space size={4}>
          <Tooltip title="Xem trước câu hỏi">
            <Button size="small" icon={<EyeOutlined />} onClick={() => setPreviewItem(rec)} />
          </Tooltip>
          <Tooltip title="Chỉnh sửa">
            <Button size="small" icon={<EditOutlined />} onClick={() => openEdit(rec)} />
          </Tooltip>
          {['draft', 'rejected'].includes(rec.status as string) && (
            <Tooltip title="Gửi phê duyệt">
              <Button size="small" type="primary" icon={<SendOutlined />} onClick={() => onSubmitReview(rec.id as string)}>Gửi</Button>
            </Tooltip>
          )}
          {rec.status === 'pending_review' && ['super_admin', 'admin', 'exam_officer'].includes(user?.role || '') && (
            <>
              <Tooltip title="Phê duyệt">
                <Button size="small" type="primary" icon={<CheckOutlined />} onClick={() => onApprove(rec.id as string)} />
              </Tooltip>
              <Tooltip title="Từ chối">
                <Button size="small" danger icon={<CloseOutlined />} onClick={() => onReject(rec.id as string)} />
              </Tooltip>
            </>
          )}
          <Popconfirm
            title="Xóa hoàn toàn câu hỏi?"
            description="Hành động này không thể hoàn tác!"
            okText="Xóa"
            cancelText="Hủy"
            okButtonProps={{ danger: true }}
            onConfirm={() => onDelete(rec.id as string)}
          >
            <Button size="small" danger icon={<DeleteOutlined />} />
          </Popconfirm>
        </Space>
      ),
    },
  ];

  const hasActiveFilter = Boolean(
    filters.search || filters.contentDomain || filters.sourceReference || filters.bloomLevel || filters.status
  );

  return (
    <div>
      <div className="page-header">
        <div>
          <h2><BookOutlined style={{ color: 'var(--accent-primary)' }} /> Ngân hàng Câu hỏi</h2>
          <div className="page-header-sub">
            Quản lý metadata chuẩn hoá theo ID câu hỏi, Nội dung/Lĩnh vực, Số Văn bản căn cứ và thang Bloom 6 mức độ
          </div>
        </div>
        <Space wrap>
          <Button icon={<ExportOutlined />} onClick={onExport}>
            Xuất Excel{hasActiveFilter ? ' (đang lọc)' : ''}
          </Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
            Tạo câu hỏi
          </Button>
        </Space>
      </div>

      <div className="filter-bar">
        <Input
          placeholder="Tìm theo ID, lĩnh vực, văn bản căn cứ, nội dung..."
          prefix={<SearchOutlined style={{ color: 'var(--text-muted)' }} />}
          style={{ width: 290 }}
          value={filters.search}
          onChange={e => setFilters(f => ({ ...f, search: e.target.value, page: 1 }))}
          allowClear
        />
        <Select
          placeholder="Nội dung / Lĩnh vực"
          style={{ minWidth: 190 }}
          allowClear
          showSearch
          value={filters.contentDomain || undefined}
          onChange={v => setFilters(f => ({ ...f, contentDomain: v || '', page: 1 }))}
          options={facets.contentDomains.map(d => ({ value: d, label: d }))}
        />
        <Select
          placeholder="Số Văn bản căn cứ"
          style={{ minWidth: 185 }}
          allowClear
          showSearch
          value={filters.sourceReference || undefined}
          onChange={v => setFilters(f => ({ ...f, sourceReference: v || '', page: 1 }))}
          options={facets.sourceReferences.map(r => ({ value: r, label: r }))}
        />
        <Select
          placeholder="Bloom (6 mức độ)"
          style={{ width: 165 }}
          allowClear
          value={filters.bloomLevel || undefined}
          onChange={v => setFilters(f => ({ ...f, bloomLevel: v || '', page: 1 }))}
          options={BLOOM_LEVELS.map(b => ({ value: b.code, label: b.label }))}
        />
        <Select
          placeholder="Trạng thái"
          style={{ width: 135 }}
          allowClear
          value={filters.status || undefined}
          onChange={v => setFilters(f => ({ ...f, status: v || '', page: 1 }))}
        >
          {Object.entries(QUESTION_STATUS_LABELS).map(([k, v]) => (
            <Select.Option key={k} value={k}>{v}</Select.Option>
          ))}
        </Select>
        {hasActiveFilter && (
          <Button
            type="text"
            onClick={() => setFilters({ search: '', contentDomain: '', sourceReference: '', bloomLevel: '', status: '', page: 1, pageSize: filters.pageSize })}
          >
            Xóa bộ lọc
          </Button>
        )}
      </div>

      <div className="content-card" style={{ padding: 0, overflow: 'hidden' }}>
        <Table
          dataSource={data.data}
          columns={columns}
          rowKey="id"
          loading={loading}
          size="middle"
          scroll={{ x: 1050 }}
          pagination={{
            current: filters.page,
            pageSize: filters.pageSize,
            total: data.total,
            showSizeChanger: true,
            showTotal: (t) => `Tổng ${t} câu hỏi`,
            onChange: (p, ps) => setFilters(f => ({ ...f, page: p, pageSize: ps })),
          }}
        />
      </div>

      {/* Create / Edit Question Modal with Built-in Live Preview */}
      <Modal
        title={editItem ? `Chỉnh sửa câu hỏi — ${editItem.questionCode as string}` : 'Tạo câu hỏi mới'}
        open={modalOpen}
        onCancel={() => setModalOpen(false)}
        onOk={onSave}
        width={880}
        okText="Lưu câu hỏi"
        cancelText="Hủy"
        destroyOnHidden={false}
      >
        <Tabs
          activeKey={modalTab}
          onChange={(k) => setModalTab(k as 'edit' | 'preview')}
          items={[
            {
              key: 'edit',
              label: 'Soạn thảo câu hỏi',
              children: (
                <Form form={form} layout="vertical" initialValues={{ correctOption: 'A' }}>
                  {/* 4 Metadata Fields */}
                  <div className="q-meta-grid">
                    <Form.Item
                      name="questionCode"
                      label="ID câu hỏi"
                      tooltip="Mã định danh duy nhất dùng để tra cứu và xuất Excel. Để trống sẽ tự động sinh."
                    >
                      <Input placeholder="VD: CEA-KDCL-001 (để trống tự sinh)" />
                    </Form.Item>
                    <Form.Item name="contentDomain" label="Nội dung / Lĩnh vực">
                      <AutoComplete
                        options={facets.contentDomains.map(d => ({ value: d }))}
                        placeholder="Nhập hoặc chọn nội dung / lĩnh vực..."
                        filterOption={(input, option) =>
                          (option?.value ?? '').toLowerCase().includes(input.toLowerCase())
                        }
                        allowClear
                      />
                    </Form.Item>
                    <Form.Item name="sourceReference" label="Số Văn bản căn cứ">
                      <AutoComplete
                        options={facets.sourceReferences.map(r => ({ value: r }))}
                        placeholder="VD: Thông tư 04/2025/TT-BGDĐT"
                        filterOption={(input, option) =>
                          (option?.value ?? '').toLowerCase().includes(input.toLowerCase())
                        }
                        allowClear
                      />
                    </Form.Item>
                    <Form.Item name="bloomLevel" label="Bloom (6 mức độ)">
                      <Select
                        placeholder="Chọn mức độ Bloom..."
                        allowClear
                        options={BLOOM_LEVELS.map(b => ({ value: b.code, label: b.label }))}
                      />
                    </Form.Item>
                  </div>

                  {/* Context + Question Stem */}
                  <Form.Item name="contextText" label="Ngữ cảnh câu hỏi (tùy chọn)">
                    <MathEditor placeholder="Nhập đoạn ngữ cảnh, tình huống hoặc trích dẫn văn bản (nếu có)..." rows={2} />
                  </Form.Item>

                  <Form.Item
                    name="questionText"
                    label="Nội dung câu hỏi"
                    rules={[{ required: true, message: 'Vui lòng nhập nội dung câu hỏi!' }]}
                  >
                    <MathEditor placeholder="Nhập nội dung câu hỏi..." rows={3} />
                  </Form.Item>

                  {/* Options A (Default Correct), B, C, D */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                    <Form.Item
                      name="optionA"
                      label={
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                          <span>Đáp án A</span>
                          <Tag color="success" style={{ margin: 0, fontSize: 11 }}>Mặc định là Đáp án đúng</Tag>
                        </span>
                      }
                      rules={[{ required: true, message: 'Bắt buộc nhập đáp án A!' }]}
                    >
                      <MathEditor placeholder="Nhập đáp án đúng (mặc định A)..." rows={1} />
                    </Form.Item>
                    <Form.Item
                      name="optionB"
                      label="Đáp án B"
                      rules={[{ required: true, message: 'Bắt buộc nhập đáp án B!' }]}
                    >
                      <MathEditor placeholder="Nhập phương án nhiễu B..." rows={1} />
                    </Form.Item>
                    <Form.Item
                      name="optionC"
                      label="Đáp án C"
                      rules={[{ required: true, message: 'Bắt buộc nhập đáp án C!' }]}
                    >
                      <MathEditor placeholder="Nhập phương án nhiễu C..." rows={1} />
                    </Form.Item>
                    <Form.Item
                      name="optionD"
                      label="Đáp án D"
                      rules={[{ required: true, message: 'Bắt buộc nhập đáp án D!' }]}
                    >
                      <MathEditor placeholder="Nhập phương án nhiễu D..." rows={1} />
                    </Form.Item>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '200px 1fr', gap: 12 }}>
                    <Form.Item
                      name="correctOption"
                      label="Đáp án đúng"
                      tooltip="Mặc định luôn là A. Hệ thống sẽ tự động trộn vị trí đáp án khi tổ chức thi."
                      rules={[{ required: true }]}
                    >
                      <Select>
                        <Select.Option value="A">A (Mặc định)</Select.Option>
                        <Select.Option value="B">B</Select.Option>
                        <Select.Option value="C">C</Select.Option>
                        <Select.Option value="D">D</Select.Option>
                      </Select>
                    </Form.Item>
                    <Form.Item name="explanation" label="Giải thích / Ghi chú đáp án (tùy chọn)">
                      <MathEditor placeholder="Giải thích căn cứ cho đáp án đúng..." rows={2} />
                    </Form.Item>
                  </div>

                  {/* Optional Image Upload */}
                  <Form.Item label="Hình ảnh minh hoạ (tuỳ chọn)" style={{ marginBottom: 0 }}>
                    <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start', flexWrap: 'wrap' }}>
                      <Upload
                        accept="image/*"
                        showUploadList={false}
                        beforeUpload={(file) => {
                          const isLt2M = file.size / 1024 / 1024 < 2;
                          if (!isLt2M) { message.error('Ảnh phải nhỏ hơn 2MB!'); return false; }
                          const reader = new FileReader();
                          reader.onload = (e) => setQuestionImage(e.target?.result as string);
                          reader.readAsDataURL(file);
                          return false;
                        }}
                      >
                        <Button icon={<UploadOutlined />}>Chọn ảnh từ máy</Button>
                      </Upload>
                      {questionImage && (
                        <div style={{ position: 'relative', display: 'inline-block' }}>
                          <Image src={questionImage} alt="preview" style={{ maxHeight: 110, maxWidth: 190, borderRadius: 8, border: '1px solid var(--border-color)' }} />
                          <Button
                            size="small"
                            danger
                            style={{ position: 'absolute', top: -8, right: -8, borderRadius: '50%', padding: '0 6px' }}
                            onClick={() => setQuestionImage(null)}
                          >
                            ×
                          </Button>
                        </div>
                      )}
                    </div>
                  </Form.Item>
                </Form>
              ),
            },
            {
              key: 'preview',
              label: (
                <span><EyeOutlined /> Xem trước nội dung câu hỏi</span>
              ),
              children: renderQuestionPreviewBody(watchedValues || {}, questionImage),
            },
          ]}
        />
      </Modal>

      {/* Quick Preview Modal from Table Row */}
      <Modal
        title={`Xem trước câu hỏi — ${(previewItem?.questionCode as string) || ''}`}
        open={!!previewItem}
        onCancel={() => setPreviewItem(null)}
        width={780}
        footer={[
          <Button key="edit" icon={<EditOutlined />} onClick={() => { const item = previewItem!; setPreviewItem(null); openEdit(item); }}>
            Chỉnh sửa
          </Button>,
          <Button key="close" type="primary" onClick={() => setPreviewItem(null)}>
            Đóng
          </Button>,
        ]}
      >
        {previewItem && (
          <>
            {renderQuestionPreviewBody(previewItem, previewItem.questionImage as string | null)}
            <Descriptions size="small" column={2} style={{ marginTop: 14 }} bordered>
              <Descriptions.Item label="Trạng thái">
                <Tag color={QUESTION_STATUS_COLORS[previewItem.status as string]}>
                  {QUESTION_STATUS_LABELS[previewItem.status as string]}
                </Tag>
              </Descriptions.Item>
              <Descriptions.Item label="Người tạo">
                {(previewItem.createdBy as Record<string, unknown>)?.fullName as string || '—'}
              </Descriptions.Item>
              <Descriptions.Item label="Mức độ Bloom">
                {getBloomLabel(previewItem.bloomLevel as string)}
              </Descriptions.Item>
              <Descriptions.Item label="Số Văn bản căn cứ">
                {(previewItem.sourceReference as string) || '—'}
              </Descriptions.Item>
            </Descriptions>

            {/* Empirical Psychometric Statistics Panel (Cumulative & Per-Session) */}
            <div style={{ marginTop: 16, padding: 14, borderRadius: 12, border: '1px solid var(--border-color)', background: '#f8fcf9' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
                <strong style={{ fontSize: 13.5, color: 'var(--text-primary)' }}>
                  Thống kê thực nghiệm câu hỏi (Tích lũy &amp; Theo phiên thi)
                </strong>
                {previewStats && previewStats.bySession.length > 0 && (
                  <Select
                    size="small"
                    style={{ minWidth: 220 }}
                    value={previewSessionFilter}
                    onChange={setPreviewSessionFilter}
                    options={[
                      { value: 'ALL', label: `Tích lũy tất cả (${previewStats.bySession.length} phiên)` },
                      ...previewStats.bySession.map((s) => ({
                        value: s.sessionId,
                        label: `${s.sessionName} (${s.assignedCount} lượt)`,
                      })),
                    ]}
                  />
                )}
              </div>

              {loadingStats ? (
                <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>Đang tải thống kê thực nghiệm...</div>
              ) : !previewStats || previewStats.cumulative.assignedCount === 0 ? (
                <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                  Câu hỏi chưa có dữ liệu trả lời thực nghiệm từ phiên thi nào.
                </div>
              ) : (() => {
                const activeBucket =
                  previewSessionFilter === 'ALL'
                    ? previewStats.cumulative
                    : previewStats.bySession.find((s) => s.sessionId === previewSessionFilter) || previewStats.cumulative;
                const total = activeBucket.assignedCount || 1;
                const bars = [
                  { label: 'Phương án A (Đáp án đúng mặc định)', count: activeBucket.countA, color: '#22a06b' },
                  { label: 'Phương án B', count: activeBucket.countB, color: '#64748b' },
                  { label: 'Phương án C', count: activeBucket.countC, color: '#64748b' },
                  { label: 'Phương án D', count: activeBucket.countD, color: '#64748b' },
                  { label: 'Bỏ trống', count: activeBucket.blankCount, color: '#cbd5e1' },
                ];
                return (
                  <div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8, marginBottom: 12 }}>
                      <div className="q-meta-chip">
                        <span className="q-meta-label">Lượt được giao</span>
                        <strong>{activeBucket.assignedCount}</strong>
                      </div>
                      <div className="q-meta-chip">
                        <span className="q-meta-label">Lượt trả lời</span>
                        <strong>{activeBucket.answeredCount}</strong>
                      </div>
                      <div className="q-meta-chip">
                        <span className="q-meta-label">Bỏ trống</span>
                        <strong>{activeBucket.blankCount}</strong>
                      </div>
                      <div className="q-meta-chip">
                        <span className="q-meta-label">Độ khó thực nghiệm (p)</span>
                        <strong style={{ color: 'var(--accent-deep)' }}>
                          {activeBucket.pValue !== null ? activeBucket.pValue.toFixed(2) : '—'}
                        </strong>
                      </div>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      {bars.map((bar) => {
                        const pct = Math.round((bar.count / total) * 100);
                        return (
                          <div key={bar.label} style={{ display: 'grid', gridTemplateColumns: '210px 1fr 78px', alignItems: 'center', gap: 8, fontSize: 12.5 }}>
                            <span style={{ color: 'var(--text-secondary)' }}>{bar.label}</span>
                            <div style={{ height: 8, background: '#e5ece8', borderRadius: 999, overflow: 'hidden' }}>
                              <div style={{ width: `${pct}%`, height: '100%', background: bar.color, borderRadius: 999 }} />
                            </div>
                            <span style={{ textAlign: 'right', fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
                              {bar.count} ({pct}%)
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}
            </div>
          </>
        )}
      </Modal>
    </div>
  );
}
