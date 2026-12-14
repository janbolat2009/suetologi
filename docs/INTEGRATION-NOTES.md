# Интеграция `main` (функции Нурали) и `claude/laughing-archimedes-0jr4ob`

Подготовил Жанәділ (Claude Code), 14.12.2026. Код `main` — коммит `09121f8`, наша ветка — `7436dc5`, общий предок — `f9ddca9`. Здесь только чтение и рекомендации: слияние, перенумерацию и применение миграций делает один человек по команде Жанболата.

## 1. Ревью безопасности семи функций (`git diff f9ddca9 origin/main`)

Обозначения: ✅ — в порядке; ⚠️ — исправить при слиянии; ℹ️ — заметка.

| Маршрут | Кто вызывает | Владелец | Лимит | zod | Ошибки | Лишние поля / анонимность | Демо ↔ реальное |
|---|---|---|---|---|---|---|---|
| `POST /api/opportunity-demand` (анонимный запрос при пустом списке) | любой, сессия не нужна | — | ✅ 30/ч на IP | ✅ `strictObject`: uuid, интерес и вид из каталогов, время из списка | ✅ `handle()` | ✅ без сессии, без текста, только дата (`recorded_on`) | ✅ с cookie команды/жюри или из тестовой сессии не записывается (`test: true`) |
| `GET /api/admin/opportunity-demand` | только `admin` (`requireActor`) | — | ℹ️ нет (как у других чтений админки) | — | ✅ | ✅ только группы от 3 запросов (`MIN_DEMAND_GROUP`), `private, no-store` | ✅ жюри не видит |
| `GET /api/lesson` (запись с классного часа) | любой | — | ℹ️ нет (публичное чтение, как `/api/opportunities`) | ✅ язык | ✅ | ✅ id, название, хозяин, время, места, возраст | ✅ тестовое исключено всегда (`not g.is_demo and not o.is_demo`) |
| `GET /api/opportunities/next` (следующая проба) | школьник с сессией, иначе `401` | своя сессия | ℹ️ нет | ✅ язык | ✅ | ✅ только превью приглашений, `private, no-store` | ⚠️ кандидаты из `listOpenOpportunities` без фильтра видимости (см. ниже) |
| `GET /api/opportunities/[id]` (альтернативы закрытого) | любой | — | ℹ️ нет | ✅ uuid → иначе `404`, язык | ✅ | ✅ закрытое/прошедшее отдаётся без содержимого, только причина | ⚠️ тестовое приглашение отдаётся любому по id |
| `GET /api/org/opportunities/[id]` (повтор пробы) | кабинет работодателя | ✅ `o.org_id = orgId`, организация проверена, вид согласован | ℹ️ нет | ✅ uuid | ✅ | ✅ только поля шаблона, без броней | ✅ свои строки |
| `POST /api/org/opportunities` + `publicationId` | кабинет | ✅ повтор с тем же id возвращает только своё приглашение (`org_id = orgId`), чужой id → `409` | — | ✅ uuid, `groupReview` с проверкой | ✅ | ✅ | ✅ `is_demo` наследуется от организации |
| `POST /api/bookings` + `timePreference` | школьник | своя сессия | ✅ 20/ч | ✅ enum | ✅ `400` для наставника | ✅ | ⚠️ в `main` нет правила `demo_mismatch` (его нет во всём `main`) |
| `PATCH /api/org/bookings/:id` `confirm` при запросе другого времени | кабинет | ✅ | — | ✅ | ✅ `409 time_proposal_required`, текст kk/ru есть | ✅ родительская отметка сбрасывается при новом времени | ✅ |

Проверено чтением кода. Ссылки продолжения (`/start?opportunity=…`, `/restore?opportunity=…`) пропускают только uuid, поэтому открытого редиректа нет. Уведомление о записи уходит только при новой брони (`parentToken`), так что повтор по ключу второе сообщение не шлёт.

### Что обязательно сделать при слиянии

