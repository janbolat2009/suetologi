# Архитектура Таңдау

Составлено по коду (ветка `zhanadil/hardening`, 14.12.2026). Ручки описаны в [API.md](API.md), решения с причинами — в [DECISIONS.md](DECISIONS.md).

## Схема

```
Телефон школьника / родителя / работодателя
   │  HTTPS, PWA (public/sw.js: кэш оболочки и /offline)
   ▼
Vercel ─ Next.js 16 (App Router)
   ├─ src/proxy.ts            без /kk|/ru → редирект на язык (cookie или Accept-Language)
   ├─ src/app/[lang]/**       серверные страницы; клиентские куски — src/components/features
   ├─ src/app/api/**          JSON API: handle() → requireActor/readSession → zod → repo
   ├─ src/server/**           только сервер (import 'server-only'): БД, cookie, хэши, лимиты, Telegram
   └─ next.config.ts          заголовки безопасности (src/lib/security/headers.ts)
   │  postgres.js, пулер транзакций :6543, prepare: false, до 3 соединений
   ▼
Supabase Postgres ─ RLS на всех таблицах, анонимной роли ничего не выдано
   ├─ book_opportunity()      запись под блокировкой строки приглашения
   ├─ hit_rate_limit()        счётчики лимитов
   └─ purge_expired()         pg_cron раз в сутки: старые сессии, токены, счётчики

Telegram Bot API ⇄ /api/telegram/webhook (секрет в заголовке) — уведомления работодателю
Vercel Cron → /api/cron/weekly-summary (пн 04:00 UTC = 09:00 Темиртау, vercel.json) — недельная сводка организациям в Telegram
tile.openstreetmap.org — подложка карты (единственный внешний источник, разрешён в CSP)
```

Supabase Auth, Storage и публичный ключ Supabase не используются: браузер ходит только в наш API.

## Слои

| Слой | Папка | Правило |
|---|---|---|
| Страницы | `src/app/[lang]` | Читают данные из repo напрямую на сервере, отдают готовый HTML на языке страницы. |
| Ручки | `src/app/api` | Тонкие: проверить, кто пришёл, разобрать тело схемой, вызвать repo, вернуть JSON. Ошибки — через `handle()`. |
| Доступ | `src/server/auth.ts`, `session.ts` | `requireActor(request, roles)` для команды, жюри и работодателя; `readSession`/`requireSession` для школьника. `assertCanTouch` не даёт демо-роли трогать настоящие строки. `src/server/viewer.ts` решает, видит ли зритель тестовые строки. |
| Данные | `src/server/repos/*` | Весь SQL. Общие куски (`seatsTaken`, `isOpen`) — в `fragments.ts`, чтобы «сколько мест занято» и «видно ли приглашение» считались одинаково на всех экранах. |
| Правила без БД | `src/lib/*` | Чистые функции и схемы: переходы брони (`booking/state.ts`), подбор (`match`), калькулятор (`calc`), схемы zod (`validation`). Покрыты unit-тестами. |
| Интерфейс | `src/components` | `ui` — общие элементы, `features` — клиентские формы. Стили и анимации — зона Таира. |

## Главный сценарий: запись на пробу

1. Школьник проходит анкету (`POST /api/sessions`): класс, язык, интересы, ник по желанию. Получает cookie и код восстановления. В БД — только HMAC токена и кода.
2. Видит приглашения проверенных организаций с остатком мест и картой (`listOpenOpportunities`).
3. Записывается (`POST /api/bookings`). Функция `book_opportunity` берёт `for update` на строку приглашения, проверяет время, места, повторную запись и ключ идемпотентности — два одновременных клика не займут два места, повтор с тем же ключом вернёт ту же бронь.
4. Получает ссылку для родителя (`/p/<token>`, 30 дней). Родитель видит, куда и когда, и жмёт «Я в курсе».
5. Работодатель входит по ссылке от команды, подтверждает, предлагает другое время или отказывает. Переходы — по таблице `RULES` в `src/lib/booking/state.ts`:

```
requested ──confirm──▶ confirmed ──complete──▶ completed
    │  └─propose_time─▶ time_proposed ─accept_time─▶ confirmed
    ├─decline─▶ declined          (decline и из time_proposed)
    └─cancel──▶ cancelled         (cancel и из time_proposed, confirmed)
confirmed ──no_show──▶ no_show
```
   Место держат `requested`, `time_proposed`, `confirmed`.
6. После встречи обе стороны оставляют отзыв; контакт организации школьник видит только после подтверждения.

## Данные

28 таблиц, все в `supabase/migrations/`, применяются по порядку имени файла.

| Группа | Таблицы | Что внутри |
|---|---|---|
| География и справочники | `places`, `facts`, `cost_items`, `career_paths`, `career_steps`, `conditions`, `condition_tags`, `wage_stats` | Город, факты с источником и датой, цены, зарплаты для калькулятора. |
| Предложения | `orgs`, `mentors`, `opportunities` | Только проверенные организации видны школьникам. `is_demo` помечает тестовые строки. |
| Школьник | `student_sessions`, `student_conditions`, `bookings`, `feedback`, `complaints` | Анонимно: ник (необязательно), класс, язык, интересы. Удаление сессии удаляет всё каскадом. |
| Доступ | `org_access_tokens`, `telegram_links`, `telegram_updates`, `rate_limits`, `audit_log` | Только хэши токенов; IP — HMAC с солью. |
| Исследование | `interviews`, `hypotheses`, `usability_sessions`, `usability_results`, `sus_responses`, `survey_responses`, `metric_events` | Без имён и контактов, это проверяет схема и тест `session-pii`. |

