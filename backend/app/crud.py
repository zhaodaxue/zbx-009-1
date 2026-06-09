from sqlalchemy.orm import Session
from datetime import datetime, timedelta
from typing import List, Optional
from .models import Raft, Voyage, DischargePlan, DepartureRecord
from .schemas import (
    RaftCreate, VoyageCreate, VoyageUpdate, VoyageAdjust,
    DischargePlanCreate, DischargePlanUpdate, DepartureRecordCreate
)
from .services import check_voyage_conflict, get_affected_voyages_for_plan, get_passenger_load_rate, normalize_datetime


def create_raft(db: Session, raft: RaftCreate) -> Raft:
    db_raft = Raft(raft_no=raft.raft_no, capacity=raft.capacity)
    db.add(db_raft)
    db.commit()
    db.refresh(db_raft)
    return db_raft


def get_raft(db: Session, raft_no: str) -> Optional[Raft]:
    return db.query(Raft).filter(Raft.raft_no == raft_no).first()


def get_rafts(db: Session, skip: int = 0, limit: int = 100) -> List[Raft]:
    return db.query(Raft).offset(skip).limit(limit).all()


def create_voyage(db: Session, voyage: VoyageCreate) -> Voyage:
    db_voyage = Voyage(
        raft_no=voyage.raft_no,
        scheduled_departure=normalize_datetime(voyage.scheduled_departure),
        declared_passengers=voyage.declared_passengers,
        status="pending"
    )
    db.add(db_voyage)
    db.commit()
    db.refresh(db_voyage)

    result = check_voyage_conflict(db, db_voyage)
    if result.has_conflict:
        db_voyage.status = "suspended"
        db_voyage.conflict_reason = result.conflict_reason
        db_voyage.conflict_plan_id = result.conflicting_plan.plan_id if result.conflicting_plan else None
    else:
        db_voyage.status = "ready"
        db_voyage.conflict_reason = None
        db_voyage.conflict_plan_id = None

    raft = get_raft(db, voyage.raft_no)
    if raft:
        db_voyage.raft_capacity = raft.capacity
        db_voyage.passenger_load_rate = voyage.declared_passengers / raft.capacity if raft.capacity > 0 else 0

    db.commit()
    db.refresh(db_voyage)
    return db_voyage


def get_voyage(db: Session, voyage_id: int) -> Optional[Voyage]:
    return db.query(Voyage).filter(Voyage.voyage_id == voyage_id).first()


def get_voyages(
    db: Session,
    status: Optional[str] = None,
    start_date: Optional[datetime] = None,
    end_date: Optional[datetime] = None,
    skip: int = 0,
    limit: int = 100
) -> List[Voyage]:
    query = db.query(Voyage)

    if status:
        query = query.filter(Voyage.status == status)
    if start_date:
        query = query.filter(Voyage.scheduled_departure >= start_date)
    if end_date:
        query = query.filter(Voyage.scheduled_departure <= end_date)

    voyages = query.order_by(Voyage.scheduled_departure).offset(skip).limit(limit).all()

    for voyage in voyages:
        raft = get_raft(db, voyage.raft_no)
        if raft:
            voyage.raft_capacity = raft.capacity
            voyage.passenger_load_rate = get_passenger_load_rate(db, voyage)

    return voyages


def get_suspended_voyages(db: Session, skip: int = 0, limit: int = 100) -> List[Voyage]:
    voyages = db.query(Voyage).filter(Voyage.status == "suspended").order_by(Voyage.scheduled_departure).offset(skip).limit(limit).all()
    for voyage in voyages:
        raft = get_raft(db, voyage.raft_no)
        if raft:
            voyage.raft_capacity = raft.capacity
            voyage.passenger_load_rate = get_passenger_load_rate(db, voyage)
    return voyages


