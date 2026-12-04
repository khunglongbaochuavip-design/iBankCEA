'use client';
import React, { useState, useEffect } from 'react';
import { Layout, Menu, Avatar, Dropdown, ConfigProvider, Spin, Button, Tooltip, message } from 'antd';
import { useRouter, usePathname } from 'next/navigation';
import {
  DashboardOutlined, BookOutlined, CheckSquareOutlined, ImportOutlined,
  TableOutlined, FileTextOutlined, PlayCircleOutlined, BarChartOutlined,
  TeamOutlined, SettingOutlined, LogoutOutlined, LockOutlined,
  MenuFoldOutlined, MenuUnfoldOutlined, AppstoreOutlined
} from '@ant-design/icons';
import { AuthProvider, useAuth } from '@/components/providers/AuthProvider';
import { dispatchChristmasChange } from '@/components/ChristmasTheme';
import { api } from '@/lib/api-client';
import {
  ORG_INFO, ROLE_LABELS, ROLE_COLORS,
  canManageUsers, canManageSettings, canManageQuestions,
  canReviewQuestions, canManageExams, canImportQuestions,
} from '@/lib/constants';

const { Sider, Header, Content } = Layout;

function DashboardLayoutInner({ children }: { children: React.ReactNode }) {
  const { user, loading, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [xmasEnabled, setXmasEnabled] = useState<boolean>(true);
  const [togglingXmas, setTogglingXmas] = useState(false);

  useEffect(() => {
    fetch('/api/theme', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => { if (typeof d?.christmasEnabled === 'boolean') setXmasEnabled(d.christmasEnabled); })
      .catch(() => {});
    const onChange = (e: Event) => {
      const ce = e as CustomEvent<{ enabled: boolean }>;
      if (typeof ce.detail?.enabled === 'boolean') setXmasEnabled(ce.detail.enabled);
    };
    window.addEventListener('qbank-christmas-changed', onChange);
    return () => window.removeEventListener('qbank-christmas-changed', onChange);
  }, []);

  const onToggleChristmas = async () => {
    setTogglingXmas(true);
    try {
      const next = !xmasEnabled;
      await api.post('/theme', { christmasEnabled: next });
      setXmasEnabled(next);
      dispatchChristmasChange(next);
      message.success(next ? 'Đã bật giao diện Giáng sinh 2026!' : 'Đã tắt giao diện Giáng sinh.');
    } catch (err: unknown) {
      message.error((err as Error).message || 'Không thể cập nhật giao diện.');
    } finally {
      setTogglingXmas(false);
    }
  };

  useEffect(() => {
    const checkMobile = () => {
      const mobile = window.innerWidth < 768;
      setIsMobile(mobile);
      if (mobile) setCollapsed(true);
    };
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh', background: 'var(--bg-canvas)' }}>
        <Spin size="large" tip="Đang tải..." />
      </div>
    );
  }
  if (!user) { router.push('/login'); return null; }

  const navItems: { key: string; icon: React.ReactNode; label: string }[] = [
    { key: '/dashboard', icon: <DashboardOutlined />, label: 'Tổng quan' },
  ];

  if (canManageQuestions(user.role)) {
    navItems.push({ key: '/questions', icon: <BookOutlined />, label: 'Ngân hàng câu hỏi' });
  }
  if (canReviewQuestions(user.role)) {
    navItems.push({ key: '/review', icon: <CheckSquareOutlined />, label: 'Hàng chờ phê duyệt' });
  }
  if (canImportQuestions(user.role) || user.role === 'teacher') {
    navItems.push({ key: '/import-export', icon: <ImportOutlined />, label: 'Nhập / Xuất Excel' });
  }
  if (canManageExams(user.role)) {
    navItems.push(
      { key: '/matrices', icon: <TableOutlined />, label: 'Ma trận đề thi' },
      { key: '/exams', icon: <FileTextOutlined />, label: 'Đề thi' },
      { key: '/sessions', icon: <PlayCircleOutlined />, label: 'Phiên thi trực tuyến' },
      { key: '/results', icon: <BarChartOutlined />, label: 'Kết quả & Phân tích' },
    );
  }
  if (user.role === 'student') {
    navItems.push(
      { key: '/my-exams', icon: <PlayCircleOutlined />, label: 'Bài thi của tôi' },
      { key: '/my-results', icon: <BarChartOutlined />, label: 'Kết quả của tôi' },
    );
  }
  if (canManageUsers(user.role)) {
    navItems.push(
      { key: '/master', icon: <AppstoreOutlined />, label: 'Danh mục hệ thống' },
      { key: '/users', icon: <TeamOutlined />, label: 'Quản lý người dùng' }
    );
  }
  if (canManageSettings(user.role)) {
    navItems.push({ key: '/settings', icon: <SettingOutlined />, label: 'Cài đặt hệ thống' });
  }

  const userMenuItems = [
    { key: 'changePassword', icon: <LockOutlined />, label: 'Đổi mật khẩu' },
    { type: 'divider' as const },
    { key: 'logout', icon: <LogoutOutlined />, label: 'Đăng xuất', danger: true },
  ];

  const handleUserMenu = ({ key }: { key: string }) => {
    if (key === 'logout') { logout(); router.push('/login'); }
    if (key === 'changePassword') router.push('/change-password');
  };

  const selectedKey = navItems.find(i => pathname.startsWith(i.key))?.key || '/dashboard';

  return (
    <Layout className="app-layout">
      {/* Mobile backdrop when sidebar drawer is open */}
      {isMobile && !collapsed && (
        <div
          onClick={() => setCollapsed(true)}
          style={{ position: 'fixed', inset: 0, background: 'rgba(18, 33, 24, 0.35)', zIndex: 99 }}
        />
      )}
      <Sider
        className="app-sider"
        collapsible
        collapsed={collapsed}
        trigger={null}
        width={264}
        collapsedWidth={isMobile ? 0 : 72}
        style={
          isMobile
            ? { position: 'fixed', left: 0, top: 0, bottom: 0, height: '100vh', zIndex: 100, overflow: 'auto' }
            : { position: 'sticky', top: 0, height: '100vh', overflow: 'auto' }
        }
      >
        <div
          className="sidebar-logo"
          onClick={() => { router.push(user.role === 'student' ? '/my-exams' : '/dashboard'); if (isMobile) setCollapsed(true); }}
          title={ORG_INFO.unitName}
        >
          {collapsed ? (
            <div className="sidebar-logo-compact">CEA</div>
          ) : (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img src="/logo-cea.png" alt="Logo VNU-CEA" className="sidebar-logo-img" />
          )}
        </div>

        <Menu
          mode="inline"
          selectedKeys={[selectedKey]}
          items={navItems}
          onClick={({ key }) => {
            router.push(key);
            if (isMobile) setCollapsed(true);
          }}
          style={{ flex: 1, overflowY: 'auto' }}
        />

        {!collapsed && (
          <div className="sidebar-org-footer">
            <div className="sidebar-org-unit">{ORG_INFO.unitName}</div>
            <div className="sidebar-org-director">Giám đốc: <strong>{ORG_INFO.director}</strong></div>
            <div className="sidebar-org-author">Tác giả: {ORG_INFO.author}</div>
          </div>
        )}
      </Sider>

      <Layout style={{ minWidth: 0, background: 'var(--bg-canvas)' }}>
        <Header className="app-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <Button
              type="text"
              icon={collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
              onClick={() => setCollapsed(!collapsed)}
              style={{ color: 'var(--text-secondary)', fontSize: 17 }}
            />
            <span className="header-org-pill">{ORG_INFO.unitName}</span>
            {user.role === 'student' && (
              <div style={{ display: 'flex', gap: 6 }}>
                <Button
                  size="small"
                  type={pathname.startsWith('/my-exams') ? 'primary' : 'default'}
                  icon={<PlayCircleOutlined />}
                  onClick={() => router.push('/my-exams')}
                >
                  Bài thi
                </Button>
                <Button
                  size="small"
                  type={pathname.startsWith('/my-results') ? 'primary' : 'default'}
                  icon={<BarChartOutlined />}
                  onClick={() => router.push('/my-results')}
                >
                  Kết quả
                </Button>
              </div>
            )}
          </div>

          <div className="header-right">
            {canManageSettings(user.role) && (
              <Tooltip title={xmasEnabled ? 'Nhấn để tắt hiệu ứng Giáng sinh 2026' : 'Nhấn để bật hiệu ứng Giáng sinh 2026'}>
                <button
                  type="button"
                  disabled={togglingXmas}
                  onClick={onToggleChristmas}
                  className={`xmas-admin-toggle ${xmasEnabled ? 'is-on' : ''}`}
                >
                  <span>🎄</span>
                  {!isMobile && <span>Giáng sinh: {xmasEnabled ? 'Bật' : 'Tắt'}</span>}
                </button>
              </Tooltip>
            )}
            <Dropdown menu={{ items: userMenuItems, onClick: handleUserMenu }} placement="bottomRight">
              <div className="header-user">
                <Avatar
                  size={34}
                  style={{
                    background: ROLE_COLORS[user.role] || '#22a06b',
                    fontWeight: 700,
                    fontSize: 14,
                    flexShrink: 0,
                  }}
                >
                  {user.fullName?.charAt(0)}
                </Avatar>
                {!isMobile && (
                  <div style={{ lineHeight: 1.3 }}>
                    <div className="header-user-name">{user.fullName}</div>
                    <div className="header-user-role">{ROLE_LABELS[user.role]}</div>
                  </div>
                )}
              </div>
            </Dropdown>
          </div>
        </Header>

        <Content className="app-content">
          {children}
          <footer className="app-bottom-footer">
            <div>
              <strong>{ORG_INFO.unitName}</strong> · Giám đốc: {ORG_INFO.director}
            </div>
            <div className="app-bottom-footer-author">
              {ORG_INFO.author}
            </div>
          </footer>
        </Content>
      </Layout>
    </Layout>
  );
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <ConfigProvider
      theme={{
        token: {
          colorPrimary: '#22a06b',
          colorPrimaryHover: '#1b8759',
          colorLink: '#1b8759',
          colorSuccess: '#16a34a',
          borderRadius: 10,
          colorBorder: '#e3ede7',
          colorBorderSecondary: '#edf4f0',
          fontFamily: "'Be Vietnam Pro', 'Plus Jakarta Sans', -apple-system, sans-serif",
        },
        components: {
          Table: { borderRadius: 12, headerBg: '#f4f9f6' },
          Card: { borderRadius: 14 },
          Modal: { borderRadiusLG: 16 },
        },
      }}
    >
      <AuthProvider>
        <DashboardLayoutInner>{children}</DashboardLayoutInner>
      </AuthProvider>
    </ConfigProvider>
  );
}
