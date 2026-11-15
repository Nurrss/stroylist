"""python -m app.cli create-admin | seed"""

import argparse
import asyncio
import getpass
import sys
import uuid
from datetime import timedelta
from decimal import Decimal

from sqlalchemy import select

from app import models  # noqa: F401
from app.core.config import settings
from app.core.db import SessionLocal, engine, utcnow
from app.core.security import hash_password, normalize_phone
from app.payments.models import Payment
from app.products.models import Product
from app.requests.models import Request, RequestItem
from app.users.models import User

DEMO_PASSWORD = "demo12345"
CITIES = ["Алматы", "Астана", "Шымкент", "Караганда", "Актобе", "Атырау"]


async def create_admin(phone: str, name: str, email: str | None, password: str) -> None:
    p = normalize_phone(phone)
    if not p:
        sys.exit("Неверный телефон")
    if len(password) < 8 or not any(c.isdigit() for c in password):
        sys.exit("Пароль: минимум 8 символов и цифра")
    async with SessionLocal() as db:
        if await db.scalar(select(User.id).where(User.phone == p)):
            sys.exit("Пользователь с таким телефоном уже есть")
        now = utcnow()
        db.add(
            User(
                role="admin",
                name=name,
                phone=p,
                email=email.lower() if email else None,
                password_hash=hash_password(password),
                phone_verified_at=now,
                consent_at=now,
                city="",
            )
        )
        await db.commit()
    print(f"Админ создан: {p}")


def _u(role, name, phone, email, city, status, now):
    u = User(
        id=uuid.uuid4(),
        role=role,
        name=name,
        phone=phone,
        email=email,
        city=city,
        password_hash=hash_password(DEMO_PASSWORD),
        phone_verified_at=now - timedelta(days=20),
        consent_at=now - timedelta(days=20),
        locale="ru",
        created_at=now - timedelta(days=20),
    )
    if status == "active":
        u.trial_ends_at = now - timedelta(days=17)
        u.access_until = now + timedelta(days=20)
    elif status == "trial":
        u.phone_verified_at = now - timedelta(days=1)
        u.trial_ends_at = now + timedelta(days=2)
    elif status == "expired":
        u.trial_ends_at = now - timedelta(days=10)
        u.access_until = now - timedelta(days=3)
    elif status == "blocked":
        u.trial_ends_at = now - timedelta(days=17)
        u.is_blocked = True
    return u


SELLERS = [
    ("ДСП-Центр", "+77015550110", "info@dsp-center.kz", "Алматы", "active"),
    ("Мебель-Опт", "+77025550312", "opt@mebel.kz", "Астана", "active"),
    ("Мастер Мебель", "+77055550413", "master@mail.kz", "Алматы", "active"),
    ("СтройДом", "+77015550615", "stroydom@mail.kz", "Шымкент", "trial"),
    ("ТехноПлит", "+77005550817", "plit@mail.kz", "Астана", "active"),
    ("КарСтрой", "+77015551120", "karstroy@mail.kz", "Караганда", "active"),
    ("Ақтөбе Плит", "+77135551221", "aktobe@mail.kz", "Актобе", "active"),
    ("Атырау Мебель", "+77125551322", "atyrau@mail.kz", "Атырау", "active"),
    ("Старый Склад", "+77015551423", "old@mail.kz", "Алматы", "expired"),
]
BUYERS = [
    ("Асет Б.", "+77075550211", "aset@mail.kz", "Алматы", "trial"),
    ("Айгерим К.", "+77475550514", "aigerim@mail.kz", "Шымкент", "active"),
    ("Ерлан Т.", "+77085550716", "erlan@mail.kz", "Караганда", "blocked"),
    ("ИП Жумабеков", "+77775550918", "zhumabekov@mail.kz", "Алматы", "active"),
    ("Мебель Сервис", "+77015551019", "service@mebel.kz", "Алматы", "active"),
]
# material, width, length, thickness, qty, price, note
DSP = [
    ("ЛДСП Bkwalnut", 400, 751, 16, 12, 1200, "Обрезки, кромка с 1 стороны"),
    ("ЛДСП Eichesil", 522, 800, 16, 8, 1500, ""),
    ("ЛДСП Eichesil", 638, 638, 16, 17, 1600, "Не вращать — текстура"),
    ("ЛДСП Cherry", 523, 478, 16, 11, 1100, ""),
    ("ЛДСП Bkwalnut", 507, 485, 16, 12, 1100, ""),
    ("ЛДСП Cherry", 652, 458, 16, 4, 1300, ""),
    ("МДФ", 2070, 2800, 16, 25, 14500, "Целые листы"),
    ("Фанера ФК", 1525, 1525, 18, 40, 9800, "Сорт 2/3"),
    ("ДВП", 1220, 2440, 3, 60, 2900, ""),
    ("Гипсокартон", 1200, 2500, 12.5, 120, 2600, "Влагостойкий"),
]
OTHERS = {
    "Мебель-Опт": [
        ("ЛДСП Cherry", 2750, 1830, 16, 9, 21500, ""),
        ("ЛДСП Bkwalnut", 2750, 1830, 16, 5, 21500, ""),
        ("МДФ", 2800, 2070, 10, 30, 11200, ""),
    ],
    "Мастер Мебель": [("ЛДСП Cherry", 523, 478, 16, 11, 1100, ""), ("ЛДСП Eichesil", 600, 400, 16, 7, 900, "")],
    "СтройДом": [("Фанера ФК", 1525, 1525, 18, 40, 9800, ""), ("ЛДСП Eichesil", 2800, 2070, 16, 6, 23800, "")],
    "ТехноПлит": [("Гипсокартон", 2500, 1200, 12.5, 120, 2600, ""), ("Фанера ФК", 1525, 1525, 12, 32, 7400, "")],
    "КарСтрой": [("ДВП", 2440, 1220, 3, 60, 2900, "")],
    "Ақтөбе Плит": [("ЛДСП Bkwalnut", 507, 485, 16, 12, 1100, "")],
    "Атырау Мебель": [("МДФ", 2800, 2070, 18, 14, 16900, "")],
    "Старый Склад": [("ДСП", 2440, 1830, 16, 3, 9000, "Не видно в каталоге: доступ истёк")],
}


