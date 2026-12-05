'use client';
import React, { useEffect, useState } from 'react';
import {
  Table, Button, Tag, Space, Modal, Form, Input, Select, message, Popconfirm,
  Checkbox, Alert, Badge, Divider, Spin, Tooltip, Row, Col, Typography,
} from 'antd';
import {
  PlusOutlined, ThunderboltOutlined, EyeOutlined, DeleteOutlined,
  CheckCircleOutlined, FileTextOutlined, ArrowLeftOutlined, ArrowRightOutlined,
  CheckSquareOutlined, BorderOutlined,
} from '@ant-design/icons';
import { api } from '@/lib/api-client';
import { EXAM_STATUS_LABELS, getBloomLabel } from '@/lib/constants';
import dynamic from 'next/dynamic';

const MathRenderer = dynamic(() => import('@/components/MathRenderer'), { ssr: false });

const { Text } = Typography;

interface Question {
  id: string;
  questionCode: string;
  questionText: string;
  correctOption: string;
  contentDomain?: string | null;
  sourceReference?: string | null;
  bloomLevel?: string | null;
  estimatedDifficulty: number;
  subject?: { name: string };
  domain?: { name: string };
  topic?: { name: string };
  cognitiveLevel?: { name: string };
  difficultyLevel?: { name: string; code: string };
}

interface MatrixGroup {
  item: {
    id: string;
    requiredCount: number;
    contentDomain?: string | null;
    sourceReference?: string | null;
    bloomLevel?: string | null;
    domain?: { name: string } | null;
    topic?: { name: string } | null;
    cognitiveLevel?: { name: string } | null;
    difficultyLevel?: { name: string; code: string } | null;
  };
  questions: Question[];
  available: number;
}

