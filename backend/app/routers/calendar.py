from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from datetime import datetime, timedelta
from typing import Optional
from ..database import get_db
from .. import crud
from ..services import normalize_datetime

router = APIRouter(prefix="/api/calendar", tags=["日历视图"])


@router.get("", summary="获取日历数据")
def get_calendar(
    start: Optional[datetime] = None,
    end: Optional[datetime] = None,
    db: Session = Depends(get_db)
):
    if not start:
        start = datetime.now().replace(hour=0, minute=0, second=0, microsecond=0)
    if not end:
        end = start + timedelta(days=7)

    return crud.get_calendar_data(db, start, end)


@router.get("/range", summary="按日期范围获取日历数据")
def get_calendar_by_range(
    start_date: str,
    end_date: str,
    db: Session = Depends(get_db)
):
    try:
        start = normalize_datetime(datetime.fromisoformat(start_date.replace("Z", "+00:00")))
        end = normalize_datetime(datetime.fromisoformat(end_date.replace("Z", "+00:00")))
    except ValueError:
        from fastapi import HTTPException
        raise HTTPException(status_code=400, detail="日期格式错误，请使用 ISO 格式")

    return crud.get_calendar_data(db, start, end)
