from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager
from .database import engine, Base
from .routers import rafts, voyages, discharge_plans, calendar, departure_records
from . import seed_data


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    seed_data.init_demo_data()
    yield


app = FastAPI(
    title="竹筏漂流调度台 - 泄流窗口冲突联调系统",
    description="检测放筏时段与堰坝泄流窗口冲突，实现暂缓放筏与调度员确认放行流程",
    version="1.0.0",
    lifespan=lifespan
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(rafts.router)
app.include_router(voyages.router)
app.include_router(discharge_plans.router)
app.include_router(calendar.router)
app.include_router(departure_records.router)


@app.get("/api/health", summary="健康检查")
def health_check():
    return {"status": "ok", "message": "竹筏调度系统运行正常"}


@app.get("/api/stats", summary="获取统计数据")
def get_stats():
    from .database import SessionLocal
    from .models import Voyage, DischargePlan
    db = SessionLocal()
    try:
        total_voyages = db.query(Voyage).count()
        suspended = db.query(Voyage).filter(Voyage.status == "suspended").count()
        ready = db.query(Voyage).filter(Voyage.status == "ready").count()
        departed = db.query(Voyage).filter(Voyage.status == "departed").count()
        active_plans = db.query(DischargePlan).filter(DischargePlan.is_active == True).count()
        return {
            "total_voyages": total_voyages,
            "suspended": suspended,
            "ready": ready,
            "departed": departed,
            "active_discharge_plans": active_plans
        }
    finally:
        db.close()