1. **Правило «тестовое видят только свои» (решения 103–104) должно накрыть новые запросы.** В нашей ветке `listOpenOpportunities`, `getOpenOpportunity`, `listTeenOrgs`, `loadPlaceSnapshot`, `listCareerPaths` требуют `{ showDemo }`, так что TypeScript сам покажет все места. Конкретно:
   - `getInvitationAvailability(id, locale)` → добавить `visibility`: тестовое приглашение для настоящего зрителя — `null` (→ `404`), альтернативы — через `listOpenOpportunities(placeId, locale, visibility)`. Маршрут `/api/opportunities/[id]` передаёт `requestSeesDemo(request)`, страница `/o/[id]` — `pageSeesDemo()`.
   - `getNextInvitations(session, locale)` → `listOpenOpportunities(session.placeId, locale, { showDemo: session.isDemo })`. Логика Нурали и так подбирает тестовые после тестовой встречи и настоящие после настоящей; фильтр видимости это закрепляет.
   - Страница плаката: `getOpenOpportunity(id, locale, { showDemo: await pageSeesDemo() })`. Для скрытого id плакат уже показывает общий заголовок без названия — так и оставить.
   - `listLessonInvitations` уже исключает тестовое — менять не нужно. Следствие для жюри: блок «записаться с урока» появится только когда будут настоящие организации с групповыми приглашениями.
2. **`createBooking`** — взять нашу сигнатуру `(session, opportunityId, input, { showDemo })` с проверкой `demo_mismatch` и добавить в неё транзакцию и `timePreference` из `main` (подробно в разделе 3).
3. **`/api/opportunity-demand`** — признак теста можно оставить как есть (`staff !== null || session?.isDemo`): в нашей ветке тестовые сессии существуют, и проверка начнёт работать по назначению. В `main` есть тест для cookie жюри; тест «тестовая сессия без cookie → `test: true`» стоит добавить после слияния.

### Заметки (не блокируют)

- Публичные чтения (`/api/lesson`, `/api/opportunities/[id]`) без лимита — так же, как `/api/opportunities`. Данные публичные, запросы дешёвые; при нагрузке поможет Vercel Firewall.
- `/api/org/opportunities/[id]` GET без `cache-control` — ответ зависит от cookie и Vercel его не кэширует, но `private, no-store` был бы аккуратнее.
- Плакат строит адрес QR из `x-forwarded-host`/`host` (было и до этого). На Vercel `host` выставляет платформа; локально подмена влияет только на того, кто её делает.

## 2. Ревью трёх миграций Нурали

| Файл в `main` | Что делает | RLS / права | Замечания |
|---|---|---|---|
| `20261214000010_booking_time_preference.sql` | `bookings.time_preference text check in ('after_school','weekend')` | ✅ таблица уже под RLS, новых прав нет | ⚠️ **номер занят** нашей `20261214000010_indexes_booking_retry.sql`, которая уже применена в Supabase. Переименовать в `…13`. |
| `20261214000011_group_task_review.sql` | `opportunities.group_review boolean default false` + CHECK: только `micro_task`, организация, группа, дата, ≥2 мест, задание и адрес | ✅ без новых прав | ✅ существующие строки получают `false` и проходят проверку. CHECK совпадает с `qualifiesForGroupReview` в коде; если они разойдутся, нарушение дойдёт до клиента как `400 validation_failed` (наш `databaseError`). Переименовать в `…14`. |
| `20261214000012_opportunity_demand.sql` | таблица `opportunity_demand` (uuid запроса, интерес, вид, время, дата) | ✅ `enable row level security`, `revoke all … from public, anon, authenticated`, политик нет | ✅ нет связи с сессией, нет свободного текста, нет времени точнее дня. ℹ️ нет срока хранения: данные обезличены, но можно добавить в `purge_expired()` удаление старше 90 дней. Переименовать в `…15`. |

Функций `security definer` и `grant execute` в этих миграциях нет. Тест `tests/db/migrations.test.ts` («RLS на всех таблицах») после слияния покроет и `opportunity_demand`.

