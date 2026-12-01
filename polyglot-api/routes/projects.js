import { Router } from "express";
import { ObjectId } from "mongodb";
import { pgPool, getMongoDb } from "../db.js";

const router = Router();

function parsePgId(rawId) {
  if (!/^\d+$/.test(rawId)) return null;
  const num = Number(rawId);
  return Number.isSafeInteger(num) && num > 0 ? num : null;
}

// --- POSTGRESQL (SQL) CRUD & INTEGRITY ---

router.post("/sql/projects", async (req, res, next) => {
  try {
    const { name, description = null, status = "active" } = req.body;
    if (!name || typeof name !== "string" || !name.trim()) {
      return res.status(400).json({ error: "Project name is required" });
    }
    const { rows } = await pgPool.query(
      `INSERT INTO projects (name, description, status)
       VALUES ($1, $2, $3) RETURNING *`,
      [name.trim(), description, status]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    if (err.code === "23514") {
      return res.status(400).json({ error: "Invalid status value" });
    }
    next(err);
  }
});

// Create child task (tests foreign key constraint & orphan rejection)
router.post("/sql/projects/:id/tasks", async (req, res, next) => {
  try {
    const projectId = parsePgId(req.params.id);
    if (!projectId) {
      return res.status(400).json({ error: "Invalid project ID" });
    }
    const { title, status = "todo", priority = 2, due_date = null } = req.body;
    if (!title || typeof title !== "string" || !title.trim()) {
      return res.status(400).json({ error: "Task title is required" });
    }
    const { rows } = await pgPool.query(
      `INSERT INTO tasks (project_id, title, status, priority, due_date)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [projectId, title.trim(), status, priority, due_date]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    // 23503 = foreign_key_violation, 23514 = check_violation
    if (err.code === "23503" || err.code === "23514") {
      return res.status(400).json({ error: err.message, code: err.code });
    }
    next(err);
  }
});

router.get("/sql/projects", async (_req, res, next) => {
  try {
    const { rows } = await pgPool.query(
      `SELECT p.*, COALESCE(json_agg(t ORDER BY t.id ASC) FILTER (WHERE t.id IS NOT NULL), '[]') AS tasks
       FROM projects p
       LEFT JOIN tasks t ON t.project_id = p.id
       GROUP BY p.id
       ORDER BY p.id ASC`
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

// Read single project with joined tasks
router.get("/sql/projects/:id", async (req, res, next) => {
  try {
    const id = parsePgId(req.params.id);
    if (!id) {
      return res.status(400).json({ error: "Invalid project ID" });
    }
    const { rows } = await pgPool.query(
      `SELECT p.*, COALESCE(json_agg(t ORDER BY t.id ASC) FILTER (WHERE t.id IS NOT NULL), '[]') AS tasks
       FROM projects p
       LEFT JOIN tasks t ON t.project_id = p.id
       WHERE p.id = $1
       GROUP BY p.id`,
      [id]
    );
    if (!rows[0]) {
      return res.status(404).json({ error: "Project not found" });
    }
    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

router.patch("/sql/projects/:id", async (req, res, next) => {
  try {
    const id = parsePgId(req.params.id);
    if (!id) {
      return res.status(400).json({ error: "Invalid project ID" });
    }
    const { name, status } = req.body;
    const { rows } = await pgPool.query(
      `UPDATE projects
       SET name = COALESCE($1, name),
           status = COALESCE($2, status),
           updated_at = NOW()
       WHERE id = $3 RETURNING *`,
      [name ?? null, status ?? null, id]
    );
    if (!rows[0]) return res.status(404).json({ error: "Project not found" });
    res.json(rows[0]);
  } catch (err) {
    if (err.code === "23514") {
      return res.status(400).json({ error: "Invalid status value" });
    }
    next(err);
  }
});

// Delete project (cascades to tasks via ON DELETE CASCADE)
router.delete("/sql/projects/:id", async (req, res, next) => {
  try {
    const id = parsePgId(req.params.id);
    if (!id) {
      return res.status(400).json({ error: "Invalid project ID" });
    }
    const { rowCount } = await pgPool.query(
      "DELETE FROM projects WHERE id = $1",
      [id]
    );
    if (!rowCount) return res.status(404).json({ error: "Project not found" });
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

// --- MONGODB (NoSQL) CRUD & EMBEDDED ARRAY OPS ---

router.post("/nosql/projects", async (req, res, next) => {
  try {
    const db = await getMongoDb();
    if (!req.body.name || typeof req.body.name !== "string" || !req.body.name.trim()) {
      return res.status(400).json({ error: "Project name is required" });
    }
    const now = new Date().toISOString();
    const doc = {
      name: req.body.name.trim(),
      description: req.body.description ?? "",
      status: req.body.status ?? "active",
      tasks: Array.isArray(req.body.tasks) ? req.body.tasks : [],
      createdAt: now,
      updatedAt: now,
    };
    const result = await db.collection("projects").insertOne(doc);
    res.status(201).json({ _id: result.insertedId, ...doc });
  } catch (err) {
    next(err);
  }
});

router.get("/nosql/projects", async (_req, res, next) => {
  try {
    const db = await getMongoDb();
    const docs = await db.collection("projects").find({}).toArray();
    res.json(docs);
  } catch (err) {
    next(err);
  }
});

router.get("/nosql/projects/:id", async (req, res, next) => {
  try {
    const db = await getMongoDb();
    if (!ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: "Invalid ObjectId" });
    }
    const doc = await db
      .collection("projects")
      .findOne({ _id: new ObjectId(req.params.id) });
    if (!doc) return res.status(404).json({ error: "Project not found" });
    res.json(doc);
  } catch (err) {
    next(err);
  }
});

router.patch("/nosql/projects/:id", async (req, res, next) => {
  try {
    const db = await getMongoDb();
    if (!ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: "Invalid ObjectId" });
    }
    const updates = { updatedAt: new Date().toISOString() };
    if (req.body.name !== undefined) updates.name = req.body.name;
    if (req.body.status !== undefined) updates.status = req.body.status;

    const result = await db
      .collection("projects")
      .findOneAndUpdate(
        { _id: new ObjectId(req.params.id) },
        { $set: updates },
        { returnDocument: "after" }
      );
    if (!result) return res.status(404).json({ error: "Project not found" });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

// Atomic $push into embedded tasks array
router.post("/nosql/projects/:id/tasks", async (req, res, next) => {
  try {
    const db = await getMongoDb();
    if (!ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: "Invalid ObjectId" });
    }
    if (!req.body.title || typeof req.body.title !== "string" || !req.body.title.trim()) {
      return res.status(400).json({ error: "Task title is required" });
    }
    const now = new Date().toISOString();
    const taskItem = {
      taskId: req.body.taskId || `tsk_${Date.now()}`,
      title: req.body.title.trim(),
      status: req.body.status || "todo",
      priority: req.body.priority ?? 2,
      createdAt: now,
    };

    const result = await db.collection("projects").findOneAndUpdate(
      { _id: new ObjectId(req.params.id) },
      {
        $push: { tasks: taskItem },
        $set: { updatedAt: now },
      },
      { returnDocument: "after" }
    );
    if (!result) return res.status(404).json({ error: "Project not found" });
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

router.delete("/nosql/projects/:id", async (req, res, next) => {
  try {
    const db = await getMongoDb();
    if (!ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: "Invalid ObjectId" });
    }
    const result = await db
      .collection("projects")
      .deleteOne({ _id: new ObjectId(req.params.id) });
    if (!result.deletedCount) {
      return res.status(404).json({ error: "Project not found" });
    }
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

export default router;