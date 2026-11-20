PRODUCT_HEADERS = {
    "ru": ["Материал", "Ширина мм", "Длина мм", "Кол-во шт", "Заметки"],
    "kk": ["Материал", "Ені мм", "Ұзындығы мм", "Саны дана", "Ескертпелер"],
    "en": ["Material", "Width mm", "Length mm", "Qty pcs", "Notes"],
}
PRODUCT_FIELDS = ["material", "width_mm", "length_mm", "qty", "note"]

# кромка: L1/L2 — long sides, W1/W2 — short sides (same labels in every language)
EDGE_HEADERS = ["L1", "L2", "W1", "W2"]

REQUEST_TEXT = {
    "ru": {
        "request": "Заявка",
        "date": "Дата",
        "buyer": "Покупатель",
        "seller": "Продавец",
        "comment": "Комментарий",
        "phone": "Телефон",
        "status": "Статус",
        "items": "Товаров",
        "draft": "Черновик заявки",
        "cols": ["Материал", "Ширина, мм", "Длина, мм", "Кол-во, шт"],
        "qty": "Кол-во, шт",
        "yes": "Да",
        "total": "Итого",
        "list": "Заявки",
        "all_items": "Товары",
        "statuses": {"new": "Новая", "in_progress": "В работе", "done": "Выполнена", "rejected": "Отклонена"},
    },
    "kk": {
        "request": "Өтінім",
        "date": "Күні",
        "buyer": "Сатып алушы",
        "seller": "Сатушы",
        "comment": "Түсініктеме",
        "phone": "Телефон",
        "status": "Мәртебе",
        "items": "Тауарлар",
        "draft": "Өтінім жобасы",
        "cols": ["Материал", "Ені, мм", "Ұзындығы, мм", "Саны, дана"],
        "qty": "Саны, дана",
        "yes": "Иә",
        "total": "Барлығы",
        "list": "Өтінімдер",
        "all_items": "Тауарлар",
        "statuses": {"new": "Жаңа", "in_progress": "Жұмыста", "done": "Орындалды", "rejected": "Қабылданбады"},
    },
    "en": {
        "request": "Request",
        "date": "Date",
        "buyer": "Buyer",
        "seller": "Seller",
        "comment": "Comment",
        "phone": "Phone",
        "status": "Status",
        "items": "Items",
        "draft": "Request draft",
        "cols": ["Material", "Width, mm", "Length, mm", "Qty, pcs"],
        "qty": "Qty, pcs",
        "yes": "Yes",
        "total": "Total",
        "list": "Requests",
        "all_items": "Items",
        "statuses": {"new": "New", "in_progress": "In progress", "done": "Completed", "rejected": "Rejected"},
    },
}


def loc(locale: str | None) -> str:
    return locale if locale in ("ru", "kk", "en") else "ru"
