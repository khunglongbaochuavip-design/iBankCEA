'use client';
import React, { useEffect, useState } from 'react';
import { Table, Tag, Button, Tabs, Alert, Space } from 'antd';
import { BarChartOutlined, DownloadOutlined, EyeOutlined, ExperimentOutlined, SwapOutlined } from '@ant-design/icons';
import { api } from '@/lib/api-client';
import { useRouter } from 'next/navigation';
import { getBloomLabel } from '@/lib/constants';

interface ItemStatRow {
  questionId: string;
  questionCode: string;
  contentDomain: string | null;
  bloomLevel: string | null;
  correctOption: string;
  questionText: string;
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

export default function ResultsPage() {
  const router = useRouter();
  const [sessions, setSessions] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedSession, setSelectedSession] = useState<Record<string, unknown> | null>(null);
  const [attempts, setAttempts] = useState<Record<string, unknown>[]>([]);
  const [itemStats, setItemStats] = useState<ItemStatRow[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);

  useEffect(() => {
    api.get<Record<string, unknown>[]>('/results').then(setSessions).catch(console.error).finally(() => setLoading(false));
  }, []);

  const loadSessionResults = (rec: Record<string, unknown>) => {
    const sid = rec.id as string;
    setSelectedSession(rec);
    setDetailLoading(true);
    Promise.all([
      api.get<Record<string, unknown>[]>(`/results?sessionId=${sid}`),
      api.get<{ items: ItemStatRow[] }>(`/questions/stats?sessionId=${sid}`),
    ])
      .then(([attData, statData]) => {
        setAttempts(attData || []);
        setItemStats(statData?.items || []);
      })
      .catch(console.error)
      .finally(() => setDetailLoading(false));
  };

  const onExport = (sid: string) => {
    api.download(`/results/export?sessionId=${sid}`, `results_${sid}.xlsx`);
  };

  const sessionColumns = [
    { title: 'Phiên thi', dataIndex: 'name', render: (v: string) => <span style={{ fontWeight: 600 }}>{v}</span> },
    { title: 'Đề thi', dataIndex: ['exam', 'name'] },
    {
      title: 'Hình thức',
      dataIndex: 'examMode',
      width: 170,
      render: (m: string) =>
        m === 'fixed_for_analysis' ? (
          <Tag color="geekblue" icon={<ExperimentOutlined />}>Đề cố định phân tích</Tag>
        ) : (
          <Tag color="green" icon={<SwapOutlined />}>Đề ngẫu nhiên</Tag>
        ),
    },
    { title: 'Thí sinh', dataIndex: 'totalParticipants', width: 85, align: 'center' as const },
    { title: 'Đã nộp', dataIndex: 'submittedAttempts', width: 80, align: 'center' as const },
    { title: 'Điểm TB', dataIndex: 'avgScore', width: 90, align: 'center' as const, render: (v: number | null) => v !== null ? <Tag color="green">{v}</Tag> : '—' },
    {
      title: '',
      width: 190,
      render: (_: unknown, rec: Record<string, unknown>) => (
        <Space size={6}>
          <Button size="small" icon={<EyeOutlined />} onClick={() => loadSessionResults(rec)}>Chi tiết</Button>
          <Button size="small" icon={<DownloadOutlined />} onClick={() => onExport(rec.id as string)}>Excel</Button>
        </Space>
      ),
    },
  ];

  const attemptColumns = [
    { title: 'Thí sinh', dataIndex: ['student', 'fullName'], render: (v: string) => <span style={{ fontWeight: 600 }}>{v}</span> },
    { title: 'Email', dataIndex: ['student', 'email'] },
    { title: 'Điểm', dataIndex: 'score', width: 80, render: (v: number) => <Tag color={v >= 5 ? 'green' : 'red'} style={{ fontWeight: 700 }}>{v}</Tag> },
    { title: 'Đúng', dataIndex: 'numCorrect', width: 65, align: 'center' as const },
    { title: 'Sai', dataIndex: 'numWrong', width: 65, align: 'center' as const },
    {
      title: 'Thoát màn hình',
      key: 'away',
      width: 140,
      render: (_: unknown, rec: Record<string, unknown>) => {
        const count = Number(rec.awayCount || 0);
        const sec = Number(rec.awayTotalSeconds || 0);
        const color = count === 0 ? 'green' : (sec >= 30 || count >= 3 ? 'red' : 'orange');
        return <Tag color={color} style={{ fontWeight: 600 }}>{count} lần ({sec}s)</Tag>;
      },
    },
    { title: '', width: 80, render: (_: unknown, rec: Record<string, unknown>) => <Button size="small" icon={<EyeOutlined />} onClick={() => router.push(`/results/${rec.id}`)}>Xem</Button> },
  ];

