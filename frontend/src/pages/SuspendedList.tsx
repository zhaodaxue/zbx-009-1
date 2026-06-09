import { useState, useEffect } from 'react';
import { Table, Button, Tag, Space, Modal, Form, DatePicker, Input, App, Card, Row, Col } from 'antd';
import { EyeOutlined, EditOutlined, ReloadOutlined, WarningOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import dayjs from 'dayjs';
import { getSuspendedVoyages, adjustVoyage, getDischargePlans } from '../api';
import type { Voyage, DischargePlan } from '../types';
import { STATUS_MAP } from '../types';

interface Props {
  onRefresh?: () => void;
}

const SuspendedList = ({ onRefresh }: Props) => {
  const [voyages, setVoyages] = useState<Voyage[]>([]);
  const [loading, setLoading] = useState(false);
  const [adjustModalOpen, setAdjustModalOpen] = useState(false);
  const [selectedVoyage, setSelectedVoyage] = useState<Voyage | null>(null);
  const [dischargePlans, setDischargePlans] = useState<DischargePlan[]>([]);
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
    try {
      const values = await form.validateFields();
      const res = await adjustVoyage(selectedVoyage.voyage_id, {
        new_departure: values.new_departure.toISOString(),
        operator: values.operator,
        reason: values.reason
      });

      if (res.data.status === 'suspended') {
        message.warning('新时刻仍存在冲突，请继续调整');
      } else {
        message.success('调整成功，冲突已解除');
        setAdjustModalOpen(false);
      }
      fetchData();
      onRefresh?.();
    } catch (error: any) {
      message.error(error.response?.data?.detail || '调整失败');
    }
  };

  const getConflictingPlan = (voyage: Voyage) => {
    if (!voyage.conflict_plan_id) return null;
    return dischargePlans.find(p => p.plan_id === voyage.conflict_plan_id);
  };

  const columns = [
    {
      title: '航次ID',
      dataIndex: 'voyage_id',
      key: 'voyage_id',
      width: 80,
    },
    {
      title: '筏号',
      dataIndex: 'raft_no',
      key: 'raft_no',
      width: 100,
    },
    {
      title: '计划出发时刻',
      dataIndex: 'scheduled_departure',
      key: 'scheduled_departure',
      render: (val: string) => dayjs(val).format('YYYY-MM-DD HH:mm'),
      width: 160,
    },
    {
      title: '载客情况',
      key: 'passengers',
      render: (_: any, record: Voyage) => {
        const rate = record.passenger_load_rate || 0;
        return (
          <Space>
            <span>{record.declared_passengers}/{record.raft_capacity} 人</span>
            <Tag color={rate >= 0.85 ? 'red' : 'green'}>
              {(rate * 100).toFixed(1)}%
            </Tag>
          </Space>
        );
      },
      width: 160,
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      render: (status: string) => (
        <Tag color={STATUS_MAP[status]?.color}>
          {STATUS_MAP[status]?.label}
        </Tag>
      ),
      width: 100,
    },
    {
      title: '冲突泄流窗口',
      key: 'conflict',
      render: (_: any, record: Voyage) => {
        const plan = getConflictingPlan(record);
        if (!plan) return '-';
        return (
          <div>
            <div>
              <Tag color="red">{plan.gate_no}</Tag>
              {dayjs(plan.start_time).format('HH:mm')} - {dayjs(plan.end_time || plan.start_time).add(plan.duration_minutes, 'minute').format('HH:mm')}
            </div>
            <div style={{ fontSize: 12, color: '#666', marginTop: 4 }}>
              {plan.affected_reach}
            </div>
          </div>
        );
      },
      width: 240,
    },
    {
      title: '冲突原因',
      dataIndex: 'conflict_reason',
      key: 'conflict_reason',
      ellipsis: true,
      render: (val: string) => (
        <div style={{ maxWidth: 300 }} title={val}>
          <WarningOutlined style={{ color: '#faad14', marginRight: 4 }} />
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
    <div>
      <Card
        title={`暂缓放筏列表（${voyages.length}）`}
        extra={
          <Button icon={<ReloadOutlined />} onClick={fetchData} loading={loading}>
            刷新
          </Button>
        }
      >
        {voyages.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '40px 0', color: '#999' }}>
            <div style={{ fontSize: 48, marginBottom: 16 }}>🎉</div>
            <div>暂无暂缓放筏的航次</div>
          </div>
        ) : (
          <Table
            columns={columns}
            dataSource={voyages}
            rowKey="voyage_id"
            loading={loading}
            scroll={{ x: 1200 }}
            pagination={{
              pageSize: 10,
              showSizeChanger: true,
              showTotal: (total) => `共 ${total} 条`,
            }}
          />
        )}
      </Card>

      <Modal
        title="调整出发时刻"
        open={adjustModalOpen}
        onOk={handleAdjustSubmit}
        onCancel={() => setAdjustModalOpen(false)}
        width={520}
        okText="提交调整"
        confirmLoading={loading}
      >
        {selectedVoyage && (
          <div style={{ marginBottom: 16 }}>
            <Card size="small" type="inner" title="当前航次信息">
              <Row gutter={16}>
                <Col span={12}>
                  <p><strong>筏号：</strong>{selectedVoyage.raft_no}</p>
                  <p><strong>原计划时刻：</strong>{dayjs(selectedVoyage.scheduled_departure).format('YYYY-MM-DD HH:mm')}</p>
                </Col>
                <Col span={12}>
                  <p><strong>载客：</strong>{selectedVoyage.declared_passengers}/{selectedVoyage.raft_capacity} 人</p>
                  <p><strong>载客率：</strong>
                    <Tag color="red">
                      {((selectedVoyage.passenger_load_rate || 0) * 100).toFixed(1)}%
                    </Tag>
                  </p>
                </Col>
              </Row>
              <div style={{ marginTop: 8, padding: 8, background: '#fffbe6', borderRadius: 4, fontSize: 12 }}>
                <WarningOutlined style={{ color: '#faad14', marginRight: 4 }} />
                {selectedVoyage.conflict_reason}
              </div>
            </Card>
          </div>
        )}
        <Form form={form} layout="vertical">
          <Form.Item
            name="new_departure"
            label="新出发时刻"
            rules={[{ required: true, message: '请选择新的出发时刻' }]}
          >
            <DatePicker
              showTime={{ format: 'HH:mm' }}
              format="YYYY-MM-DD HH:mm"
              style={{ width: '100%' }}
              showNow={false}
            />
          </Form.Item>
          <Form.Item
            name="operator"
            label="操作人"
            rules={[{ required: true, message: '请输入操作人' }]}
          >
            <Input placeholder="请输入调度员姓名" />
          </Form.Item>
          <Form.Item
            name="reason"
            label="调整原因"
          >
            <Input.TextArea rows={2} placeholder="请输入调整原因（可选）" />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default SuspendedList;
