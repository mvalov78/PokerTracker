# 📁 SQL Scripts

Эта папка содержит все SQL скрипты для настройки и управления базой данных Supabase.

## 📋 Список скриптов

### 🏗️ Создание схемы базы данных
- **`supabase-schema.sql`** - Основная схема базы данных со всеми таблицами, индексами и ограничениями

### 👤 Настройки пользователей
- **`add-user-settings-table.sql`** - Создание таблицы `user_settings` для хранения пользовательских настроек (текущая площадка и др.)

### 🔒 Управление RLS (Row Level Security)
- **`enable-multiuser-rls.sql`** - Актуальная изоляция игроков на уровне базы: RLS и политики для `profiles`, турниров, результатов, фото, банкролла и служебных таблиц бота. Скрипт удаляет все политики на этих таблицах, включая старые имена
- **`fix-profiles-rls-recursion.sql`** - Исправление ошибки `42P17 infinite recursion detected in policy for relation "profiles"`: удаляет оставшиеся политики и заново создаёт безопасные. Вошедший игрок не может менять `profiles.role` и `profiles.telegram_id`
- **`fix-rls-policies.sql`** - Устаревшие политики для схемы `users`
- **`disable-all-rls.sql`** - Отключение RLS (не использовать: ломает изоляцию аккаунтов)
- **`disable-all-rls-final.sql`** - Отключение RLS (не использовать)
- **`disable-rls-temp.sql`** - Временное отключение RLS (не использовать)

## 🚀 Порядок выполнения для новой базы данных

1. **Создание основной схемы:**
   ```sql
   -- Выполнить в Supabase SQL Editor
   \i supabase-schema.sql
   ```

2. **Добавление таблицы настроек пользователей:**
   ```sql
   -- Выполнить в Supabase SQL Editor
   \i add-user-settings-table.sql
   ```

3. **Включить изоляцию игроков:**
   ```sql
   -- Выполнить в Supabase SQL Editor
   \i enable-multiuser-rls.sql
   ```

4. **Если запросы к `profiles` падают с `42P17`:**
   ```sql
   -- Выполнить в Supabase SQL Editor
   \i fix-profiles-rls-recursion.sql
   ```

## ⚠️ Важные замечания

### Для разработки и продакшена:
- RLS должна быть **включена**
- Используйте `enable-multiuser-rls.sql`
- Если после включения RLS появляется рекурсия политик `profiles`, выполните `fix-profiles-rls-recursion.sql`
- Не выполняйте скрипты отключения RLS: иначе игроки смогут видеть чужие турниры
- Серверные маршруты работают через service role и дополнительно фильтруют данные по `user_id`

## 📊 Структура базы данных

### Основные таблицы:
- `users` - Пользователи системы
- `tournaments` - Турниры
- `tournament_results` - Результаты турниров
- `tournament_photos` - Фотографии билетов
- `bankroll_transactions` - Транзакции банкролла
- `user_sessions` - Сессии пользователей
- `user_settings` - Настройки пользователей

### Связи:
- `tournaments` → `users` (многие к одному)
- `tournament_results` → `tournaments` (один к одному)
- `tournament_photos` → `tournaments` (многие к одному)
- `bankroll_transactions` → `users` (многие к одному)
- `user_settings` → `users` (один к одному по telegram_id)

## 🔧 Добавление новых скриптов

Все новые SQL скрипты должны размещаться в этой папке со следующим именованием:
- `YYYY-MM-DD_описание.sql` для миграций
- `feature_название.sql` для новых функций
- `fix_проблема.sql` для исправлений

---
*Обновлено: 9 сентября 2025*


