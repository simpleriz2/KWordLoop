# KWordLoop

Telegram Mini App для изучения корейских слов с интервальным повторением.

## Стек
- `frontend`: React + Vite
- `backend`: Node.js + TypeScript + Express + Prisma
- `infra`: PostgreSQL + Docker Compose + Nginx

## Быстрый старт
1. Создай `.env` на основе `.env.example`.
2. Запусти `docker compose up --build`.
3. Открой `http://localhost:8080`.

## Структура
- `frontend/` — мини-приложение
- `backend/` — API, Prisma и Telegram bot
- `nginx/` — reverse proxy
- `Task/` — рабочие заметки, исключены из git
