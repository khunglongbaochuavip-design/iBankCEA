'use client';
import React, { useState } from 'react';
import { Form, Input, Button, message, ConfigProvider } from 'antd';
import { UserOutlined, LockOutlined, SafetyCertificateOutlined } from '@ant-design/icons';
import { useRouter } from 'next/navigation';
import { AuthProvider, useAuth } from '@/components/providers/AuthProvider';
import { ORG_INFO } from '@/lib/constants';

function LoginForm() {
  const { login } = useAuth();
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  const onFinish = async (values: { email: string; password: string }) => {
    setLoading(true);
    try {
      const u = await login(values.email, values.password);
      message.success('Đăng nhập thành công!');
      router.push(u.role === 'student' ? '/my-exams' : '/dashboard');
    } catch (err: unknown) {
      message.error((err as Error).message || 'Đăng nhập thất bại.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-container">
      <div className="login-shell">
        {/* Left: Institutional Brand Panel */}
        <div className="login-brand-panel">
          <div>
            <div className="login-brand-logo-wrap">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/logo-cea.png" alt="Logo VNU-CEA" />
            </div>

            <div style={{ marginTop: 28 }}>
              <div className="login-brand-eyebrow">
                <SafetyCertificateOutlined />
                <span>Hệ thống Khảo thí & Ngân hàng Câu hỏi</span>
              </div>
              <h1 className="login-brand-title">
                Quản lý Ngân hàng Câu hỏi chuẩn hoá
              </h1>
              <p className="login-brand-desc">
                Nền tảng biên soạn, thẩm định câu hỏi theo thang Bloom 6 mức độ, tổ chức thi trực tuyến và phân tích kết quả tập trung.
              </p>
            </div>
          </div>

          <div className="login-org-box">
            <strong>{ORG_INFO.unitName}</strong>
            <div>Giám đốc: {ORG_INFO.director}</div>
          </div>
        </div>

        {/* Right: Clean Sign-in Form */}
        <div className="login-form-panel">
          <div className="login-form-header">
            <h2>Đăng nhập hệ thống</h2>
            <p>Sử dụng tài khoản được cấp để truy cập {ORG_INFO.appName}.</p>
          </div>

          <Form onFinish={onFinish} layout="vertical" size="large">
            <Form.Item
              name="email"
              label="Email"
              rules={[{ required: true, message: 'Vui lòng nhập email!' }]}
            >
              <Input
                prefix={<UserOutlined style={{ color: 'var(--text-muted)' }} />}
                placeholder="name@vnu-cea.edu.vn"
              />
            </Form.Item>
            <Form.Item
              name="password"
              label="Mật khẩu"
              rules={[{ required: true, message: 'Vui lòng nhập mật khẩu!' }]}
            >
              <Input.Password
                prefix={<LockOutlined style={{ color: 'var(--text-muted)' }} />}
                placeholder="Nhập mật khẩu"
              />
            </Form.Item>
            <Form.Item style={{ marginTop: 24, marginBottom: 8 }}>
              <Button
                type="primary"
                htmlType="submit"
                block
                loading={loading}
                style={{ height: 46, borderRadius: 10, fontWeight: 600, fontSize: 15 }}
              >
                Đăng nhập
              </Button>
            </Form.Item>
          </Form>

          <div className="login-author-note">
            Tác giả: {ORG_INFO.author}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <ConfigProvider
      theme={{
        token: {
          colorPrimary: '#22a06b',
          colorPrimaryHover: '#1b8759',
          colorLink: '#1b8759',
          borderRadius: 10,
          fontFamily: "'Be Vietnam Pro', 'Plus Jakarta Sans', -apple-system, sans-serif",
        },
      }}
    >
      <AuthProvider>
        <LoginForm />
      </AuthProvider>
    </ConfigProvider>
  );
}