async def seed() -> None:
    if settings.env == "prod":
        sys.exit("seed запрещён в prod")
    now = utcnow()
    async with SessionLocal() as db:
        if await db.scalar(select(User.id).where(User.phone == SELLERS[0][1])):
            sys.exit("Демо-данные уже загружены")
        users: dict[str, User] = {}
        for role, rows in (("seller", SELLERS), ("buyer", BUYERS)):
            for name, phone, email, city, st in rows:
                u = _u(role, name, phone, email, city, st, now)
                db.add(u)
                users[name] = u
        db.add(_u("admin", "Админ", "+77000000001", "admin@stroylist.kz", "Алматы", "active", now))
        await db.flush()
        products: dict[tuple[str, str, int], Product] = {}
        i = 0
        for seller_name, items in [("ДСП-Центр", DSP), *OTHERS.items()]:
            s = users[seller_name]
            for mat, w, ln, t, q, price, note in items:
                i += 1
                ts = now - timedelta(hours=200 - i * 3)  # table order = seed order
                p = Product(
                    seller_id=s.id,
                    material=mat,
                    width_mm=Decimal(str(w)),
                    length_mm=Decimal(str(ln)),
                    thickness_mm=Decimal(str(t)),
                    qty=q,
                    price_kzt=price,
                    city=s.city,
                    note=note,
                    created_at=ts,
                    updated_at=ts,
                )
                db.add(p)
                products[(seller_name, mat, w)] = p
        await db.flush()

        async def req(buyer, seller, status, days_ago, comment, lines):
            r = Request(
                buyer_id=users[buyer].id,
                seller_id=users[seller].id,
                status=status,
                comment=comment,
                created_at=now - timedelta(days=days_ago),
                updated_at=now - timedelta(days=days_ago),
            )
            db.add(r)
            await db.flush()
            for (mat, w), q in lines:
                p = products[(seller, mat, w)]
                db.add(
                    RequestItem(
                        request_id=r.id,
                        product_id=p.id,
                        material=p.material,
                        width_mm=p.width_mm,
                        length_mm=p.length_mm,
                        thickness_mm=p.thickness_mm,
                        price_kzt=p.price_kzt,
                        city=p.city,
                        qty_requested=q,
                    )
                )

        await req("Мебель Сервис", "ДСП-Центр", "done", 13, "", [(("Фанера ФК", 1525), 20), (("ДВП", 1220), 30)])
        await req(
            "Айгерим К.",
            "ДСП-Центр",
            "in_progress",
            6,
            "Если есть Cherry такого же размера — тоже возьму.",
            [(("ЛДСП Cherry", 523), 11), (("ЛДСП Cherry", 652), 4)],
        )
        await req("ИП Жумабеков", "ДСП-Центр", "new", 5, "", [(("МДФ", 2070), 10)])
        await req(
            "Асет Б.",
            "ДСП-Центр",
            "new",
            0,
            "Нужна доставка в Алатауский район, заберу в субботу.",
            [(("ЛДСП Bkwalnut", 400), 6), (("ЛДСП Eichesil", 638), 4)],
        )
        await req("Асет Б.", "Мебель-Опт", "rejected", 3, "", [(("ЛДСП Cherry", 2750), 2)])

        for name in (
            "ДСП-Центр",
            "Мебель-Опт",
            "ТехноПлит",
            "Айгерим К.",
            "КарСтрой",
            "Ақтөбе Плит",
            "Атырау Мебель",
            "ИП Жумабеков",
            "Мебель Сервис",
            "Мастер Мебель",
        ):
            u = users[name]
            db.add(
                Payment(
                    user_id=u.id,
                    provider="mock",
                    provider_payment_id=f"mock_seed_{uuid.uuid4().hex}",
                    plan=u.role,
                    amount_kzt=settings.price_seller if u.role == "seller" else settings.price_buyer,
                    status="paid",
                    created_at=now - timedelta(days=10),
                    paid_at=now - timedelta(days=10),
                    raw={"seed": True},
                )
            )
        db.add(
            Payment(
                user_id=users["Старый Склад"].id,
                provider="mock",
                provider_payment_id=f"mock_seed_{uuid.uuid4().hex}",
                plan="seller",
                amount_kzt=settings.price_seller,
                status="refunded",
                created_at=now - timedelta(days=5),
                paid_at=now - timedelta(days=5),
                raw={"seed": True},
            )
        )
        await db.commit()
    print("Демо-данные загружены. Пароль у всех: demo12345. Админ: +77000000001")


def main() -> None:
    ap = argparse.ArgumentParser(prog="python -m app.cli")
    sub = ap.add_subparsers(dest="cmd", required=True)
    a = sub.add_parser("create-admin")
    a.add_argument("--phone", required=True)
    a.add_argument("--name", default="Администратор")
    a.add_argument("--email")
    sub.add_parser("seed")
    args = ap.parse_args()

    async def run():
        try:
            if args.cmd == "create-admin":
                pw = getpass.getpass("Пароль: ")
                if pw != getpass.getpass("Повторите пароль: "):
                    sys.exit("Пароли не совпадают")
                await create_admin(args.phone, args.name, args.email, pw)
            else:
                await seed()
        finally:
            await engine.dispose()

    asyncio.run(run())


if __name__ == "__main__":
    main()
