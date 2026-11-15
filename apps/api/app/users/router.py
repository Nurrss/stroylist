from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import get_db
from app.core.deps import current_user
from app.core.errors import err
from app.users.models import User
from app.users.schemas import MeOut, ProfileIn
from app.users.service import build_me

router = APIRouter(prefix="/api/users", tags=["users"])


@router.get("/me", response_model=MeOut)
async def get_me(user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    return await build_me(db, user)


@router.patch("/me", response_model=MeOut)
async def update_me(body: ProfileIn, user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    data = body.model_dump(exclude_unset=True)
    if "email" in data and data["email"]:
        email = data["email"].lower()
        taken = await db.scalar(select(User.id).where(User.email == email, User.id != user.id))
        if taken:
            raise err(409, "email_taken")
        data["email"] = email
    for key in ("name", "city", "email", "locale"):
        if key in data and (data[key] is not None or key == "email"):
            setattr(user, key, data[key])
    await db.commit()
    return await build_me(db, user)
