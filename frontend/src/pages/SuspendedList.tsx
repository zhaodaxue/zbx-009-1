import { useState, useEffect } from 'react';
import { Table, Button, Tag, Space, Modal, Form, DatePicker, Input, App, Card, Row, Col, Badge, Statistic } from 'antd';
import { EyeOutlined, EditOutlined, ReloadOutlined, WarningOutlined, SafetyOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import dayjs from 'dayjs';
import { getSuspendedVoyages, adjustVoyage, getDischargePlans } from '../api';
import type { Voyage, DischargePlan } from '../types';
import { STATUS_MAP } from '../types';
import { eventBus, EVENTS, useEventBusListener } from '../stores/eventBus';

interface Props {
  onRefresh?: () => void;
}

const SuspendedList = ({ onRefresh }: Props) => {
  const [voyages, setVoyages] = useState<Voyage[]>([]);
  const [loading, setLoading] = useState(false);
  const [adjustModalOpen, setAdjustModalOpen] = useState(false);
  const [selectedVoyage, setSelectedVoyage] = useState<Voyage | null>(null);
  const [dischargePlans, setDischargePlans] = useState<DischargePlan[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [form] = Form.useForm();
  const navigate = useNavigate();
  const { message } = App.useApp();

  const fetchData = async () => {
    setLoading(true);
    try {
      const [voyagesRes, plansRes] = await Promise.all([
        getSuspendedVoyages(),
        getDischargePlans({ active_only: true })
      ]);
      setVoyages(voyagesRes.data);
      setDischargePlans(plansRes.data);
    } catch (error) {
      console.error('获取暂缓列表失败', error);
      message.error('获取暂缓列表失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  useEventBusListener(EVENTS.VOYAGE_ADJUSTED, () => {
    fetchData();
  });

  useEventBusListener(EVENTS.CALENDAR_REFRESH_REQUESTED, () => {
    fetchData();
  });

  useEventBusListener(EVENTS.SUSPENDED_COUNT_CHANGED, () => {
    fetchData();
  });

  const handleAdjust = (voyage: Voyage) => {
    setSelectedVoyage(voyage);
    form.setFieldsValue({
      new_departure: dayjs(voyage.scheduled_departure).add(1, 'hour'),
      operator: '调度员',
      reason: '避开泄流窗口'
    });
    setAdjustModalOpen(true);
  };

  const handleAdjustSubmit = async () => {
    if (!selectedVoyage) return;
    setSubmitting(true);
    try {
      const values = await form.validateFields();
      const oldStatus = selectedVoyage.status;
      const oldDeparture = selectedVoyage.scheduled_departure;
      const res = await adjustVoyage(selectedVoyage.voyage_id, {
        new_departure: values.new_departure.toISOString(),
        operator: values.operator,
        reason: values.reason
      });

      const newStatus = res.data.status;

      eventBus.emit(EVENTS.VOYAGE_ADJUSTED, {
        voyage_id: selectedVoyage.voyage_id,
        old_status: oldStatus,
        new_status: newStatus,
        old_departure: oldDeparture,
        new_departure: values.new_departure.toISOString(),
      });

      if (res.data.status === 'suspended') {
        message.warning('新时刻仍存在冲突，请继续调整');
      } else {
        message.success('调整成功，冲突已解除');
        setAdjustModalOpen(false);
      }
      fetchData();
      onRefresh?.();
      eventBus.emit(EVENTS.CALENDAR_REFRESH_REQUESTED);
      eventBus.emit(EVENTS.SUSPENDED_COUNT_CHANGED);
    } catch (error: any) {
      message.error(error.response?.data?.detail || '调整失败');
    } finally {
      setSubmitting(false);
    }
  };

  const getConflictingPlan = (voyage: Voyage) => {
    if (!voyage.conflict_plan_id) return null;
    return dischargePlans.find(p => p.plan_id === voyage.conflict_plan_id);
  };

  const highLoadCount = voyages.filter(v => (v.passenger_load_rate || 0) >= 0.85).length;
  const mediumLoadCount = voyages.filter(v => {
    const rate = v.passenger_load_rate || 0;
    return rate >= 0.6 && rate < 0.85;
  }).length;

  const columns = [
    {
      title: '航次ID',
      dataIndex: 'voyage_id',
      key: 'voyage_id',
      width: 80,
      fixed: 'left' as const,
      render: (val: number) => (
        <Tag color="blue" style={{ margin: 0 }}>
          #{val}
        </Tag>
      ),
    },
    {
      title: '筏号',
      dataIndex: 'raft_no',
      key: 'raft_no',
      width: 100,
      render: (val: string) => (
        <span style={{ fontWeight: 600 }}>🚤 {val}</span>
      ),
    },
    {
      title: '计划出发时刻',
      dataIndex: 'scheduled_departure',
      key: 'scheduled_departure',
      render: (val: string) => (
        <div>
          <div style={{ fontWeight: 600 }}>{dayjs(val).format('MM-DD HH:mm')}</div>
          <div style={{ fontSize: 11, color: '#999' }}>
            {dayjs(val).format('YYYY年 dddd')}
          </div>
        </div>
      ),
      width: 160,
    },
    {
      title: '载客情况',
      key: 'passengers',
      width: 180,
      render: (_: any, record: Voyage) => {
        const rate = record.passenger_load_rate || 0;
        const isHigh = rate >= 0.85;
        return (
          <div>
            <Space size={6}>
              <span style={{ fontWeight: 500 }}>
                {record.declared_passengers}/{record.raft_capacity} 人
              </span>
              <Badge
                count={isHigh ? '高风险' : rate >= 0.6 ? '中' : '低'}
                style={{
                  backgroundColor: isHigh ? '#ff4d4f' : rate >= 0.6 ? '#fa8c16' : '#52c41a',
                }}
              />
            </Space>
            <div style={{ marginTop: 6, display: 'flex', alignItems: 'center', gap: 8 }}>
              <div
                style={{
                  flex: 1,
                  height: 6,
                  background: '#f0f0f0',
                  borderRadius: 3,
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    height: '100%',
                    width: `${Math.min(rate * 100, 100)}%`,
                    background: isHigh
                      ? 'linear-gradient(90deg, #ff4d4f 0%, #ff7875 100%)'
                      : rate >= 0.6
                      ? 'linear-gradient(90deg, #fa8c16 0%, #ffa940 100%)'
                      : 'linear-gradient(90deg, #52c41a 0%, #95de64 100%)',
                    borderRadius: 3,
                    transition: 'width 0.3s',
                  }}
                />
              </div>
              <span
                style={{
                  fontSize: 12,
                  fontWeight: 600,
                  color: isHigh ? '#cf1322' : rate >= 0.6 ? '#ad4e00' : '#389e0d',
                  minWidth: 42,
                  textAlign: 'right',
                }}
              >
                {(rate * 100).toFixed(0)}%
              </span>
            </div>
          </div>
        );
      },
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 110,
      render: (status: string) => (
        <Tag color={STATUS_MAP[status]?.color} icon={<WarningOutlined />}>
          {STATUS_MAP[status]?.label}
        </Tag>
      ),
    },
    {
      title: '冲突泄流窗口',
      key: 'conflict',
      render: (_: any, record: Voyage) => {
        const plan = getConflictingPlan(record);
        if (!plan) return <span style={{ color: '#bfbfbf' }}>-</span>;
        return (
          <div>
            <div style={{ marginBottom: 4 }}>
              <Tag color="red" style={{ margin: 0 }}>
                <SafetyOutlined /> {plan.gate_no}
              </Tag>
              <span style={{ marginLeft: 8, fontSize: 12, color: '#595959', fontWeight: 500 }}>
                {dayjs(plan.start_time).format('HH:mm')} -{' '}
                {dayjs(plan.end_time || plan.start_time)
                  .add(plan.duration_minutes, 'minute')
                  .format('HH:mm')}
              </span>
            </div>
            <div style={{ fontSize: 11, color: '#8c8c8c' }}>
              📍 {plan.affected_reach}
            </div>
            <div style={{ fontSize: 11, color: '#bfbfbf', marginTop: 2 }}>
              ⏱ 持续 {plan.duration_minutes} 分钟
            </div>
          </div>
        );
      },
      width: 260,
    },
    {
      title: '冲突原因',
      dataIndex: 'conflict_reason',
      key: 'conflict_reason',
      ellipsis: true,
      render: (val: string) => (
        <div
          style={{
            maxWidth: 320,
            padding: '8px 12px',
            background: 'linear-gradient(135deg, #fffbe6 0%, #fff7e6 100%)',
            borderRadius: 6,
            border: '1px solid #ffe58f',
            fontSize: 12,
            color: '#595959',
            lineHeight: 1.6,
          }}
          title={val}
        >
          <WarningOutlined style={{ color: '#faad14', marginRight: 6 }} />
          {val}
        </div>
      ),
    },
    {
      title: '操作',
      key: 'actions',
      render: (_: any, record: Voyage) => (
        <Space>
          <Button
            type="link"
            icon={<EyeOutlined />}
            onClick={() => navigate(`/voyage/${record.voyage_id}`)}
          >
            详情
          </Button>
          <Button
            type="primary"
            icon={<EditOutlined />}
            onClick={() => handleAdjust(record)}
            size="middle"
          >
            调整时刻
          </Button>
        </Space>
      ),
      width: 160,
      fixed: 'right' as const,
    },
  ];

  return (
    <div style={{ padding: 16 }}>
      <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
        <Col span={6}>
          <Card
            size="small"
            style={{
              borderRadius: 10,
              background: 'linear-gradient(135deg, #fff7e6 0%, #fffbe6 100%)',
              border: '1px solid #ffd591',
            }}
          >
            <Statistic
              title={<span style={{ fontSize: 12, color: '#ad6800' }}>暂缓放筏总数</span>}
              value={voyages.length}
              valueStyle={{ fontSize: 28, fontWeight: 700, color: '#fa8c16' }}
              prefix={<WarningOutlined />}
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card
            size="small"
            style={{
              borderRadius: 10,
              background: 'linear-gradient(135deg, #fff2f0 0%, #fff1f0 100%)',
              border: '1px solid #ffccc7',
            }}
          >
            <Statistic
              title={<span style={{ fontSize: 12, color: '#cf1322' }}>高风险（载客率≥85%）</span>}
              value={highLoadCount}
              valueStyle={{ fontSize: 28, fontWeight: 700, color: '#ff4d4f' }}
              prefix={<SafetyOutlined />}
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card
            size="small"
            style={{
              borderRadius: 10,
              background: 'linear-gradient(135deg, #fffbe6 0%, #fff7e6 100%)',
              border: '1px solid #ffe58f',
            }}
          >
            <Statistic
              title={<span style={{ fontSize: 12, color: '#ad6800' }}>中风险（60%-85%）</span>}
              value={mediumLoadCount}
              valueStyle={{ fontSize: 28, fontWeight: 700, color: '#fa8c16' }}
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card
            size="small"
            style={{
              borderRadius: 10,
              background: 'linear-gradient(135deg, #f6ffed 0%, #f0f5ff 100%)',
              border: '1px solid #b7eb8f',
            }}
          >
            <Statistic
              title={<span style={{ fontSize: 12, color: '#389e0d' }}>活跃泄流计划</span>}
              value={dischargePlans.length}
              valueStyle={{ fontSize: 28, fontWeight: 700, color: '#52c41a' }}
              prefix={<SafetyOutlined />}
            />
          </Card>
        </Col>
      </Row>

      <Card
        title={
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <WarningOutlined style={{ color: '#fa8c16', fontSize: 18 }} />
            <span>暂缓放筏列表</span>
            <Badge count={voyages.length} style={{ backgroundColor: '#fa8c16' }} />
          </div>
        }
        extra={
          <Space>
            <Button type="primary" onClick={() => navigate('/')}>
              📅 打开日历视图
            </Button>
            <Button icon={<ReloadOutlined />} onClick={fetchData} loading={loading}>
              刷新列表
            </Button>
          </Space>
        }
        style={{
          borderRadius: 12,
          boxShadow: '0 2px 12px rgba(0,0,0,0.04)',
        }}
        bodyStyle={{ padding: 0 }}
      >
        {voyages.length === 0 ? (
          <div
            style={{
              textAlign: 'center',
              padding: '80px 0',
              color: '#999',
            }}
          >
            <div style={{ fontSize: 64, marginBottom: 16 }}>🎉</div>
            <div style={{ fontSize: 18, fontWeight: 600, color: '#52c41a', marginBottom: 8 }}>
              太棒了！暂无暂缓放筏的航次
            </div>
            <div style={{ fontSize: 13, color: '#bfbfbf' }}>
              所有航次均已正常放行或无冲突
            </div>
            <Button
              type="primary"
              style={{ marginTop: 20 }}
              onClick={() => navigate('/')}
            >
              返回日历视图
            </Button>
          </div>
        ) : (
          <Table
            columns={columns}
            dataSource={voyages}
            rowKey="voyage_id"
            loading={loading}
            scroll={{ x: 1400 }}
            pagination={{
              pageSize: 10,
              showSizeChanger: true,
              showTotal: (total) => `共 ${total} 条暂缓记录`,
              showQuickJumper: true,
            }}
          />
        )}
      </Card>

      <Modal
        title={
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <EditOutlined style={{ color: '#1677ff' }} />
            <span>调整出发时刻</span>
          </div>
        }
        open={adjustModalOpen}
        onOk={handleAdjustSubmit}
        onCancel={() => setAdjustModalOpen(false)}
        width={560}
        okText="提交调整"
        confirmLoading={submitting}
        okButtonProps={{
          type: 'primary',
          danger: highLoadCount > 0,
        }}
      >
        {selectedVoyage && (
          <div style={{ marginBottom: 20 }}>
            <Card
              size="small"
              type="inner"
              title={
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ fontSize: 14 }}>🚤</span>
                  <span>当前航次信息</span>
                  <Tag color="warning" style={{ marginLeft: 8 }}>
                    {STATUS_MAP[selectedVoyage.status]?.label}
                  </Tag>
                </div>
              }
              style={{
                borderRadius: 8,
                border: '1px solid #ffe58f',
                background: 'linear-gradient(135deg, #fffbe6 0%, #fff7e6 100%)',
              }}
            >
              <Row gutter={16}>
                <Col span={12}>
                  <p style={{ marginBottom: 8 }}>
                    <strong>筏号：</strong>{selectedVoyage.raft_no}
                  </p>
                  <p style={{ marginBottom: 0 }}>
                    <strong>原计划时刻：</strong>
                    <span style={{ color: '#cf1322', fontWeight: 600 }}>
                      {dayjs(selectedVoyage.scheduled_departure).format('YYYY-MM-DD HH:mm')}
                    </span>
                  </p>
                </Col>
                <Col span={12}>
                  <p style={{ marginBottom: 8 }}>
                    <strong>载客：</strong>
                    {selectedVoyage.declared_passengers}/{selectedVoyage.raft_capacity} 人
                  </p>
                  <p style={{ marginBottom: 0 }}>
                    <strong>载客率：</strong>
                    <Tag color={(selectedVoyage.passenger_load_rate || 0) >= 0.85 ? 'red' : 'green'}>
                      {((selectedVoyage.passenger_load_rate || 0) * 100).toFixed(1)}%
                    </Tag>
                  </p>
                </Col>
              </Row>
              <div
                style={{
                  marginTop: 12,
                  padding: '10px 12px',
                  background: '#fff',
                  borderRadius: 6,
                  border: '1px dashed #ffa940',
                  fontSize: 12,
                }}
              >
                <WarningOutlined style={{ color: '#faad14', marginRight: 6 }} />
                <span style={{ color: '#595959' }}>{selectedVoyage.conflict_reason}</span>
              </div>
            </Card>
          </div>
        )}
        <Form form={form} layout="vertical">
          <Form.Item
            name="new_departure"
            label={
              <span>
                <span style={{ color: '#ff4d4f' }}>*</span> 新出发时刻
              </span>
            }
            rules={[{ required: true, message: '请选择新的出发时刻' }]}
            tooltip="建议避开泄流窗口时段（7:00-20:00）"
          >
            <DatePicker
              showTime={{
                format: 'HH:mm',
                minuteStep: 15,
                hideDisabledOptions: true,
                disabledHours: () => [0, 1, 2, 3, 4, 5, 6, 21, 22, 23],
              }}
              format="YYYY-MM-DD HH:mm"
              style={{ width: '100%' }}
              showNow={false}
              size="large"
            />
          </Form.Item>
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item
                name="operator"
                label={
                  <span>
                    <span style={{ color: '#ff4d4f' }}>*</span> 操作人
                  </span>
                }
                rules={[{ required: true, message: '请输入操作人' }]}
              >
                <Input placeholder="请输入调度员姓名" size="large" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                label="泄流窗口参考"
                tooltip="当前活跃的泄流计划数量"
              >
                <Tag color="red" style={{ margin: 0, fontSize: 13, padding: '4px 10px' }}>
                  🔴 {dischargePlans.length} 个活跃泄流窗口
                </Tag>
              </Form.Item>
            </Col>
          </Row>
          <Form.Item
            name="reason"
            label="调整原因"
          >
            <Input.TextArea
              rows={2}
              placeholder="请输入调整原因（可选，如：避开高峰泄流、协调乘客时间等）"
              size="large"
            />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default SuspendedList;