**Порядок применения в Supabase** (делает один человек): переименовать в `…13`, `…14`, `…15` → прогнать тесты на PGlite → применить по порядку → проверить советник безопасности Supabase (ожидается только INFO «RLS включён, политик нет»).

## 3. Офлайн и токены (задача 4)

Проверено чтением `public/sw.js` в обеих ветках, `git diff f9ddca9 origin/main -- public/sw.js tests/e2e/offline.spec.ts` и прогоном регулярного выражения `READABLE_OFFLINE` по всем маршрутам `src/app/[lang]/*`.

| Что | Итог |
|---|---|
| Какие страницы SW вообще сохраняет | Только `/{kk,ru}` и `opportunities`, `opportunities/map`, `o/<uuid>`, `privacy`, `rules`, `report`, `offline`, `calc`, `ladder`, `lesson`. `/me`, `/b/…`, `/p/<token>`, `/org…`, `/admin…`, `/path`, `/result`, `/restore`, `/start`, `/survey` не подходят под выражение, их SW не сохраняет никогда. API (`/api/…`) не сохраняется: SW обрабатывает только навигацию, `/_next/static`, иконки и манифест. |
| Каталог `/opportunities` с блоком «мои записи» | ✅ **Была утечка в нашей ветке, main её уже закрыл; фикс перенесён к нам дословно (решение 109), e2e без него падает.** Блок `MyBookings` показывает ссылки `/b/<id>`, а SW сохраняет HTML каталога целиком. На общем телефоне следующий человек без сети увидит названия чужих записей. В main блок помечен `data-offline-private`, SW такую страницу не сохраняет и удаляет старые копии, `tandau-v2` стирает весь кэш `v1`, e2e это проверяет. Метку на `<section aria-labelledby="mine">` надо сохранить при разрешении конфликта в `opportunities/page.tsx`. |
| Офлайн-карточки после фикса Нурали | ✅ `/o/<uuid>` (карточки) не читают сессию и сохраняются как раньше. Цена фикса: у школьника с записями каталог офлайн не открывается (копии нет), карточки открываются. Лучше в будущем вынести «мои записи» из каталога на `/me` или грузить их клиентом из API, тогда каталог снова станет общим. |
| Метка вместо запрета по умолчанию | ℹ️ Защита держится на том, что автор нового личного блока на сохраняемой странице не забудет `data-offline-private`. Запрет по `Cache-Control` не работает: Next отдаёт `no-store` на все динамические страницы. Предложение: e2e, который под сессией с записью обходит все пути из `READABLE_OFFLINE` и проверяет, что в кэше нет `/b/` и ника. |
| Тестовые записи в кэше (наша ветка, вариант А) | ℹ️ `opportunities`, `map`, `o/<id>`, `ladder`, `lesson` зависят от `pageSeesDemo()`. Если жюри открыло их на телефоне, в кэше этого телефона останутся тестовые приглашения, и без сети их увидит следующий человек. Это не личные данные и только тот же телефон. Чистится «Удалить мои данные» (`clearDevice()` удаляет `*-pages`) или выходом из `v2`. |
| Referer | ✅ Наша ветка: `strict-origin-when-cross-origin` на всё, `no-referrer` заголовком на личных страницах и ссылках с токеном (решение 108, e2e), плюс мета-тег на `/p/<token>` и `/org/login/<token>` (решение 43). Путь с токеном не уходит ни на чужие сайты, ни внутри сайта. В main `no-referrer` на всё. Это строже, но может мешать тайлам OSM, а их политику отсюда проверить нельзя (см. `next.config.ts` ниже). |
| Логи | ✅ В коде токены не логируются: `logSafe()` пишет только имя, код, таблицу и ограничение ошибки Postgres; ошибка Telegram пишет метод и описание, без токена бота. ⚠️ Путь `/p/<token>` и `/org/login/<token>` попадает в журнал запросов Vercel, как любой URL. Доступ к нему есть только у команды; сколько Vercel хранит журнал на нашем тарифе, не проверено. |
| История на общем телефоне | ⚠️ Ссылка родителя (`/p/<token>`, 30 дней) и ссылка входа работодателя (`/org/login/<token>`, 7 дней) остаются в истории браузера того, кто их открыл. Школьник сам ссылку родителя не открывает: она лежит в `sessionStorage` вкладки и стирается `clearDevice()`. Вход работодателя многоразовый 7 дней, хотя решение 6 называет его «одноразовой ссылкой». **Вопрос команде:** гасить ссылку входа после первого входа (cookie уже на 14 дней) или исправить формулировку решения 6. |
| Токены в строке запроса | ✅ Нет: токены только в пути, `?opportunity=` принимает только uuid, `LangSwitch` переносит строку запроса только внутри сайта. |

