'use client';
import React, { useEffect, useState } from 'react';
import { Form, Input, Button, message, Divider, Switch } from 'antd';
import { SettingOutlined, SaveOutlined } from '@ant-design/icons';
import { api } from '@/lib/api-client';
import { dispatchChristmasChange } from '@/components/ChristmasTheme';

export default function SettingsPage() {
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [xmasEnabled, setXmasEnabled] = useState(true);
  const [togglingXmas, setTogglingXmas] = useState(false);

  useEffect(() => {
    api.get<{ key: string; value: string }[]>('/settings').then((settings) => {
      const vals: Record<string, string> = {};
      settings.forEach(s => { vals[s.key] = s.value; });
      form.setFieldsValue(vals);
      if (vals.christmas_theme_enabled !== undefined) {
        setXmasEnabled(vals.christmas_theme_enabled !== 'false');
      }
    });
  }, [form]);

  const onSave = async () => {
    setLoading(true);
    try {
      const values = await form.validateFields();
      await api.post('/settings', { settings: values });
      message.success('Đã lưu cài đặt.');
    } catch (err: unknown) { message.error((err as Error).message); }
    finally { setLoading(false); }
  };

  const onToggleChristmas = async (checked: boolean) => {
    setTogglingXmas(true);
    try {
      await api.post('/theme', { christmasEnabled: checked });
      setXmasEnabled(checked);
      dispatchChristmasChange(checked);
      message.success(checked ? 'Đã bật hiệu ứng Giáng sinh 2026 trên toàn hệ thống!' : 'Đã tắt hiệu ứng Giáng sinh.');
    } catch (err: unknown) {
      message.error((err as Error).message || 'Không thể cập nhật giao diện.');
    } finally {
      setTogglingXmas(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h2><SettingOutlined style={{ color: 'var(--accent-primary)' }} /> Cài đặt Hệ thống</h2>
          <div className="page-header-sub">Cấu hình thông số chung và giao diện lễ hội cho toàn hệ thống</div>
        </div>
      </div>

      <div className="content-card" style={{ maxWidth: 640, marginBottom: 20 }}>
        <div className="content-card-title">🎄 Giao diện Giáng sinh 2026</div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16 }}>
          <div>
            <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
              Hiệu ứng Giáng sinh (Tuyết rơi, Ông già Noel, Cây thông, Slogan 2026)
            </div>
            <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4 }}>
              Áp dụng đồng bộ trên màn hình Đăng nhập, Quản trị, Thí sinh và phòng thi — không ảnh hưởng bố cục hay tính năng.
            </div>
          </div>
          <Switch
            checked={xmasEnabled}
            loading={togglingXmas}
            onChange={onToggleChristmas}
            checkedChildren="Bật"
            unCheckedChildren="Tắt"
          />
        </div>
      </div>

      <div className="content-card" style={{ maxWidth: 640 }}>
        <div className="content-card-title">Thông số vận hành</div>
        <Form form={form} layout="vertical">
          <Form.Item name="app_name" label="Tên ứng dụng"><Input placeholder="QBank VNU-CEA" /></Form.Item>
          <Form.Item name="school_name" label="Tên đơn vị"><Input placeholder="Trung tâm Kiểm định chất lượng Giáo dục - ĐHQGHN" /></Form.Item>
          <Form.Item name="default_exam_duration" label="Thời lượng thi mặc định (phút)"><Input type="number" placeholder="45" /></Form.Item>
          <Form.Item name="max_attempts" label="Số lần thi tối đa"><Input type="number" placeholder="1" /></Form.Item>
          <Divider />
          <Button type="primary" icon={<SaveOutlined />} onClick={onSave} loading={loading}>Lưu cài đặt</Button>
        </Form>
      </div>
    </div>
  );
}
