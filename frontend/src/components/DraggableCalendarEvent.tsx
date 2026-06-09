import React, { useRef } from 'react';
import dayjs from 'dayjs';
import type { CalendarItem } from '../types';
import { isDraggable, computePixelTop, computePixelHeight, isNonDraggableStatus, VOYAGE_DURATION_MINUTES } from '../utils/dndUtils';
import { DragPreviewInfo } from '../hooks/useCalendarDrag';
import type { Dayjs } from 'dayjs';
import { PreviewConflictLevel } from '../types';

interface DraggableCalendarEventProps {
  event: CalendarItem;
  dayKey: string;
  dayDate: Dayjs;
  onMouseDown: (e: React.MouseEvent, event: CalendarItem, el: HTMLElement) => void;
  onClick: (event: CalendarItem) => void;
  isDraggingThisEvent: boolean;
  registerDayRef?: (el: HTMLElement | null) => void;
}

export const DraggableCalendarEvent: React.FC<DraggableCalendarEventProps> = ({
  event,
  dayKey,
  onMouseDown,
  onClick,
  isDraggingThisEvent,
}) => {
  const eventRef = useRef<HTMLDivElement>(null);
  const draggable = isDraggable(event) && !isNonDraggableStatus(event.status);
  const nonDraggable = isNonDraggableStatus(event.status);

  const top = computePixelTop(event.start);
  const height = computePixelHeight(event.start, event.end);

  const handleMouseDown = (e: React.MouseEvent) => {
    if (!draggable) return;
    if (eventRef.current) {
      onMouseDown(e, event, eventRef.current);
    }
  };

  const handleClick = (e: React.MouseEvent) => {
    if (isDraggingThisEvent) {
      e.stopPropagation();
      return;
    }
    onClick(event);
  };

  const cursorStyle = nonDraggable
    ? 'not-allowed'
    : draggable
    ? isDraggingThisEvent
      ? 'grabbing'
      : 'grab'
    : 'pointer';

  return (
    <div
      ref={eventRef}
      data-event-id={event.id}
      data-day-key={dayKey}
      className={`day-view-event ${event.type} ${draggable ? 'draggable-voyage' : ''} ${
        isDraggingThisEvent ? 'dragging-active' : ''
      } ${nonDraggable ? 'non-draggable' : ''}`}
      style={{
        top,
        height: Math.max(height, 24),
        background: isDraggingThisEvent ? 'transparent' : event.color,
        color: isDraggingThisEvent ? 'transparent' : event.textColor || '#fff',
        border: isDraggingThisEvent
          ? '2.5px dashed rgba(22, 119, 255, 0.6)'
          : event.status === 'suspended'
          ? '2px dashed rgba(245, 158, 11, 0.7)'
          : 'none',
        borderColor: isDraggingThisEvent
          ? 'rgba(22, 119, 255, 0.6)'
          : event.status === 'suspended'
          ? 'rgba(245, 158, 11, 0.7)'
          : undefined,
        opacity: isDraggingThisEvent ? 0.35 : nonDraggable ? 0.55 : 1,
        cursor: cursorStyle,
        boxShadow: isDraggingThisEvent
          ? 'none'
          : '0 1px 3px rgba(0,0,0,0.12), 0 1px 2px rgba(0,0,0,0.08)',
        transition: isDraggingThisEvent ? 'none' : 'box-shadow 0.2s, transform 0.1s, opacity 0.15s',
      }}
      onMouseDown={handleMouseDown}
      onClick={handleClick}
      title={
        nonDraggable
          ? `${event.title}（${event.status === 'departed' ? '已放行' : '已取消'}，不可拖动）`
          : draggable
          ? `${event.title}（可拖动调整时刻）· ${dayjs(event.start).format('HH:mm')}`
          : event.title
      }
    >
      {!isDraggingThisEvent && (
        <>
          <div
            style={{
              fontWeight: 600,
              fontSize: 11,
              display: 'flex',
              alignItems: 'center',
              gap: 4,
            }}
          >
            <span>{dayjs(event.start).format('HH:mm')}</span>
            <span style={{ opacity: 0.7 }}>-</span>
            <span>{dayjs(event.end).format('HH:mm')}</span>
            {draggable && (
              <span
                style={{
                  marginLeft: 'auto',
                  opacity: 0.75,
                  fontSize: 10,
                  cursor: 'grab',
                  userSelect: 'none',
                  letterSpacing: -1,
                }}
                onMouseDown={(e) => e.stopPropagation()}
              >
                ⋮⋮
              </span>
            )}
          </div>
          <div style={{ fontSize: 11, marginTop: 2, opacity: 0.95 }}>{event.title}</div>
          {event.extended_props.conflict_reason && (
            <div
              style={{
                fontSize: 10,
                opacity: 0.95,
                marginTop: 3,
                padding: '2px 4px',
                background: 'rgba(255,255,255,0.25)',
                borderRadius: 3,
              }}
            >
              {event.extended_props.conflict_reason}
            </div>
          )}
          {event.extended_props.passenger_load_rate !== undefined && (
            <div
              style={{
                marginTop: 3,
                display: 'flex',
                alignItems: 'center',
                gap: 4,
              }}
            >
              <div
                style={{
                  flex: 1,
                  height: 3,
                  background: 'rgba(255,255,255,0.25)',
                  borderRadius: 2,
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    height: '100%',
                    width: `${Math.min(event.extended_props.passenger_load_rate * 100, 100)}%`,
                    background:
                      event.extended_props.passenger_load_rate >= 0.85
                        ? '#ef4444'
                        : '#22c55e',
                    borderRadius: 2,
                    transition: 'width 0.3s',
                  }}
                />
              </div>
              <span
                style={{
                  fontSize: 9,
                  fontWeight: 600,
                  opacity: 0.9,
                }}
              >
                {(event.extended_props.passenger_load_rate * 100).toFixed(0)}%
              </span>
            </div>
          )}
        </>
      )}
      {isDraggingThisEvent && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'rgba(22, 119, 255, 0.8)',
            fontSize: 11,
            fontWeight: 700,
            letterSpacing: 0.5,
            background:
              'repeating-linear-gradient(135deg, rgba(22,119,255,0.04) 0 8px, rgba(22,119,255,0.08) 8px 16px)',
            borderRadius: 4,
          }}
        >
          <div style={{ fontSize: 10, opacity: 0.8, marginBottom: 2 }}>────────</div>
          <div>原位置</div>
          <div style={{ fontSize: 10, opacity: 0.7, marginTop: 2 }}>
            {dayjs(event.start).format('HH:mm')}
          </div>
          <div style={{ fontSize: 10, opacity: 0.8, marginTop: 2 }}>────────</div>
        </div>
      )}
    </div>
  );
};