  const itemStatColumns = [
    { title: 'ID câu hỏi', dataIndex: 'questionCode', width: 140, render: (c: string) => <span className="code-badge">{c}</span> },
    { title: 'Nội dung / Lĩnh vực', dataIndex: 'contentDomain', width: 185, ellipsis: true, render: (v: string) => v || '—' },
    { title: 'Bloom', dataIndex: 'bloomLevel', width: 110, render: (b: string) => b ? <Tag color="green">{getBloomLabel(b)}</Tag> : '—' },
    { title: 'Lượt giao', dataIndex: 'assignedCount', width: 85, align: 'center' as const },
    { title: 'Trả lời', dataIndex: 'answeredCount', width: 75, align: 'center' as const },
    { title: 'A (Đúng)', dataIndex: 'countA', width: 82, align: 'center' as const, render: (v: number) => <Tag color="success" style={{ margin: 0, fontWeight: 700 }}>{v}</Tag> },
    { title: 'B', dataIndex: 'countB', width: 58, align: 'center' as const },
    { title: 'C', dataIndex: 'countC', width: 58, align: 'center' as const },
    { title: 'D', dataIndex: 'countD', width: 58, align: 'center' as const },
    { title: 'Bỏ trống', dataIndex: 'blankCount', width: 82, align: 'center' as const },
    {
      title: 'Độ khó (p)',
      dataIndex: 'pValue',
      width: 105,
      align: 'center' as const,
      render: (p: number | null) => {
        if (p === null) return '—';
        const color = p >= 0.8 ? 'cyan' : p >= 0.3 ? 'green' : 'volcano';
        return <Tag color={color} style={{ fontWeight: 700, margin: 0 }}>{p.toFixed(2)}</Tag>;
      },
    },
  ];

  return (
    <div>
      <div className="page-header">
        <div>
          <h2><BarChartOutlined style={{ color: 'var(--accent-primary)' }} /> Kết quả &amp; Phân tích</h2>
          <div className="page-header-sub">
            Theo dõi điểm thí sinh, xuất dữ liệu CTT cho đề cố định và tra cứu thống kê thực nghiệm (p, A/B/C/D) theo từng câu hỏi
          </div>
        </div>
      </div>

      <div className="content-card">
        <div className="content-card-title">Tổng hợp theo phiên thi</div>
        <Table dataSource={sessions} columns={sessionColumns} rowKey="id" loading={loading} size="middle" scroll={{ x: 860 }} />
      </div>

      {selectedSession && (
        <div className="content-card">
          <div className="content-card-title" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
            <span>Phiên thi: {selectedSession.name as string}</span>
            {selectedSession.examMode === 'fixed_for_analysis' ? (
              <Tag color="geekblue" icon={<ExperimentOutlined />}>Đề cố định phục vụ phân tích CTT</Tag>
            ) : (
              <Tag color="green" icon={<SwapOutlined />}>Đề ngẫu nhiên theo từng thí sinh</Tag>
            )}
          </div>

          <Tabs
            items={[
              {
                key: 'attempts',
                label: `Bài làm thí sinh (${attempts.length})`,
                children: (
                  <Table dataSource={attempts} columns={attemptColumns} rowKey="id" loading={detailLoading} size="middle" />
                ),
              },
              {
                key: 'item-stats',
                label: `Thống kê theo câu hỏi (${itemStats.length} câu)`,
                children: (
                  <div>
                    <Alert
                      type={selectedSession.examMode === 'fixed_for_analysis' ? 'info' : 'warning'}
                      showIcon
                      style={{ marginBottom: 14 }}
                      message={
                        selectedSession.examMode === 'fixed_for_analysis'
                          ? 'Phiên thi Đề cố định: Toàn bộ thí sinh làm cùng bộ câu hỏi — hỗ trợ đầy đủ thống kê từng câu hỏi (p, phân bố A/B/C/D) và xuất Excel phân tích toàn đề theo lý thuyết trắc nghiệm cổ điển (CTT).'
                          : 'Phiên thi Đề ngẫu nhiên: Hỗ trợ đầy đủ phân tích cấp độ câu hỏi (chỉ số độ khó thực nghiệm p và phân bố phương án nhiễu A/B/C/D theo mã câu hỏi). Các phép phân tích toàn đề CTT (độ tin cậy, tương quan câu–tổng điểm) cần phiên Đề cố định hoặc mô hình IRT/Rasch.'
                      }
                    />
                    <Table
                      dataSource={itemStats}
                      columns={itemStatColumns}
                      rowKey="questionId"
                      loading={detailLoading}
                      size="small"
                      scroll={{ x: 980 }}
                      pagination={{ pageSize: 20, showTotal: (t) => `Tổng ${t} câu hỏi đã giao trong phiên` }}
                    />
                  </div>
                ),
              },
            ]}
          />
        </div>
      )}
    </div>
  );
}
