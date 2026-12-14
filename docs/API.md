# API Таңдау

Составлено по коду `src/app/api/**/route.ts` (ветка `zhanadil/hardening`, 14.12.2026). Все ответы — JSON, кроме выгрузки markdown и `204`.

## Общие правила

| Что | Как устроено | Где в коде |
|---|---|---|
| Формат ошибки | `{ "error": { "code": "capacity_full", "messageKey": "errors.capacity_full" } }`. `messageKey` — ключ словаря kk/ru, клиент показывает текст через `apiErrorText()`. | `src/server/http.ts`, `src/lib/client/api-error.ts` |
| Обёртка | Каждая ручка обёрнута в `handle()`: `HttpError` → его код; известные ошибки Postgres → `409 conflict` (дубликат), `400 validation_failed` (CHECK, плохое значение), `503 db_unavailable` + `Retry-After: 5` (нет соединения, пулер переполнен); всё остальное → `500 internal` без подробностей. В лог пишется только код ошибки, таблица и ограничение — без значений. | `src/server/http.ts` |
| Тело запроса | Только `Content-Type: application/json` (иначе `415`), не больше 16 КБ (`413`; поток читается не дальше 16 КБ в байтах, даже без `Content-Length` или с ложным), каждое тело проверяет zod-схема (`400 validation_failed`). Лишние поля отбрасываются или запрещены (`strictObject`). Обычная HTML-форма с чужого сайта так отправить не может — защита от CSRF вдобавок к SameSite. | `readJson()` в `src/server/http.ts`, схемы в `src/lib/validation/*` |
| id в пути | uuid проверяется zod; не uuid → `404`. Токены ссылок — `^[A-Za-z0-9_-]{20,100}$`, иначе `404` до запроса к базе. | маршруты, `src/lib/validation/params.ts` |
| Неизвестный адрес | любой метод на несуществующий `/api/...` → `404 not_found` в том же формате. | `src/app/api/[...path]/route.ts` |
| Заголовки | CSP, HSTS, `nosniff`, Referrer-Policy, Permissions-Policy, `X-Frame-Options: DENY` на всех ответах. | `src/lib/security/headers.ts`, `next.config.ts` |

### Кто есть кто

| Роль | Чем подтверждается | Cookie |
|---|---|---|
| Школьник | случайный токен, в БД только HMAC | `tandau_sid`: httpOnly, Secure, SameSite=Lax, 180 дней |
| Админ (команда) | пароль → роль `admin` | `tandau_staff`: httpOnly, Secure, SameSite=Strict, 12 ч, подпись HMAC |
| Демо (жюри) | публичный пароль → роль `demo`: видит и меняет только `is_demo`-строки (`assertCanTouch`), всё созданное — тестовое |
| Тестовый школьник | анкета, пройденная на телефоне с cookie команды или жюри → `is_demo` сессия: видит тестовое и записывается только на тестовое | `tandau_sid`, как у школьника | та же `tandau_staff` |
| Работодатель | ссылка от команды → `POST /api/org/login` | `tandau_org`: httpOnly, Secure, SameSite=Lax, 14 дней; каждое действие заново проверяет, что организация «проверена» |
| Родитель | токен в ссылке `/p/<token>`, в БД только HMAC, 30 дней | нет |
| Telegram | заголовок `X-Telegram-Bot-Api-Secret-Token` | нет |

`requireActor(request, roles)` в `src/server/auth.ts` даёт `401` без cookie и `403` с чужой ролью.

**Тестовое видят только свои.** Тестовые организации, приглашения, наставников и пути (`is_demo`) видят только команда и жюри (cookie `tandau_staff`), тестовый школьник и кабинет тестовой организации (`src/server/viewer.ts`). Настоящий школьник не видит их ни в списке, ни на карте, ни в результате, ни по прямой ссылке — так ничего, что написано под публичным демо-паролем, до него не доходит.

### Лимиты частоты

Окно фиксированное, счётчик в Postgres (`hit_rate_limit`), ключ — HMAC от IP (сам IP не хранится) или id сессии. IP берётся из `X-Forwarded-For` только на Vercel, который сам перезаписывает этот заголовок; вне Vercel заголовки пересылки — слова клиента, они не читаются, и все запросы делят один счётчик (`clientKey()` в `src/server/rate-limit.ts`, решение 107). Превышение → `429 rate_limited`.

