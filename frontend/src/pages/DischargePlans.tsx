import { useState, useEffect } from 'react';
import {
  Table, Button, Tag, Space, Modal, Form, DatePicker, Input,
  InputNumber, Switch, App, Card, Popconfirm, Row, Col, Statistic
} from 'antd';
import {
  PlusOutlined, EditOutlined, DeleteOutlined,
  ReloadOutlined, ThunderboltOutlined, SafetyOutlined
} from '@ant-design/icons';
import dayjs from 'dayjs';
import {
  getDischargePlans, createDischargePlan,
  updateDischargePlan, deleteDischargePlan, getVoyages
} from '../api';
import type { DischargePlan } from '../types';

interface Props {
  onRefresh?: () => void;
}

const DischargePlans = ({ onRefresh }: Props) => {
  const [plans, setPlans] = useState<DischargePlan[]>([]);
  const [loading, setLoading] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<DischargePlan | null>(null);
  const [activeCount, setActiveCount] = useState(0);
  const [affectedVoyagesCount, setAffectedVoyagesCount] = useState(0);
  const [form] = Form.useForm();
  const { message, modal } = App.useApp();

  const fetchData = async () => {
    setLoading(true);
    try {
      const [plansRes, voyagesRes] = await Promise.all([
        getDischargePlans(),
        getVoyages({ status: 'suspended' })
      ]);

      const enriched = plansRes.data.map(p => ({
        ...p,
        end_time: dayjs(p.start_time).add(p.duration_minutes, 'minute').toISOString()
      }));
      setPlans(enriched);
      setActiveCount(enriched.filter(p => p.is_active).length);
      setAffectedVoyagesCount(voyagesRes.data.length);
    } catch (error) {
      console.error('获取泄流计划失败', error);
      message.error('获取泄流计划失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleAdd = () => {
    setEditingPlan(null);
    form.resetFields();
    form.setFieldsValue({
      start_time: dayjs().add(1, 'day').hour(9).minute(0),
      duration_minutes: 120,
      is_active: true
    });
    setModalOpen(true);
  };

  const handleEdit = (plan: DischargePlan) => {
    setEditingPlan(plan);
    form.setFieldsValue({
      gate_no: plan.gate_no,
      start_time: dayjs(plan.start_time),
      duration_minutes: plan.duration_minutes,
      affected_reach: plan.affected_reach,
      is_active: plan.is_active
    });
    setModalOpen(true);
  };

  const handleDelete = async (planId: number) => {
    try {
      await deleteDischargePlan(planId);
      message.success('删除成功，相关航次已重新检测');
      fetchData();
      onRefresh?.();
    } catch (error: any) {
      message.error(error.response?.data?.detail || '删除失败');
    }
  };

  const handleToggleActive = async (plan: DischargePlan, checked: boolean) => {
    try {
      await updateDischargePlan(plan.plan_id, { is_active: checked });
      message.success(checked ? '已激活' : '已停用');
      fetchData();
      onRefresh?.();
    } catch (error) {
      message.error('操作失败');
    }
  };

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields();

      if (editingPlan) {
        await updateDischargePlan(editingPlan.plan_id, {
          gate_no: values.gate_no,
          start_time: values.start_time.toISOString(),
          duration_minutes: values.duration_minutes,
          affected_reach: values.affected_reach,
          is_active: values.is_active
        });
        message.success('更新成功，相关航次已重新检测');
      } else {
        await createDischargePlan({
          gate_no: values.gate_no,
          start_time: values.start_time.toISOString(),
          duration_minutes: values.duration_minutes,
          affected_reach: values.affected_reach,
          is_active: values.is_active
        });
        message.success('创建成功，相关航次已重新检测');
      }

      setModalOpen(false);
      fetchData();
      onRefresh?.();
    } catch (error: any) {
      message.error(error.response?.data?.detail || '提交失败');
    }
  };

  const columns = [
    {
      title: '闸门编号',
      dataIndex: 'gate_no',
      key: 'gate_no',
      width: 120,
      render: (val: string) => <Tag color="blue">{val}</Tag>,
    },
    {
      title: '开始时刻',
      dataIndex: 'start_time',
      key: 'start_time',
      render: (val: string) => dayjs(val).format('YYYY-MM-DD HH:mm'),
      width: 160,
    },
    {
      title: '结束时刻',
      dataIndex: 'end_time',
      key: 'end_time',
      render: (val: string) => dayjs(val).format('HH:mm'),
      width: 100,
    },
    {
      title: '持续时间',
      dataIndex: 'duration_minutes',
      key: 'duration_minutes',
      render: (val: number) => `${val} 分钟`,
      width: 100,
    },
    {
      title: '影响河段',
      dataIndex: 'affected_reach',
      key: 'affected_reach',
      ellipsis: true,
    },
    {
      title: '状态',
      dataIndex: 'is_active',
      key: 'is_active',
      width: 100,
      render: (val: boolean, record: DischargePlan) => (
        <Switch
          checked={val}
          checkedChildren="激活"
          unCheckedChildren="停用"
          onChange={(checked) => handleToggleActive(record, checked)}
        />
      ),
    },
    {
      title: '操作',
      key: 'actions',
      width: 160,
      fixed: 'right' as const,
      render: (_: any, record: DischargePlan) => (
        <Space>
          <Button
            type="link"
            icon={<EditOutlined />}
            onClick={() => handleEdit(record)}
          >
            编辑
          </Button>
          <Popconfirm
            title="确认删除"
            description="删除后相关航次会重新进行冲突检测"
            onConfirm={() => handleDelete(record.plan_id)}
            okText="确认"
            cancelText="取消"
          >
            <Button type="link" danger icon={<DeleteOutlined />}>
              删除
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <div>
      <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
        <Col xs={24} sm={12} md={8}>
          <Card size="small">
            <Statistic
              title="泄流计划总数"
              value={plans.length}
              prefix={<ThunderboltOutlined />}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} md={8}>
          <Card size="small">
            <Statistic
              title="激活中"
              value={activeCount}
              valueStyle={{ color: '#52c41a' }}
              prefix={<SafetyOutlined />}
            />
          </Card>
        </Col>
        <Col xs={24} sm={24} md={8}>
          <Card size="small">
            <Statistic
              title="影响暂缓航次"
              value={affectedVoyagesCount}
              valueStyle={{ color: '#faad14' }}
              prefix={<ThunderboltOutlined />}
            />
          </Card>
        </Col>
      </Row>

      <Card
        title="泄流计划维护"
        extra={
          <Space>
            <Button icon={<ReloadOutlined />} onClick={fetchData} loading={loading}>
              刷新
            </Button>
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={handleAdd}
            >
              新增泄流计划
            </Button>
          </Space>
        }
      >
        <Table
          columns={columns}
          dataSource={plans}
          rowKey="plan_id"
          loading={loading}
          scroll={{ x: 900 }}
          pagination={{
            pageSize: 10,
            showSizeChanger: true,
            showTotal: (total) => `共 ${total} 条`,
          }}
        />
      </Card>

      <Modal
        title={editingPlan ? '编辑泄流计划' : '新增泄流计划'}
        open={modalOpen}
        onOk={handleSubmit}
        onCancel={() => setModalOpen(false)}
        okText={editingPlan ? '保存修改' : '创建'}
        width={520}
      >
        <div style={{ marginBottom: 16, padding: 12, background: '#e6f4ff', borderRadius: 6, fontSize: 13 }}>
          <ThunderboltOutlined style={{ color: '#1677ff', marginRight: 4 }} />
          提示：泄流计划变更后，系统会自动重新检测所有相关航次的冲突状态
        </div>
        <Form form={form} layout="vertical">
          <Form.Item
            name="gate_no"
            label="闸门编号"
            rules={[{ required: true, message: '请输入闸门编号' }]}
          >
            <Input placeholder="例如：G-A01" />
          </Form.Item>
          <Row gutter={16}>
            <Col span={14}>
              <Form.Item
                name="start_time"
                label="开始时刻"
                rules={[{ required: true, message: '请选择开始时刻' }]}
              >
                <DatePicker
                  showTime={{ format: 'HH:mm', minuteStep: 15 }}
                  format="YYYY-MM-DD HH:mm"
                  style={{ width: '100%' }}
                />
              </Form.Item>
            </Col>
            <Col span={10}>
              <Form.Item
                name="duration_minutes"
                label="持续分钟"
                rules={[
                  { required: true, message: '请输入持续时间' },
                  { type: 'number', min: 15, message: '至少15分钟' }
                ]}
              >
                <InputNumber
                  min={15}
                  step={15}
                  style={{ width: '100%' }}
                  addonAfter="分钟"
                />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item
            name="affected_reach"
            label="影响河段"
            rules={[{ required: true, message: '请输入影响河段' }]}
          >
            <Input placeholder="例如：上游A段 - 急流区" />
          </Form.Item>
          <Form.Item
            name="is_active"
            label="是否激活"
            valuePropName="checked"
          >
            <Switch checkedChildren="激活" unCheckedChildren="停用" />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default DischargePlans;
