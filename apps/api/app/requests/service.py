import uuid

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.excel.i18n import REQUEST_TEXT, loc
from app.products.models import Product
from app.requests.models import EDGE_FIELDS, Request, RequestItem
from app.requests.schemas import ItemOut, Party, RequestBrief, RequestDetail
from app.users.models import User

TRANSITIONS = {
    "new": {"in_progress", "rejected"},
    "in_progress": {"done", "rejected"},
    "done": {"in_progress"},
    "rejected": {"in_progress"},
}


def party(u: User, *, contacts: bool = True) -> Party:
    """Buyers never get the seller's phone / WhatsApp; sellers do get the buyer's."""
    if not contacts:
        return Party(id=u.id, name=u.name, city=u.city)
    return Party(id=u.id, name=u.name, city=u.city, phone=u.phone, whatsapp=f"https://wa.me/{u.phone.lstrip('+')}")


async def totals(db: AsyncSession, request_ids: list[uuid.UUID]) -> dict[uuid.UUID, tuple[int, int]]:
    if not request_ids:
        return {}
    rows = (
        await db.execute(
            select(
                RequestItem.request_id,
                func.count(),
                func.coalesce(func.sum(RequestItem.qty_requested), 0),
            )
            .where(RequestItem.request_id.in_(request_ids))
            .group_by(RequestItem.request_id)
        )
    ).all()
    return {rid: (int(c), int(s)) for rid, c, s in rows}


async def list_requests(db: AsyncSession, *, as_role: str, user: User, status: str | None):
    """as_role='buyer' → requests the user sent; 'seller' → requests addressed to the user."""
    own_col = Request.buyer_id if as_role == "buyer" else Request.seller_id
    other_col = Request.seller_id if as_role == "buyer" else Request.buyer_id
    stmt = (
        select(Request, User)
        .join(User, User.id == other_col)
        .where(own_col == user.id)
        .order_by(Request.created_at.desc())
    )
    if status:
        stmt = stmt.where(Request.status == status)
    rows = (await db.execute(stmt)).all()
    tot = await totals(db, [r.id for r, _ in rows])
    briefs = [
        RequestBrief(
            id=r.id,
            number=r.number,
            status=r.status,
            created_at=r.created_at,
            updated_at=r.updated_at,
            counterpart=party(u, contacts=as_role == "seller"),
            items_count=tot.get(r.id, (0, 0))[0],
            total_qty=tot.get(r.id, (0, 0))[1],
            comment=r.comment,
        )
        for r, u in rows
    ]
    counts_rows = (
        await db.execute(select(Request.status, func.count()).where(own_col == user.id).group_by(Request.status))
    ).all()
    counts = {s: 0 for s in TRANSITIONS}
    counts.update({s: int(n) for s, n in counts_rows})
    counts["all"] = sum(counts[s] for s in TRANSITIONS)
    return briefs, counts


async def get_owned(db: AsyncSession, request_id: uuid.UUID, *, as_role: str, user: User, lock: bool = False):
    own_col = Request.buyer_id if as_role == "buyer" else Request.seller_id
    stmt = select(Request).where(Request.id == request_id, own_col == user.id)
    if lock:
        stmt = stmt.with_for_update()
    return await db.scalar(stmt)


async def detail(db: AsyncSession, r: Request, *, as_role: str) -> RequestDetail:
    other = await db.get(User, r.seller_id if as_role == "buyer" else r.buyer_id)
    items = (await db.scalars(select(RequestItem).where(RequestItem.request_id == r.id).order_by(RequestItem.id))).all()
    stock: dict[uuid.UUID, int] = {}
    if as_role == "seller":
        pids = [i.product_id for i in items if i.product_id]
        if pids:
            stock = dict((await db.execute(select(Product.id, Product.qty).where(Product.id.in_(pids)))).all())
    out_items = [
        ItemOut(
            product_id=i.product_id,
            material=i.material,
            width_mm=i.width_mm,
            length_mm=i.length_mm,
            qty_requested=i.qty_requested,
            stock=(stock.get(i.product_id, 0) if i.product_id else 0) if as_role == "seller" else None,
            **{f: getattr(i, f) for f in EDGE_FIELDS},
        )
        for i in items
    ]
    return RequestDetail(
        id=r.id,
        number=r.number,
        status=r.status,
        created_at=r.created_at,
        updated_at=r.updated_at,
        counterpart=party(other, contacts=as_role == "seller"),
        items_count=len(out_items),
        total_qty=sum(i.qty_requested for i in out_items),
        comment=r.comment,
        items=out_items,
    )


def status_label(status: str, locale: str) -> str:
    return REQUEST_TEXT[loc(locale)]["statuses"].get(status, status)