Миграции:

| Файл | Что добавляет |
|---|---|
| `…0001_core` | Все таблицы, кроме `wage_stats`; RLS на всех; права `anon`/`authenticated` отозваны |
| `…0002_rate_limit` | `hit_rate_limit()` |
| `…0003_admin_facts` | `reset_demo()`: удаляет только тестовые строки |
| `…0004_conditions` | Каталог условий «вернусь, если…» |
| `…0005_booking` | `book_opportunity()` |
| `…0006_purge` | `purge_expired()` и расписание pg_cron |
| `…0007_telegram` | Язык уведомлений бота, код привязки только как HMAC |
| `…0008_survey` | Возраст 12–13 в опросе, индекс для подсчёта ответов |
| `…0009_calc` | `wage_stats` для калькулятора (RLS включён в той же миграции) |
| `…0010_indexes_booking_retry` | Индексы под реальные запросы; повторная запись с тем же ключом под нагрузкой возвращает ту же бронь |

## Безопасность коротко

| Угроза | Защита | Проверка |
|---|---|---|
| Чужой доступ к БД | RLS везде, публичный ключ не используется, `server-only` на всём из `src/server` | `tests/db/migrations.test.ts`; сборка с метками вместо секретов, поиск меток в `.next` |
| Подбор пароля, спам | Лимиты в Postgres по HMAC от IP; ловушка `website` для ботов | `tests/db/rate-limit.test.ts`, `tests/api/*` |
| Демо-пароль публичный | Роль `demo` трогает только `is_demo`, не пишет интервью и гипотезы, не больше 200 записей в час; тестовое видят только команда, жюри и тестовые анкеты (`src/server/viewer.ts`), тестовая анкета записывается только на тестовое | `tests/api/admin.test.ts` |
| Утечка персональных данных | Нет полей ФИО/телефон/школа/геолокация; ник с 5+ цифрами отклоняется; ошибки БД пишутся в лог без значений строк | `tests/db/session-pii.test.ts`, `tests/unit/http-errors.test.ts` |
| XSS, кликджекинг, вредные API браузера | CSP, `frame-ancestors 'none'`, Permissions-Policy запрещает геолокацию и камеру | `tests/e2e/security-headers.spec.ts` обходит все экраны и ловит нарушения CSP |
| CSRF | SameSite-cookie + только `application/json` | `tests/api/*` |
| Гонки при записи | Блокировка строки приглашения, уникальные индексы | `tests/db/booking-capacity.test.ts`, `npm run test:race` на настоящем Postgres |

## Запуск и проверки

| Команда | Что делает |
|---|---|
| `npm run dev:local` | Next + встроенная PGlite с миграциями и демо-данными, без Supabase |
| `npm test` | Vitest: unit, API-ручки и SQL на PGlite |
| `npm run test:e2e` | Playwright: сценарии школьника, родителя, работодателя, жюри, офлайн, заголовки |
| `npm run test:race` | Одновременные записи на настоящем Postgres (`RACE_DB_URL`), не входит в обычный прогон |
| `npm run build && npm run typecheck` | Типы маршрутов генерирует сборка, поэтому сначала build |

## Известные слабые места

- Тестовое видно только после демо-входа: жюри проходит путь школьника в том же браузере, где вошло. Пока команда не внесла настоящие организации, настоящий школьник видит пустой список приглашений.
- Нет `error.tsx`: если база упадёт во время отрисовки страницы, покажется стандартная английская страница Next. API в этом случае отвечает `503 db_unavailable`.
- CSP разрешает `'unsafe-inline'` для скриптов: Next вставляет данные страницы встроенными скриптами, а nonce несовместим с кэшируемыми страницами. Внешние скрипты по-прежнему запрещены.
- Лимиты привязаны к IP: школа за одним роутером делит один счётчик (поэтому создание сессий — 60 в час).
- IP читается только из `X-Forwarded-For`, который перезаписывает Vercel. На своём сервере без `TRUST_PROXY_HEADERS=1` все посетители делят один счётчик: подделать адрес нельзя, но лимит общий.

## Недельная сводка в Telegram

- Расписание: `vercel.json`, `0 4 * * 1` (понедельник 09:00 по Темиртау).
- Маршрут `GET /api/cron/weekly-summary` пускает только с заголовком `Authorization: Bearer <CRON_SECRET>`; Vercel Cron шлёт его сам, если переменная `CRON_SECRET` задана в Vercel env. Значение в репозитории не хранится. Без переменной маршрут всегда отвечает 401.
- Кому: организации с подключённым чатом (`orgs.telegram_chat_id`), кроме тестовых (`is_demo`, решение 103). Что: свободные места в открытых приглашениях, заявки в статусе «ждёт ответа», ближайшая дата. Если всё по нулям, сообщение не отправляется.
- Проверено только на моке Telegram (`tests/api/weekly-summary.test.ts`), на реальном боте не проверено.
