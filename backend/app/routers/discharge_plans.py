from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List, Optional
from datetime import datetime, timedelta
from ..database import get_db
from ..schemas import DischargePlan, DischargePlanCreate, DischargePlanUpdate
from .. import crud

router = APIRouter(prefix="/api/discharge-plans", tags=["泄流计划管理"])


def enrich_plan(plan):
    plan.end_time = plan.start_time + timedelta(minutes=plan.duration_minutes)
    return plan


@router.post("/", response_model=DischargePlan, summary="创建泄流计划")
def create_discharge_plan(plan: DischargePlanCreate, db: Session = Depends(get_db)):
    db_plan = crud.create_discharge_plan(db=db, plan=plan)
    return enrich_plan(db_plan)


@router.get("/", response_model=List[DischargePlan], summary="获取泄流计划列表")
def read_discharge_plans(
    start_date: Optional[datetime] = None,
    end_date: Optional[datetime] = None,
    active_only: bool = False,
    skip: int = 0,
    limit: int = 100,
    db: Session = Depends(get_db)
):
    plans = crud.get_discharge_plans(
        db, start_date=start_date, end_date=end_date,
        active_only=active_only, skip=skip, limit=limit
    )
    return [enrich_plan(p) for p in plans]


@router.get("/{plan_id}", response_model=DischargePlan, summary="获取泄流计划详情")
def read_discharge_plan(plan_id: int, db: Session = Depends(get_db)):
    db_plan = crud.get_discharge_plan(db, plan_id=plan_id)
    if db_plan is None:
        raise HTTPException(status_code=404, detail="泄流计划不存在")
    return enrich_plan(db_plan)


@router.put("/{plan_id}", response_model=DischargePlan, summary="更新泄流计划")
def update_discharge_plan(
    plan_id: int,
    plan_update: DischargePlanUpdate,
    db: Session = Depends(get_db)
):
    db_plan = crud.update_discharge_plan(db, plan_id=plan_id, plan_update=plan_update)
    if db_plan is None:
        raise HTTPException(status_code=404, detail="泄流计划不存在")
    return enrich_plan(db_plan)


@router.delete("/{plan_id}", summary="删除泄流计划")
def delete_discharge_plan(plan_id: int, db: Session = Depends(get_db)):
    success = crud.delete_discharge_plan(db, plan_id=plan_id)
    if not success:
        raise HTTPException(status_code=404, detail="泄流计划不存在")
    return {"message": "删除成功"}
