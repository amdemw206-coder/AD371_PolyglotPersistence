import express from "express";
import projectsRouter from "./routes/projects.js";

const app = express();
app.use(express.json());
app.use("/api", projectsRouter);

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: err.message || "Internal server error" });
});

const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`API listening on http://localhost:${port}`));