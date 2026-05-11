console.log("LOADING src/app.js");
const express = require("express");
const cors = require("cors");
const routes = require("./routes");
const errorMiddleware = require("./middlewares/error.middleware");

const app = express();

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.get("/api/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Server is running",
  });
});
app.get("/api/debug", (req, res) => {
  res.json({ message: "debug route works" });
});
console.log("typeof routes =", typeof routes);
console.log("typeof errorMiddleware =", typeof errorMiddleware);
app.use("/api", routes);

app.use(errorMiddleware);

module.exports = app;