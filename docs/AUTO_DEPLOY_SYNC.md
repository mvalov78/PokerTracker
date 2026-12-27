# Автоматическая синхронизация webhook при деплое

**Дата:** 16 октября 2025  
**Версия:** v1.3.3

## Проблема

После каждого деплоя на Vercel нужно было вручную:
1. Открывать `/admin/bot`
2. Нажимать "⚙️ Синхронизировать из .env"
3. Проверять статус

Это неудобно и можно забыть.

## Решение

Создан **GitHub Action** который автоматически:
- ✅ Запускается после каждого пуша в `main`
- ✅ Ждет завершения деплоя на Vercel (90 секунд)
- ✅ Делает только чтение статуса webhook через `GET /api/bot/init`
- ✅ Падает с ошибкой, если URL webhook в Telegram не совпадает с продакшеном
- ✅ Не вызывает `POST /api/bot/init`: этот маршрут остаётся за admin-сессией

## Как это работает

```mermaid
graph LR
    A[git push main] --> B[Vercel Deploy]
    B --> C[GitHub Action]
    C --> D[Ждет 90 сек]
    D --> E[GET /api/bot/init]
    E --> F[Проверка URL webhook]
    F --> G[Успех или ошибка]
```

### Файл workflow

`.github/workflows/deploy-and-init-bot.yml`

```yaml
on:
  push:
    branches: [main]
  workflow_dispatch: # Можно запустить вручную
```

### Что делает

1. **Ждет завершения деплоя** (90 секунд)
2. **Проверяет webhook только чтением:**
   ```bash
   curl https://poker-tracker-ashy.vercel.app/api/bot/init
   ```
   Этот GET вызывает Telegram `getWebhookInfo` на сервере и возвращает только `success` и URL webhook.
3. **Падает, если URL неверный:**
   - ✅ `success` равен `true`
   - ✅ Telegram URL равен `https://poker-tracker-ashy.vercel.app/api/telegram/webhook`
   - `POST /api/bot/init` Action не вызывает: маршрут требует admin-сессию

## Использование

### Автоматический режим (по умолчанию)

Просто делайте `git push main` - все остальное произойдет автоматически:

```bash
git add .
git commit -m "feat: some changes"
git push origin main

# 1. Vercel автоматически деплоит (2-3 минуты)
# 2. GitHub Action ждет 90 секунд
# 3. GitHub Action проверяет URL webhook
# 4. Готово, если URL совпадает с продакшеном ✅
```

### Ручной режим

Можно запустить вручную в GitHub:

1. Откройте GitHub → Actions
2. Выберите "Verify Bot Webhook After Deploy"
3. Нажмите "Run workflow"
4. Выберите ветку `main`
5. Нажмите "Run workflow"

### Проверка логов

После каждого пуша:

1. Откройте GitHub → Actions
2. Найдите последний запуск "Verify Bot Webhook After Deploy"
3. Откройте лог

**Вы увидите:**
```
Waiting for the Vercel production deployment...
Deploy wait finished
Checking Telegram getWebhookInfo through the production read-only status endpoint...
Webhook URL matches production
```

## Когда это полезно

### 1. Регулярные деплои
После пуша Action проверяет, что Telegram webhook указывает на продакшен.

### 2. Изменение переменных окружения
После изменения `BOT_WEBHOOK_URL` в Vercel webhook сам не обновится. Синхронизируйте его из `/admin/bot`, затем Action проверит новый URL.

### 3. Восстановление после ошибок
Если webhook сбился, Action упадёт. Восстановите URL из `/admin/bot`.

### 4. Переключение деплоев
Если переключаетесь между `poker-tracker-ashy` и `poker-tracker-eight`:
1. Обновите `BOT_WEBHOOK_URL` в Vercel
2. Синхронизируйте webhook из `/admin/bot`
3. Action проверит, что Telegram указывает на ожидаемый продакшен URL

## Преимущества