## 4. Конфликты слияния и как их разрешить (задача 5)

Получено `git merge-tree --write-tree HEAD origin/main` и пробным слиянием во временной копии (наша ветка не тронута). Текстовых конфликтов 15. После разрешения обязательно `npm run build && npm run typecheck`: в нашей ветке `Visibility` обязательный параметр, поэтому каждый новый вызов из main без него не соберётся. Это защищает от тихого показа тестового школьникам.

| Файл | Что столкнулось | Как разрешить |
|---|---|---|
| `supabase/migrations/20261214000010_*` (не текстовый конфликт) | Номер `…10` у нашей `indexes_booking_retry` (уже применена в Supabase) и у `booking_time_preference` Нурали | Нашу не трогать. Нурали: `…10_booking_time_preference` → `…13`, `…11_group_task_review` → `…14`, `…12_opportunity_demand` → `…15` (раздел 2). |
| `docs/DECISIONS.md` | Обе ветки добавили решения 90–99 (у нас 90–107) | Наши 90–107 оставить, решения Нурали перенумеровать в 108–117 по порядку. Ссылок на номера 90–99 в коде main нет (проверено `git grep`). |
| `docs/AI-USAGE.md` | Строки в конец таблицы | Оставить обе стороны, по дате. |
| `next.config.ts` | У нас `securityHeaders(mode)` (CSP, HSTS, COOP, Permissions-Policy шире, панель Vercel на превью) и `no-referrer` для личных страниц (решение 108), в main четыре заголовка списком с глобальным `no-referrer` | Взять нашу сторону целиком. e2e Нурали (`no-referrer` на `/ru/admin`) с ней уже проходит. |
| `playwright.config.ts` | У нас `TRUST_PROXY_HEADERS: '1'`, в main `LOCAL_DB_MAX_CONNECTIONS: '2'` | Объединить: оставить оба ключа. |
| `src/lib/validation/booking.ts` | У нас `nicknameSchema` из общего файла, в main импорт `TIME_PREFERENCES` | Оставить оба импорта и нашу `nicknameSchema.optional()`, добавить поле `timePreference` из main. |
| `src/app/api/bookings/route.ts` | У нас `createBooking(session, …, { showDemo: await requestSeesDemo(request, session) })`, в main `createBooking(session.id, …)` и `notifyLater` только при `parentToken` | Нашу сигнатуру и `requestSeesDemo` + условие main `if (parentToken)` (повтор с тем же ключом не шлёт уведомление второй раз). |
| `src/server/repos/bookings.ts` → `createBooking` | У нас проверка видимости и `demo_mismatch` до записи, в main транзакция и `timePreference` | Наши три строки проверки (`select is_demo` → 404 / 409 `demo_mismatch`) оставить перед `db().begin(...)` из main; внутри транзакции заменить `sessionId` на `session.id`. Параметры: `(session, opportunityId, { idempotencyKey, nickname, timePreference }, { showDemo })`. |
| `src/server/repos/opportunities.ts` | `cardQuery(locale, visibility)` против `cardQuery(locale, includePast)`; импорты | `cardQuery(locale, { showDemo }, includePast = false)`. Условие: `includePast ? (verified and (published or closed)) : ${isOpen()}`, затем `and (${showDemo} or not o.is_demo)` всегда. Добавить `o.group_review` и столбцы `includePast` из main. Импорты обеих сторон. |
| то же, новые функции main | `getInvitationAvailability`, `getNextInvitations`, `listLessonInvitations` | `getInvitationAvailability(id, locale, visibility)` → `cardQuery(locale, visibility, true)` и `listOpenOpportunities(placeId, locale, visibility)`; тестовое для настоящего школьника → `null` (404), без «похожих». `getNextInvitations` → `listOpenOpportunities(..., { showDemo: session.isDemo })`. `listLessonInvitations` уже исключает тестовое (`not g.is_demo and not o.is_demo`), передать `{ showDemo: false }`. |
| `src/server/repos/org.ts` | У нас `${seatsTaken()} as taken`, в main тот же подсчёт вручную плюс `completed` | `${seatsTaken()} as taken` и строку `exists (...) as completed` из main. |
| `src/app/[lang]/o/[id]/page.tsx` | У нас `getOpenOpportunity(..., { showDemo: await pageSeesDemo() })`, в main `getInvitationAvailability` с причиной и похожими | Взять main и передать `{ showDemo: await pageSeesDemo() }` в `getInvitationAvailability`. Проверка uuid — `opportunityId()` из main (делает то же, что наш `z.uuid()`). |
| `src/app/[lang]/opportunities/page.tsx` | Импорты; `listOpenOpportunities` с видимостью против `hasRealSeats` и `DemandForm` | Оба импорта; `listOpenOpportunities('temirtau', locale, { showDemo: await pageSeesDemo() })` + `hasRealSeats` и форма спроса из main. **Сохранить `data-offline-private`** (раздел 3). |
| `src/app/[lang]/lesson/page.tsx` | `listTeenOrgs(…, { showDemo })` против `Promise.all` с `listLessonInvitations` | `Promise.all([listTeenOrgs(HOME_PLACE, { showDemo: await pageSeesDemo() }), listLessonInvitations(locale)])` и `buildLesson(..., invitations.length > 0)` из main. |
| `src/app/[lang]/poster/page.tsx` | Видимость против `opportunityId()` | `opportunityId()` из main + `{ showDemo: await pageSeesDemo() }`. |
| `src/app/[lang]/me/page.tsx` | Обе ветки сделали сообщение после «Удалить мои данные» по-своему; в main ещё `getNextInvitations` | Взять main целиком: там сообщение и кнопка анкеты вместе. Наша строка `Таңдау`-ссылки не нужна. |
| `src/components/features/FeedbackClient.tsx` | Обе ветки заменили `router.refresh()` на `router.replace(...?deleted=1)`, у нас ещё комментарий | Взять любую, лучше нашу (с комментарием почему). |

**Тесты main, которые упадут после слияния и почему.** Новые тесты Нурали, которые записывают «школьника» без входа на тестовое приглашение (`/api/admin/demo/quick` создаёт тестовое), получат `404` или `409 demo_mismatch` по варианту А. Исправление как у нас: сначала `juryLogin`, затем анкета, затем запись. Проверки внутри не ослаблять. По беглому чтению: `tests/e2e/offline.spec.ts`, `lesson-booking.spec.ts`, `org.spec.ts` уже входят как жюри; `tests/api/opportunity-discovery.test.ts` создаёт тестовые приглашения, чтобы проверить, что школьник их не видит, и с вариантом А согласуется. Точно покажет только прогон.

**Порядок для Жанболата:** 1) переименовать миграции Нурали; 2) слить `origin/main` в `claude/laughing-archimedes-0jr4ob` по таблице выше; 3) `npm run build && npm run typecheck && npm run lint && npm test && npm run test:e2e`; 4) применить `…13`–`…15` в Supabase; 5) обновить Production до 14.12 23:59, после — не трогать до 15.12 17:00.
