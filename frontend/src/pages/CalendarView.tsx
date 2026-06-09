import { useState, useEffect, useRef, useCallback } from 'react';
import { Button, DatePicker, Select, Modal, Tag, Space, App, Tooltip } from 'antd';
import { LeftOutlined, RightOutlined, EyeOutlined, ReloadOutlined } from '@ant-design/icons';
import dayjs, { Dayjs } from 'dayjs';
import { useNavigate } from 'react-router-dom';
import { getCalendarData, recheckAllVoyages, getStats } from '../api';
import type { CalendarItem, CalendarData, AdjustConfirmData, Stats } from '../types';
import type { Dayjs as DayjsType } from 'dayjs';
import useCalendarDrag from '../hooks/useCalendarDrag';
import { DraggableCalendarEvent, DragPreviewBlock, DragPlaceholderBlock } from '../components/DraggableCalendarEvent';
import AdjustConfirmModal from '../components/AdjustConfirmModal';
import { submitVoyageAdjust, buildOptimisticCalendarUpdate } from '../services/calendarService';
import { eventBus, EVENTS, useEventBusListener } from '../stores/eventBus';
import { STATUS_MAP } from '../types';

const { RangePicker } = DatePicker;
const { Option } = Select;

type ViewMode = 'month' | 'week' | 'day';

interface CalendarViewProps {
  onStatsChange?: (stats: Stats) => void;
}

