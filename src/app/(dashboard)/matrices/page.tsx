'use client';
import React, { useEffect, useState } from 'react';
import { Table, Button, Tag, Space, Modal, Form, Input, Select, InputNumber, message, Popconfirm } from 'antd';
import { PlusOutlined, EditOutlined, DeleteOutlined, TableOutlined } from '@ant-design/icons';
import { api } from '@/lib/api-client';
import { BLOOM_LEVELS, getBloomLabel } from '@/lib/constants';

export default function MatricesPage() {
  const [matrices, setMatrices] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editItem, setEditItem] = useState<Record<string, unknown> | null>(null);
  const [facets, setFacets] = useState<{ contentDomains: string[]; sourceReferences: string[] }>({
    contentDomains: [],
    sourceReferences: [],
  });
  const [form] = Form.useForm();

  const load = () => {
    setLoading(true);
    api.get<Record<string, unknown>[]>('/matrices').then(setMatrices).catch(console.error).finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
    api
      .get<{ facets?: { contentDomains: string[]; sourceReferences: string[] } }>('/questions?page=1&pageSize=1')
      .then((res) => {
        if (res?.facets) setFacets(res.facets);
      })
      .catch(console.error);
  }, []);

  const openCreate = () => {
    setEditItem(null);
    form.resetFields();
    form.setFieldsValue({ items: [{ requiredCount: 5 }] });
    setModalOpen(true);
  };

  const openEdit = (rec: Record<string, unknown>) => {
    setEditItem(rec);
    const items = (rec.items as Record<string, unknown>[]) || [];
    form.setFieldsValue({
      name: rec.name,
      description: rec.description,
      items: items.map((it) => ({
        contentDomain: it.contentDomain || undefined,
        sourceReference: it.sourceReference || undefined,
        bloomLevel: it.bloomLevel || undefined,
        requiredCount: it.requiredCount || 1,
      })),
    });
    setModalOpen(true);
  };

  const onSave = async () => {
    try {
      const values = await form.validateFields();
      if (editItem) {
        await api.patch(`/matrices/${(editItem as Record<string, unknown>).id}`, values);
        message.success('Đã cập nhật ma trận.');
      } else {
        await api.post('/matrices', values);
        message.success('Đã tạo ma trận.');
      }
      setModalOpen(false);
      load();
    } catch (err: unknown) {
      if ((err as { errorFields?: unknown })?.errorFields) return;
      message.error((err as Error).message);
    }
  };

  const onDelete = async (id: string) => {
    try { await api.del(`/matrices/${id}`); message.success('Đã xóa.'); load(); }
    catch (err: unknown) { message.error((err as Error).message); }
  };

  const columns = [
    { title: 'Tên ma trận', dataIndex: 'name', render: (v: string) => <span style={{ fontWeight: 600 }}>{v}</span> },
    {
      title: 'Cấu trúc Metadata',
      dataIndex: 'items',
      render: (items: { contentDomain?: string; sourceReference?: string; bloomLevel?: string; requiredCount: number }[]) => (
        <Space size={4} wrap>
          {(items || []).slice(0, 3).map((it, idx) => (
            <Tag key={idx} color="green">
              {it.contentDomain ? it.contentDomain.slice(0, 26) : 'Mọi lĩnh vực'}
              {it.bloomLevel ? ` · ${it.bloomLevel}` : ''} ({it.requiredCount})
            </Tag>
          ))}
          {(items || []).length > 3 && <Tag>+{(items || []).length - 3} ô</Tag>}
        </Space>
      ),
    },
    { title: 'Số ô', dataIndex: 'items', width: 80, align: 'center' as const, render: (items: unknown[]) => items?.length || 0 },
    {
      title: 'Tổng câu',
      dataIndex: 'items',
      key: 'total',
      width: 95,
      align: 'center' as const,
      render: (items: { requiredCount: number }[]) => (
        <Tag color="success" style={{ fontWeight: 700 }}>{items?.reduce((s, i) => s + i.requiredCount, 0) || 0} câu</Tag>
      ),
    },
    {
      title: 'Thao tác',
      width: 120,
      render: (_: unknown, rec: Record<string, unknown>) => (
        <Space>
          <Button size="small" icon={<EditOutlined />} onClick={() => openEdit(rec)} />
          <Popconfirm title="Xóa ma trận?" onConfirm={() => onDelete(rec.id as string)}>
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
          <h2><TableOutlined style={{ color: 'var(--accent-primary)' }} /> Ma trận Đề thi</h2>
          <div className="page-header-sub">
            Liên kết trực tiếp với Metadata Ngân hàng câu hỏi: Nội dung / Lĩnh vực, Số Văn bản căn cứ và Bloom (6 mức độ)
          </div>
        </div>
        <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>Tạo ma trận</Button>
      </div>

      <div className="content-card" style={{ padding: 0, overflow: 'hidden' }}>
        <Table dataSource={matrices} columns={columns} rowKey="id" loading={loading} size="middle" />
      </div>

      <Modal
        title={editItem ? 'Sửa ma trận đề thi' : 'Tạo ma trận đề thi mới'}
        open={modalOpen}
        onCancel={() => setModalOpen(false)}
        onOk={onSave}
        width={960}
        okText="Lưu ma trận"
        cancelText="Hủy"
        styles={{ body: { maxHeight: '72vh', overflowY: 'auto' } }}
      >
        <Form form={form} layout="vertical">
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <Form.Item name="name" label="Tên ma trận" rules={[{ required: true, message: 'Vui lòng nhập tên ma trận' }]}>
              <Input placeholder="VD: Đề đánh giá KĐV 2026 — 40 câu" />
            </Form.Item>
            <Form.Item name="description" label="Mô tả (tùy chọn)">
              <Input placeholder="Ghi chú phạm vi kiến thức..." />
            </Form.Item>
          </div>

          <Form.List name="items">
            {(fields, { add, remove }) => (
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                  <span style={{ fontWeight: 600 }}>
                    Các ô ma trận ({fields.length} ô — tổng {fields.reduce((sum, f) => {
                      const items: Record<string, unknown>[] = form.getFieldValue('items') || [];
                      return sum + (Number(items[f.name]?.requiredCount) || 0);
                    }, 0)} câu):
                  </span>
                  <Button type="dashed" size="small" onClick={() => add({ requiredCount: 5 })} icon={<PlusOutlined />}>
                    Thêm ô ma trận
                  </Button>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '2.4fr 2fr 1.4fr 80px 36px', gap: '4px 8px', marginBottom: 6 }}>
                  {['Nội dung / Lĩnh vực', 'Số Văn bản căn cứ', 'Bloom (6 mức độ)', 'Số câu', ''].map((h, i) => (
                    <div key={i} style={{ fontSize: 12, color: 'var(--text-secondary)', fontWeight: 600, paddingLeft: 4 }}>{h}</div>
                  ))}
                </div>

                {fields.map(({ key, name, ...restField }) => (
                  <div key={key} style={{ display: 'grid', gridTemplateColumns: '2.4fr 2fr 1.4fr 80px 36px', gap: '4px 8px', marginBottom: 8, alignItems: 'center' }}>
                    <Form.Item {...restField} name={[name, 'contentDomain']} style={{ margin: 0 }}>
                      <Select
                        placeholder="Tất cả lĩnh vực"
                        allowClear
                        showSearch
                        size="small"
                        options={facets.contentDomains.map(d => ({ value: d, label: d }))}
                      />
                    </Form.Item>
                    <Form.Item {...restField} name={[name, 'sourceReference']} style={{ margin: 0 }}>
                      <Select
                        placeholder="Tất cả văn bản"
                        allowClear
                        showSearch
                        size="small"
                        options={facets.sourceReferences.map(r => ({ value: r, label: r }))}
                      />
                    </Form.Item>
                    <Form.Item {...restField} name={[name, 'bloomLevel']} style={{ margin: 0 }}>
                      <Select
                        placeholder="Mọi mức Bloom"
                        allowClear
                        size="small"
                        options={BLOOM_LEVELS.map(b => ({ value: b.code, label: getBloomLabel(b.code) }))}
                      />
                    </Form.Item>
                    <Form.Item {...restField} name={[name, 'requiredCount']} style={{ margin: 0 }}>
                      <InputNumber min={1} max={200} size="small" placeholder="SL" style={{ width: '100%' }} />
                    </Form.Item>
                    <Button size="small" danger onClick={() => remove(name)} icon={<DeleteOutlined />} />
                  </div>
                ))}

                {fields.length === 0 && (
                  <div style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '16px 0' }}>
                    Nhấn &quot;Thêm ô ma trận&quot; để chọn tiêu chí Metadata và số lượng câu hỏi.
                  </div>
                )}
              </div>
            )}
          </Form.List>
        </Form>
      </Modal>
    </div>
  );
}
