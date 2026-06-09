from pydantic import BaseModel, Field
from datetime import datetime
from typing import Optional, List


class RaftBase(BaseModel):
    raft_no: str
    capacity: int


class RaftCreate(RaftBase):
    pass


class Raft(RaftBase):
    created_at: datetime

    class Config:
        from_attributes = True


class AdjustmentRecord(BaseModel):
    old_departure: datetime
    new_departure: datetime
    operator: str
    reason: Optional[str] = None
    timestamp: datetime


class VoyageBase(BaseModel):
    raft_no: str
    scheduled_departure: datetime
    declared_passengers: int


class VoyageCreate(VoyageBase):
    pass


class VoyageUpdate(BaseModel):
    scheduled_departure: Optional[datetime] = None
    declared_passengers: Optional[int] = None
    status: Optional[str] = None


class VoyageAdjust(BaseModel):
    new_departure: datetime
    operator: str
    reason: Optional[str] = None


class Voyage(VoyageBase):
    voyage_id: int
    status: str
    conflict_reason: Optional[str] = None
    conflict_plan_id: Optional[int] = None
    adjustment_history: List[AdjustmentRecord] = []
    passenger_load_rate: Optional[float] = None
    raft_capacity: Optional[int] = None
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class VoyageDetail(Voyage):
    raft: Optional[Raft] = None


class DischargePlanBase(BaseModel):
    gate_no: str
    start_time: datetime
    duration_minutes: int
    affected_reach: str
    is_active: bool = True


class DischargePlanCreate(DischargePlanBase):
    pass


class DischargePlanUpdate(BaseModel):
    gate_no: Optional[str] = None
    start_time: Optional[datetime] = None
    duration_minutes: Optional[int] = None
    affected_reach: Optional[str] = None
    is_active: Optional[bool] = None


class DischargePlan(DischargePlanBase):
    plan_id: int
    end_time: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class DepartureRecordBase(BaseModel):
    voyage_id: int
    actual_departure: datetime
    actual_passengers: int
    operator: str
    remark: Optional[str] = None


class DepartureRecordCreate(DepartureRecordBase):
    pass


class DepartureRecord(DepartureRecordBase):
    record_id: int
    created_at: datetime

    class Config:
        from_attributes = True


class ConflictCheckResult(BaseModel):
    voyage_id: int
    has_conflict: bool
    conflict_reason: Optional[str] = None
    conflicting_plan: Optional[DischargePlan] = None
    passenger_load_rate: float
    threshold: float = 0.85


class CalendarItem(BaseModel):
    id: str
    title: str
    start: datetime
    end: datetime
    type: str
    status: Optional[str] = None
    color: str
    extended_props: dict
