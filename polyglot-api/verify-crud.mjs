const BASE = "http://localhost:3000/api";

async function runCrudCheck(prefix) {
  // Create
  const created = await fetch(`${BASE}/${prefix}/projects`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: `Smoke Test (${prefix})`,
      tasks: [{ taskId: "t1", title: "Verify endpoint", status: "todo" }],
    }),
  }).then((r) => r.json());

  const id = created.id ?? created._id;
  if (!id) throw new Error(`${prefix}: missing ID after POST`);

  // Read list & by ID
  const list = await fetch(`${BASE}/${prefix}/projects`).then((r) => r.json());
  const single = await fetch(`${BASE}/${prefix}/projects/${id}`).then((r) =>
    r.json()
  );
  if (!Array.isArray(list) || single.name !== `Smoke Test (${prefix})`) {
    throw new Error(`${prefix}: read check failed`);
  }

  // Update
  const updated = await fetch(`${BASE}/${prefix}/projects/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status: "completed" }),
  }).then((r) => r.json());
  if (updated.status !== "completed") {
    throw new Error(`${prefix}: update check failed`);
  }

  // Delete
  const delRes = await fetch(`${BASE}/${prefix}/projects/${id}`, {
    method: "DELETE",
  });
  if (delRes.status !== 204) {
    throw new Error(`${prefix}: delete check failed`);
  }

  console.log(`${prefix.toUpperCase()} CRUD passed (id=${id})`);
}

await runCrudCheck("sql");
await runCrudCheck("nosql");