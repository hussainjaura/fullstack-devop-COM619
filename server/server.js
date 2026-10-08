// importing modules:
import express from "express";
import cors from "cors";


const app = express();
app.use(cors());
app.use(express.json());

app.get("/about", (req, res) => {
  res.send("<h1>Welcome to the About page</h1>");
});

app.get('/', (req,res) => {
    res.send("<h1>Welcome to the Home page</h1>");
})

const PORT = 5000;
app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));