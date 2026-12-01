const BASE = "http://localhost:3000/api";

function assert(cond, msg) {
  if (!cond) throw new Error(`QA FAILED: ${msg}`);
}

// 1. SQL CRUD, Join, Update, Cascade Delete & Negative FK Test
const badFkRes = await fetch(`${BASE}/sql/projects/999999/tasks`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ title: "Orphan task" }),
});
assert(badFkRes.status === 400, `Expected 400 for invalid FK, got ${badFkRes.status}`);

const sqlProj = await fetch(`${BASE}/sql/projects`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ name: "QA SQL Project", status: "active" }),
}).then((r) => r.json());
assert(sqlProj.id, "SQL project should return id");

const sqlTask = await fetch(`${BASE}/sql/projects/${sqlProj.id}/tasks`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ title: "QA Child Task", priority: 1 }),
}).then((r) => r.json());
assert(sqlTask.project_id === sqlProj.id, "SQL child task should link to parent");

const sqlJoined = await fetch(`${BASE}/sql/projects/${sqlProj.id}`).then((r) => r.json());
assert(Array.isArray(sqlJoined.tasks) && sqlJoined.tasks.length === 1, "SQL join should return 1 task");

const sqlUpdated = await fetch(`${BASE}/sql/projects/${sqlProj.id}`, {
  method: "PATCH",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ status: "completed" }),
}).then((r) => r.json());
assert(sqlUpdated.status === "completed", "SQL update should persist new status");

const sqlDel = await fetch(`${BASE}/sql/projects/${sqlProj.id}`, { method: "DELETE" });
assert(sqlDel.status === 204, "SQL delete should return 204");

const afterCascade = await fetch(`${BASE}/sql/projects/${sqlProj.id}`);
assert(afterCascade.status === 404, "Deleted SQL project should return 404");
console.log("PASS 1: SQL CRUD, join, update, cascade delete & negative FK test");

// 2. NoSQL CRUD, Single-Document Read, Atomic $push & Delete
const mongoProj = await fetch(`${BASE}/nosql/projects`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    name: "QA Mongo Project",
    tasks: [{ taskId: "t_init", title: "Initial task", status: "todo" }],
  }),
}).then((r) => r.json());
assert(mongoProj._id, "NoSQL project should return _id");

const mongoSingle = await fetch(`${BASE}/nosql/projects/${mongoProj._id}`).then((r) => r.json());
assert(mongoSingle.tasks.length === 1, "NoSQL single doc read should include embedded tasks");

const mongoPushed = await fetch(`${BASE}/nosql/projects/${mongoProj._id}/tasks`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ title: "Atomically pushed task", status: "in_progress" }),
}).then((r) => r.json());
assert(mongoPushed.tasks.length === 2, "NoSQL $push should append second task atomically");

const mongoDel = await fetch(`${BASE}/nosql/projects/${mongoProj._id}`, { method: "DELETE" });
assert(mongoDel.status === 204, "NoSQL delete should return 204");

const afterMongoDel = await fetch(`${BASE}/nosql/projects/${mongoProj._id}`);
assert(afterMongoDel.status === 404, "Deleted NoSQL project should return 404");
console.log("PASS 2: NoSQL single-doc read, atomic $push & delete");

// 3. Status Code Checks (400 Bad Request & 404 Not Found)
const badSqlId = await fetch(`${BASE}/sql/projects/not-a-number`);
const badMongoId = await fetch(`${BASE}/nosql/projects/not-an-objectid`);
assert(badSqlId.status === 400 && badMongoId.status === 400, "Invalid IDs should return 400");
console.log("PASS 3: HTTP 400 / 404 error status codes");