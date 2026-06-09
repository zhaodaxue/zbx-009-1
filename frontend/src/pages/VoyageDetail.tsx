import { useState, useEffect } from 'react';
import {
  Card, Descriptions, Tag, Button, Space, Modal, Form, DatePicker,
  Input, InputNumber, Timeline, App, Divider, Row, Col, Statistic
} from 'antd';
import {
  ArrowLeftOutlined, EditOutlined, CheckCircleOutlined,
  HistoryOutlined, WarningOutlined, SafetyOutlined
} from '@ant-design/icons';
import { useParams } from 'react-router-dom';
import dayjs from 'dayjs';
import {
  getVoyage, adjustVoyage, createDepartureRecord,
  checkVoyageConflict, getVoyageDeparture
} from '../api';
import type { Voyage, DepartureRecord } from '../types';
import { STATUS_MAP } from '../types';

interface Props {
  onBack: () => void;
}

const VoyageDetail = ({ onBack }: Props) => {
  const { id } = useParams<{ id: string }>();
  const [voyage, setVoyage] = useState<Voyage | null>(null);
  const [departureRecord, setDepartureRecord] = useState<DepartureRecord | null>(null);
  const [loading, setLoading] = useState(false);
  const [adjustModalOpen, setAdjustModalOpen] = useState(false);
  const [departModalOpen, setDepartModalOpen] = useState(false);
  const [checkResult, setCheckResult] = useState<any>(null);
  const [adjustForm] = Form.useForm();
  const [departForm] = Form.useForm();
  const { message } = App.useApp();

  const fetchData = async () => {
    if (!id) return;
    setLoading(true);
    try {
      const [voyageRes, departRes] = await Promise.all([
        getVoyage(parseInt(id)),
        getVoyageDeparture(parseInt(id))
      ]);
      setVoyage(voyageRes.data);
      if (departRes.data) {
        setDepartureRecord(departRes.data);
      }
    } catch (error) {
      console.error('获取航次详情失败', error);
      message.error('获取航次详情失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [id]);

  const handleCheckConflict = async () => {
    if (!voyage) return;
    try {
      const res = await checkVoyageConflict(voyage.voyage_id);
      setCheckResult(res.data);
      if (res.data.has_conflict) {
        message.warning('存在冲突');
      } else {
        message.success('无冲突');
      }
    } catch (error) {
      message.error('检测失败');
    }
  };

  const handleAdjustSubmit = async () => {
    if (!voyage) return;
    try {
      const values = await adjustForm.validateFields();
      const res = await adjustVoyage(voyage.voyage_id, {
        new_departure: values.new_departure.toISOString(),
        operator: values.operator,
        reason: values.reason
      });

      setVoyage(res.data);
      if (res.data.status === 'suspended') {
        message.warning('新时刻仍存在冲突');
      } else {
        message.success('调整成功');
        setAdjustModalOpen(false);
      }
    } catch (error: any) {
      message.error(error.response?.data?.detail || '调整失败');
    }
  };

  const handleDepartSubmit = async () => {
    if (!voyage) return;
    try {
      const values = await departForm.validateFields();
      await createDepartureRecord({
        voyage_id: voyage.voyage_id,
        actual_departure: values.actual_departure.toISOString(),
        actual_passengers: values.actual_passengers,
        operator: values.operator,
        remark: values.remark
      });
      message.success('放行登记成功');
      setDepartModalOpen(false);
      fetchData();
    } catch (error: any) {
      message.error(error.response?.data?.detail || '登记失败');
    }
  };

  const openAdjustModal = () => {
    if (!voyage) return;
    adjustForm.setFieldsValue({
      new_departure: dayjs(voyage.scheduled_departure).add(1, 'hour'),
      operator: '调度员',
      reason: '避开泄流窗口'
    });
    setAdjustModalOpen(true);
  };

  const openDepartModal = () => {
    if (!voyage) return;
    departForm.setFieldsValue({
      actual_departure: dayjs(),
      actual_passengers: voyage.declared_passengers,
      operator: '调度员'
    });
    setDepartModalOpen(true);
  };

  if (!voyage) {
    return <div style={{ padding: 24 }}>加载中...</div>;
  }

  const loadRate = voyage.passenger_load_rate || 0;
  const statusInfo = STATUS_MAP[voyage.status] || { label: '未知', color: 'default' };

  return (
    <div>
      <div style={{ marginBottom: 16 }}>
        <Button icon={<ArrowLeftOutlined />} onClick={onBack}>
          返回
        </Button>
      </div>

      <Row gutter={[16, 16]}>
        <Col xs={24} md={16}>
          <Card
            title="航次详情"
            extra={
              <Tag color={statusInfo.color} style={{ fontSize: 14 }}>
                {statusInfo.label}
              </Tag>
            }
            loading={loading}
          >
            <Descriptions bordered column={2}>
              <Descriptions.Item label="航次ID">{voyage.voyage_id}</Descriptions.Item>
              <Descriptions.Item label="筏号">{voyage.raft_no}</Descriptions.Item>
              <Descriptions.Item label="计划出发时刻" span={2}>
                {dayjs(voyage.scheduled_departure).format('YYYY-MM-DD HH:mm:ss')}
              </Descriptions.Item>
              <Descriptions.Item label="申报载客数">
                {voyage.declared_passengers} 人
              </Descriptions.Item>
              <Descriptions.Item label="额定载客">
                {voyage.raft_capacity} 人
              </Descriptions.Item>
              <Descriptions.Item label="载客率" span={2}>
                <Space>
                  <span style={{ fontSize: 18, fontWeight: 600 }}>
                    {(loadRate * 100).toFixed(1)}%
                  </span>
                  {loadRate >= 0.85 ? (
                    <Tag color="red">≥ 85% 阈值</Tag>
                  ) : (
                    <Tag color="green">&lt; 85% 阈值</Tag>
                  )}
                </Space>
              </Descriptions.Item>
              <Descriptions.Item label="创建时间">
                {dayjs(voyage.created_at).format('YYYY-MM-DD HH:mm:ss')}
              </Descriptions.Item>
              <Descriptions.Item label="更新时间">
                {dayjs(voyage.updated_at).format('YYYY-MM-DD HH:mm:ss')}
              </Descriptions.Item>
            </Descriptions>

            {voyage.conflict_reason && (
              <div
                style={{
                  marginTop: 16,
                  padding: 16,
                  background: '#fffbe6',
                  border: '1px solid #ffe58f',
                  borderRadius: 8,
                }}
              >
                <Space style={{ marginBottom: 8 }}>
                  <WarningOutlined style={{ color: '#faad14', fontSize: 18 }} />
                  <span style={{ fontWeight: 600, color: '#d48806' }}>冲突警告</span>
                </Space>
                <div>{voyage.conflict_reason}</div>
              </div>
            )}

            {checkResult && (
              <div
                style={{
                  marginTop: 16,
                  padding: 16,
                  background: checkResult.has_conflict ? '#fff2f0' : '#f6ffed',
                  border: `1px solid ${checkResult.has_conflict ? '#ffccc7' : '#b7eb8f'}`,
                  borderRadius: 8,
                }}
              >
                <Space style={{ marginBottom: 8 }}>
                  {checkResult.has_conflict ? (
                    <WarningOutlined style={{ color: '#ff4d4f', fontSize: 18 }} />
                  ) : (
                    <SafetyOutlined style={{ color: '#52c41a', fontSize: 18 }} />
                  )}
                  <span style={{ fontWeight: 600 }}>
                    冲突检测结果：{checkResult.has_conflict ? '存在冲突' : '无冲突'}
                  </span>
                </Space>
                <div>{checkResult.conflict_reason}</div>
                <div style={{ marginTop: 8, fontSize: 13, color: '#666' }}>
                  当前载客率：{(checkResult.passenger_load_rate * 100).toFixed(1)}%，
                  阈值：{(checkResult.threshold * 100).toFixed(0)}%
                </div>
              </div>
            )}

            <Divider />

            <Space wrap>
              <Button
                type="primary"
                icon={<CheckCircleOutlined />}
                onClick={handleCheckConflict}
              >
                重新检测冲突
              </Button>
              {voyage.status !== 'departed' && voyage.status !== 'cancelled' && (
                <Button
                  icon={<EditOutlined />}
                  onClick={openAdjustModal}
                >
                  调整出发时刻
                </Button>
              )}
              {voyage.status === 'ready' && (
                <Button
                  type="primary"
                  danger
                  icon={<CheckCircleOutlined />}
                  onClick={openDepartModal}
                >
                  放行登记
                </Button>
              )}
            </Space>
          </Card>

          {departureRecord && (
            <Card
              title="放行登记记录"
              style={{ marginTop: 16 }}
              type="inner"
            >
              <Descriptions bordered column={2} size="small">
                <Descriptions.Item label="登记ID">{departureRecord.record_id}</Descriptions.Item>
                <Descriptions.Item label="登记人">{departureRecord.operator}</Descriptions.Item>
                <Descriptions.Item label="实际出发时刻" span={2}>
                  {dayjs(departureRecord.actual_departure).format('YYYY-MM-DD HH:mm:ss')}
                </Descriptions.Item>
                <Descriptions.Item label="实际载客数">
                  {departureRecord.actual_passengers} 人
                </Descriptions.Item>
                <Descriptions.Item label="登记时间">
                  {dayjs(departureRecord.created_at).format('YYYY-MM-DD HH:mm:ss')}
                </Descriptions.Item>
                {departureRecord.remark && (
                  <Descriptions.Item label="备注" span={2}>
                    {departureRecord.remark}
                  </Descriptions.Item>
                )}
              </Descriptions>
            </Card>
          )}
        </Col>

        <Col xs={24} md={8}>
          <Card title="航次状态" size="small">
            <Row gutter={[8, 8]}>
              <Col span={12}>
                <Statistic
                  title="状态"
                  value={statusInfo.label}
                  valueStyle={{ fontSize: 16 }}
                />
              </Col>
              <Col span={12}>
                <Statistic
                  title="调整次数"
                  value={voyage.adjustment_history?.length || 0}
                  valueStyle={{ fontSize: 16 }}
                  prefix={<HistoryOutlined />}
                />
              </Col>
            </Row>
          </Card>

          {voyage.adjustment_history && voyage.adjustment_history.length > 0 && (
            <Card
              title="调整历史"
              style={{ marginTop: 16 }}
              size="small"
            >
              <Timeline
                mode="left"
                items={voyage.adjustment_history.map((record, idx) => ({
                  color: idx === voyage.adjustment_history.length - 1 ? 'blue' : 'gray',
                  label: dayjs(record.timestamp).format('MM-DD HH:mm'),
                  children: (
                    <div style={{ fontSize: 12 }}>
                      <div>
                        <strong>操作人：</strong>{record.operator}
                      </div>
                      <div>
                        {dayjs(record.old_departure).format('HH:mm')} → {dayjs(record.new_departure).format('HH:mm')}
                      </div>
                      {record.reason && (
                        <div style={{ color: '#666' }}>
                          原因：{record.reason}
                        </div>
                      )}
                    </div>
                  ),
                }))}
              />
            </Card>
          )}

          <Card
            title="冲突检测规则"
            style={{ marginTop: 16 }}
            size="small"
            type="inner"
          >
            <div style={{ fontSize: 13, lineHeight: 1.8 }}>
              <p>同时满足以下两个条件：</p>
              <p>1️⃣ 出发时刻落在泄流影响窗口内</p>
              <p>2️⃣ 载客率 ≥ 85%</p>
              <Divider style={{ margin: '8px 0' }} />
              <p style={{ color: '#666' }}>
                满足条件的航次进入「暂缓放筏」状态，需调度员调整时刻或确认后放行。
              </p>
            </div>
          </Card>
        </Col>
      </Row>

      <Modal
        title="调整出发时刻"
        open={adjustModalOpen}
        onOk={handleAdjustSubmit}
        onCancel={() => setAdjustModalOpen(false)}
        okText="提交调整"
      >
        <Form form={adjustForm} layout="vertical">
          <Form.Item
            name="new_departure"
            label="新出发时刻"
            rules={[{ required: true, message: '请选择新的出发时刻' }]}
          >
            <DatePicker
              showTime={{ format: 'HH:mm' }}
              format="YYYY-MM-DD HH:mm"
              style={{ width: '100%' }}
            />
          </Form.Item>
          <Form.Item
            name="operator"
            label="操作人"
            rules={[{ required: true, message: '请输入操作人' }]}
          >
            <Input />
          </Form.Item>
          <Form.Item
            name="reason"
            label="调整原因"
          >
            <Input.TextArea rows={2} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="放行登记"
        open={departModalOpen}
        onOk={handleDepartSubmit}
        onCancel={() => setDepartModalOpen(false)}
        okText="确认放行"
        okButtonProps={{ danger: true }}
      >
        <Form form={departForm} layout="vertical">
          <Form.Item
            name="actual_departure"
            label="实际出发时刻"
            rules={[{ required: true, message: '请选择实际出发时刻' }]}
          >
            <DatePicker
              showTime={{ format: 'HH:mm' }}
              format="YYYY-MM-DD HH:mm"
              style={{ width: '100%' }}
            />
          </Form.Item>
          <Form.Item
            name="actual_passengers"
            label="实际载客数"
            rules={[
              { required: true, message: '请输入实际载客数' },
              { type: 'number', min: 1, message: '至少1人' },
              { type: 'number', max: voyage.raft_capacity || 999, message: `不能超过额定载客 ${voyage.raft_capacity} 人` }
            ]}
          >
            <InputNumber min={1} max={voyage.raft_capacity} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item
            name="operator"
            label="登记人"
            rules={[{ required: true, message: '请输入登记人' }]}
          >
            <Input />
          </Form.Item>
          <Form.Item
            name="remark"
            label="备注"
          >
            <Input.TextArea rows={2} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default VoyageDetail;