const CalendarView = ({ onStatsChange }: CalendarViewProps) => {
  const [viewMode, setViewMode] = useState<ViewMode>('week');
  const [currentDate, setCurrentDate] = useState<DayjsType>(dayjs());
  const [calendarData, setCalendarData] = useState<CalendarData | null>(null);
  const [loading, setLoading] = useState(false);
  const [selectedEvent, setSelectedEvent] = useState<CalendarItem | null>(null);
  const [confirmModalOpen, setConfirmModalOpen] = useState(false);
  const [confirmData, setConfirmData] = useState<AdjustConfirmData | null>(null);
  const navigate = useNavigate();
  const { message } = App.useApp();

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const pendingAdjustRef = useRef<{
    event: CalendarItem;
    newDeparture: string;
  } | null>(null);

  const getDateRange = useCallback(() => {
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
  }, [viewMode, currentDate]);

  const handleStatsRefreshed = useCallback((stats: Stats) => {
    onStatsChange?.(stats);
    eventBus.emit(EVENTS.STATS_REFRESH_REQUESTED, stats);
  }, [onStatsChange]);

  const fetchCalendarData = useCallback(async () => {
    setLoading(true);
    try {
      const { start, end } = getDateRange();
      const [calRes, statsRes] = await Promise.all([
        getCalendarData(start.toISOString(), end.toISOString()),
        getStats().catch(() => null),
      ]);
      setCalendarData(calRes.data);
      if (statsRes) {
        handleStatsRefreshed(statsRes.data);
      }
    } catch (error) {
      console.error('获取日历数据失败', error);
      message.error('获取日历数据失败');
    } finally {
      setLoading(false);
    }
  }, [getDateRange, handleStatsRefreshed, message]);

  useEffect(() => {
    fetchCalendarData();
  }, [fetchCalendarData]);

  useEventBusListener(EVENTS.CALENDAR_REFRESH_REQUESTED, () => {
    fetchCalendarData();
  });

  const dischargePlans = calendarData?.discharge_plans || [];

  const handleDragEnd = useCallback(
    (
      event: CalendarItem,
      newDeparture: string,
      conflict: any
    ) => {
      pendingAdjustRef.current = { event, newDeparture };
      setConfirmData({
        voyage_id: event.extended_props.voyage_id,
        old_departure: event.start,
        new_departure: newDeparture,
        raft_no: event.extended_props.raft_no,
        title: event.title,
        conflict,
        original_color: event.color,
      });
      setConfirmModalOpen(true);
    },
    []
  );

  const dragHook = useCalendarDrag({
    viewMode: viewMode === 'month' ? 'week' : (viewMode as 'week' | 'day'),
    dischargePlans,
    onDragEnd: handleDragEnd,
  });

  useEffect(() => {
    if (viewMode === 'month') return;
    return dragHook.bindGlobalListeners();
  }, [viewMode, dragHook]);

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

  const handleConfirmSubmit = useCallback(async () => {
    if (!confirmData || !pendingAdjustRef.current) return;

    const { event } = pendingAdjustRef.current;
    const oldStatus = event.status;

    try {
      const { start, end } = getDateRange();

      setConfirmModalOpen(false);

      const result = await submitVoyageAdjust({
        voyageId: confirmData.voyage_id,
        newDeparture: confirmData.new_departure,
        oldDeparture: confirmData.old_departure,
        operator: '调度员',
        reason: '日历拖拽改期',
        dateRange: { start, end },
        callbacks: {
          onCalendarRefreshed: (data) => setCalendarData(data),
          onStatsRefreshed: handleStatsRefreshed,
        },
        onMessage: (type, text) => {
          if (type === 'success') message.success(text);
          else if (type === 'warning') message.warning(text);
          else if (type === 'error') message.error(text);
        },
        enableOptimisticUpdate: true,
        currentCalendarData: calendarData || undefined,
        onOptimisticUpdate: (data) => setCalendarData(data),
      });

      if (result) {
        eventBus.emit(EVENTS.VOYAGE_ADJUSTED, {
          voyage_id: confirmData.voyage_id,
          old_status: oldStatus,
          new_status: result.status,
          old_departure: confirmData.old_departure,
          new_departure: confirmData.new_departure,
        });
      }
    } catch (e) {
    } finally {
      setConfirmData(null);
      pendingAdjustRef.current = null;
      dragHook.resetDrag();
    }
  }, [confirmData, getDateRange, handleStatsRefreshed, message, dragHook, calendarData]);

  const handleConfirmCancel = useCallback(() => {
    setConfirmModalOpen(false);
    setConfirmData(null);
    pendingAdjustRef.current = null;
    dragHook.resetDrag();
  }, [dragHook]);

  const handleContinueDrag = useCallback(() => {
    setConfirmModalOpen(false);
    setConfirmData(null);
    pendingAdjustRef.current = null;
  }, []);

  const getEventsForDay = (date: Dayjs) => {
    if (!calendarData) return [];
    return calendarData.all.filter((event) => {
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
          {weekdays.map((wd) => (
            <div key={wd} className="calendar-weekday">
              {wd}
            </div>
          ))}
        </div>
        <div className="calendar-days">
          {days.map((d, idx) => {
            const events = getEventsForDay(d);
            const isToday = d.isSame(dayjs(), 'day');
            const isCurrentMonth = d.isSame(currentDate, 'month');
            const dischargeEvents = events.filter((e) => e.type === 'discharge');
            const voyageEvents = events.filter((e) => e.type === 'voyage');
            const suspendedCount = voyageEvents.filter((e) => e.status === 'suspended').length;
            const readyCount = voyageEvents.filter((e) => e.status === 'ready').length;

            return (
              <div
                key={idx}
                className={`calendar-day ${isToday ? 'today' : ''} ${!isCurrentMonth ? 'other-month' : ''}`}
                title={isCurrentMonth ? `${d.format('YYYY-MM-DD')}（月视图只读，切换到周/日视图可拖拽改期）` : ''}
              >
                <div className="calendar-day-header">
                  <div className="calendar-day-number">{d.format('D')}</div>
                  {(suspendedCount > 0 || readyCount > 0) && (
                    <div className="calendar-day-counts">
                      {suspendedCount > 0 && (
                        <Tag color="warning" style={{ margin: 0, fontSize: 10, padding: '0 4px', lineHeight: '16px' }}>
                          ⚠{suspendedCount}
                        </Tag>
                      )}
                      {readyCount > 0 && (
                        <Tag color="processing" style={{ margin: 0, fontSize: 10, padding: '0 4px', lineHeight: '16px' }}>
                          ✓{readyCount}
                        </Tag>
                      )}
                    </div>
                  )}
                </div>
                <div className="calendar-events">
                  {dischargeEvents.slice(0, 1).map((event) => (
                    <div
                      key={event.id}
                      className="calendar-event discharge month-view"
                      style={{ background: event.color, color: event.textColor }}
                      onClick={() => handleEventClick(event)}
                      title={event.title}
                    >
                      <span style={{ fontWeight: 600 }}>🔴</span>
                      <span style={{ marginLeft: 2, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {event.title}
                      </span>
                    </div>
                  ))}
                  {voyageEvents.slice(0, 3).map((event) => (
                    <div
                      key={event.id}
                      className={`calendar-event month-view ${event.status === 'suspended' ? 'suspended-month' : ''}`}
                      style={{
                        background: event.color,
                        border: event.status === 'suspended' ? '1px dashed rgba(0,0,0,0.2)' : 'none',
                      }}
                      onClick={() => handleEventClick(event)}
                      title={`${event.title} - ${dayjs(event.start).format('HH:mm')}${event.status === 'suspended' ? '（暂缓）' : event.status === 'ready' ? '（待放行）' : ''}`}
                    >
                      <span style={{ fontWeight: 600 }}>{dayjs(event.start).format('HH:mm')}</span>
                      <span style={{ marginLeft: 4, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {event.title}
                      </span>
                    </div>
                  ))}
                  {events.length > 4 && (
                    <div
                      className="calendar-more-hint"
                      onClick={() => {
                        setCurrentDate(d);
                        setViewMode('day');
                      }}
                      style={{
                        fontSize: 11,
                        color: '#1677ff',
                        paddingLeft: 4,
                        cursor: 'pointer',
                        fontWeight: 500,
                      }}
                    >
                      查看全部 {events.length} 项 →
                    </div>
                  )}
                </div>
                {isCurrentMonth && (
                  <div
                    className="month-view-readonly-badge"
                    style={{
                      position: 'absolute',
                      bottom: 4,
                      right: 4,
                      fontSize: 9,
                      color: '#bfbfbf',
                      opacity: 0.7,
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      setCurrentDate(d);
                      setViewMode('day');
                    }}
                    title="切换到日视图进行拖拽改期"
                  >
                    📅 只读
                  </div>
                )}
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
      <div ref={scrollContainerRef} style={{ overflowX: 'auto' }}>
        <div className="time-axis">
          <div style={{ width: 60, flexShrink: 0 }}></div>
          {days.map((d) => (
            <div
              key={d.format('YYYY-MM-DD')}
              className="time-slot"
              style={{
                fontWeight: d.isSame(dayjs(), 'day') ? 600 : 400,
                color: d.isSame(dayjs(), 'day') ? '#1677ff' : undefined,
                background: d.isSame(dayjs(), 'day') ? 'rgba(22,119,255,0.04)' : undefined,
              }}
            >
              {d.format('MM-DD')}
              <br />
              <span style={{ fontSize: 11 }}>
                {d.format('ddd')}
                {d.isSame(dayjs(), 'day') && ' 今天'}
              </span>
            </div>
          ))}
        </div>
        <div style={{ display: 'flex' }} ref={(el) => dragHook.setScrollContainerRef(el as any)}>
          <div className="day-view-time-axis">
            {hours.map((h) => (
              <div key={h} className="day-view-time-slot">
                {h}:00
              </div>
            ))}
          </div>
          {days.map((day) => {
            const dayKey = day.format('YYYY-MM-DD');
            return (
              <div
                key={dayKey}
                ref={(el) => {
                  dragHook.registerDayRect(dayKey, el);
                }}
                style={{
                  flex: 1,
                  position: 'relative',
                  borderRight: '1px solid #f0f0f0',
                  minWidth: 120,
                  minHeight: 14 * 60,
                  background: day.isSame(dayjs(), 'day') ? 'rgba(22,119,255,0.02)' : undefined,
                }}
                className="calendar-day-column"
              >
                {hours.map((h) => (
                  <div
                    key={h}
                    style={{ height: 60, borderBottom: '1px solid #f0f0f0' }}
                  ></div>
                ))}
                <DragPlaceholderBlock
                  placeholderInfo={dragHook.placeholderInfo}
                  currentDayKey={dayKey}
                />
                {calendarData?.all
                  .filter((e) => dayjs(e.start).isSame(day, 'day'))
                  .map((event) => {
                    const isDraggingThis =
                      dragHook.dragState.isDragging &&
                      dragHook.dragState.draggedEvent?.id === event.id;

                    if (event.type === 'discharge') {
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
                            zIndex: 1,
                            cursor: 'not-allowed',
                          }}
                          onClick={() => handleEventClick(event)}
                          title={`${event.title}（泄流窗口，不可拖动）`}
                        >
                          <div style={{ fontSize: 10, fontWeight: 600 }}>🔴 泄流</div>
                          <div style={{ fontSize: 10 }}>
                            {dayjs(event.start).format('HH:mm')} {event.title}
                          </div>
                        </div>
                      );
                    }

                    return (
                      <DraggableCalendarEvent
                        key={event.id}
                        event={event}
                        dayKey={dayKey}
                        dayDate={day}
                        onMouseDown={dragHook.handleMouseDown}
                        onClick={handleEventClick}
                        isDraggingThisEvent={isDraggingThis}
                      />
                    );
                  })}
                {dragHook.previewInfo && (
                  <DragPreviewBlock
                    previewInfo={dragHook.previewInfo}
                    currentDayKey={dayKey}
                  />
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const renderDayView = () => {
    const hours = Array.from({ length: 14 }, (_, i) => i + 7);
    const dayKey = currentDate.format('YYYY-MM-DD');

    return (
      <div className="day-view" ref={scrollContainerRef}>
        <div className="day-view-time-axis">
          {hours.map((h) => (
            <div key={h} className="day-view-time-slot">
              {h}:00
            </div>
          ))}
        </div>
        <div
          className="day-view-content"
          ref={(el) => {
            dragHook.setScrollContainerRef(el as any);
            dragHook.registerDayRect(dayKey, el);
          }}
          style={{ position: 'relative', minHeight: 14 * 60 }}
        >
          {hours.map((h) => (
            <div key={h} style={{ height: 60, borderBottom: '1px solid #f0f0f0' }}></div>
          ))}
          <DragPlaceholderBlock
            placeholderInfo={dragHook.placeholderInfo}
            currentDayKey={dayKey}
          />
          {calendarData?.all
            .filter((e) => dayjs(e.start).isSame(currentDate, 'day'))
            .map((event) => {
              const isDraggingThis =
                dragHook.dragState.isDragging &&
                dragHook.dragState.draggedEvent?.id === event.id;

              if (event.type === 'discharge') {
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
                      height: Math.max(height, 28),
                      background: event.color,
                      color: event.textColor || '#fff',
                      fontSize: 13,
                      zIndex: 1,
                      cursor: 'not-allowed',
                    }}
                    onClick={() => handleEventClick(event)}
                    title={`${event.title}（泄流窗口，不可拖动）`}
                  >
                    <div style={{ fontWeight: 600, fontSize: 12 }}>
                      🔴 {dayjs(event.start).format('HH:mm')} -{' '}
                      {dayjs(event.end).format('HH:mm')}
                    </div>
                    <div style={{ fontSize: 12 }}>{event.title}</div>
                    {event.extended_props.conflict_reason && (
                      <div style={{ fontSize: 11, opacity: 0.9, marginTop: 2 }}>
                        {event.extended_props.conflict_reason}
                      </div>
                    )}
                  </div>
                );
              }

              return (
                <div key={event.id} style={{ position: 'relative' }}>
                  <DraggableCalendarEvent
                    event={event}
                    dayKey={dayKey}
                    dayDate={currentDate}
                    onMouseDown={dragHook.handleMouseDown}
                    onClick={handleEventClick}
                    isDraggingThisEvent={isDraggingThis}
                  />
                </div>
              );
            })}
          {dragHook.previewInfo && (
            <DragPreviewBlock previewInfo={dragHook.previewInfo} currentDayKey={dayKey} />
          )}
        </div>
      </div>
    );
  };

  const formatDateTitle = () => {
    switch (viewMode) {
      case 'day':
        return currentDate.format('YYYY年MM月DD日 dddd');
      case 'week':
        const start = currentDate.startOf('week');
        const end = currentDate.endOf('week');
        return `${start.format('YYYY年MM月DD日')} - ${end.format('MM月DD日')}`;
      case 'month':
      default:
        return currentDate.format('YYYY年MM月');
    }
  };

  const draggingHint = dragHook.dragState.isDragging && (
    <div
      style={{
        position: 'fixed',
        bottom: 24,
        right: 24,
        background: dragHook.previewInfo?.hasSeriousConflict
          ? 'linear-gradient(135deg, #ff4d4f 0%, #ff7875 100%)'
          : dragHook.previewInfo?.hasDischargeOverlap
          ? 'linear-gradient(135deg, #fa8c16 0%, #ffa940 100%)'
          : 'linear-gradient(135deg, #1677ff 0%, #69b1ff 100%)',
        color: '#fff',
        padding: '10px 18px',
        borderRadius: 12,
        fontSize: 13,
        zIndex: 1000,
        boxShadow: dragHook.previewInfo?.hasSeriousConflict
          ? '0 6px 20px rgba(255,77,79,0.4)'
          : '0 6px 20px rgba(22,119,255,0.3)',
        fontWeight: 500,
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        backdropFilter: 'blur(4px)',
      }}
    >
      <span style={{ fontSize: 16 }}>
        {dragHook.previewInfo?.hasSeriousConflict
          ? '🚨'
          : dragHook.previewInfo?.hasDischargeOverlap
          ? '⚠️'
          : '🖱'}
      </span>
      <div style={{ lineHeight: 1.4 }}>
        <div style={{ fontWeight: 600 }}>
          拖动改期中 · 松手确认
        </div>
        <div style={{ fontSize: 11, opacity: 0.9 }}>
          目标时刻:{' '}
          {dragHook.dragState.previewStart
            ? dayjs(dragHook.dragState.previewStart).format('MM-DD HH:mm')
            : '-'}
          {dragHook.previewInfo?.hasSeriousConflict && ' · 严重冲突'}
          {dragHook.previewInfo?.hasDischargeOverlap &&
            !dragHook.previewInfo?.hasSeriousConflict &&
            ' · 泄流重叠'}
        </div>
      </div>
    </div>
  );

  return (
    <div className="calendar-container">
      <div className="calendar-header">
        <Space>
          <Button icon={<LeftOutlined />} onClick={handlePrev} />
          <Button onClick={handleToday}>今天</Button>
          <Button icon={<RightOutlined />} onClick={handleNext} />
          <Select value={viewMode} onChange={setViewMode} style={{ width: 160 }}>
            <Option value="day">📅 日视图</Option>
            <Option value="week">📆 周视图</Option>
            <Option value="month">🗓 月视图（只读）</Option>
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
          <Tooltip title="重新检测所有航次的冲突状态">
            <Button icon={<ReloadOutlined />} onClick={handleRecheckAll}>
              重新检测
            </Button>
          </Tooltip>
          <div
            style={{
              fontSize: 16,
              fontWeight: 600,
              color: '#262626',
              padding: '4px 14px',
              background: 'linear-gradient(135deg, #f0f5ff 0%, #e6f4ff 100%)',
              borderRadius: 8,
              border: '1px solid #d6e4ff',
            }}
          >
            {formatDateTitle()}
          </div>
        </Space>
      </div>

      <div className="legend" style={{ marginBottom: 16, flexWrap: 'wrap' }}>
        <div className="legend-item">
          <div className="legend-color" style={{ background: '#3b82f6' }}></div>
          <span>待放行（可拖）</span>
        </div>
        <div className="legend-item">
          <div
            className="legend-color"
            style={{
              background: '#fef3c7',
              border: '2px dashed #f59e0b',
            }}
          ></div>
          <span>暂缓放筏（可拖）</span>
        </div>
        <div className="legend-item">
          <div className="legend-color" style={{ background: '#10b981' }}></div>
          <span>已放行（不可拖）</span>
        </div>
        <div className="legend-item">
          <div className="legend-color" style={{ background: '#ef4444', opacity: 0.6 }}></div>
          <span>已取消（不可拖）</span>
        </div>
        <div className="legend-item">
          <div
            className="legend-color"
            style={{
              background: 'rgba(239, 68, 68, 0.15)',
              border: '2px solid #dc2626',
            }}
          ></div>
          <span>泄流窗口（不可拖）</span>
        </div>
        <div
          className="legend-item"
          style={{
            marginLeft: 16,
            paddingLeft: 16,
            borderLeft: '1px solid #e8e8e8',
            background: 'linear-gradient(90deg, #fffbe6 0%, transparent 100%)',
            padding: '6px 12px',
            borderRadius: 6,
          }}
        >
          <span style={{ color: '#666', fontSize: 12 }}>
            💡 <strong>{viewMode === 'month' ? '月视图为只读模式' : '操作提示'}：</strong>
            {viewMode === 'month'
              ? '请切换到周/日视图后，按住"暂缓放筏"或"待放行"的航次块拖动改期'
              : '按住航次块拖动到目标时段，松手后确认改期'}
          </span>
        </div>
      </div>

      <div
        style={{
          background: '#fff',
          borderRadius: 12,
          overflow: 'hidden',
          border: '1px solid #f0f0f0',
          userSelect: dragHook.dragState.isDragging ? 'none' : 'auto',
          boxShadow: '0 2px 12px rgba(0,0,0,0.04)',
        }}
      >
        {viewMode === 'month' && renderMonthView()}
        {viewMode === 'week' && renderWeekView()}
        {viewMode === 'day' && renderDayView()}
      </div>

      <Modal
        title={
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {selectedEvent?.type === 'discharge' ? (
              <>
                <span style={{ fontSize: 18 }}>🔴</span>
                <span>泄流计划详情</span>
              </>
            ) : (
              <>
                <span style={{ fontSize: 18 }}>🚤</span>
                <span>航次详情</span>
                {selectedEvent?.status && (
                  <Tag color={STATUS_MAP[selectedEvent.status]?.color} style={{ marginLeft: 8 }}>
                    {STATUS_MAP[selectedEvent.status]?.label}
                  </Tag>
                )}
              </>
            )}
          </div>
        }
        open={!!selectedEvent}
        onCancel={() => setSelectedEvent(null)}
        footer={
          selectedEvent?.type === 'voyage'
            ? [
                <Button key="detail" type="primary" icon={<EyeOutlined />} onClick={handleViewDetail}>
                  查看完整详情
                </Button>,
              ]
            : []
        }
        width={560}
      >
        {selectedEvent && (
          <div>
            <p>
              <strong>标题：</strong>
              {selectedEvent.title}
            </p>
            <p>
              <strong>时间：</strong>
              {dayjs(selectedEvent.start).format('YYYY-MM-DD HH:mm')} -{' '}
              {dayjs(selectedEvent.end).format('HH:mm')}
            </p>
            {selectedEvent.type === 'voyage' && (
              <>
                <p>
                  <strong>筏号：</strong>
                  {selectedEvent.extended_props.raft_no}
                </p>
                <p>
                  <strong>申报载客：</strong>
                  {selectedEvent.extended_props.declared_passengers} 人
                </p>
                {selectedEvent.extended_props.raft_capacity && (
                  <p>
                    <strong>额定载客：</strong>
                    {selectedEvent.extended_props.raft_capacity} 人
                  </p>
                )}
                {selectedEvent.extended_props.passenger_load_rate !== undefined && (
                  <p>
                    <strong>载客率：</strong>
                    <Tag
                      color={
                        selectedEvent.extended_props.passenger_load_rate >= 0.85 ? 'red' : 'green'
                      }
                    >
                      {(selectedEvent.extended_props.passenger_load_rate * 100).toFixed(1)}%
                    </Tag>
                    <span style={{ fontSize: 12, color: '#8c8c8c', marginLeft: 8 }}>
                      （阈值 85%）
                    </span>
                  </p>
                )}
                <p>
                  <strong>状态：</strong>
                  <Tag
                    color={
                      selectedEvent.status === 'suspended'
                        ? 'warning'
                        : selectedEvent.status === 'departed'
                        ? 'success'
                        : selectedEvent.status === 'cancelled'
                        ? 'error'
                        : 'processing'
                    }
                  >
                    {STATUS_MAP[selectedEvent.status || '']?.label || selectedEvent.status}
                  </Tag>
                </p>
                {selectedEvent.extended_props.conflict_reason && (
                  <div
                    style={{
                      background: '#fffbe6',
                      padding: 14,
                      borderRadius: 8,
                      border: '1px solid #ffe58f',
                      marginTop: 12,
                    }}
                  >
                    <strong style={{ color: '#ad6800' }}>⚠️ 冲突原因：</strong>
                    <div style={{ marginTop: 6, color: '#595959', lineHeight: 1.6 }}>
                      {selectedEvent.extended_props.conflict_reason}
                    </div>
                  </div>
                )}
              </>
            )}
            {selectedEvent.type === 'discharge' && (
              <>
                <p>
                  <strong>闸门：</strong>
                  <Tag color="red">{selectedEvent.extended_props.gate_no}</Tag>
                </p>
                <p>
                  <strong>影响河段：</strong>
                  {selectedEvent.extended_props.affected_reach}
                </p>
                <p>
                  <strong>持续时间：</strong>
                  {selectedEvent.extended_props.duration_minutes} 分钟
                </p>
              </>
            )}
          </div>
        )}
      </Modal>

      <AdjustConfirmModal
        open={confirmModalOpen}
        confirmData={confirmData}
        onCancel={handleConfirmCancel}
        onContinueDrag={handleContinueDrag}
        onSuccess={handleConfirmSubmit}
      />

      {draggingHint}
    </div>
  );
};

export default CalendarView;