| Что | Лимит | Ключ |
|---|---|---|
| Создать сессию | 60 в час | IP (весь класс за одним роутером) |
| Восстановить по коду | 10 за 15 мин | IP |
| Вход команды/жюри | 10 за 15 мин | IP |
| Вход работодателя | 20 за 15 мин | IP |
| Записаться | 20 в час | сессия |
| Жалоба | 10 в час | IP |
| Карточка родителя и «Я в курсе» | 60 за 15 мин | IP |
| Опрос | 5 в час | IP |
| Любая запись под демо-ролью | 200 в час | IP |

## Школьник

| Метод и путь | Вход | Ответы |
|---|---|---|
| `POST /api/sessions` | `{ lang: 'kk'\|'ru', gradeBand: '9'\|'10'\|'11', interests: 1–5 из каталога, baselineContacts: 0–3, nickname?: ≤24 символов, меньше 5 цифр }` | `201 { recoveryCode, session }` + cookie; с cookie команды или жюри сессия тестовая (`session.isDemo: true`); `400`; `429` |
| `GET /api/sessions/me` | — | `200 { session }` (без id и хэшей); `401` |
| `DELETE /api/sessions/me` | — | `204`, cookie стёрта, каскадом удалены условия, брони, отзывы; `401` |
| `POST /api/sessions/restore` | `{ code }` (регистр, пробелы, дефис не важны) | `200 { session }` + новая cookie, старая перестаёт работать; `404 code_not_found`; `429` |
| `GET /api/conditions` | — | `200 { conditions }`; `401` |
| `PUT /api/conditions` | `{ conditions: [{ id, importance: 1–3, param? }] }` | `200 { conditions }`; `400`; `401` |
| `GET /api/opportunities?lang=` | — | `200 { opportunities }`: опубликованные, будущие, у проверенных хозяев, с `seatsLeft`; тестовые — только тем, кто их видит |
| `POST /api/bookings` | `{ opportunityId, idempotencyKey: uuid, nickname?, website?: '' }` (`website` — ловушка для ботов) | `201 { bookingId, parentPath }`; повтор с тем же ключом → та же бронь (`parentPath: null`); `404` (в т. ч. тестовое приглашение для настоящего школьника); `409 slot_past \| already_booked \| capacity_full \| conflict \| demo_mismatch` (тестовая анкета → настоящее приглашение или наоборот); `429` |
| `GET /api/bookings/:id` | — | `200 { booking }` (контакт хозяина — только после подтверждения); чужая бронь → `404` |
| `PATCH /api/bookings/:id` | `{ action: 'cancel'\|'accept_time' }` | `200 { status }`; `409 invalid_transition`; `404` |
| `POST /api/bookings/:id/parent-link` | `{}` | `200 { parentPath }`, старая ссылка перестаёт работать; `404` |
| `POST /api/feedback` | школьник: `{ author: 'student', bookingId, rating: 1–5, learned?, liked?, barrier? }` | `201`; `409 not_completed \| already_sent`; `404` |
| `POST /api/complaints` | `{ targetType: 'org'\|'opportunity'\|'mentor', targetId, reason, text? ≤1000 }`, сессия не обязательна | `201 { id }`; `404`; `429` |
| `POST /api/survey` | закрытые ответы (`strictObject`, без свободного текста) | `201 { ok, test }` (с cookie команды/жюри — тестовый); `400`; `429` после 60 ответов в час с одного адреса (класс за одним Wi-Fi) |

## Публичное чтение

| Метод и путь | Ответы |
|---|---|
| `GET /api/metrics` | `200 { real, demo, computedAt }` — только счётчики, реальные и тестовые отдельно; главный показатель `shareWithContact30d` сравнивается с `baselineShareWithContact` (доли от `students`, нет данных — `null`) |
| `GET /api/calc?away=astana\|almaty&industry=&family=1&lang=` | `200` диапазоны «остаться / уехать» с источниками, `Cache-Control: public, max-age=300`; `400` |

## Родитель

| Метод и путь | Ответы |
|---|---|
| `GET /api/parent/:token?lang=` | `200 { booking }` — без данных школьника, кроме ника; `404`; `410 link_expired`; `429` |
| `POST /api/parent/:token/ack` | `{}` → `200` (повтор ничего не меняет, хозяину уходит одно уведомление); `404`; `410`; `429` |

## Работодатель (cookie `tandau_org`)