def adjust_voyage_departure(db: Session, voyage_id: int, adjust_data: VoyageAdjust) -> Optional[Voyage]:
    voyage = get_voyage(db, voyage_id)
    if not voyage:
        return None

    old_departure = voyage.scheduled_departure
    adjustment_record = {
        "old_departure": old_departure.isoformat(),
        "new_departure": adjust_data.new_departure.isoformat(),
        "operator": adjust_data.operator,
        "reason": adjust_data.reason,
        "timestamp": datetime.utcnow().isoformat()
    }

    history = voyage.adjustment_history or []
    history.append(adjustment_record)
    voyage.adjustment_history = history

    voyage.scheduled_departure = normalize_datetime(adjust_data.new_departure)

    result = check_voyage_conflict(db, voyage)
    if result.has_conflict:
        voyage.status = "suspended"
        voyage.conflict_reason = result.conflict_reason
        voyage.conflict_plan_id = result.conflicting_plan.plan_id if result.conflicting_plan else None
    else:
        voyage.status = "ready"
        voyage.conflict_reason = None
        voyage.conflict_plan_id = None

    raft = get_raft(db, voyage.raft_no)
    if raft:
        voyage.raft_capacity = raft.capacity
        voyage.passenger_load_rate = get_passenger_load_rate(db, voyage)

    db.commit()
    db.refresh(voyage)
    return voyage


def update_voyage_status(db: Session, voyage_id: int, status: str) -> Optional[Voyage]:
    voyage = get_voyage(db, voyage_id)
    if not voyage:
        return None
    voyage.status = status
    db.commit()
    db.refresh(voyage)
    return voyage


def create_discharge_plan(db: Session, plan: DischargePlanCreate) -> DischargePlan:
    db_plan = DischargePlan(
        gate_no=plan.gate_no,
        start_time=plan.start_time,
        duration_minutes=plan.duration_minutes,
        affected_reach=plan.affected_reach,
        is_active=plan.is_active
    )
    db.add(db_plan)
    db.commit()
    db.refresh(db_plan)

    affected_voyages = get_affected_voyages_for_plan(db, db_plan)
    for voyage in affected_voyages:
        result = check_voyage_conflict(db, voyage)
        if result.has_conflict:
            voyage.status = "suspended"
            voyage.conflict_reason = result.conflict_reason
            voyage.conflict_plan_id = db_plan.plan_id
        else:
            voyage.status = "ready"
            voyage.conflict_reason = None
            voyage.conflict_plan_id = None

    db.commit()
    return db_plan


def get_discharge_plan(db: Session, plan_id: int) -> Optional[DischargePlan]:
    return db.query(DischargePlan).filter(DischargePlan.plan_id == plan_id).first()


def get_discharge_plans(
    db: Session,
    start_date: Optional[datetime] = None,
    end_date: Optional[datetime] = None,
    active_only: bool = False,
    skip: int = 0,
    limit: int = 100
) -> List[DischargePlan]:
    query = db.query(DischargePlan)

    if active_only:
        query = query.filter(DischargePlan.is_active == True)
    if start_date:
        query = query.filter(DischargePlan.start_time >= start_date)
    if end_date:
        query = query.filter(DischargePlan.start_time <= end_date)

    plans = query.order_by(DischargePlan.start_time).offset(skip).limit(limit).all()

    if start_date and end_date:
        plans = [
            p for p in plans
            if p.start_time + timedelta(minutes=p.duration_minutes) >= start_date
        ]

    return plans


def update_discharge_plan(db: Session, plan_id: int, plan_update: DischargePlanUpdate) -> Optional[DischargePlan]:
    plan = get_discharge_plan(db, plan_id)
    if not plan:
        return None

    affected_voyages_before = get_affected_voyages_for_plan(db, plan)

    update_data = plan_update.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        setattr(plan, key, value)

    db.commit()
    db.refresh(plan)

    affected_voyages_after = get_affected_voyages_for_plan(db, plan)
    all_affected = list(set(affected_voyages_before + affected_voyages_after))

    for voyage in all_affected:
        result = check_voyage_conflict(db, voyage)
        if result.has_conflict:
            voyage.status = "suspended"
            voyage.conflict_reason = result.conflict_reason
            voyage.conflict_plan_id = result.conflicting_plan.plan_id if result.conflicting_plan else None
        else:
            voyage.status = "ready"
            voyage.conflict_reason = None
            voyage.conflict_plan_id = None

    db.commit()
    return plan


