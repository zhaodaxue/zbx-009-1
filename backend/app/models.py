from sqlalchemy import Column, Integer, String, DateTime, Boolean, Text, ForeignKey, JSON
from sqlalchemy.orm import relationship
from datetime import datetime
from .database import Base


class Raft(Base):
    __tablename__ = "rafts"

    raft_no = Column(String(20), primary_key=True, index=True)
    capacity = Column(Integer, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    voyages = relationship("Voyage", back_populates="raft")


class Voyage(Base):
    __tablename__ = "voyages"

    voyage_id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    raft_no = Column(String(20), ForeignKey("rafts.raft_no"), nullable=False)
    scheduled_departure = Column(DateTime, nullable=False, index=True)
    declared_passengers = Column(Integer, nullable=False)
    status = Column(String(20), default="pending", index=True)
    conflict_reason = Column(Text, nullable=True)
    conflict_plan_id = Column(Integer, nullable=True)
    adjustment_history = Column(JSON, default=list)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    raft = relationship("Raft", back_populates="voyages")
    departure_record = relationship("DepartureRecord", back_populates="voyage", uselist=False)


class DischargePlan(Base):
    __tablename__ = "discharge_plans"

    plan_id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    gate_no = Column(String(50), nullable=False)
    start_time = Column(DateTime, nullable=False, index=True)
    duration_minutes = Column(Integer, nullable=False)
    affected_reach = Column(String(100), nullable=False)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class DepartureRecord(Base):
    __tablename__ = "departure_records"

    record_id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    voyage_id = Column(Integer, ForeignKey("voyages.voyage_id"), nullable=False, unique=True)
    actual_departure = Column(DateTime, nullable=False)
    actual_passengers = Column(Integer, nullable=False)
    operator = Column(String(50), nullable=False)
    remark = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    voyage = relationship("Voyage", back_populates="departure_record")
