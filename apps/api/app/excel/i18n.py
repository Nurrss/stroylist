PRODUCT_HEADERS = {
    "ru": ["Материал", "Ширина мм", "Длина мм", "Толщина мм", "Кол-во шт", "Цена/шт ₸", "Город", "Заметки"],
    "kk": ["Материал", "Ені мм", "Ұзындығы мм", "Қалыңдығы мм", "Саны дана", "Бағасы/дана ₸", "Қала", "Ескертпелер"],
    "en": ["Material", "Width mm", "Length mm", "Thickness mm", "Qty pcs", "Price/pc ₸", "City", "Notes"],
}
PRODUCT_FIELDS = ["material", "width_mm", "length_mm", "thickness_mm", "qty", "price_kzt", "city", "note"]

REQUEST_TEXT = {
    "ru": {
        "request": "Заявка",
        "date": "Дата",
        "buyer": "Покупатель",
        "seller": "Продавец",
        "comment": "Комментарий",
        "phone": "Телефон",
        "city": "Город",
        "status": "Статус",
        "items": "Товаров",
        "draft": "Черновик заявки",
        "cols": ["Материал", "Ширина, мм", "Длина, мм", "Толщина, мм", "Кол-во, шт", "Цена/шт, ₸", "Сумма, ₸"],
        "total": "Итого",
        "sum": "Сумма, ₸",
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
        "city": "Қала",
        "status": "Мәртебе",
        "items": "Тауарлар",
        "draft": "Өтінім жобасы",
        "cols": ["Материал", "Ені, мм", "Ұзындығы, мм", "Қалыңдығы, мм", "Саны, дана", "Бағасы/дана, ₸", "Сомасы, ₸"],
        "total": "Барлығы",
        "sum": "Сомасы, ₸",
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
        "city": "City",
        "status": "Status",
        "items": "Items",
        "draft": "Request draft",
        "cols": ["Material", "Width, mm", "Length, mm", "Thickness, mm", "Qty, pcs", "Price/pc, ₸", "Amount, ₸"],
        "total": "Total",
        "sum": "Amount, ₸",
        "list": "Requests",
        "all_items": "Items",
        "statuses": {"new": "New", "in_progress": "In progress", "done": "Completed", "rejected": "Rejected"},
    },
}


def loc(locale: str | None) -> str:
    return locale if locale in ("ru", "kk", "en") else "ru"
