'use client';
import React, { useState, useEffect } from 'react';
import { Upload, Button, Table, Tag, message, Alert, Space, Divider, Select, Input, Checkbox } from 'antd';
import {
  DownloadOutlined, InboxOutlined, CheckCircleOutlined, ImportOutlined,
  ExportOutlined, SearchOutlined,
} from '@ant-design/icons';
import { api } from '@/lib/api-client';
import { BLOOM_LEVELS, BLOOM_LEVEL_MAP, QUESTION_STATUS_LABELS } from '@/lib/constants';

export default function ImportExportPage() {
  const [preview, setPreview] = useState<{
    batchId: string;
    totalRows: number;
    validCount: number;
    errorCount: number;
    preview: Record<string, unknown>[];
  } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [autoApprove, setAutoApprove] = useState(true);

  const [exportSearch, setExportSearch] = useState('');
  const [exportDomain, setExportDomain] = useState('');
  const [exportSourceRef, setExportSourceRef] = useState('');
  const [exportBloom, setExportBloom] = useState('');
  const [exportStatus, setExportStatus] = useState('');

  const [facets, setFacets] = useState<{ contentDomains: string[]; sourceReferences: string[] }>({
    contentDomains: [],
    sourceReferences: [],
  });

  useEffect(() => {
    api
      .get<{ facets?: { contentDomains: string[]; sourceReferences: string[] } }>('/questions?page=1&pageSize=1')
      .then((res) => {
        if (res?.facets) setFacets(res.facets);
      })
      .catch(console.error);
  }, []);

  const onUpload = async (file: File) => {
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const data = await api.upload('/questions/import/preview', formData) as {
        batchId: string;
        totalRows: number;
        validCount: number;
        errorCount: number;
        preview: Record<string, unknown>[];
      };
      setPreview(data);
      message.success(`Đã đọc ${data.totalRows} dòng. ${data.validCount} hợp lệ, ${data.errorCount} lỗi.`);
    } catch (err: unknown) {
      message.error((err as Error).message);
    } finally {
      setUploading(false);
    }
    return false;
  };

  const onConfirm = async () => {
    if (!preview) return;
    setConfirming(true);
    try {
      const data = await api.post<{ imported: number; errors: number }>('/questions/import/confirm', {
        batchId: preview.batchId,
        autoApprove,
      });
      message.success(`Đã nhập ${data.imported} câu hỏi thành công. ${data.errors} lỗi.`);
      setPreview(null);
      api
        .get<{ facets?: { contentDomains: string[]; sourceReferences: string[] } }>('/questions?page=1&pageSize=1')
        .then((res) => { if (res?.facets) setFacets(res.facets); })
        .catch(() => {});
    } catch (err: unknown) {
      message.error((err as Error).message);
    } finally {
      setConfirming(false);
    }
  };

  const onDownloadTemplate = () => {
    api.download('/questions/import/template', 'qbank_vnu_cea_template.xlsx');
  };

  const onExportQuestions = () => {
    const qs = new URLSearchParams();
    if (exportSearch) qs.set('search', exportSearch);
    if (exportDomain) qs.set('contentDomain', exportDomain);
    if (exportSourceRef) qs.set('sourceReference', exportSourceRef);
    if (exportBloom) qs.set('bloomLevel', exportBloom);
    if (exportStatus) qs.set('status', exportStatus);
    api.download(`/questions/export?${qs}`, 'qbank_vnu_cea_export.xlsx');
  };

  const previewColumns = [
    { title: 'Dòng', dataIndex: 'row', width: 65 },
    {
      title: 'Trạng thái',
      dataIndex: 'valid',
      width: 95,
      render: (v: boolean) => (v ? <Tag color="green">Hợp lệ</Tag> : <Tag color="red">Lỗi</Tag>),
    },
    {
      title: 'ID câu hỏi',
      dataIndex: ['data', 'questionCode'],
      width: 130,
      render: (v: string) => v ? <span className="code-badge">{v}</span> : <span style={{ color: 'var(--text-muted)' }}>Tự sinh</span>,
    },
    { title: 'Nội dung / Lĩnh vực', dataIndex: ['data', 'contentDomain'], width: 160, ellipsis: true },
    { title: 'Văn bản căn cứ', dataIndex: ['data', 'sourceReference'], width: 150, ellipsis: true },
    {
      title: 'Bloom',
      dataIndex: ['data', 'bloomLevel'],
      width: 115,
      render: (code: string) => {
        const b = code ? BLOOM_LEVEL_MAP[code] : null;
        return b ? <span className="bloom-pill" style={{ background: b.bg, color: b.color }}>{b.label}</span> : '—';
      },
    },
    { title: 'Nội dung câu hỏi', dataIndex: ['data', 'questionText'], ellipsis: true },
    {
      title: 'Đáp án',
      dataIndex: ['data', 'correctOption'],
      width: 75,
      align: 'center' as const,
      render: (v: string) => v ? <Tag color="success">{v}</Tag> : null,
    },
    {
      title: 'Ghi chú lỗi',
      dataIndex: 'error',
      ellipsis: true,
      render: (v: string) => (v ? <span style={{ color: '#dc2626' }}>{v}</span> : null),
    },
  ];

  return (
    <div>
      <div className="page-header">
        <div>
          <h2><ImportOutlined style={{ color: 'var(--accent-primary)' }} /> Nhập / Xuất Câu hỏi Excel</h2>
          <div className="page-header-sub">
            Chuẩn hoá theo cấu trúc Metadata: ID câu hỏi, Nội dung/Lĩnh vực, Số Văn bản căn cứ, Bloom (6 mức độ) và Đáp án A mặc định đúng
          </div>
        </div>
      </div>

      <div className="two-col-grid" style={{ marginBottom: 24 }}>
        {/* Import Box */}
        <div className="content-card" style={{ marginBottom: 0 }}>
          <div className="content-card-title">Nhập hàng loạt câu hỏi từ Excel</div>
          <Space direction="vertical" size={14} style={{ width: '100%' }}>
            <Alert
              type="success"
              showIcon
              message="Biểu mẫu chuẩn VNU-CEA"
              description="Gồm 4 trường Metadata (ID câu hỏi, Nội dung/Lĩnh vực, Số Văn bản căn cứ, Bloom B1–B6), Ngữ cảnh, Nội dung câu hỏi và 4 đáp án A–D (mặc định A là đáp án đúng)."
            />
            <Button icon={<DownloadOutlined />} onClick={onDownloadTemplate} type="primary">
              Tải file Excel Mẫu (.xlsx) kèm Hướng dẫn
            </Button>
            <Upload.Dragger beforeUpload={onUpload} accept=".xlsx,.xls" showUploadList={false} disabled={uploading}>
              <p className="ant-upload-drag-icon"><InboxOutlined style={{ color: 'var(--accent-primary)' }} /></p>
              <p className="ant-upload-text">Kéo thả file Excel vào đây hoặc nhấn để chọn</p>
              <p className="ant-upload-hint">Chấp nhận định dạng .xlsx hoặc .xls</p>
            </Upload.Dragger>
          </Space>
        </div>

        {/* Export Box */}
        <div className="content-card" style={{ marginBottom: 0 }}>
          <div className="content-card-title">Lọc & Xuất Ngân hàng câu hỏi ra Excel</div>
          <Space direction="vertical" size={12} style={{ width: '100%' }}>
            <p style={{ color: 'var(--text-secondary)', fontSize: 13.5, margin: 0 }}>
              Chọn điều kiện lọc theo Metadata bên dưới để xuất danh sách câu hỏi chuẩn hoá ra file Excel (.xlsx):
            </p>
            <Input
              placeholder="Từ khóa (ID câu hỏi, lĩnh vực, văn bản, nội dung...)"
              prefix={<SearchOutlined style={{ color: 'var(--text-muted)' }} />}
              value={exportSearch}
              onChange={(e) => setExportSearch(e.target.value)}
              allowClear
            />
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <Select
                placeholder="Nội dung / Lĩnh vực"
                allowClear
                showSearch
                value={exportDomain || undefined}
                onChange={(v) => setExportDomain(v || '')}
                options={facets.contentDomains.map(d => ({ value: d, label: d }))}
              />
              <Select
                placeholder="Số Văn bản căn cứ"
                allowClear
                showSearch
                value={exportSourceRef || undefined}
                onChange={(v) => setExportSourceRef(v || '')}
                options={facets.sourceReferences.map(r => ({ value: r, label: r }))}
              />
              <Select
                placeholder="Bloom (6 mức độ)"
                allowClear
                value={exportBloom || undefined}
                onChange={(v) => setExportBloom(v || '')}
                options={BLOOM_LEVELS.map(b => ({ value: b.code, label: b.label }))}
              />
              <Select
                placeholder="Trạng thái câu hỏi"
                allowClear
                value={exportStatus || undefined}
                onChange={(v) => setExportStatus(v || '')}
              >
                {Object.entries(QUESTION_STATUS_LABELS).map(([k, v]) => (
                  <Select.Option key={k} value={k}>{v}</Select.Option>
                ))}
              </Select>
            </div>
            <Button type="primary" icon={<ExportOutlined />} onClick={onExportQuestions} style={{ marginTop: 4 }}>
              Xuất câu hỏi ra Excel (.xlsx)
            </Button>
          </Space>
        </div>
      </div>

      {preview && (
        <div className="content-card">
          <div className="content-card-title">Xem trước dữ liệu nhập ({preview.totalRows} dòng)</div>
          <Alert
            type={preview.errorCount > 0 ? 'warning' : 'success'}
            showIcon
            style={{ marginBottom: 16 }}
            message={`${preview.validCount} dòng hợp lệ, ${preview.errorCount} dòng có lỗi`}
          />
          <Table
            dataSource={preview.preview}
            columns={previewColumns}
            rowKey="row"
            size="small"
            scroll={{ x: 1000 }}
            pagination={{ pageSize: 20 }}
          />
          <Divider />
          <Space wrap align="center">
            <Checkbox checked={autoApprove} onChange={(e) => setAutoApprove(e.target.checked)}>
              Tự động duyệt ngay (sẵn sàng đưa vào Ma trận &amp; Đề thi)
            </Checkbox>
            <Button
              type="primary"
              icon={<CheckCircleOutlined />}
              onClick={onConfirm}
              loading={confirming}
              disabled={preview.validCount === 0}
            >
              Xác nhận nhập {preview.validCount} câu hỏi hợp lệ
            </Button>
          </Space>
        </div>
      )}
    </div>
  );
}