interface DragPreviewBlockProps {
  previewInfo: DragPreviewInfo;
  currentDayKey: string;
}

export const DragPreviewBlock: React.FC<DragPreviewBlockProps> = ({
  previewInfo,
  currentDayKey,
}) => {
  if (previewInfo.previewDayKey !== currentDayKey) return null;

  const {
    event,
    previewTop,
    previewHeight,
    styleConfig,
    extendedConflict,
    previewStartTime,
    previewEndTime,
  } = previewInfo;

  const { borderColor, bgColor, label, level } = styleConfig;
  const isSerious = level === PreviewConflictLevel.SERIOUS_CONFLICT;
  const isOverlap = level === PreviewConflictLevel.DISCHARGE_OVERLAP;

  const pulseAnimation = isSerious
    ? {
        animation: 'pulse-danger 1.2s ease-in-out infinite',
      }
    : isOverlap
    ? {
        animation: 'pulse-warning 1.8s ease-in-out infinite',
      }
    : {
        animation: 'pulse-info 2.2s ease-in-out infinite',
      };

  return (
    <div
      className={`drag-preview-block preview-level-${level}`}
      style={{
        position: 'absolute',
        left: 4,
        right: 4,
        top: previewTop,
        height: Math.max(previewHeight, 24),
        background: bgColor,
        border: `2.5px solid ${borderColor}`,
        borderRadius: 6,
        padding: '4px 8px',
        fontSize: 12,
        color: borderColor,
        zIndex: 6,
        pointerEvents: 'none',
        overflow: 'hidden',
        backdropFilter: 'blur(2px)',
        boxShadow: isSerious
          ? `0 0 0 3px rgba(255,77,79,0.18), 0 6px 16px rgba(255,77,79,0.3)`
          : isOverlap
          ? `0 0 0 3px rgba(250,140,22,0.15), 0 4px 12px rgba(250,140,22,0.25)`
          : `0 0 0 3px rgba(22,119,255,0.12), 0 3px 10px rgba(22,119,255,0.22)`,
        ...pulseAnimation,
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          fontWeight: 700,
          fontSize: 11,
          marginBottom: 2,
        }}
      >
        <span>
          {isSerious && '🚨 '}
          {isOverlap && !isSerious && '⚠️ '}
          {!isSerious && !isOverlap && '📍 '}
          {label}
        </span>
        {extendedConflict?.overlap_minutes ? (
          <span
            style={{
              fontSize: 10,
              padding: '1px 5px',
              background: 'rgba(255,255,255,0.6)',
              borderRadius: 3,
              fontWeight: 700,
            }}
          >
            重叠 {extendedConflict.overlap_minutes}分
          </span>
        ) : null}
      </div>
      <div style={{ fontSize: 11, opacity: 0.95, fontWeight: 600 }}>
        {previewStartTime
          ? dayjs(previewStartTime).format('HH:mm')
          : dayjs(event.start).format('HH:mm')}{' '}
        →{' '}
        {previewEndTime
          ? dayjs(previewEndTime).format('HH:mm')
          : dayjs(event.end).format('HH:mm')}{' '}
        <span style={{ opacity: 0.85 }}>{event.title}</span>
      </div>
      {isSerious && extendedConflict && (
        <div
          style={{
            fontSize: 10,
            fontWeight: 700,
            marginTop: 4,
            padding: '3px 6px',
            background: 'rgba(255,255,255,0.65)',
            borderRadius: 4,
            color: '#cf1322',
            display: 'flex',
            alignItems: 'center',
            gap: 4,
          }}
        >
          <span>🔴</span>
          <span>载客率 {(extendedConflict.passenger_load_rate * 100).toFixed(0)}% · 触发严重冲突</span>
        </div>
      )}
      {isOverlap && !isSerious && extendedConflict && (
        <div
          style={{
            fontSize: 10,
            marginTop: 4,
            padding: '2px 5px',
            background: 'rgba(255,255,255,0.5)',
            borderRadius: 3,
            opacity: 0.95,
            color: '#ad4e00',
            fontWeight: 500,
          }}
        >
          🟠 载客率 {(extendedConflict.passenger_load_rate * 100).toFixed(0)}% · 未达阈值暂不冲突
        </div>
      )}
      {level === PreviewConflictLevel.NONE && (
        <div
          style={{
            fontSize: 10,
            marginTop: 4,
            padding: '2px 5px',
            background: 'rgba(255,255,255,0.5)',
            borderRadius: 3,
            opacity: 0.9,
            display: 'flex',
            alignItems: 'center',
            gap: 3,
          }}
        >
          <span>✅</span>
          <span>无冲突 · 载客率 {(extendedConflict?.passenger_load_rate ?? event.extended_props?.passenger_load_rate ?? 0) * 100 || 0}%</span>
        </div>
      )}
    </div>
  );
};

