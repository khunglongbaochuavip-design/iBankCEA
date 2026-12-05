'use client';
import React, { useEffect, useState } from 'react';
import {
  Table, Button, Tag, Space, Modal, Form, Input, Select, DatePicker, InputNumber,
  message, Popconfirm, Switch, Tooltip, Typography, Radio, Checkbox, Alert, Spin,
} from 'antd';
import {
  PlusOutlined, PlayCircleOutlined, StopOutlined, DownloadOutlined,
  DeleteOutlined, CopyOutlined, KeyOutlined, ExperimentOutlined, SwapOutlined,
} from '@ant-design/icons';
import { api } from '@/lib/api-client';
import { SESSION_STATUS_LABELS, SESSION_STATUS_COLORS, getBloomLabel } from '@/lib/constants';

interface PoolExamQuestion {
  questionId: string;
  question: {
    id: string;
    questionCode: string;
    questionText: string;
    contentDomain?: string | null;
    bloomLevel?: string | null;
  };
}

export default function SessionsPage() {
  const [sessions, setSessions] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [exams, setExams] = useState<Record<string, unknown>[]>([]);
  const [students, setStudents] = useState<{ id: string; fullName: string; email: string }[]>([]);
  const [form] = Form.useForm();

  // Fixed-exam question picker state
  const [examMode, setExamMode] = useState<'random_per_student' | 'fixed_for_analysis'>('random_per_student');
  const [poolQuestions, setPoolQuestions] = useState<PoolExamQuestion[]>([]);
  const [loadingPool, setLoadingPool] = useState(false);
  const [fixedSelectedIds, setFixedSelectedIds] = useState<Set<string>>(new Set());

  const load = () => {
    setLoading(true);
    api.get<Record<string, unknown>[]>('/sessions').then(setSessions).catch(console.error).finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
    api.get<Record<string, unknown>[]>('/exams?status=finalized').then(setExams);
    api.get<{ id: string; fullName: string; email: string }[]>('/users/students').then(setStudents);
  }, []);

  const loadExamPool = async (examId: string) => {
    if (!examId) { setPoolQuestions([]); setFixedSelectedIds(new Set()); return; }
    setLoadingPool(true);
    try {
      const full = await api.get<{ examQuestions?: PoolExamQuestion[] }>(`/exams/${examId}`);
      setPoolQuestions(full.examQuestions || []);
      setFixedSelectedIds(new Set());
    } catch {
      setPoolQuestions([]);
    } finally {
      setLoadingPool(false);
    }
  };

  const openCreateModal = () => {
    form.resetFields();
    setExamMode('random_per_student');
    setPoolQuestions([]);
    setFixedSelectedIds(new Set());
    form.setFieldsValue({ examMode: 'random_per_student', durationMinutes: 45, allowSelfJoin: true });
    setModalOpen(true);
  };

  const onCreate = async () => {
    try {
      const values = await form.validateFields();
      if (values.startTime) values.startTime = values.startTime.toISOString();
      if (values.endTime) values.endTime = values.endTime.toISOString();
      values.examMode = examMode;
      if (examMode === 'fixed_for_analysis' && fixedSelectedIds.size > 0) {
        values.fixedQuestionIds = Array.from(fixedSelectedIds);
      }
      await api.post('/sessions', values);
      message.success('Đã tạo phiên thi. Mã tham gia đã được tạo tự động!');
      setModalOpen(false);
      load();
    } catch (err: unknown) {
      if ((err as { errorFields?: unknown })?.errorFields) return;
      message.error((err as Error).message);
    }
  };

  const onStart = async (id: string) => {
    try { await api.post(`/sessions/${id}/start`); message.success('Đã kích hoạt phiên thi.'); load(); }
    catch (err: unknown) { message.error((err as Error).message); }
  };
  const onEnd = async (id: string) => {
    try { await api.post(`/sessions/${id}/end`); message.success('Đã kết thúc phiên thi.'); load(); }
    catch (err: unknown) { message.error((err as Error).message); }
  };
  const onDelete = async (id: string) => {
    try { await api.del(`/sessions/${id}`); message.success('Đã xóa phiên thi.'); load(); }
    catch (err: unknown) { message.error((err as Error).message); }
  };
  const onExport = (rec: Record<string, unknown>) => {
    const slug = String(rec.name || 'phien_thi').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd').replace(/Đ/g, 'D').replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 60) || 'phien_thi';
    const date = new Date().toISOString().slice(0, 10);
    api.download(`/results/export?sessionId=${rec.id}`, `KetQua_${slug}_${date}.xlsx`)
      .catch(() => message.error('Xuất Excel thất bại.'));
  };

  const copyCode = (code: string) => {
    navigator.clipboard.writeText(code);
    message.success(`Đã sao chép mã: ${code}`);
  };

  const toggleFixedQ = (qid: string) => {
    setFixedSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(qid)) next.delete(qid);
      else next.add(qid);
      return next;
    });
  };

  const columns = [
    { title: 'Tên phiên', dataIndex: 'name', render: (v: string) => <span style={{ fontWeight: 600 }}>{v}</span> },
    { title: 'Đề thi', dataIndex: ['exam', 'name'] },
    {
      title: 'Hình thức đề',
      dataIndex: 'examMode',
      width: 175,
      render: (m: string) =>
        m === 'fixed_for_analysis' ? (
          <Tag color="geekblue" icon={<ExperimentOutlined />}>Đề cố định phân tích</Tag>
        ) : (
          <Tag color="green" icon={<SwapOutlined />}>Đề ngẫu nhiên</Tag>
        ),
    },
    { title: 'Thời lượng', dataIndex: 'durationMinutes', width: 95, render: (v: number) => `${v} phút` },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      width: 125,
      render: (s: string) => <Tag color={SESSION_STATUS_COLORS[s]}>{SESSION_STATUS_LABELS[s]}</Tag>,
    },
    {
      title: 'Mã tham gia',
      dataIndex: 'accessCode',
      width: 155,
      render: (code: string, rec: Record<string, unknown>) => (
        <Space>
          <Tooltip title={rec.allowSelfJoin ? 'Thí sinh có thể tự tham gia bằng mã này' : 'Chỉ thí sinh được phân công mới vào được'}>
            <Tag
              color={rec.allowSelfJoin ? 'green' : 'blue'}
              icon={<KeyOutlined />}
              style={{ fontFamily: 'monospace', fontSize: 13.5, fontWeight: 700, cursor: 'pointer', letterSpacing: 2 }}
              onClick={() => code && copyCode(code)}
            >
              {code || '—'}
            </Tag>
          </Tooltip>
          {code && <Button size="small" icon={<CopyOutlined />} onClick={() => copyCode(code)} />}
        </Space>
      ),
    },
    { title: 'Đã vào thi', dataIndex: '_count', width: 85, align: 'center' as const, render: (c: { attempts: number }) => c?.attempts || 0 },
    {
      title: 'Thao tác',
      width: 245,
      render: (_: unknown, rec: Record<string, unknown>) => (
        <Space>
          {rec.status === 'scheduled' && <Button size="small" type="primary" icon={<PlayCircleOutlined />} onClick={() => onStart(rec.id as string)}>Bắt đầu</Button>}
          {rec.status === 'active' && (
            <Popconfirm
              title="Kết thúc phiên thi?"
              description={<div style={{ maxWidth: 280 }}>Tất cả bài đang làm sẽ bị <b>thu và tự động nộp</b> ngay lập tức. Thao tác này không thể hoàn tác.</div>}
              okText="Kết thúc" okButtonProps={{ danger: true }} cancelText="Hủy"
              onConfirm={() => onEnd(rec.id as string)}
            >
              <Button size="small" danger icon={<StopOutlined />}>Kết thúc</Button>
            </Popconfirm>
          )}
          {(rec.status === 'ended' || rec.status === 'active') && (
            <Button size="small" icon={<DownloadOutlined />} onClick={() => onExport(rec)}>Xuất Excel</Button>
          )}
          <Popconfirm
            title="Xóa phiên thi này hoàn toàn?"
            description={((rec._count as { attempts?: number })?.attempts || 0) > 0
              ? <div style={{ maxWidth: 280, color: '#dc2626' }}>Phiên này có <b>{(rec._count as { attempts: number }).attempts}</b> bài làm. Xóa phiên sẽ <b>xóa vĩnh viễn toàn bộ kết quả</b>. Hãy Xuất Excel trước nếu cần.</div>
              : undefined}
            okText="Xóa" okButtonProps={{ danger: true }} cancelText="Hủy"
            onConfirm={() => onDelete(rec.id as string)}
          >
            <Button size="small" danger icon={<DeleteOutlined />} />
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <div>
      <div className="page-header">
        <div>
          <h2><PlayCircleOutlined style={{ color: 'var(--accent-primary)' }} /> Phiên thi Trực tuyến</h2>
          <div className="page-header-sub">
            Hỗ trợ cả 2 hình thức: Đề ngẫu nhiên theo từng thí sinh (đúng ma trận) và Đề cố định phục vụ phân tích CTT
          </div>
        </div>
        <Button type="primary" icon={<PlusOutlined />} onClick={openCreateModal}>Tạo phiên thi</Button>
      </div>

      <div className="content-card" style={{ marginBottom: 14, padding: '12px 16px', background: '#f8fcf9', border: '1px solid var(--accent-border)', borderRadius: 10 }}>
        <Typography.Text style={{ color: 'var(--text-secondary)', fontSize: 13 }}>
          💡 <strong>Mã tham gia</strong> được tạo tự động cho mỗi phiên thi. Thí sinh vào trang <strong>&quot;Bài thi của tôi&quot;</strong> → nhập mã để tham gia.
        </Typography.Text>
      </div>

      <div className="content-card" style={{ padding: 0, overflow: 'hidden' }}>
        <Table dataSource={sessions} columns={columns} rowKey="id" loading={loading} size="middle" scroll={{ x: 1020 }} />
      </div>

      <Modal
        title="Tạo phiên thi mới"
        open={modalOpen}
        onCancel={() => setModalOpen(false)}
        onOk={onCreate}
        width={760}
        okText="Tạo phiên thi"
        cancelText="Hủy"
        styles={{ body: { maxHeight: '75vh', overflowY: 'auto' } }}
      >
        <Form form={form} layout="vertical">
          <Form.Item name="name" label="Tên phiên thi" rules={[{ required: true, message: 'Vui lòng nhập tên phiên thi' }]}>
            <Input placeholder="VD: Đánh giá KĐV đợt 1 — 2026" />
          </Form.Item>

          <Form.Item name="examId" label="Đề thi (đã chốt)" rules={[{ required: true, message: 'Vui lòng chọn đề thi' }]}>
            <Select placeholder="Chọn đề thi..." onChange={(v) => loadExamPool(v as string)}>
              {exams.map((e: Record<string, unknown>) => (
                <Select.Option key={e.id as string} value={e.id as string}>
                  {e.name as string} ({e.code as string})
                </Select.Option>
              ))}
            </Select>
          </Form.Item>

          {/* Exam Delivery Mode Selector */}
          <Form.Item name="examMode" label="Hình thức ra đề trong phiên thi" initialValue="random_per_student">
            <Radio.Group
              value={examMode}
              onChange={(e) => setExamMode(e.target.value)}
              style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, width: '100%' }}
            >
              <div
                onClick={() => { setExamMode('random_per_student'); form.setFieldValue('examMode', 'random_per_student'); }}
                style={{
                  padding: '12px 14px', borderRadius: 10, cursor: 'pointer',
                  border: examMode === 'random_per_student' ? '1.5px solid var(--accent-primary)' : '1px solid var(--border-color)',
                  background: examMode === 'random_per_student' ? 'var(--accent-soft)' : '#fff',
                }}
              >
                <Radio value="random_per_student"><strong>Đề ngẫu nhiên theo từng thí sinh</strong></Radio>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4, paddingLeft: 24 }}>
                  Mỗi thí sinh nhận một tổ hợp câu hỏi rút ngẫu nhiên độc lập từ tập nguồn, bảo đảm đúng số câu &amp; cấu trúc ma trận.
                </div>
              </div>
              <div
                onClick={() => { setExamMode('fixed_for_analysis'); form.setFieldValue('examMode', 'fixed_for_analysis'); }}
                style={{
                  padding: '12px 14px', borderRadius: 10, cursor: 'pointer',
                  border: examMode === 'fixed_for_analysis' ? '1.5px solid var(--accent-primary)' : '1px solid var(--border-color)',
                  background: examMode === 'fixed_for_analysis' ? 'var(--accent-soft)' : '#fff',
                }}
              >
                <Radio value="fixed_for_analysis"><strong>Đề cố định phục vụ phân tích</strong></Radio>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4, paddingLeft: 24 }}>
                  Toàn bộ thí sinh làm cùng 1 bộ câu hỏi cố định, phục vụ thử nghiệm câu hỏi và phân tích đề theo CTT.
                </div>
              </div>
            </Radio.Group>
          </Form.Item>

          {/* Optional exact question picker when fixed_for_analysis is chosen */}
          {examMode === 'fixed_for_analysis' && (
            <div style={{ marginBottom: 16, padding: 12, borderRadius: 10, border: '1px solid var(--border-color)', background: '#f8fcf9' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <span style={{ fontWeight: 600, fontSize: 13 }}>
                  Chỉ định câu hỏi cố định cho phiên thi ({fixedSelectedIds.size} câu đã chọn / {poolQuestions.length} câu nguồn)
                </span>
                {poolQuestions.length > 0 && (
                  <Space size={6}>
                    <Button size="small" onClick={() => setFixedSelectedIds(new Set(poolQuestions.map(p => p.questionId)))}>
                      Chọn tất cả
                    </Button>
                    <Button size="small" onClick={() => setFixedSelectedIds(new Set())}>
                      Để trống (tự rút 1 bộ cố định theo ma trận)
                    </Button>
                  </Space>
                )}
              </div>
              {loadingPool ? (
                <div style={{ textAlign: 'center', padding: 16 }}><Spin size="small" /></div>
              ) : poolQuestions.length === 0 ? (
                <Alert type="info" showIcon message="Chọn một Đề thi ở trên để chỉ định chính xác các câu hỏi muốn thử nghiệm (hoặc để trống để hệ thống rút cố định 1 bộ đúng ma trận)." />
              ) : (
                <div style={{ maxHeight: 210, overflowY: 'auto', border: '1px solid var(--border-color)', borderRadius: 8, background: '#fff' }}>
                  {poolQuestions.map((pq) => {
                    const checked = fixedSelectedIds.has(pq.questionId);
                    return (
                      <div
                        key={pq.questionId}
                        onClick={() => toggleFixedQ(pq.questionId)}
                        style={{
                          display: 'flex', alignItems: 'flex-start', gap: 8, padding: '6px 10px', cursor: 'pointer',
                          borderBottom: '1px solid #f1f5f9', background: checked ? '#e7f8ef' : 'transparent',
                        }}
                      >
                        <Checkbox checked={checked} style={{ marginTop: 2 }} />
                        <div style={{ flex: 1, fontSize: 12.5 }}>
                          <Space size={4} wrap>
                            <span className="code-badge">{pq.question.questionCode}</span>
                            {pq.question.bloomLevel && <Tag color="green" style={{ margin: 0, fontSize: 11 }}>{getBloomLabel(pq.question.bloomLevel)}</Tag>}
                            {pq.question.contentDomain && <span style={{ color: 'var(--text-secondary)', fontSize: 11.5 }}>{pq.question.contentDomain}</span>}
                          </Space>
                          <div style={{ color: 'var(--text-primary)', marginTop: 2 }}>
                            {(pq.question.questionText || '').replace(/<[^>]*>/g, '').slice(0, 120)}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
            <Form.Item name="durationMinutes" label="Thời lượng (phút)" initialValue={45}><InputNumber min={5} max={300} style={{ width: '100%' }} /></Form.Item>
            <Form.Item name="startTime" label="Bắt đầu"><DatePicker showTime style={{ width: '100%' }} format="DD/MM/YYYY HH:mm" /></Form.Item>
            <Form.Item name="endTime" label="Kết thúc"><DatePicker showTime style={{ width: '100%' }} format="DD/MM/YYYY HH:mm" /></Form.Item>
          </div>

          <Form.Item
            name="allowSelfJoin"
            label="Cho phép thí sinh tự tham gia bằng mã"
            valuePropName="checked"
            initialValue={true}
            extra="Khi bật: bất kỳ thí sinh nào nhập đúng mã đều tự động vào được phiên thi."
          >
            <Switch checkedChildren="Cho phép" unCheckedChildren="Danh sách cố định" />
          </Form.Item>

          <Form.Item
            name="studentIds"
            label="Thêm thí sinh theo danh sách (tuỳ chọn)"
            extra="Để trống nếu dùng chế độ tự tham gia. Hoặc thêm trước một số thí sinh cụ thể."
          >
            <Select
              mode="multiple"
              placeholder="Tìm thí sinh..."
              showSearch
              filterOption={(input, option) =>
                (option?.children as unknown as string)?.toLowerCase().includes(input.toLowerCase())
              }
            >
              {students.map(s => <Select.Option key={s.id} value={s.id}>{s.fullName} ({s.email})</Select.Option>)}
            </Select>
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
