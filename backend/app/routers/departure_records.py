from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List, Optional
from datetime import datetime
from ..database import get_db
from ..schemas import DepartureRecord
from .. import crud

router = APIRouter(prefix="/api/departure-records", tags=["放行记录"])


@router.get("/", response_model=List[DepartureRecord], summary="获取放行记录列表")
def read_departure_records(
    start_date: Optional[datetime] = None,
    end_date: Optional[datetime] = None,
    skip: int = 0,
    limit: int = 100,
    db: Session = Depends(get_db)
):
    return crud.get_departure_records(
        db, start_date=start_date, end_date=end_date, skip=skip, limit=limit
    )


@router.get("/{record_id}", response_model=DepartureRecord, summary="获取放行记录详情")
def read_departure_record(record_id: int, db: Session = Depends(get_db)):
    db_record = crud.get_departure_record(db, record_id=record_id)
    if db_record is None:
        raise HTTPException(status_code=404, detail="放行记录不存在")
    return db_record
