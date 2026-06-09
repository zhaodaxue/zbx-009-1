from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List
from ..database import get_db
from ..schemas import Raft, RaftCreate
from .. import crud

router = APIRouter(prefix="/api/rafts", tags=["竹筏管理"])


@router.post("/", response_model=Raft, summary="创建竹筏")
def create_raft(raft: RaftCreate, db: Session = Depends(get_db)):
    db_raft = crud.get_raft(db, raft_no=raft.raft_no)
    if db_raft:
        raise HTTPException(status_code=400, detail="竹筏编号已存在")
    return crud.create_raft(db=db, raft=raft)


@router.get("/", response_model=List[Raft], summary="获取竹筏列表")
def read_rafts(skip: int = 0, limit: int = 100, db: Session = Depends(get_db)):
    rafts = crud.get_rafts(db, skip=skip, limit=limit)
    return rafts


@router.get("/{raft_no}", response_model=Raft, summary="获取竹筏详情")
def read_raft(raft_no: str, db: Session = Depends(get_db)):
    db_raft = crud.get_raft(db, raft_no=raft_no)
    if db_raft is None:
        raise HTTPException(status_code=404, detail="竹筏不存在")
    return db_raft