interface DragPlaceholderProps {
  placeholderInfo: {
    eventId: string;
    top: number;
    height: number;
    dayKey: string;
  } | null;
  currentDayKey: string;
}

export const DragPlaceholderBlock: React.FC<DragPlaceholderProps> = ({
  placeholderInfo,
  currentDayKey,
}) => {
  if (!placeholderInfo || placeholderInfo.dayKey !== currentDayKey) return null;

  return (
    <div
      className="drag-placeholder-block"
      style={{
        position: 'absolute',
        left: 4,
        right: 4,
        top: placeholderInfo.top,
        height: Math.max(placeholderInfo.height, 24),
        border: '2.5px dashed rgba(140, 140, 140, 0.55)',
        borderRadius: 6,
        background:
          'repeating-linear-gradient(45deg, rgba(210,210,210,0.1) 0 8px, rgba(210,210,210,0.2) 8px 16px)',
        zIndex: 2,
        pointerEvents: 'none',
        boxShadow: 'inset 0 0 0 1px rgba(200,200,200,0.1)',
      }}
    >
      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: 'rgba(140, 140, 140, 0.8)',
          fontSize: 10,
          fontWeight: 600,
          letterSpacing: 1,
          textTransform: 'uppercase',
        }}
      >
        原位置 · 待替换
      </div>
    </div>
  );
};

export default DraggableCalendarEvent;
