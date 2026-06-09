import { Modal, Tag, Row, Col, Button, App, Divider, Progress, Tooltip } from 'antd';
import {
  WarningOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  ThunderboltOutlined,
  TeamOutlined,
  RightOutlined,
  ClockCircleOutlined,
  InfoCircleOutlined,
  SafetyCertificateOutlined,
  ExclamationCircleOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { useState, useMemo } from 'react';
import { adjustVoyage } from '../api';
import type { AdjustConfirmData } from '../types';
import { PreviewConflictLevel } from '../types';
import type { Dayjs } from 'dayjs';

interface Props {
  open: boolean;
  confirmData: AdjustConfirmData | null;
  onCancel: () => void;
  onContinueDrag: () => void;
  onSuccess: () => void;
}

const formatDuration = (minutes?: number): string => {
  if (!minutes) return '';
  if (minutes < 60) return `${minutes} 分钟`;
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return mins > 0 ? `${hours}小时${mins}分` : `${hours}小时`;
};

const AdjustConfirmModal = ({
  open,
  confirmData,
  onCancel,
  onContinueDrag,
  onSuccess,
}: Props) => {
  const [submitting, setSubmitting] = useState(false);
  const { message } = App.useApp();

  const analysis = useMemo(() => {
    if (!confirmData) return null;

    const { conflict, old_departure, new_departure } = confirmData;

    const oldTime = dayjs(old_departure);
    const newTime = dayjs(new_departure);
    const diffMinutes = newTime.diff(oldTime, 'minute');
    const diffDirection = diffMinutes >= 0 ? '延后' : '提前';
    const absDiff = Math.abs(diffMinutes);

    const level = conflict.has_discharge_conflict
      ? PreviewConflictLevel.SERIOUS_CONFLICT
      : conflict.discharge_plan
      ? PreviewConflictLevel.DISCHARGE_OVERLAP
      : PreviewConflictLevel.NONE;

    const thresholdPercent = (conflict.threshold * 100).toFixed(0);
    const loadPercent = (conflict.passenger_load_rate * 100).toFixed(1);
    const loadColor = conflict.threshold_met ? '#ff4d4f' : '#52c41a';

    return {
      diffMinutes,
      diffDirection,
      absDiff,
      level,
      thresholdPercent,
      loadPercent,
      loadColor,
      hasSeriousConflict: conflict.has_discharge_conflict,
      hasAnyOverlap: !!conflict.discharge_plan,
      canSubmit: true,
    };
  }, [confirmData]);

  if (!confirmData || !analysis) return null;

  const { conflict, old_departure, new_departure, title, raft_no } = confirmData;
  const { level, diffDirection, absDiff, thresholdPercent, loadPercent, loadColor, hasSeriousConflict } = analysis;

  const handleSubmit = async () => {
    setSubmitting(true);
    try {
      const res = await adjustVoyage(confirmData.voyage_id, {
        new_departure: confirmData.new_departure,
        operator: '调度员',
        reason: '日历拖拽改期',
      });

      if (res.data.status === 'suspended') {
        message.warning('改期已提交，新时刻仍存在冲突，航次保持暂缓状态');
      } else {
        message.success('改期成功');
      }
      onSuccess();
    } catch (error: any) {
      message.error(error.response?.data?.detail || '改期提交失败');
    } finally {
      setSubmitting(false);
    }
  };

  const getTitleConfig = () => {
    switch (level) {
      case PreviewConflictLevel.SERIOUS_CONFLICT:
        return {
          icon: <WarningOutlined style={{ color: '#ff4d4f', fontSize: 20 }} />,
          text: '改期确认 - 存在严重冲突',
          tag: <Tag color="red" style={{ marginLeft: 8 }}>冲突预警</Tag>,
        };
      case PreviewConflictLevel.DISCHARGE_OVERLAP:
        return {
          icon: <InfoCircleOutlined style={{ color: '#fa8c16', fontSize: 20 }} />,
          text: '改期确认 - 泄流窗口重叠',
          tag: <Tag color="orange" style={{ marginLeft: 8 }}>需注意</Tag>,
        };
      default:
        return {
          icon: <CheckCircleOutlined style={{ color: '#52c41a', fontSize: 20 }} />,
          text: '确认改期',
          tag: <Tag color="green" style={{ marginLeft: 8 }}>状态良好</Tag>,
        };
    }
  };

  const titleConfig = getTitleConfig();

  return (
    <Modal
      title={
        <div style={{ display: 'flex', alignItems: 'center' }}>
          {titleConfig.icon}
          <span style={{ marginLeft: 8 }}>{titleConfig.text}</span>
          {titleConfig.tag}
        </div>
      }
      open={open}
      onCancel={onCancel}
      width={620}
      maskClosable={false}
      footer={[
        <Button key="cancel" onClick={onCancel} disabled={submitting}>
          取消改期
        </Button>,
        <Button
          key="continue"
          icon={<RightOutlined />}
          onClick={onContinueDrag}
          disabled={submitting}
        >
          继续拖动调整
        </Button>,
        <Button
          key="submit"
          type="primary"
          danger={hasSeriousConflict}
          loading={submitting}
          onClick={handleSubmit}
          icon={hasSeriousConflict ? <ExclamationCircleOutlined /> : <SafetyCertificateOutlined />}
        >
          {hasSeriousConflict ? '仍提交改期（风险自负）' : absDiff > 0 ? `确认${diffDirection} ${formatDuration(absDiff)}` : '确认改期'}
        </Button>,
      ]}
    >
      {hasSeriousConflict && (
        <div
          style={{
            background: 'linear-gradient(135deg, #fff2f0 0%, #fff7e6 100%)',
            border: '1.5px solid #ff7875',
            borderRadius: 10,
            padding: '16px 18px',
            marginBottom: 18,
            position: 'relative',
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              position: 'absolute',
              top: 0,
              right: 0,
              width: 80,
              height: 80,
              background: 'radial-gradient(circle, rgba(255,77,79,0.08) 0%, transparent 70%)',
              pointerEvents: 'none',
            }}
          />
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
            <CloseCircleOutlined style={{ color: '#ff4d4f', fontSize: 18, marginTop: 2 }} />
            <div style={{ flex: 1 }}>
              <div style={{ fontWeight: 700, color: '#cf1322', marginBottom: 6, fontSize: 14 }}>
                ⚠️ 红色警告：新时刻仍存在严重冲突
              </div>
              <div style={{ fontSize: 13, color: '#595959', lineHeight: 1.7 }}>
                {conflict.conflict_reason}
              </div>
              <div style={{ marginTop: 10, fontSize: 12, color: '#8c8c8c' }}>
                建议：选择「继续拖动调整」避开泄流窗口，或确有必要可强制提交（航次将保持暂缓）
              </div>
            </div>
          </div>
        </div>
      )}

      {level === PreviewConflictLevel.DISCHARGE_OVERLAP && !hasSeriousConflict && (
        <div
          style={{
            background: '#fffbe6',
            border: '1.5px solid #ffe58f',
            borderRadius: 10,
            padding: '14px 16px',
            marginBottom: 18,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
            <InfoCircleOutlined style={{ color: '#faad14', fontSize: 18, marginTop: 2 }} />
            <div style={{ flex: 1 }}>
              <div style={{ fontWeight: 600, color: '#ad6800', marginBottom: 4 }}>
                提示：与泄流窗口重叠
              </div>
              <div style={{ fontSize: 13, color: '#595959', lineHeight: 1.6 }}>
                {conflict.conflict_reason}
              </div>
            </div>
          </div>
        </div>
      )}

      <div
        style={{
          background: 'linear-gradient(135deg, #f5faff 0%, #f0f5ff 100%)',
          borderRadius: 12,
          padding: '20px 22px',
          marginBottom: 18,
          border: '1px solid #e6f0ff',
        }}
      >
        <Row gutter={16} align="middle">
          <Col span={10}>
            <div
              style={{
                fontSize: 12,
                color: '#8c8c8c',
                marginBottom: 6,
                display: 'flex',
                alignItems: 'center',
                gap: 4,
              }}
            >
              <ClockCircleOutlined /> 原时刻
            </div>
            <div style={{ fontSize: 18, fontWeight: 700, color: '#262626' }}>
              {dayjs(old_departure).format('MM-DD HH:mm')}
            </div>
            <div style={{ fontSize: 12, color: '#8c8c8c', marginTop: 4 }}>
              {dayjs(old_departure).format('YYYY年 dddd')}
            </div>
          </Col>
          <Col span={4} style={{ textAlign: 'center' }}>
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <div
                style={{
                  width: 42,
                  height: 42,
                  borderRadius: '50%',
                  background: absDiff > 0 ? '#1677ff' : '#d9d9d9',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#fff',
                  fontSize: 18,
                  boxShadow: '0 2px 8px rgba(22,119,255,0.25)',
                }}
              >
                <RightOutlined />
              </div>
              {absDiff > 0 && (
                <Tag
                  color={new Date(confirmData!.new_departure).getTime() >= new Date(confirmData!.old_departure).getTime() ? 'blue' : 'purple'}
                  style={{ margin: 0, fontSize: 11 }}
                >
                  {diffDirection} {formatDuration(absDiff)}
                </Tag>
              )}
            </div>
          </Col>
          <Col span={10}>
            <div
              style={{
                fontSize: 12,
                color: '#8c8c8c',
                marginBottom: 6,
                display: 'flex',
                alignItems: 'center',
                gap: 4,
              }}
            >
              <ClockCircleOutlined style={{ color: '#1677ff' }} /> 新时刻
            </div>
            <div style={{ fontSize: 18, fontWeight: 700, color: '#1677ff' }}>
              {dayjs(new_departure).format('MM-DD HH:mm')}
            </div>
            <div style={{ fontSize: 12, color: '#8c8c8c', marginTop: 4 }}>
              {dayjs(new_departure).format('YYYY年 dddd')}
            </div>
          </Col>
        </Row>
      </div>

      <Row gutter={[16, 16]}>
        <Col span={12}>
          <div
            style={{
              border: `1.5px solid ${conflict.threshold_met ? '#ffa39e' : '#b7eb8f'}`,
              borderRadius: 10,
              padding: '16px',
              background: conflict.threshold_met ? '#fff2f0' : '#f6ffed',
              transition: 'all 0.3s',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                marginBottom: 12,
              }}
            >
              <TeamOutlined style={{ color: loadColor, fontSize: 16 }} />
              <strong style={{ fontSize: 14 }}>载客率检查</strong>
              <Tooltip title={`阈值 ${thresholdPercent}%，达到后与泄流窗口重叠将触发冲突`}>
                <InfoCircleOutlined style={{ color: '#bfbfbf', fontSize: 12 }} />
              </Tooltip>
            </div>
            <div style={{ marginBottom: 10 }}>
              <Progress
                percent={Math.min(parseFloat(loadPercent), 100)}
                showInfo={false}
                strokeColor={{
                  '0%': loadColor,
                  '100%': loadColor,
                }}
                trailColor={conflict.threshold_met ? '#ffccc7' : '#d9f7be'}
                size="small"
              />
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  marginTop: 2,
                  fontSize: 11,
                  color: '#8c8c8c',
                }}
              >
                <span>0%</span>
                <span
                  style={{
                    color: conflict.threshold_met ? '#ff4d4f' : '#8c8c8c',
                    fontWeight: 500,
                    position: 'relative',
                  }}
                >
                  {thresholdPercent}% 阈值
                  <span
                    style={{
                      position: 'absolute',
                      top: -16,
                      left: '50%',
                      transform: 'translateX(-50%)',
                      width: 1,
                      height: 6,
                      background: '#bfbfbf',
                    }}
                  />
                </span>
                <span>100%</span>
              </div>
            </div>
            <div
              style={{
                display: 'flex',
                alignItems: 'baseline',
                justifyContent: 'space-between',
              }}
            >
              <div>
                <span style={{ fontSize: 26, fontWeight: 700, color: loadColor }}>
                  {loadPercent}%
                </span>
              </div>
              <Tag color={conflict.threshold_met ? 'red' : 'green'} style={{ margin: 0 }}>
                {conflict.threshold_met ? `≥ ${thresholdPercent}%` : `< ${thresholdPercent}%`}
              </Tag>
            </div>
          </div>
        </Col>
        <Col span={12}>
          <div
            style={{
              border: `1.5px solid ${conflict.has_discharge_conflict ? '#ffa39e' : conflict.discharge_plan ? '#ffd591' : '#b7eb8f'}`,
              borderRadius: 10,
              padding: '16px',
              background: conflict.has_discharge_conflict
                ? '#fff2f0'
                : conflict.discharge_plan
                ? '#fff7e6'
                : '#f6ffed',
              transition: 'all 0.3s',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                marginBottom: 12,
              }}
            >
              <ThunderboltOutlined
                style={{
                  color: conflict.has_discharge_conflict
                    ? '#ff4d4f'
                    : conflict.discharge_plan
                    ? '#fa8c16'
                    : '#52c41a',
                  fontSize: 16,
                }}
              />
              <strong style={{ fontSize: 14 }}>泄流窗口</strong>
            </div>

            {conflict.has_discharge_conflict && conflict.discharge_plan ? (
              <div>
                <div style={{ marginBottom: 8 }}>
                  <Tag color="red" style={{ fontSize: 12 }}>
                    {conflict.discharge_plan.gate_no}
                  </Tag>
                </div>
                <div style={{ fontSize: 13, fontWeight: 500, marginBottom: 4 }}>
                  {dayjs(conflict.discharge_plan.start_time).format('HH:mm')} -{' '}
                  {dayjs(conflict.discharge_plan.end_time || conflict.discharge_plan.start_time)
                    .add(conflict.discharge_plan.duration_minutes, 'minute')
                    .format('HH:mm')}
                </div>
                <div style={{ fontSize: 12, color: '#8c8c8c', lineHeight: 1.5 }}>
                  {conflict.discharge_plan.affected_reach}
                </div>
              </div>
            ) : conflict.discharge_plan ? (
              <div>
                <div style={{ marginBottom: 8 }}>
                  <Tag color="orange" style={{ fontSize: 12 }}>
                    {conflict.discharge_plan.gate_no}
                  </Tag>
                  <span style={{ fontSize: 11, color: '#8c8c8c' }}>重叠但未触发</span>
                </div>
                <div style={{ fontSize: 13, marginBottom: 4 }}>
                  {dayjs(conflict.discharge_plan.start_time).format('HH:mm')} -{' '}
                  {dayjs(conflict.discharge_plan.end_time || conflict.discharge_plan.start_time)
                    .add(conflict.discharge_plan.duration_minutes, 'minute')
                    .format('HH:mm')}
                </div>
                <div style={{ fontSize: 12, color: '#8c8c8c' }}>
                  {conflict.discharge_plan.affected_reach}
                </div>
              </div>
            ) : (
              <div>
                <div
                  style={{
                    fontSize: 20,
                    fontWeight: 700,
                    color: '#52c41a',
                    marginBottom: 4,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  <CheckCircleOutlined />
                  无重叠
                </div>
                <div style={{ fontSize: 12, color: '#8c8c8c' }}>
                  新时刻不落入任何泄流窗口
                </div>
              </div>
            )}
          </div>
        </Col>
      </Row>

      <Divider style={{ margin: '18px 0' }} />

      <div
        style={{
          padding: '12px 14px',
          background: '#fafafa',
          borderRadius: 8,
          fontSize: 13,
          color: '#595959',
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          flexWrap: 'wrap',
        }}
      >
        <span>
          <strong style={{ color: '#262626' }}>航次：</strong>
          {title}
        </span>
        <span style={{ color: '#d9d9d9' }}>|</span>
        <span>
          <strong style={{ color: '#262626' }}>筏号：</strong>
          {raft_no}
        </span>
        <span style={{ color: '#d9d9d9' }}>|</span>
        <span>
          <strong style={{ color: '#262626' }}>操作：</strong>
          日历拖拽改期
        </span>
      </div>
    </Modal>
  );
};

export default AdjustConfirmModal;
