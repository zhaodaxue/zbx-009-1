import { useState, useEffect } from 'react';
import { Layout, Menu, theme, Badge, Card, Row, Col, Statistic } from 'antd';
import {
  CalendarOutlined,
  WarningOutlined,
  FileTextOutlined,
  ThunderboltOutlined,
  DashboardOutlined,
} from '@ant-design/icons';
import { Routes, Route, Link, useLocation } from 'react-router-dom';
import type { MenuProps } from 'antd';
import CalendarView from './pages/CalendarView';
import SuspendedList from './pages/SuspendedList';
import VoyageDetail from './pages/VoyageDetail';
import DischargePlans from './pages/DischargePlans';
import { getStats } from './api';
import type { Stats } from './types';

const { Header, Content, Sider } = Layout;

type MenuItem = Required<MenuProps>['items'][number];

const App = () => {
  const [collapsed, setCollapsed] = useState(false);
  const [stats, setStats] = useState<Stats | null>(null);
  const location = useLocation();
  const {
    token: { colorBgContainer, borderRadiusLG },
  } = theme.useToken();

  const fetchStats = async () => {
    try {
      const res = await getStats();
      setStats(res.data);
    } catch (error) {
      console.error('获取统计数据失败', error);
    }
  };

  useEffect(() => {
    fetchStats();
    const interval = setInterval(fetchStats, 30000);
    return () => clearInterval(interval);
  }, []);

  const menuItems: MenuItem[] = [
    {
      key: '/',
      icon: <DashboardOutlined />,
      label: <Link to="/">调度总览</Link>,
    },
    {
      key: '/calendar',
      icon: <CalendarOutlined />,
      label: <Link to="/calendar">航次日历</Link>,
    },
    {
      key: '/suspended',
      icon: (
        <Badge count={stats?.suspended || 0} size="small" offset={[10, 0]}>
          <WarningOutlined />
        </Badge>
      ),
      label: <Link to="/suspended">暂缓列表</Link>,
    },
    {
      key: '/discharge-plans',
      icon: <ThunderboltOutlined />,
      label: <Link to="/discharge-plans">泄流计划维护</Link>,
    },
  ];

  const Dashboard = () => (
    <div>
      <Row gutter={[16, 16]}>
        <Col xs={24} sm={12} md={6}>
          <Card>
            <Statistic
              title="今日航次总数"
              value={stats?.total_voyages || 0}
              prefix={<FileTextOutlined />}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} md={6}>
          <Card>
            <Statistic
              title="暂缓放筏"
              value={stats?.suspended || 0}
              valueStyle={{ color: '#faad14' }}
              prefix={<WarningOutlined />}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} md={6}>
          <Card>
            <Statistic
              title="待放行"
              value={stats?.ready || 0}
              valueStyle={{ color: '#1677ff' }}
              prefix={<CalendarOutlined />}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} md={6}>
          <Card>
            <Statistic
              title="已放行"
              value={stats?.departed || 0}
              valueStyle={{ color: '#52c41a' }}
              prefix={<ThunderboltOutlined />}
            />
          </Card>
        </Col>
      </Row>

      <Card
        title="系统说明"
        style={{ marginTop: 16 }}
        type="inner"
      >
        <div style={{ lineHeight: 2 }}>
          <p><strong>冲突检测规则：</strong>若航次计划出发时刻落在某泄流影响窗口内，且申报载客数达到额定载客的 85% 及以上，该航次自动进入「暂缓放筏」状态。</p>
          <p><strong>处理流程：</strong>调度员在「暂缓列表」中查看冲突详情，调整出发时刻，系统自动重新检测冲突，解除冲突后转为「待放行」，可进行放行登记。</p>
          <p><strong>暂缓期间重复提交：</strong>每次提交新时刻都会重新检测冲突，所有调整历史会被记录，可在航次详情中查看。</p>
        </div>
      </Card>

      <Card
        title="图例说明"
        style={{ marginTop: 16 }}
        type="inner"
      >
        <div className="legend">
          <div className="legend-item">
            <div className="legend-color" style={{ background: '#3b82f6' }}></div>
            <span>待放行</span>
          </div>
          <div className="legend-item">
            <div className="legend-color" style={{ background: '#f59e0b' }}></div>
            <span>暂缓放筏</span>
          </div>
          <div className="legend-item">
            <div className="legend-color" style={{ background: '#10b981' }}></div>
            <span>已放行</span>
          </div>
          <div className="legend-item">
            <div className="legend-color" style={{ background: 'rgba(239, 68, 68, 0.3)', border: '1px solid #dc2626' }}></div>
            <span>泄流窗口</span>
          </div>
        </div>
      </Card>
    </div>
  );

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Sider
        collapsible
        collapsed={collapsed}
        onCollapse={(value) => setCollapsed(value)}
      >
        <div
          style={{
            height: 64,
            margin: 16,
            background: 'rgba(255, 255, 255, 0.2)',
            borderRadius: 8,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#fff',
            fontSize: collapsed ? 12 : 16,
            fontWeight: 600,
          }}
        >
          {collapsed ? '竹筏' : '🚣 竹筏调度台'}
        </div>
        <Menu
          theme="dark"
          selectedKeys={[location.pathname]}
          mode="inline"
          items={menuItems}
        />
      </Sider>
      <Layout>
        <Header style={{ padding: 0, background: colorBgContainer }}>
          <div style={{ padding: '0 24px', fontSize: 18, fontWeight: 600 }}>
            竹筏漂流调度台 - 泄流窗口冲突联调系统
          </div>
        </Header>
        <Content style={{ margin: '24px 16px', padding: 24, minHeight: 280, background: colorBgContainer, borderRadius: borderRadiusLG }}>
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/calendar" element={<CalendarView />} />
            <Route path="/suspended" element={<SuspendedList onRefresh={fetchStats} />} />
            <Route path="/voyage/:id" element={<VoyageDetail onBack={() => window.history.back()} />} />
            <Route path="/discharge-plans" element={<DischargePlans onRefresh={fetchStats} />} />
          </Routes>
        </Content>
      </Layout>
    </Layout>
  );
};

export default App;