| Метод и путь | Вход | Ответы |
|---|---|---|
| `POST /api/org/login` | `{ token }` | `200 { orgId }` + cookie; `404`; `410 link_expired` (истекла или организация больше не проверена); `429` |
| `POST /api/org/logout` | `{}` | `200` |
| `PATCH /api/org/bookings/:id` | `{ action: 'confirm'\|'decline'\|'complete'\|'no_show' }` или `{ action: 'propose_time', proposedAt: ISO в будущем }` | `200 { status }`; чужая бронь → `404`; `409 invalid_transition \| not_started`; `403` (организация заблокирована) |
| `POST /api/org/opportunities` | название, вид из согласованных, теги 1–3, дата в будущем, 30–480 мин, 1–20 мест, формат, возраст 14+, `safetyAgreed: true`; адрес обязателен для очных | `201 { id }`; `400 kind_not_agreed`; `403` |
| `PATCH /api/org/opportunities/:id` | `{ status: 'published'\|'closed' }` | `200 { status }`; `404` |
| `POST /api/org/telegram` | `{ lang }` | `201 { url: t.me/...?start=<код на 1 час> }`; `503 bot_not_configured` |
| `DELETE /api/org/telegram` | — | `200 { ok }`, бот больше не пишет |
| `POST /api/feedback` | `{ author: 'org', bookingId, wouldInviteAgain, learned? }` | `201`; `409`; `404` |

## Команда и жюри (cookie `tandau_staff`)

`A` — только админ, `A/D` — админ и демо (демо видит и трогает только тестовые строки, создаёт только тестовые).

| Метод и путь | Роли | Ответы |
|---|---|---|
| `POST /api/admin/login` | — | `200 { role }` + cookie; `401 wrong_password`; `429` |
| `POST /api/admin/logout` | — | `204` |
| `GET/POST /api/admin/orgs` | A/D | список / `201 { id }` (источник обязателен) |
| `PATCH /api/admin/orgs/:id` | A/D | `200`; `403` демо на настоящей; `404` |
| `POST /api/admin/orgs/:id/login-link` | A/D | `201 { ruPath, kkPath }` (7 дней, новая отменяет старую); `409 org_not_verified` |
| `GET/POST /api/admin/opportunities` | A/D | список / `201 { id }` |
| `PATCH /api/admin/opportunities/:id` | A/D | `200`; `403`; `404` |
| `POST /api/admin/demo/quick` | A/D | `201 { orgId, opportunityId }` — тестовая организация с приглашением |
| `POST /api/admin/demo/reset` | A | `200 { deleted }` — удаляет всё `is_demo`, настоящее не трогает; демо-вход получает 403 |
| `POST /api/admin/career-paths`, `DELETE /api/admin/career-paths/:id` | A/D | `201` / `204` |
| `POST /api/admin/research/interviews`, `DELETE …/:id` | A | `201` / `204` (жюри интервью не пишет) |
| `POST /api/admin/research/hypotheses`, `PATCH/DELETE …/:id`, `POST …/plan` | A | `201` / `200` / `204` |
| `POST /api/admin/research/sessions`, `DELETE …/:id`, `POST …/:id/results`, `POST …/:id/sus` | A/D | `201` / `204` / `201` / `201 { score }` |
| `GET /api/admin/export/interviews\|hypotheses\|tests\|survey` | A/D | `200 text/markdown` (у демо — с пометкой «ТЕСТОВЫЕ ДАННЫЕ»); `404` |
| `GET/POST /api/admin/telegram/set-webhook` | A | `200`; `503 bot_not_configured`; `400 https_required` |

## Telegram

| Метод и путь | Ответы |
|---|---|
| `POST /api/telegram/webhook` | без секрета → `401`; апдейт, который не подходит под схему, → `200 { ignored: true }` (иначе Telegram повторял бы его часами); повтор `update_id` → `200 { duplicate: true }`; сбой обработки снимает отметку, повтор Telegram пройдёт |

## Коды ошибок

`validation_failed`, `invalid_json`, `invalid_body`, `body_too_large`, `unsupported_media_type`, `unauthorized`, `forbidden`, `not_found`, `rate_limited`, `wrong_password`, `code_not_found`, `slot_past`, `capacity_full`, `already_booked`, `conflict`, `demo_mismatch`, `invalid_transition`, `link_expired`, `not_started`, `kind_not_agreed`, `org_not_verified`, `not_completed`, `already_sent`, `bot_not_configured`, `https_required`, `db_unavailable`, `internal` (и `offline` — его ставит сам клиент без сети). Для каждого есть текст в `src/i18n/messages/{kk,ru}.json` → `errors`.
