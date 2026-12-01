# Polyglot Persistence API (PostgreSQL + MongoDB)

Express API comparing a normalized **PostgreSQL** (Supabase) schema and an embedded-document **MongoDB** (Atlas) model for a **Task Management System** (`projects` and `tasks`).

---

## 1. Domain & Schemas

**Domain:** Projects contain tasks (`title`, `status`, `priority`, `due_date`) with lifecycle status (`active`, `archived`, `completed`).

### PostgreSQL (3NF)
```
CREATE TABLE IF NOT EXISTS projects (
  id SERIAL PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  description TEXT,
  status VARCHAR(24) NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'archived', 'completed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tasks (
  id SERIAL PRIMARY KEY,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  title VARCHAR(160) NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'todo'
    CHECK (status IN ('todo', 'in_progress', 'done')),
  priority SMALLINT NOT NULL DEFAULT 2 CHECK (priority BETWEEN 1 AND 5),
  due_date TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tasks_project_id ON tasks(project_id);
CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);
```
### MongoDB (Embedded Tasks for Single-Query Reads)
```
{
  "_id": "674a1c2e9f1b2c0012345678",
  "name": "API Gateway Rollout",
  "description": "Migrate legacy endpoints to unified service",
  "status": "active",
  "createdAt": "2026-12-01T16:00:00.000Z",
  "updatedAt": "2026-12-01T16:00:00.000Z",
  "tasks": [
    {
      "taskId": "tsk_01",
      "title": "Configure rate limiting",
      "status": "in_progress",
      "priority": 1,
      "dueDate": "2026-12-05T17:00:00.000Z",
      "createdAt": "2026-12-01T16:00:00.000Z"
    }
  ]
}
```
## 2. Setup & Run
(i) Install dependencies & enable ESM:
```
npm init -y
npm install express pg mongodb
node -e "const fs = require('fs'); const p = JSON.parse(fs.readFileSync('package.json', 'utf8')); p.type = 'module'; fs.writeFileSync('package.json', JSON.stringify(p, null, 2));"
```

(ii) Databases: Run the SQL DDL in Supabase SQL Editor; create a MongoDB Atlas cluster and allow your IP (or 0.0.0.0/0) in Network Access.

(iii) Configure .env (keep PORT separate from your DB port, e.g., 3000):
```
DATABASE_URL=postgresql://postgres:[PASSWORD]@[HOST]:5432/postgres
MONGO_URL=mongodb+srv://[USER]:[PASSWORD]@[CLUSTER].mongodb.net/?retryWrites=true&w=majority
MONGO_DB=polyglot_app
PORT=3000
```
(iv) Start server & run checks:
```
node --env-file=.env server.js
node verify-crud.mjs
node qa-check.mjs
```

## 3. AI Disclosure & Prompt Appendix
Tool: Gemini

Prompts: Requested initial polyglot schema + Node.js CRUD draft, architecture audit against SQL/NoSQL checklist, QA/walkthrough commands, and this README.

What worked vs. what was patched:
- Worked: 3NF tables with ON DELETE CASCADE and indexes, embedded MongoDB tasks array, parameterized pg queries ($1, $2), and ObjectId checks.
- Patched / noted: Added 400 ID/input validation, child/embedded task routes (/sql/projects/:id/tasks and /nosql/projects/:id/tasks), PORT=3000 fix in .env, PowerShell Invoke-RestMethod usage, and notes on ID/16 MB array trade-offs. 

## 4. QA Test Summary
[x] SQL CRUD & integrity: Created project + task, verified joined read, updated status, blocked orphan task (400 / 23503 FK error), and confirmed ON DELETE CASCADE on project delete.

[x] NoSQL CRUD & document ops: Created and read project with embedded tasks in one query, atomically pushed a task ($push), updated status, and deleted cleanly.

[x] UI & console/terminal health: Verified 200/201/204/400/404 status codes and clean server.js logs with no driver warnings or leaks.
