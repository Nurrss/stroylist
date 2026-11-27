# Stroylist

Платформа продажи стройматериалов по размерам (Казахстан). Техзадание — `CLAUDE.md`, макеты — `design/screens`.

```
apps/api     FastAPI + PostgreSQL 16 (SQLAlchemy async, Alembic), тесты pytest
apps/web     Next.js 15 + next-intl (kk / ru / en) + TanStack Query/Table + Tailwind
infra        docker-compose.yml, Caddyfile (HTTPS), backup.sh
```

Рабочее название меняется в одном месте: `SITE_NAME` (API) и `NEXT_PUBLIC_SITE_NAME` (web).

## Локальный запуск

Нужно: Python 3.12 + [uv](https://docs.astral.sh/uv/), Node 22+, PostgreSQL 16.

```bash
# 1. База
createdb stroylist

# 2. API
cd apps/api
cp .env.example .env          # для разработки: ENV=dev, COOKIE_SECURE=false, DATABASE_URL на локальный PG
uv sync
uv run alembic upgrade head
uv run python -m app.cli seed  # демо-данные (только dev)
uv run uvicorn app.main:app --reload --port 8000

# 3. Web (в другом терминале)
cd apps/web
cp .env.example .env.local
npm install
npm run dev                    # http://localhost:3000 — /api/* проксируется на :8000
```

Минимальный `apps/api/.env` для разработки:

```
ENV=dev
DATABASE_URL=postgresql+asyncpg://postgres@localhost:5432/stroylist
COOKIE_SECURE=false
```

**Демо-аккаунты** (`seed`, пароль у всех `demo12345`):

| Роль | Логин | Состояние |
|---|---|---|
| Админ | `+77000000001` | — |
| Продавец «ДСП-Центр» | `+77015550110` | подписка, 10 товаров, 4 заявки |
| Продавец «СтройДом» | `+77015550615` | пробный период |
| Продавец «Старый Склад» | `+77015551423` | доступ истёк (товары скрыты) |
| Покупатель «Айгерим К.» | `aigerim@mail.kz` | подписка |
| Покупатель «Асет Б.» | `+77075550211` | пробный период |
| Покупатель «Ерлан Т.» | `+77085550716` | заблокирован |

**SMS-коды** в dev пишутся в лог API (`ConsoleSmsProvider`): строка `SMS to +7…: … код подтверждения 123456`.

**Оплата** в dev — `MockPaymentProvider`: кнопка «Оплатить» ведёт на тестовую страницу «Оплатить / Отклонить», которая отправляет подписанный вебхук. Подписка включается только по вебхуку.

Первый админ на сервере: `docker compose exec api python -m app.cli create-admin --phone +77001234567` (пароль спросит интерактивно).

## Проверки

```bash
cd apps/api && uv run ruff check . && uv run pytest        # нужен PostgreSQL; БД тестов — TEST_DATABASE_URL
cd apps/web && npm run lint && npm run typecheck && npm run build
```

Тесты по умолчанию используют `postgresql+asyncpg://postgres@localhost:5433/stroylist_test` (переопределяется `TEST_DATABASE_URL`). Покрыты все сценарии раздела 8 ТЗ.

## Переменные окружения (API)

| Переменная | По умолчанию | Назначение |
|---|---|---|
| `ENV` | `dev` | `dev` / `test` / `prod`. В prod: нет `/api/docs`, `seed` запрещён, тестовая оплата выключена, слабые секреты не пропускаются |
| `DATABASE_URL` | — | `postgresql+asyncpg://…` |
| `JWT_SECRET` | dev-значение | ≥ 32 символа, `openssl rand -hex 32` |
| `COOKIE_SECURE` | `true` | `false` только для http://localhost |
| `ALLOWED_ORIGINS` | `["http://localhost:3000"]` | JSON-список; проверка `Origin` (CSRF) |
| `PUBLIC_BASE_URL` | `http://localhost:3000` | для ссылок возврата из оплаты |
| `TRUST_PROXY_HEADERS` | `false` | `true` за Caddy (IP клиента для лимитов) |
| `PRICE_SELLER` / `PRICE_BUYER` | 99990 / 19990 | цены, ₸ |
| `TRIAL_DAYS` / `PERIOD_DAYS` | 3 / 30 | пробный период и срок подписки |
| `SMS_PROVIDER` | `console` | реальный провайдер подключим позже |
| `PAYMENT_PROVIDER` | `mock` | реальный (Tip Top Pay / Halyk / Freedom) — после выбора заказчиком |
| `MOCK_WEBHOOK_SECRET` | dev-значение | подпись тестовых вебхуков |

Web: `NEXT_PUBLIC_SITE_NAME`, `API_INTERNAL_URL` (куда Next проксирует `/api/*`).

## Деплой на VPS в Казахстане

Персональные данные по закону РК хранятся в РК: VPS и сервер для копий бэкапов — у казахстанского хостинга. Внешних SaaS для пользователей нет.

1. VPS (Ubuntu 22.04+, 2 vCPU / 4 GB), DNS-запись `A` домена → IP сервера. Открыть порты 80 и 443.
2. Установить Docker: `curl -fsSL https://get.docker.com | sh`.
3. Код в `/opt/stroylist`, рядом `.env` по образцу корневого `.env.example` (свои `DOMAIN`, `POSTGRES_PASSWORD`, `JWT_SECRET`, `MOCK_WEBHOOK_SECRET`, `ALLOWED_ORIGINS`, `PUBLIC_BASE_URL`).
4. Запуск:
   ```bash
   cd /opt/stroylist/infra
   docker compose --env-file ../.env up -d --build
   docker compose exec api python -m app.cli create-admin --phone +7XXXXXXXXXX
   ```
   Caddy сам получит сертификат Let's Encrypt. Миграции применяются при старте API.
5. Бэкапы: `crontab -e` →
   `15 3 * * * BACKUP_REMOTE=backup@<второй сервер в РК>:/srv/backups/stroylist /opt/stroylist/infra/backup.sh >> /var/log/stroylist-backup.log 2>&1`
   Хранится 14 дней локально + копия на другом сервере. Восстановление — в конце `backup.sh`.
6. Обновление: `git pull && docker compose --env-file ../.env up -d --build`.

## Что подключить позже

- **SMS-провайдер**: реализовать `SmsProvider.send()` в `apps/api/app/sms/provider.py`.
- **Платёжная система**: класс с `create_payment()` и `verify_webhook()` в `apps/api/app/payments/provider.py`, зарегистрировать в `_providers`, вебхук провайдера — `POST /api/payments/webhook/<имя>`. Пока провайдера нет, в prod оплатить нельзя (тестовая страница там выключена); продлевать можно из админки «+30 дней».
- Тексты «Условия» и «Конфиденциальность» (`/terms`, `/privacy`) — заглушки.

## Демо на Render (бесплатно, только для показа)

`render.yaml` в корне — Blueprint для Render: база Postgres (free), API и web (Docker, free), регион Frankfurt.
Сервер **за пределами РК**, поэтому только демо-данные, без реальных клиентов. Прод — VPS в РК (см. выше).

1. render.com → New → Blueprint → выбрать этот репозиторий → Apply.
2. Сайт: `https://stroylist-demo.onrender.com`. Если Render дал другое имя сервиса — поправьте
   `ALLOWED_ORIGINS`, `PUBLIC_BASE_URL` (api) и `API_INTERNAL_URL` (web) и сделайте redeploy.

Режим `ENV=demo`: при старте сами загружаются демо-данные (`SEED_ON_START=true`), SMS не отправляются —
код всегда `DEMO_SMS_CODE` (111111) и показывается на экране ввода кода. Оплата — тестовая (Mock).
Ограничения free: после 15 мин простоя первый запрос ~1 мин; бесплатная база удаляется через 30 дней.
