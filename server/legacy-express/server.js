/** Archived Express teaching example; serves static HTML independently of the recipe API. */
import express from "express";
import cors from "cors";


const app = express();
app.use(cors());
app.use(express.json());

/** @param req - Incoming request. @param res - Response to send HTML through. @returns Nothing. */
app.get("/about", (req, res) => {
  res.send("<h1>Welcome to the About page</h1>");
});

/** @param req - Incoming request. @param res - Response to send HTML through. @returns Nothing. */
app.get('/', (req,res) => {
    res.send("<h1>Welcome to the Home page</h1>");
})

const PORT = 5000;
/** Logs server readiness after binding the port; returns nothing. */
app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