export default function ExamsPage() {
  const [exams, setExams] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(true);
  const [matrices, setMatrices] = useState<Record<string, unknown>[]>([]);

  // Modal create state
  const [createStep, setCreateStep] = useState<1 | 2>(1);
  const [createOpen, setCreateOpen] = useState(false);
  const [form] = Form.useForm();
  const [examName, setExamName] = useState('');
  const [selectedMatrixId, setSelectedMatrixId] = useState('');
  const [loadingCandidates, setLoadingCandidates] = useState(false);
  const [groups, setGroups] = useState<MatrixGroup[]>([]);
  // selectedIds: Set of question IDs ticked by user
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [creating, setCreating] = useState(false);

  // View questions modal (after exam created)
  const [viewExam, setViewExam] = useState<Record<string, unknown> | null>(null);
  const [loadingView, setLoadingView] = useState(false);

  const openViewExam = async (rec: Record<string, unknown>) => {
    setViewExam(rec);
    setLoadingView(true);
    try {
      const full = await api.get<Record<string, unknown>>(`/exams/${rec.id}`);
      setViewExam(full);
    } catch (err: unknown) {
      message.error((err as Error).message || 'Không thể tải danh sách câu hỏi.');
    } finally {
      setLoadingView(false);
    }
  };

  const load = () => {
    setLoading(true);
    api.get<Record<string, unknown>[]>('/exams').then(setExams).catch(console.error).finally(() => setLoading(false));
  };

  useEffect(() => { load(); api.get<Record<string, unknown>[]>('/matrices').then(setMatrices); }, []);

  // ── Step 1 → Step 2: Load candidates from matrix ────────────────────────
  const onNextStep = async () => {
    try {
      const values = await form.validateFields(['name', 'matrixId']);
      setExamName(String(values.name || '').trim());
      setSelectedMatrixId(String(values.matrixId || '').trim());
      setLoadingCandidates(true);
      const res = await api.get<{ matrix: Record<string, unknown>; groups: MatrixGroup[] }>(
        `/matrices/${values.matrixId}/candidates`
      );
      setGroups(res.groups);

      // Auto-preselect: pick first `requiredCount` from each group
      const preSelected = new Set<string>();
      for (const g of res.groups) {
        g.questions.slice(0, g.item.requiredCount).forEach(q => preSelected.add(q.id));
      }
      setSelectedIds(preSelected);
      setCreateStep(2);
    } catch (err: unknown) {
      message.error((err as Error).message || 'Không thể tải câu hỏi.');
    } finally {
      setLoadingCandidates(false);
    }
  };

  const toggleQ = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAll = (g: MatrixGroup) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      g.questions.forEach(q => next.add(q.id));
      return next;
    });
  };

  const deselectAll = (g: MatrixGroup) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      g.questions.forEach(q => next.delete(q.id));
      return next;
    });
  };

  // ── Create exam with selected source pool (strictly enforcing matrix structure) ──
  const totalRequired = groups.reduce((sum, g) => sum + (Number(g.item.requiredCount) || 0), 0);
  const allGroupsSatisfied = groups.length > 0 && groups.every((g) => g.questions.filter(q => selectedIds.has(q.id)).length >= g.item.requiredCount);

  const onCreateExam = async () => {
    if (selectedIds.size === 0) { message.error('Chưa chọn câu hỏi nguồn nào.'); return; }
    if (!allGroupsSatisfied) {
      message.error('Chưa đủ số câu hỏi nguồn tối thiểu cho tất cả các ô ma trận. Vui lòng chọn thêm câu hỏi.');
      return;
    }
    const values = form.getFieldsValue();
    const finalName = (examName || String(values.name || '')).trim();
    const finalMatrixId = (selectedMatrixId || String(values.matrixId || '')).trim();
    if (!finalName || !finalMatrixId) {
      message.error('Tên đề thi và ma trận là bắt buộc.');
      setCreateStep(1);
      return;
    }
    setCreating(true);
    try {
      const poolByItem = groups.map((g) => ({
        blueprintItemId: g.item.id,
        questionIds: g.questions.filter((q) => selectedIds.has(q.id)).map((q) => q.id),
      }));
      const res = await api.post<{ exam: Record<string, unknown>; warnings: string[]; matrixQuestionCount?: number; sourcePoolSize?: number }>('/exams', {
        name: finalName,
        matrixId: finalMatrixId,
        questionIds: Array.from(selectedIds),
        poolByItem,
      });
      const { warnings, matrixQuestionCount, sourcePoolSize } = res;
      if (warnings?.length) {
        message.warning(`Đề đã tạo nhưng có ${warnings.length} cảnh báo.`);
      } else {
        message.success(`Đã tạo đề thi ${matrixQuestionCount || totalRequired} câu/thí sinh (từ tập nguồn ${sourcePoolSize || selectedIds.size} câu)!`);
      }
      setCreateOpen(false);
      setCreateStep(1);
      form.resetFields();
      setExamName('');
      setSelectedMatrixId('');
      setGroups([]);
      setSelectedIds(new Set());
      load();
    } catch (err: unknown) { message.error((err as Error).message); }
    finally { setCreating(false); }
  };

  const onCloseCreate = () => {
    setCreateOpen(false); setCreateStep(1); form.resetFields(); setExamName(''); setSelectedMatrixId(''); setGroups([]); setSelectedIds(new Set());
  };

  // ── Finalize & Delete ────────────────────────────────────────────────────
  const onFinalize = async (id: string) => {
    try { await api.post(`/exams/${id}/publish`); message.success('Đã chốt đề thi.'); load(); }
    catch (err: unknown) { message.error((err as Error).message); }
  };

  const onDelete = async (id: string) => {
    try { await api.del(`/exams/${id}`); message.success('Đã xóa.'); load(); }
    catch (err: unknown) { message.error((err as Error).message); }
  };

  // ── Columns ──────────────────────────────────────────────────────────────
  const columns = [
    { title: 'Tên đề', dataIndex: 'name', render: (v: string) => <span style={{ fontWeight: 600 }}>{v}</span> },
    { title: 'Mã', dataIndex: 'code', width: 180 },
    { title: 'Ma trận', dataIndex: ['matrix', 'name'], width: 200 },
    {
      title: 'Số câu thi',
      key: 'matrixCount',
      width: 110,
      align: 'center' as const,
      render: (_: unknown, rec: Record<string, unknown>) => {
        const items = ((rec.matrix as Record<string, unknown>)?.items as { requiredCount: number }[]) || [];
        const matrixTotal = items.reduce((s, it) => s + (Number(it.requiredCount) || 0), 0);
        const poolTotal = ((rec._count as Record<string, number>)?.examQuestions) || 0;
        return <Tag color="green" style={{ fontWeight: 700, margin: 0 }}>{matrixTotal > 0 ? matrixTotal : poolTotal} câu</Tag>;
      },
    },
    {
      title: 'Tập nguồn',
      dataIndex: '_count',
      width: 100,
      align: 'center' as const,
      render: (c: { examQuestions: number }) => <Tag style={{ margin: 0 }}>{c?.examQuestions || 0} câu</Tag>,
    },
    { title: 'Trạng thái', dataIndex: 'status', width: 120,
      render: (s: string) => <Tag color={s === 'finalized' ? 'green' : 'default'}>{EXAM_STATUS_LABELS[s]}</Tag> },
    { title: 'Thao tác', width: 230,
      render: (_: unknown, rec: Record<string, unknown>) => (
        <Space>
          <Button size="small" icon={<EyeOutlined />} onClick={() => openViewExam(rec)}>Xem câu hỏi</Button>
          {rec.status === 'draft' && (
            <Popconfirm title="Chốt đề? Sau khi chốt không thể sửa." onConfirm={() => onFinalize(rec.id as string)}>
              <Button size="small" type="primary" icon={<CheckCircleOutlined />}>Chốt</Button>
            </Popconfirm>
          )}
          <Popconfirm title="Xóa đề thi?" onConfirm={() => onDelete(rec.id as string)}>
            <Button size="small" danger icon={<DeleteOutlined />} />
          </Popconfirm>
        </Space>
      ),
    },
  ];

  // ── Difficulty badge ─────────────────────────────────────────────────────
  const diffColor = (code?: string) => {
    const map: Record<string, string> = { VERY_EASY: 'green', EASY: 'cyan', MEDIUM: 'gold', HARD: 'orange', VERY_HARD: 'red' };
    return map[code || ''] || 'default';
  };

  // Total selected & required per group
  const groupSelected = (g: MatrixGroup) => g.questions.filter(q => selectedIds.has(q.id)).length;

  return (
    <div>
      <div className="page-header">
        <h2><FileTextOutlined /> Đề thi</h2>
        <Button type="primary" icon={<ThunderboltOutlined />} onClick={() => setCreateOpen(true)}>
          Tạo đề thi từ ma trận
        </Button>
      </div>
      <div className="content-card" style={{ padding: 0 }}>
        <Table dataSource={exams} columns={columns} rowKey="id" loading={loading} size="middle" />
      </div>

      {/* ── Create Exam Modal ───────────────────────────────────────────── */}
      <Modal
        title={createStep === 1 ? '① Chọn ma trận & đặt tên đề' : '② Chọn câu hỏi cho đề thi'}
        open={createOpen}
        onCancel={onCloseCreate}
        width={createStep === 1 ? 480 : 900}
        styles={{ body: { maxHeight: '72vh', overflowY: 'auto' } }}
        footer={
          createStep === 1 ? (
            <Space>
              <Button onClick={onCloseCreate}>Hủy</Button>
              <Button type="primary" loading={loadingCandidates} icon={<ArrowRightOutlined />} onClick={onNextStep}>
                Xem câu hỏi ứng viên →
              </Button>
            </Space>
          ) : (
            <Space>
              <Button icon={<ArrowLeftOutlined />} onClick={() => setCreateStep(1)}>← Quay lại</Button>
              <Button onClick={onCloseCreate}>Hủy</Button>
              <Button
                type="primary"
                loading={creating}
                disabled={!allGroupsSatisfied}
                icon={<ThunderboltOutlined />}
                onClick={onCreateExam}
              >
                Tạo đề {totalRequired} câu (từ {selectedIds.size} câu nguồn)
              </Button>
            </Space>
          )
        }
      >
        {/* Step 1 — kept mounted with display:none in Step 2 so Form values never unmount */}
        <div style={{ display: createStep === 1 ? 'block' : 'none' }}>
          <Form form={form} layout="vertical" preserve>
            <Form.Item name="name" label="Tên đề thi" rules={[{ required: true, message: 'Vui lòng nhập tên đề thi' }]}>
              <Input placeholder="VD: Kiểm tra Vật Lý 11 — HK1" onChange={e => setExamName(e.target.value)} />
            </Form.Item>
            <Form.Item name="matrixId" label="Ma trận đặc tả" rules={[{ required: true, message: 'Vui lòng chọn ma trận' }]}>
              <Select placeholder="Chọn ma trận..." showSearch optionFilterProp="children" onChange={v => setSelectedMatrixId(v)}>
                {matrices.map((m) => {
                  const itemCount = Number(
                    ((m._count as Record<string, unknown>)?.examQuestions) ??
                    ((m.items as unknown[])?.length) ?? 0
                  );
                  return (
                    <Select.Option key={m.id as string} value={m.id as string}>
                      {m.name as string}
                      <Text type="secondary" style={{ marginLeft: 8, fontSize: 12 }}>
                        ({itemCount} ô)
                      </Text>
                    </Select.Option>
                  );
                })}
              </Select>
            </Form.Item>
          </Form>
        </div>

        {/* Step 2 — Question selection */}
        {createStep === 2 && (
          <div>
            <Alert
              type={allGroupsSatisfied ? 'success' : 'warning'}
              showIcon
              style={{ marginBottom: 16 }}
              message={`Đề thi thực tế theo ma trận: ${totalRequired} câu/thí sinh · Tập câu hỏi nguồn đã chọn: ${selectedIds.size} câu`}
              description="Các câu hỏi bạn tích chọn là tập nguồn để hệ thống rút ngẫu nhiên độc lập đúng chỉ tiêu từng ô ma trận cho mỗi thí sinh khi vào thi. Chọn càng nhiều câu nguồn thì tổ hợp đề càng đa dạng nhưng tổng số câu thi luôn cố định theo ma trận."
            />

            {groups.map((g, gi) => {
              const sel = groupSelected(g);
              const req = g.item.requiredCount;
              const isOk = sel >= req;
              return (
                <div key={gi} style={{ marginBottom: 20, border: '1px solid #e2e8f0', borderRadius: 10, overflow: 'hidden' }}>
                  {/* Group header */}
                  <div style={{
                    padding: '10px 16px', background: isOk ? '#f0fdf4' : '#fef9c3',
                    borderBottom: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap',
                  }}>
                    <Badge count={`Nguồn ${sel} / yêu cầu ${req}`} color={isOk ? '#22a06b' : '#dc2626'} overflowCount={9999} />
                    <span style={{ fontWeight: 600 }}>
                      {g.item.contentDomain || g.item.domain?.name || 'Tất cả lĩnh vực'}
                      {g.item.topic && ` › ${g.item.topic.name}`}
                    </span>
                    {g.item.sourceReference && <Tag color="geekblue">{g.item.sourceReference}</Tag>}
                    {g.item.bloomLevel && <Tag color="green">{getBloomLabel(g.item.bloomLevel)}</Tag>}
                    {g.item.cognitiveLevel && <Tag>{g.item.cognitiveLevel.name}</Tag>}
                    {g.item.difficultyLevel && (
                      <Tag color={diffColor(g.item.difficultyLevel.code)}>{g.item.difficultyLevel.name}</Tag>
                    )}
                    <span style={{ color: '#64748b', fontSize: 12 }}>({g.available} câu trong ngân hàng)</span>
                    <Space style={{ marginLeft: 'auto' }}>
                      <Button size="small" icon={<CheckSquareOutlined />} onClick={() => selectAll(g)}>Chọn tất cả</Button>
                      <Button size="small" icon={<BorderOutlined />} onClick={() => deselectAll(g)}>Bỏ chọn</Button>
                    </Space>
                  </div>

                  {g.questions.length === 0 ? (
                    <div style={{ padding: '16px', color: '#ef4444', textAlign: 'center' }}>
                      ⚠️ Không có câu hỏi nào đã duyệt phù hợp với ô này
                    </div>
                  ) : (
                    <div style={{ padding: '8px 0' }}>
                      {g.questions.map((q) => {
                        const checked = selectedIds.has(q.id);
                        return (
                          <div
                            key={q.id}
                            onClick={() => toggleQ(q.id)}
                            style={{
                              display: 'flex', alignItems: 'flex-start', gap: 10, padding: '8px 16px',
                              cursor: 'pointer', transition: 'background 0.1s',
                              background: checked ? '#e7f8ef' : 'transparent',
                              borderLeft: checked ? '3px solid #22a06b' : '3px solid transparent',
                            }}
                          >
                            <Checkbox checked={checked} style={{ marginTop: 3, flexShrink: 0 }} />
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                                <Text code style={{ fontSize: 11 }}>{q.questionCode}</Text>
                                {q.bloomLevel && (
                                  <Tag color="green" style={{ fontSize: 10, margin: 0 }}>{getBloomLabel(q.bloomLevel)}</Tag>
                                )}
                                {q.sourceReference && (
                                  <Tag style={{ fontSize: 10, margin: 0 }}>{q.sourceReference}</Tag>
                                )}
                              </div>
                              <div style={{ marginTop: 4, color: '#1e293b', lineHeight: 1.5, maxHeight: 72, overflow: 'hidden' }}>
                                <MathRenderer content={q.questionText || ''} />
                              </div>
                            </div>
                            <Tooltip title={`Đáp án: ${q.correctOption}`}>
                              <Tag color="green" style={{ flexShrink: 0 }}>{q.correctOption}</Tag>
                            </Tooltip>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Modal>

      {/* ── View Exam Questions Modal ───────────────────────────────────── */}
      <Modal
        title={`Câu hỏi trong đề: ${viewExam?.name as string || ''}`}
        open={!!viewExam}
        onCancel={() => setViewExam(null)}
        footer={<Button onClick={() => setViewExam(null)}>Đóng</Button>}
        width={800}
        styles={{ body: { maxHeight: '70vh', overflowY: 'auto' } }}
      >
        {viewExam && (() => {
          if (loadingView) {
            return <div style={{ textAlign: 'center', padding: 40 }}><Spin size="large" tip="Đang tải câu hỏi..." /></div>;
          }
          const eqs = (viewExam.examQuestions as Record<string, unknown>[]) || [];
          return eqs.length === 0 ? (
            <Alert type="warning" message="Đề thi này chưa có câu hỏi nào." showIcon />
          ) : (
            <div>
              <Alert type="info" showIcon style={{ marginBottom: 12 }}
                message={`Đề có ${eqs.length} câu hỏi. Thứ tự hiển thị theo số thứ tự trong đề.`} />
              {eqs.map((eq) => {
                const q = eq.question as Record<string, unknown>;
                return (
                  <div key={eq.id as string} style={{ padding: '10px 14px', borderBottom: '1px solid #f1f5f9' }}>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                      <Tag color="blue" style={{ flexShrink: 0, marginTop: 2 }}>Câu {eq.displayOrder as number}</Tag>
                      <div style={{ flex: 1 }}>
                        <span style={{ fontSize: 11, color: '#64748b', marginRight: 8 }}>
                          {(q?.questionCode as string) || ''}
                        </span>
                        <MathRenderer content={(q?.questionText as string) || ''} />
                      </div>
                      <Tag color="green" style={{ flexShrink: 0 }}>{q?.correctOption as string}</Tag>
                    </div>
                  </div>
                );
              })}
            </div>
          );
        })()}
      </Modal>
    </div>
  );
}
