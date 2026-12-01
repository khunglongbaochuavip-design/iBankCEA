'use client';
import React, { useEffect, useState } from 'react';
import { Table, Spin, Tag } from 'antd';
import {
  TeamOutlined, BookOutlined, FileTextOutlined, BarChartOutlined,
  PlayCircleOutlined, TrophyOutlined, DashboardOutlined, CheckCircleOutlined,
} from '@ant-design/icons';
import { api } from '@/lib/api-client';
import { useAuth } from '@/components/providers/AuthProvider';
import { ORG_INFO } from '@/lib/constants';

export default function DashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/dashboard').then((d) => setData(d as Record<string, unknown>)).catch(console.error).finally(() => setLoading(false));
  }, []);

  if (loading || !data) return <div style={{ textAlign: 'center', padding: 80 }}><Spin size="large" /></div>;

  if (user?.role === 'student') {
    return (
      <div>
        <div className="page-header">
          <div>
            <h2><DashboardOutlined style={{ color: 'var(--accent-primary)' }} /> Tổng quan</h2>
            <div className="page-header-sub">{ORG_INFO.unitName}</div>
          </div>
        </div>
        <div className="stat-grid">
          <div className="stat-card">
            <div className="stat-card-icon"><FileTextOutlined /></div>
            <div className="stat-card-value">{(data as Record<string, unknown>).mySessions as number || 0}</div>
            <div className="stat-card-label">Bài thi được phân công</div>
          </div>
          <div className="stat-card">
            <div className="stat-card-icon"><CheckCircleOutlined /></div>
            <div className="stat-card-value">{(data as Record<string, unknown>).myAttempts as number || 0}</div>
            <div className="stat-card-label">Bài thi đã hoàn thành</div>
          </div>
          <div className="stat-card">
            <div className="stat-card-icon"><TrophyOutlined /></div>
            <div className="stat-card-value">{(data as Record<string, unknown>).avgScore as number ?? '—'}</div>
            <div className="stat-card-label">Điểm trung bình</div>
          </div>
        </div>
      </div>
    );
  }

  const stats = data.stats as Record<string, number>;
  const qStatus = data.questionsByStatus as Record<string, number>;
  const recents = data.recentAttempts as { id: string; studentName: string; examName: string; score: number; submittedAt: string }[];

  return (
    <div>
      <div className="page-header">
        <div>
          <h2><DashboardOutlined style={{ color: 'var(--accent-primary)' }} /> Tổng quan hệ thống</h2>
          <div className="page-header-sub">
            Theo dõi nhanh số liệu ngân hàng câu hỏi, đề thi và hoạt động khảo thí tại {ORG_INFO.unitShort}
          </div>
        </div>
      </div>

      <div className="stat-grid">
        <div className="stat-card">
          <div className="stat-card-icon"><TeamOutlined /></div>
          <div className="stat-card-value">{stats?.totalUsers || 0}</div>
          <div className="stat-card-label">Tổng người dùng</div>
        </div>
        <div className="stat-card">
          <div className="stat-card-icon"><BookOutlined /></div>
          <div className="stat-card-value">{stats?.totalQuestions || 0}</div>
          <div className="stat-card-label">Câu hỏi trong ngân hàng</div>
        </div>
        <div className="stat-card">
          <div className="stat-card-icon"><FileTextOutlined /></div>
          <div className="stat-card-value">{stats?.totalExams || 0}</div>
          <div className="stat-card-label">Đề thi đã tạo</div>
        </div>
        <div className="stat-card">
          <div className="stat-card-icon"><PlayCircleOutlined /></div>
          <div className="stat-card-value">{stats?.totalSessions || 0}</div>
          <div className="stat-card-label">Phiên thi trực tuyến</div>
        </div>
      </div>

      <div className="two-col-grid">
        <div className="content-card">
          <div className="content-card-title">
            <BarChartOutlined style={{ color: 'var(--accent-primary)' }} /> Câu hỏi theo trạng thái
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            <Tag color="default" style={{ padding: '4px 10px', fontSize: 13 }}>Nháp: <strong>{qStatus?.draft || 0}</strong></Tag>
            <Tag color="orange" style={{ padding: '4px 10px', fontSize: 13 }}>Chờ duyệt: <strong>{qStatus?.pending_review || 0}</strong></Tag>
            <Tag color="green" style={{ padding: '4px 10px', fontSize: 13 }}>Đã duyệt: <strong>{qStatus?.approved || 0}</strong></Tag>
            <Tag color="red" style={{ padding: '4px 10px', fontSize: 13 }}>Từ chối: <strong>{qStatus?.rejected || 0}</strong></Tag>
            <Tag color="cyan" style={{ padding: '4px 10px', fontSize: 13 }}>Lưu trữ: <strong>{qStatus?.archived || 0}</strong></Tag>
          </div>
        </div>
        <div className="content-card">
          <div className="content-card-title">
            <TrophyOutlined style={{ color: 'var(--accent-primary)' }} /> Bài thi gần đây
          </div>
          <Table
            size="small"
            pagination={false}
            dataSource={recents || []}
            rowKey="id"
            columns={[
              { title: 'Thí sinh', dataIndex: 'studentName' },
              { title: 'Đề thi', dataIndex: 'examName' },
              { title: 'Điểm', dataIndex: 'score', render: (v: number) => <Tag color={v >= 5 ? 'green' : 'red'}>{v}</Tag> },
            ]}
          />
        </div>
      </div>
    </div>
  );
}
