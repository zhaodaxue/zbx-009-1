import { useState, useEffect, useCallback } from 'react';
import { Layout, Menu, theme, Badge, Card, Row, Col, Statistic, Tag } from 'antd';
import {
  CalendarOutlined,
  WarningOutlined,
  FileTextOutlined,
  ThunderboltOutlined,
  DashboardOutlined,
  CheckCircleOutlined,
  ScheduleOutlined,
  SafetyOutlined,
} from '@ant-design/icons';
import { Routes, Route, Link, useLocation, useNavigate } from 'react-router-dom';
import type { MenuProps } from 'antd';
import CalendarView from './pages/CalendarView';
import SuspendedList from './pages/SuspendedList';
import VoyageDetail from './pages/VoyageDetail';
import DischargePlans from './pages/DischargePlans';
import { getStats } from './api';
import type { Stats } from './types';
import { eventBus, EVENTS, useEventBusListener, useStatsStore } from './stores/eventBus';
import { updateStatsFromVoyageChange } from './services/calendarService';
import type { VoyageAdjustedPayload } from './types';
import dayjs from 'dayjs';

const { Header, Content, Sider } = Layout;

type MenuItem = Required<MenuProps>['items'][number];

const App = () => {
  const [collapsed, setCollapsed] = useState(false);
  const [stats, setStats] = useState<Stats | null>(null);
  const location = useLocation();
  const navigate = useNavigate();
  const {
    token: { colorBgContainer, borderRadiusLG },
  } = theme.useToken();

  const { suspendedCount, setSuspendedCount } = useStatsStore();

  const fetchStats = useCallback(async () => {
    try {
      const res = await getStats();
      setStats(res.data);
      setSuspendedCount(res.data.suspended);
    } catch (error) {
      console.error('获取统计数据失败', error);
    }
  }, [setSuspendedCount]);

  useEffect(() => {
    fetchStats();
    const unsubscribeSuspended = eventBus.on(EVENTS.SUSPENDED_COUNT_CHANGED, () => {
      fetchStats();
    });
    const unsubscribeRefresh = eventBus.on(EVENTS.STATS_REFRESH_REQUESTED, (newStats?: Stats) => {
      if (newStats) {
        setStats(newStats);
        setSuspendedCount(newStats.suspended);
      } else {
        fetchStats();
      }
    });
    return () => {
      unsubscribeSuspended();
      unsubscribeRefresh();
    };
  }, [fetchStats, setSuspendedCount]);

  useEventBusListener(EVENTS.VOYAGE_ADJUSTED, (payload: VoyageAdjustedPayload) => {
    if (stats && payload.old_status && payload.new_status) {
      const newStats = updateStatsFromVoyageChange(stats, payload.old_status, payload.new_status);
      setStats(newStats);
      setSuspendedCount(newStats.suspended);
    }
  });

  const menuItems: MenuItem[] = [
    {
      key: '/',
      icon: (
        <Badge count={suspendedCount > 0 ? suspendedCount : 0} size="small" offset={[6, -2]}>
          <CalendarOutlined />
        </Badge>
      ),
      label: '航次日历',
      onClick: () => navigate('/'),
    },
    {
      key: '/suspended',
      icon: (
        <Badge count={suspendedCount > 0 ? suspendedCount : 0} size="small" offset={[6, -2]} color="#fa8c16">
          <WarningOutlined />
        </Badge>
      ),
      label: '暂缓列表',
      onClick: () => navigate('/suspended'),
    },
    {
      key: '/discharge-plans',
      icon: <ThunderboltOutlined />,
      label: '泄流计划',
      onClick: () => navigate('/discharge-plans'),
    },
  ];

  const selectedKey = location.pathname.startsWith('/voyage') ? '/' : location.pathname;

  const handleStatsChange = useCallback((newStats: Stats) => {
    setStats(newStats);
    setSuspendedCount(newStats.suspended);
  }, [setSuspendedCount]);

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Sider
        collapsible
        collapsed={collapsed}
        onCollapse={(value) => setCollapsed(value)}
        trigger={null}
        width={240}
        style={{
          background: colorBgContainer,
          borderRight: '1px solid #f0f0f0',
          boxShadow: '2px 0 8px rgba(0,0,0,0.04)',
        }}
      >
        <div
          style={{
            height: 64,
            margin: 12,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: 10,
            background: 'linear-gradient(135deg, #1677ff 0%, #69b1ff 100%)',
            color: '#fff',
            fontWeight: 700,
            fontSize: collapsed ? 14 : 16,
            boxShadow: '0 4px 12px rgba(22,119,255,0.25)',
          }}
        >
          {collapsed ? '筏' : '筏运调度系统'}
        </div>

        <Menu
          mode="inline"
          selectedKeys={[selectedKey]}
          items={menuItems}
          style={{ border: 'none', padding: '8px 12px' }}
        />

        {!collapsed && stats && (
          <div style={{ padding: '16px 12px', marginTop: 'auto' }}>
            <Card
              size="small"
              title={
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <DashboardOutlined style={{ color: '#1677ff' }} />
                  <span style={{ fontSize: 13 }}>调度总览</span>
                </div>
              }
              style={{
                borderRadius: 10,
                border: '1px solid #f0f0f0',
                boxShadow: '0 2px 8px rgba(0,0,0,0.04)',
              }}
              bodyStyle={{ padding: '12px' }}
            >
              <Row gutter={[8, 12]}>
                <Col span={12}>
                  <Statistic
                    title={<span style={{ fontSize: 11 }}>总航次</span>}
                    value={stats.total_voyages}
                    valueStyle={{ fontSize: 18, fontWeight: 700 }}
                    prefix={<ScheduleOutlined style={{ fontSize: 14, color: '#666' }} />}
                  />
                </Col>
                <Col span={12}>
                  <Statistic
                    title={<span style={{ fontSize: 11 }}>暂缓放筏</span>}
                    value={stats.suspended}
                    valueStyle={{ fontSize: 18, fontWeight: 700, color: '#fa8c16' }}
                    prefix={<WarningOutlined style={{ fontSize: 14, color: '#fa8c16' }} />}
                  />
                </Col>
                <Col span={12}>
                  <Statistic
                    title={<span style={{ fontSize: 11 }}>待放行</span>}
                    value={stats.ready}
                    valueStyle={{ fontSize: 18, fontWeight: 700, color: '#1677ff' }}
                    prefix={<SafetyOutlined style={{ fontSize: 14, color: '#1677ff' }} />}
                  />
                </Col>
                <Col span={12}>
                  <Statistic
                    title={<span style={{ fontSize: 11 }}>已放行</span>}
                    value={stats.departed}
                    valueStyle={{ fontSize: 18, fontWeight: 700, color: '#52c41a' }}
                    prefix={<CheckCircleOutlined style={{ fontSize: 14, color: '#52c41a' }} />}
                  />
                </Col>
              </Row>
              <div style={{ marginTop: 12, padding: '8px 10px', background: '#fafafa', borderRadius: 6 }}>
                <div style={{ fontSize: 11, color: '#8c8c8c', marginBottom: 4 }}>
                  活跃泄流计划
                </div>
                <Tag
                  color={stats.active_discharge_plans > 0 ? 'red' : 'green'}
                  style={{ margin: 0, fontSize: 12 }}
                >
                  <ThunderboltOutlined /> {stats.active_discharge_plans} 个
                </Tag>
              </div>
              <div style={{ marginTop: 10, fontSize: 10, color: '#bfbfbf', textAlign: 'center' }}>
                更新于 {dayjs().format('HH:mm:ss')}
              </div>
            </Card>
          </div>
        )}
      </Sider>

      <Layout>
        <Header
          style={{
            padding: '0 24px',
            background: colorBgContainer,
            borderBottom: '1px solid #f0f0f0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 600, color: '#262626' }}>
              {location.pathname === '/' && '航次日历调度'}
              {location.pathname === '/suspended' && '暂缓放筏管理'}
              {location.pathname === '/discharge-plans' && '泄流计划管理'}
              {location.pathname.startsWith('/voyage') && '航次详情'}
            </h2>
            {location.pathname === '/' && stats && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Tag color="warning">
                  <WarningOutlined /> 暂缓 {stats.suspended}
                </Tag>
                <Tag color="processing">
                  <SafetyOutlined /> 待放行 {stats.ready}
                </Tag>
                <Tag color="success">
                  <CheckCircleOutlined /> 已放行 {stats.departed}
                </Tag>
              </div>
            )}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: 13, color: '#8c8c8c' }}>
            <span>调度员</span>
            <div
              style={{
                width: 32,
                height: 32,
                borderRadius: '50%',
                background: 'linear-gradient(135deg, #1677ff 0%, #69b1ff 100%)',
                color: '#fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontWeight: 600,
              }}
            >
              调
            </div>
          </div>
        </Header>

        <Content
          style={{
            margin: 0,
            padding: 0,
            background: '#f5f7fa',
            minHeight: 'calc(100vh - 64px)',
          }}
        >
          <div
            style={{
              background: colorBgContainer,
              borderRadius: 0,
              minHeight: '100%',
            }}
          >
            <Routes>
              <Route path="/" element={<CalendarView onStatsChange={handleStatsChange} />} />
              <Route
                path="/suspended"
                element={<SuspendedList onRefresh={() => { fetchStats(); eventBus.emit(EVENTS.CALENDAR_REFRESH_REQUESTED); }} />}
              />
              <Route path="/voyage/:id" element={<VoyageDetail onBack={() => navigate(-1)} />} />
              <Route
                path="/discharge-plans"
                element={<DischargePlans onRefresh={() => { fetchStats(); eventBus.emit(EVENTS.CALENDAR_REFRESH_REQUESTED); }} />}
              />
            </Routes>
          </div>
        </Content>
      </Layout>
    </Layout>
  );
};

export default App;
