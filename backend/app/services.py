from datetime import datetime, timedelta
from typing import Optional, Tuple, List
from sqlalchemy.orm import Session
from .models import Voyage, Raft, DischargePlan
from .schemas import ConflictCheckResult, DischargePlan as DischargePlanSchema

CONFLICT_THRESHOLD = 0.85


def normalize_datetime(dt: datetime) -> datetime:
    """转为本地 naive datetime，与数据库存储格式一致。"""
    if dt.tzinfo is not None:
        return dt.astimezone().replace(tzinfo=None)
    return dt


def check_voyage_conflict(
    db: Session,
    voyage: Voyage,
    custom_departure: Optional[datetime] = None
) -> ConflictCheckResult:
    departure_time = normalize_datetime(custom_departure or voyage.scheduled_departure)

    raft = db.query(Raft).filter(Raft.raft_no == voyage.raft_no).first()
    if not raft:
        return ConflictCheckResult(
            voyage_id=voyage.voyage_id,
            has_conflict=False,
            passenger_load_rate=0.0,
            conflict_reason="竹筏信息不存在"
        )

    load_rate = voyage.declared_passengers / raft.capacity if raft.capacity > 0 else 0

    if load_rate < CONFLICT_THRESHOLD:
        return ConflictCheckResult(
            voyage_id=voyage.voyage_id,
            has_conflict=False,
            passenger_load_rate=load_rate,
            conflict_reason=f"载客率 {load_rate:.1%} 低于阈值 {CONFLICT_THRESHOLD:.0%}"
        )

    active_plans = db.query(DischargePlan).filter(
        DischargePlan.is_active == True
    ).all()

    for plan in active_plans:
        window_start = normalize_datetime(plan.start_time)
        window_end = window_start + timedelta(minutes=plan.duration_minutes)

        if window_start <= departure_time <= window_end:
            plan_schema = DischargePlanSchema(
                plan_id=plan.plan_id,
                gate_no=plan.gate_no,
                start_time=plan.start_time,
                duration_minutes=plan.duration_minutes,
                end_time=window_end,
                affected_reach=plan.affected_reach,
                is_active=plan.is_active,
                created_at=plan.created_at,
                updated_at=plan.updated_at
            )
            reason = (
                f"航次出发时刻 {departure_time.strftime('%Y-%m-%d %H:%M')} 落入泄流窗口 "
                f"[{plan.gate_no}] {plan.start_time.strftime('%Y-%m-%d %H:%M')} - "
                f"{window_end.strftime('%H:%M')}，影响河段：{plan.affected_reach}；"
                f"载客率 {load_rate:.1%} ≥ {CONFLICT_THRESHOLD:.0%}"
            )
            return ConflictCheckResult(
                voyage_id=voyage.voyage_id,
                has_conflict=True,
                passenger_load_rate=load_rate,
                conflict_reason=reason,
                conflicting_plan=plan_schema
            )

    return ConflictCheckResult(
        voyage_id=voyage.voyage_id,
        has_conflict=False,
        passenger_load_rate=load_rate,
        conflict_reason=f"载客率 {load_rate:.1%}，未落入任何泄流窗口"
    )


def check_time_in_discharge_window(
    db: Session,
    departure_time: datetime
) -> Optional[DischargePlan]:
    active_plans = db.query(DischargePlan).filter(
        DischargePlan.is_active == True
    ).all()

    departure_time = normalize_datetime(departure_time)
    for plan in active_plans:
        window_start = normalize_datetime(plan.start_time)
        window_end = window_start + timedelta(minutes=plan.duration_minutes)
        if window_start <= departure_time <= window_end:
            return plan
    return None


def get_affected_voyages_for_plan(
    db: Session,
    plan: DischargePlan
) -> List[Voyage]:
    window_start = plan.start_time
    window_end = plan.start_time + timedelta(minutes=plan.duration_minutes)

    voyages = db.query(Voyage).filter(
        Voyage.status.in_(["pending", "suspended", "ready"]),
        Voyage.scheduled_departure >= window_start,
        Voyage.scheduled_departure <= window_end
    ).all()

    return voyages


def recheck_all_voyages(db: Session) -> Tuple[int, int]:
    voyages = db.query(Voyage).filter(
        Voyage.status.in_(["pending", "suspended", "ready"])
    ).all()

    suspended_count = 0
    ready_count = 0

    for voyage in voyages:
        result = check_voyage_conflict(db, voyage)
        raft = db.query(Raft).filter(Raft.raft_no == voyage.raft_no).first()

        if result.has_conflict:
            voyage.status = "suspended"
            voyage.conflict_reason = result.conflict_reason
            voyage.conflict_plan_id = result.conflicting_plan.plan_id if result.conflicting_plan else None
            suspended_count += 1
        else:
            voyage.status = "ready"
            voyage.conflict_reason = None
            voyage.conflict_plan_id = None
            ready_count += 1

        if raft:
            voyage.raft_capacity = raft.capacity
            voyage.passenger_load_rate = voyage.declared_passengers / raft.capacity if raft.capacity > 0 else 0

    db.commit()
    return suspended_count, ready_count


def get_passenger_load_rate(db: Session, voyage: Voyage) -> float:
    raft = db.query(Raft).filter(Raft.raft_no == voyage.raft_no).first()
    if not raft or raft.capacity == 0:
        return 0.0
    return voyage.declared_passengers / raft.capacity