✅ **Проверка** - После деплоя видно, совпадает ли webhook с продакшеном  
✅ **Безопасность** - `POST /api/bot/init` остаётся за admin-сессией  
✅ **Прозрачность** - Логи в GitHub Actions  
✅ **Контроль** - Можно запустить вручную  
✅ **CI/CD** - Часть пайплайна деплоя  

## Настройка

### Требования

1. ✅ Репозиторий на GitHub
2. ✅ Vercel автоматически деплоит из `main`
3. ✅ Переменная `BOT_WEBHOOK_URL` настроена в Vercel
4. ✅ GitHub Actions включены в репозитории

### Проверка

1. **GitHub Actions включены:**
   - Settings → Actions → General
   - Allow all actions and reusable workflows

2. **Vercel автодеплой настроен:**
   - Vercel Dashboard → Project Settings → Git
   - Production Branch: `main`

3. **Переменная окружения:**
   ```bash
   BOT_WEBHOOK_URL=https://poker-tracker-ashy.vercel.app/api/telegram/webhook
   ```

## Troubleshooting

### Action падает с ошибкой

**Проверьте логи:**
```
Webhook check failed: Telegram URL does not match production
```

**Решение:**
1. Проверьте `BOT_WEBHOOK_URL` в Vercel
2. Синхронизируйте webhook из `/admin/bot`
3. Убедитесь что endpoint `/api/telegram/webhook` доступен
4. Проверьте `TELEGRAM_BOT_TOKEN`

### Webhook URL не совпадает

**Проверьте:**
1. Деплой на Vercel завершен успешно
2. GitHub Action запустился (GitHub → Actions)
3. Логи GitHub Action не показывают ошибок
4. 90 секунд достаточно для деплоя (обычно да)
5. Webhook синхронизирован из `/admin/bot`

### Нужно больше времени для деплоя

Если деплой занимает больше 90 секунд, увеличьте:

```yaml
- name: Wait for Vercel deployment
  run: sleep 120  # Увеличить до 120 секунд
```

## Ручная синхронизация

Если нужно синхронизировать вручную:

### Через UI
```
https://poker-tracker-ashy.vercel.app/admin/bot
→ Нажать "⚙️ Синхронизировать из .env"
```

### Через curl
`POST /api/bot/init` требует admin-сессию. Без неё запрос вернёт 401. Синхронизируйте webhook из `/admin/bot`.

### Через GitHub Actions
```
GitHub → Actions → "Verify Bot Webhook After Deploy" → Run workflow
```
Этот запуск только проверяет текущий URL webhook.

## Мониторинг

### Проверка статуса
```bash
curl https://poker-tracker-ashy.vercel.app/api/bot/init | jq '.telegram.webhookInfo.url'
```

Должно вернуть:
```
"https://poker-tracker-ashy.vercel.app/api/telegram/webhook"
```

### Проверка webhook в Telegram
```bash
curl https://api.telegram.org/bot<TOKEN>/getWebhookInfo | jq '.result.url'
```

Должно вернуть:
```
"https://poker-tracker-ashy.vercel.app/api/telegram/webhook"
```

## История

### v1.3.3 - 16 октября 2025
- ✅ Создан GitHub Action для проверки webhook после деплоя
- ✅ Action читает статус webhook и падает, если URL неверный
- ✅ `POST /api/bot/init` остаётся за admin-сессией
- ✅ Документация AUTO_DEPLOY_SYNC.md

### v1.3.2 - 16 октября 2025
- ✅ Создан `/api/bot/init` endpoint
- ✅ Добавлена кнопка "Синхронизировать из .env"

### v1.3.1 - 16 октября 2025
- ✅ Добавлен webhook режим
- ✅ Динамическая страница администрирования

## Рекомендации

1. ✅ Всегда используйте `git push main` для деплоя
2. ✅ Проверяйте логи GitHub Actions после пуша
3. ✅ Если webhook сбился — синхронизируйте его из `/admin/bot`
4. ✅ Используйте `/admin/bot` для мониторинга
5. ✅ Не изменяйте webhook вручную через Telegram API

---

**Автор:** AI Assistant  
**Дата:** 16 октября 2025  
**Статус:** ✅ Работает автоматически

