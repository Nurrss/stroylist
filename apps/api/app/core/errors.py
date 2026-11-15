from fastapi import HTTPException


def err(status: int, code: str, **extra) -> HTTPException:
    """API errors carry a stable machine code; the frontend translates it."""
    detail = {"code": code, **extra}
    return HTTPException(status_code=status, detail=detail)
