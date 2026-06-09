import { useState, useEffect } from 'react';
import { Button, DatePicker, Select, Modal, Tag, Space, App } from 'antd';
import { LeftOutlined, RightOutlined, EyeOutlined, ReloadOutlined } from '@ant-design/icons';
import dayjs, { Dayjs } from 'dayjs';
import { useNavigate } from 'react-router-dom';
import { getCalendarData, recheckAllVoyages } from '../api';
import type { CalendarItem, CalendarData } from '../types';
import type { Dayjs as DayjsType } from 'dayjs';

const { RangePicker } = DatePicker;
const { Option } = Select;

type ViewMode = 'month' | 'week' | 'day';

const CalendarView = () => {
  const [viewMode, setViewMode] = useState<ViewMode>('week');
  const [currentDate, setCurrentDate] = useState<DayjsType>(dayjs());
  const [calendarData, setCalendarData] = useState<CalendarData | null>(null);
  const [loading, setLoading] = useState(false);
  const [selectedEvent, setSelectedEvent] = useState<CalendarItem | null>(null);
  const navigate = useNavigate();
  const { message } = App.useApp();

  const getDateRange = () => {
    let start: Dayjs, end: Dayjs;
    switch (viewMode) {
      case 'day':
        start = currentDate.startOf('day');
        end = currentDate.endOf('day');
        break;
      case 'week':
        start = currentDate.startOf('week');
        end = currentDate.endOf('week');
        break;
      case 'month':
      default:
        start = currentDate.startOf('month');
        end = currentDate.endOf('month');
        break;
    }
    return { start, end };
  };

  const fetchCalendarData = async () => {
    setLoading(true);
    try {
      const { start, end } = getDateRange();
      const res = await getCalendarData(start.toISOString(), end.toISOString());
      setCalendarData(res.data);
    } catch (error) {
      console.error('获取日历数据失败', error);
      message.error('获取日历数据失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCalendarData();
  }, [currentDate, viewMode]);

  const handlePrev = () => {
    switch (viewMode) {
      case 'day':
        setCurrentDate(currentDate.subtract(1, 'day'));
        break;
      case 'week':
        setCurrentDate(currentDate.subtract(1, 'week'));
        break;
      case 'month':
        setCurrentDate(currentDate.subtract(1, 'month'));
        break;
    }
  };

  const handleNext = () => {
    switch (viewMode) {
      case 'day':
        setCurrentDate(currentDate.add(1, 'day'));
        break;
      case 'week':
        setCurrentDate(currentDate.add(1, 'week'));
        break;
      case 'month':
        setCurrentDate(currentDate.add(1, 'month'));
        break;
    }
  };

  const handleToday = () => {
    setCurrentDate(dayjs());
  };

  const handleEventClick = (event: CalendarItem) => {
    setSelectedEvent(event);
  };

  const handleViewDetail = () => {
    if (selectedEvent && selectedEvent.type === 'voyage') {
      navigate(`/voyage/${selectedEvent.extended_props.voyage_id}`);
      setSelectedEvent(null);
    }
  };

  const handleRecheckAll = async () => {
    try {
      await recheckAllVoyages();
      message.success('重新检测完成');
      fetchCalendarData();
    } catch (error) {
      message.error('重新检测失败');
    }
  };

  const getEventsForDay = (date: Dayjs) => {
    if (!calendarData) return [];
    return calendarData.all.filter(event => {
      const eventStart = dayjs(event.start);
      return eventStart.isSame(date, 'day');
    });
  };

  const renderMonthView = () => {
    const startOfMonth = currentDate.startOf('month');
    const endOfMonth = currentDate.endOf('month');
    const startDay = startOfMonth.startOf('week');
    const endDay = endOfMonth.endOf('week');

    const days: Dayjs[] = [];
    let day = startDay;
    while (day.isBefore(endDay) || day.isSame(endDay, 'day')) {
      days.push(day);
      day = day.add(1, 'day');
    }

    const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

    return (
      <div className="calendar-grid">
        <div className="calendar-weekdays">
          {weekdays.map(wd => (
            <div key={wd} className="calendar-weekday">{wd}</div>
          ))}
        </div>
        <div className="calendar-days">
          {days.map((d, idx) => {
            const events = getEventsForDay(d);
            const isToday = d.isSame(dayjs(), 'day');
            const isCurrentMonth = d.isSame(currentDate, 'month');
            const dischargeEvents = events.filter(e => e.type === 'discharge');
            const voyageEvents = events.filter(e => e.type === 'voyage');

            return (
              <div
                key={idx}
                className={`calendar-day ${isToday ? 'today' : ''} ${!isCurrentMonth ? 'other-month' : ''}`}
              >
                <div className="calendar-day-number">{d.format('D')}</div>
                <div className="calendar-events">
                  {dischargeEvents.slice(0, 2).map(event => (
                    <div
                      key={event.id}
                      className="calendar-event discharge"
                      style={{ background: event.color, color: event.textColor }}
                      onClick={() => handleEventClick(event)}
                      title={event.title}
                    >
                      {event.title}
                    </div>
                  ))}
                  {voyageEvents.slice(0, 3).map(event => (
                    <div
                      key={event.id}
                      className="calendar-event"
                      style={{ background: event.color }}
                      onClick={() => handleEventClick(event)}
                      title={`${event.title} - ${dayjs(event.start).format('HH:mm')}`}
                    >
                      {dayjs(event.start).format('HH:mm')} {event.title}
                    </div>
                  ))}
                  {events.length > 5 && (
                    <div style={{ fontSize: 11, color: '#999', paddingLeft: 4 }}>
                      还有 {events.length - 5} 项...
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const renderWeekView = () => {
    const startOfWeek = currentDate.startOf('week');
    const hours = Array.from({ length: 14 }, (_, i) => i + 7);

    const days = Array.from({ length: 7 }, (_, i) => startOfWeek.add(i, 'day'));

    return (
      <div>
        <div className="time-axis">
          <div style={{ width: 60, flexShrink: 0 }}></div>
          {days.map(d => (
            <div
              key={d.format('YYYY-MM-DD')}
              className="time-slot"
              style={{ fontWeight: d.isSame(dayjs(), 'day') ? 600 : 400, color: d.isSame(dayjs(), 'day') ? '#1677ff' : undefined }}
            >
              {d.format('MM-DD')}
              <br />
              <span style={{ fontSize: 11 }}>{d.format('ddd')}</span>
            </div>
          ))}
        </div>
        <div style={{ display: 'flex' }}>
          <div className="day-view-time-axis">
            {hours.map(h => (
              <div key={h} className="day-view-time-slot">{h}:00</div>
            ))}
          </div>
          {days.map(day => (
            <div key={day.format('YYYY-MM-DD')} style={{ flex: 1, position: 'relative', borderRight: '1px solid #f0f0f0' }}>
              {hours.map(h => (
                <div key={h} style={{ height: 60, borderBottom: '1px solid #f0f0f0' }}></div>
              ))}
              {calendarData?.all
                .filter(e => dayjs(e.start).isSame(day, 'day'))
                .map(event => {
                  const startHour = dayjs(event.start).hour() + dayjs(event.start).minute() / 60;
                  const endHour = dayjs(event.end).hour() + dayjs(event.end).minute() / 60;
                  const top = (startHour - 7) * 60;
                  const height = (endHour - startHour) * 60;

                  return (
                    <div
                      key={event.id}
                      className={`day-view-event ${event.type}`}
                      style={{
                        top,
                        height: Math.max(height, 20),
                        background: event.color,
                        color: event.textColor || '#fff',
                      }}
                      onClick={() => handleEventClick(event)}
                    >
                      {dayjs(event.start).format('HH:mm')} {event.title}
                    </div>
                  );
                })}
            </div>
          ))}
        </div>
      </div>
    );
  };

  const renderDayView = () => {
    const hours = Array.from({ length: 14 }, (_, i) => i + 7);

    return (
      <div className="day-view">
        <div className="day-view-time-axis">
          {hours.map(h => (
            <div key={h} className="day-view-time-slot">{h}:00</div>
          ))}
        </div>
        <div className="day-view-content">
          {hours.map(h => (
            <div key={h} style={{ height: 60, borderBottom: '1px solid #f0f0f0' }}></div>
          ))}
          {calendarData?.all
            .filter(e => dayjs(e.start).isSame(currentDate, 'day'))
            .map(event => {
              const startHour = dayjs(event.start).hour() + dayjs(event.start).minute() / 60;
              const endHour = dayjs(event.end).hour() + dayjs(event.end).minute() / 60;
              const top = (startHour - 7) * 60;
              const height = (endHour - startHour) * 60;

              return (
                <div
                  key={event.id}
                  className={`day-view-event ${event.type}`}
                  style={{
                    top,
                    height: Math.max(height, 24),
                    background: event.color,
                    color: event.textColor || '#fff',
                    fontSize: 13,
                  }}
                  onClick={() => handleEventClick(event)}
                >
                  <div style={{ fontWeight: 600 }}>
                    {dayjs(event.start).format('HH:mm')} - {dayjs(event.end).format('HH:mm')}
                  </div>
                  <div>{event.title}</div>
                  {event.extended_props.conflict_reason && (
                    <div style={{ fontSize: 11, opacity: 0.9, marginTop: 2 }}>
                      {event.extended_props.conflict_reason}
                    </div>
                  )}
                </div>
              );
            })}
        </div>
      </div>
    );
  };

  const formatDateTitle = () => {
    switch (viewMode) {
      case 'day':
        return currentDate.format('YYYY年MM月DD日');
      case 'week':
        const start = currentDate.startOf('week');
        const end = currentDate.endOf('week');
        return `${start.format('YYYY年MM月DD日')} - ${end.format('MM月DD日')}`;
      case 'month':
      default:
        return currentDate.format('YYYY年MM月');
    }
  };

  return (
    <div className="calendar-container">
      <div className="calendar-header">
        <Space>
          <Button icon={<LeftOutlined />} onClick={handlePrev} />
          <Button onClick={handleToday}>今天</Button>
          <Button icon={<RightOutlined />} onClick={handleNext} />
          <Select
            value={viewMode}
            onChange={setViewMode}
            style={{ width: 120 }}
          >
            <Option value="day">日视图</Option>
            <Option value="week">周视图</Option>
            <Option value="month">月视图</Option>
          </Select>
          <RangePicker
            allowClear
            onChange={(dates) => {
              if (dates && dates[0]) {
                setCurrentDate(dates[0]);
              }
            }}
          />
        </Space>
        <Space>
          <Button icon={<ReloadOutlined />} onClick={handleRecheckAll}>
            重新检测所有航次
          </Button>
          <div style={{ fontSize: 16, fontWeight: 600 }}>{formatDateTitle()}</div>
        </Space>
      </div>

      <div className="legend" style={{ marginBottom: 16 }}>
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

      <div style={{ background: '#fff', borderRadius: 8, overflow: 'hidden', border: '1px solid #f0f0f0' }}>
        {viewMode === 'month' && renderMonthView()}
        {viewMode === 'week' && renderWeekView()}
        {viewMode === 'day' && renderDayView()}
      </div>

      <Modal
        title={selectedEvent?.type === 'discharge' ? '泄流计划详情' : '航次详情'}
        open={!!selectedEvent}
        onCancel={() => setSelectedEvent(null)}
        footer={selectedEvent?.type === 'voyage' ? [
          <Button key="detail" type="primary" icon={<EyeOutlined />} onClick={handleViewDetail}>
            查看完整详情
          </Button>
        ] : []}
      >
        {selectedEvent && (
          <div>
            <p><strong>标题：</strong>{selectedEvent.title}</p>
            <p><strong>时间：</strong>{dayjs(selectedEvent.start).format('YYYY-MM-DD HH:mm')} - {dayjs(selectedEvent.end).format('HH:mm')}</p>
            {selectedEvent.type === 'voyage' && (
              <>
                <p><strong>筏号：</strong>{selectedEvent.extended_props.raft_no}</p>
                <p><strong>申报载客：</strong>{selectedEvent.extended_props.declared_passengers} 人</p>
                {selectedEvent.extended_props.raft_capacity && (
                  <p><strong>额定载客：</strong>{selectedEvent.extended_props.raft_capacity} 人</p>
                )}
                {selectedEvent.extended_props.passenger_load_rate !== undefined && (
                  <p>
                    <strong>载客率：</strong>
                    <Tag color={selectedEvent.extended_props.passenger_load_rate >= 0.85 ? 'red' : 'green'}>
                      {(selectedEvent.extended_props.passenger_load_rate * 100).toFixed(1)}%
                    </Tag>
                  </p>
                )}
                <p><strong>状态：</strong>
                  <Tag color={selectedEvent.status === 'suspended' ? 'warning' : selectedEvent.status === 'departed' ? 'success' : 'processing'}>
                    {selectedEvent.status === 'suspended' ? '暂缓放筏' : selectedEvent.status === 'departed' ? '已放行' : '待放行'}
                  </Tag>
                </p>
                {selectedEvent.extended_props.conflict_reason && (
                  <div style={{ background: '#fffbe6', padding: 12, borderRadius: 6, border: '1px solid #ffe58f' }}>
                    <strong>冲突原因：</strong>{selectedEvent.extended_props.conflict_reason}
                  </div>
                )}
              </>
            )}
            {selectedEvent.type === 'discharge' && (
              <>
                <p><strong>闸门：</strong>{selectedEvent.extended_props.gate_no}</p>
                <p><strong>影响河段：</strong>{selectedEvent.extended_props.affected_reach}</p>
                <p><strong>持续时间：</strong>{selectedEvent.extended_props.duration_minutes} 分钟</p>
              </>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
};

export default CalendarView;
