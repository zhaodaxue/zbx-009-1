from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from typing import List, Optional
from datetime import datetime
from ..database import get_db
from ..schemas import (
    Voyage, VoyageCreate, VoyageAdjust, ConflictCheckResult,
    DepartureRecord, DepartureRecordCreate
)
from .. import crud, services

router = APIRouter(prefix="/api/voyages", tags=["航次管理"])


@router.post("/", response_model=Voyage, summary="申报航次")
def create_voyage(voyage: VoyageCreate, db: Session = Depends(get_db)):
    db_raft = crud.get_raft(db, raft_no=voyage.raft_no)
    if not db_raft:
        raise HTTPException(status_code=404, detail="竹筏不存在")
    if voyage.declared_passengers > db_raft.capacity:
        raise HTTPException(status_code=400, detail="申报载客数超过额定载客量")
    return crud.create_voyage(db=db, voyage=voyage)


@router.get("/", response_model=List[Voyage], summary="获取航次列表")
def read_voyages(
    status: Optional[str] = None,
    start_date: Optional[datetime] = None,
    end_date: Optional[datetime] = None,
    skip: int = 0,
    limit: int = 100,
    db: Session = Depends(get_db)
):
    voyages = crud.get_voyages(db, status=status, start_date=start_date, end_date=end_date, skip=skip, limit=limit)
    return voyages


@router.get("/suspended", response_model=List[Voyage], summary="获取暂缓放筏列表")
def read_suspended_voyages(
    skip: int = 0,
    limit: int = 100,
    db: Session = Depends(get_db)
):
    return crud.get_suspended_voyages(db, skip=skip, limit=limit)


@router.get("/{voyage_id}", response_model=Voyage, summary="获取航次详情")
def read_voyage(voyage_id: int, db: Session = Depends(get_db)):
    db_voyage = crud.get_voyage(db, voyage_id=voyage_id)
    if db_voyage is None:
        raise HTTPException(status_code=404, detail="航次不存在")

    raft = crud.get_raft(db, db_voyage.raft_no)
    if raft:
        db_voyage.raft_capacity = raft.capacity
        db_voyage.passenger_load_rate = services.get_passenger_load_rate(db, db_voyage)

    return db_voyage


@router.post("/{voyage_id}/check-conflict", response_model=ConflictCheckResult, summary="冲突检测")
def check_voyage_conflict(voyage_id: int, db: Session = Depends(get_db)):
    db_voyage = crud.get_voyage(db, voyage_id=voyage_id)
    if db_voyage is None:
        raise HTTPException(status_code=404, detail="航次不存在")
    return services.check_voyage_conflict(db, db_voyage)


@router.post("/{voyage_id}/preview-conflict", response_model=ConflictCheckResult, summary="预览改期冲突检测")
def preview_voyage_conflict(
    voyage_id: int,
    data: VoyageAdjust,
    db: Session = Depends(get_db)
):
    db_voyage = crud.get_voyage(db, voyage_id=voyage_id)
    if db_voyage is None:
        raise HTTPException(status_code=404, detail="航次不存在")
    if db_voyage.status == "departed":
        raise HTTPException(status_code=400, detail="已放行航次不可调整")
    if db_voyage.status == "cancelled":
        raise HTTPException(status_code=400, detail="已取消航次不可调整")
    return services.check_voyage_conflict(db, db_voyage, custom_departure=data.new_departure)


@router.post("/{voyage_id}/adjust", response_model=Voyage, summary="调整出发时刻")
def adjust_voyage(voyage_id: int, adjust_data: VoyageAdjust, db: Session = Depends(get_db)):
    db_voyage = crud.get_voyage(db, voyage_id=voyage_id)
    if db_voyage is None:
        raise HTTPException(status_code=404, detail="航次不存在")
    if db_voyage.status == "departed":
        raise HTTPException(status_code=400, detail="已放行航次不可调整")
    if db_voyage.status == "cancelled":
        raise HTTPException(status_code=400, detail="已取消航次不可调整")

    result = crud.adjust_voyage_departure(db, voyage_id, adjust_data)
    if result is None:
        raise HTTPException(status_code=500, detail="调整失败")
    return result


@router.post("/{voyage_id}/departure", response_model=DepartureRecord, summary="放行登记")
def create_departure_record(record: DepartureRecordCreate, db: Session = Depends(get_db)):
    db_voyage = crud.get_voyage(db, voyage_id=record.voyage_id)
    if db_voyage is None:
        raise HTTPException(status_code=404, detail="航次不存在")
    if db_voyage.status != "ready":
        raise HTTPException(status_code=400, detail=f"当前状态为「{db_voyage.status}」，不可放行登记")

    result = crud.create_departure_record(db, record)
    if result is None:
        raise HTTPException(status_code=400, detail="放行登记失败，该航次可能已登记")
    return result


@router.get("/{voyage_id}/departure", response_model=Optional[DepartureRecord], summary="获取放行记录")
def get_voyage_departure(voyage_id: int, db: Session = Depends(get_db)):
    db_voyage = crud.get_voyage(db, voyage_id=voyage_id)
    if db_voyage is None:
        raise HTTPException(status_code=404, detail="航次不存在")
    return db_voyage.departure_record


@router.post("/recheck-all", summary="重新检测所有航次")
def recheck_all_voyages(db: Session = Depends(get_db)):
    suspended, ready = services.recheck_all_voyages(db)
    return {
        "message": "重检测完成",
        "suspended_count": suspended,
        "ready_count": ready
    }