def delete_discharge_plan(db: Session, plan_id: int) -> bool:
    plan = get_discharge_plan(db, plan_id)
    if not plan:
        return False

    affected_voyages = get_affected_voyages_for_plan(db, plan)
    db.delete(plan)
    db.commit()

    for voyage in affected_voyages:
        result = check_voyage_conflict(db, voyage)
        if result.has_conflict:
            voyage.status = "suspended"
            voyage.conflict_reason = result.conflict_reason
            voyage.conflict_plan_id = result.conflicting_plan.plan_id if result.conflicting_plan else None
        else:
            voyage.status = "ready"
            voyage.conflict_reason = None
            voyage.conflict_plan_id = None

    db.commit()
    return True


def create_departure_record(db: Session, record: DepartureRecordCreate) -> Optional[DepartureRecord]:
    voyage = get_voyage(db, record.voyage_id)
    if not voyage:
        return None

    if voyage.status != "ready":
        return None

    existing = db.query(DepartureRecord).filter(DepartureRecord.voyage_id == record.voyage_id).first()
    if existing:
        return None

    db_record = DepartureRecord(
        voyage_id=record.voyage_id,
        actual_departure=normalize_datetime(record.actual_departure),
        actual_passengers=record.actual_passengers,
        operator=record.operator,
        remark=record.remark
    )
    db.add(db_record)

    voyage.status = "departed"
    db.commit()
    db.refresh(db_record)
    return db_record


def get_departure_record(db: Session, record_id: int) -> Optional[DepartureRecord]:
    return db.query(DepartureRecord).filter(DepartureRecord.record_id == record_id).first()


def get_departure_records(
    db: Session,
    start_date: Optional[datetime] = None,
    end_date: Optional[datetime] = None,
    skip: int = 0,
    limit: int = 100
) -> List[DepartureRecord]:
    query = db.query(DepartureRecord)

    if start_date:
        query = query.filter(DepartureRecord.actual_departure >= start_date)
    if end_date:
        query = query.filter(DepartureRecord.actual_departure <= end_date)

    return query.order_by(DepartureRecord.actual_departure.desc()).offset(skip).limit(limit).all()


def get_calendar_data(
    db: Session,
    start: datetime,
    end: datetime
) -> dict:
    voyages = get_voyages(db, start_date=start, end_date=end)

    all_plans = db.query(DischargePlan).filter(DischargePlan.is_active == True).all()
    plans = [
        p for p in all_plans
        if p.start_time <= end
        and p.start_time + timedelta(minutes=p.duration_minutes) >= start
    ]

    calendar_voyages = []
    for voyage in voyages:
        start_time = voyage.scheduled_departure
        end_time = start_time + timedelta(minutes=30)

        if voyage.status == "suspended":
            color = "#f59e0b"
        elif voyage.status == "departed":
            color = "#10b981"
        elif voyage.status == "ready":
            color = "#3b82f6"
        else:
            color = "#6b7280"

        calendar_voyages.append({
            "id": f"voyage_{voyage.voyage_id}",
            "title": f"#{voyage.raft_no} {voyage.declared_passengers}人",
            "start": start_time.isoformat(),
            "end": end_time.isoformat(),
            "type": "voyage",
            "status": voyage.status,
            "color": color,
            "extended_props": {
                "voyage_id": voyage.voyage_id,
                "raft_no": voyage.raft_no,
                "declared_passengers": voyage.declared_passengers,
                "passenger_load_rate": voyage.passenger_load_rate,
                "raft_capacity": voyage.raft_capacity,
                "conflict_reason": voyage.conflict_reason
            }
        })

    calendar_plans = []
    for plan in plans:
        if not plan.is_active:
            continue
        start_time = plan.start_time
        end_time = start_time + timedelta(minutes=plan.duration_minutes)

        calendar_plans.append({
            "id": f"plan_{plan.plan_id}",
            "title": f"泄流 [{plan.gate_no}] {plan.affected_reach}",
            "start": start_time.isoformat(),
            "end": end_time.isoformat(),
            "type": "discharge",
            "status": "active",
            "color": "rgba(239, 68, 68, 0.3)",
            "textColor": "#dc2626",
            "extended_props": {
                "plan_id": plan.plan_id,
                "gate_no": plan.gate_no,
                "affected_reach": plan.affected_reach,
                "duration_minutes": plan.duration_minutes
            }
        })

    return {
        "voyages": calendar_voyages,
        "discharge_plans": calendar_plans,
        "all": calendar_voyages + calendar_plans
    }
