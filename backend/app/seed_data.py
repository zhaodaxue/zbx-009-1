from datetime import datetime, timedelta
from .database import SessionLocal
from .models import Raft, Voyage, DischargePlan
from .services import check_voyage_conflict


def init_demo_data():
    db = SessionLocal()
    try:
        existing_rafts = db.query(Raft).count()
        if existing_rafts > 0:
            print("演示数据已存在，跳过初始化")
            return

        rafts_data = [
            {"raft_no": "RF-001", "capacity": 12},
            {"raft_no": "RF-002", "capacity": 10},
            {"raft_no": "RF-003", "capacity": 12},
            {"raft_no": "RF-004", "capacity": 8},
            {"raft_no": "RF-005", "capacity": 10},
            {"raft_no": "RF-006", "capacity": 12},
        ]
        for raft in rafts_data:
            db_raft = Raft(**raft)
            db.add(db_raft)
        db.commit()

        today = datetime.now().replace(hour=0, minute=0, second=0, microsecond=0)

        discharge_data = [
            {
                "gate_no": "G-A01",
                "start_time": today + timedelta(hours=9, minutes=30),
                "duration_minutes": 120,
                "affected_reach": "上游A段 - 急流区",
                "is_active": True
            },
            {
                "gate_no": "G-B02",
                "start_time": today + timedelta(hours=14, minutes=0),
                "duration_minutes": 90,
                "affected_reach": "中游B段 - 回旋区",
                "is_active": True
            },
            {
                "gate_no": "G-A01",
                "start_time": today + timedelta(days=1, hours=10, minutes=0),
                "duration_minutes": 150,
                "affected_reach": "上游A段 - 急流区",
                "is_active": True
            },
            {
                "gate_no": "G-C03",
                "start_time": today + timedelta(days=2, hours=8, minutes=0),
                "duration_minutes": 60,
                "affected_reach": "下游C段 - 浅滩区",
                "is_active": True
            },
        ]
        for plan in discharge_data:
            db_plan = DischargePlan(**plan)
            db.add(db_plan)
        db.commit()

        voyages_data = [
            {
                "raft_no": "RF-001",
                "scheduled_departure": today + timedelta(hours=8, minutes=30),
                "declared_passengers": 10
            },
            {
                "raft_no": "RF-002",
                "scheduled_departure": today + timedelta(hours=9, minutes=0),
                "declared_passengers": 9
            },
            {
                "raft_no": "RF-003",
                "scheduled_departure": today + timedelta(hours=10, minutes=0),
                "declared_passengers": 11
            },
            {
                "raft_no": "RF-001",
                "scheduled_departure": today + timedelta(hours=10, minutes=30),
                "declared_passengers": 12
            },
            {
                "raft_no": "RF-004",
                "scheduled_departure": today + timedelta(hours=11, minutes=0),
                "declared_passengers": 5
            },
            {
                "raft_no": "RF-005",
                "scheduled_departure": today + timedelta(hours=13, minutes=30),
                "declared_passengers": 9
            },
            {
                "raft_no": "RF-006",
                "scheduled_departure": today + timedelta(hours=14, minutes=30),
                "declared_passengers": 11
            },
            {
                "raft_no": "RF-002",
                "scheduled_departure": today + timedelta(hours=15, minutes=0),
                "declared_passengers": 7
            },
            {
                "raft_no": "RF-003",
                "scheduled_departure": today + timedelta(hours=16, minutes=0),
                "declared_passengers": 10
            },
            {
                "raft_no": "RF-001",
                "scheduled_departure": today + timedelta(days=1, hours=9, minutes=0),
                "declared_passengers": 11
            },
            {
                "raft_no": "RF-004",
                "scheduled_departure": today + timedelta(days=1, hours=11, minutes=0),
                "declared_passengers": 7
            },
            {
                "raft_no": "RF-005",
                "scheduled_departure": today + timedelta(days=2, hours=7, minutes=30),
                "declared_passengers": 9
            },
            {
                "raft_no": "RF-006",
                "scheduled_departure": today + timedelta(days=2, hours=8, minutes=30),
                "declared_passengers": 10
            },
            {
                "raft_no": "RF-002",
                "scheduled_departure": today + timedelta(days=2, hours=9, minutes=0),
                "declared_passengers": 8
            },
            {
                "raft_no": "RF-003",
                "scheduled_departure": today + timedelta(days=3, hours=10, minutes=0),
                "declared_passengers": 12
            },
        ]

        for voyage in voyages_data:
            db_voyage = Voyage(**voyage, status="pending")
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
            db.commit()

        print("演示数据初始化完成")
        print(f"  竹筏: {len(rafts_data)} 条")
        print(f"  泄流计划: {len(discharge_data)} 条")
        print(f"  航次: {len(voyages_data)} 条")

    except Exception as e:
        print(f"初始化演示数据失败: {e}")
        db.rollback()
    finally:
        db.close()
