const express = require("express");
const cors = require("cors");

const app = express();
const PORT = 3000;

app.use(cors());
app.use(express.json());

app.get("/api/comments", (req, res) => {
  const videoId = req.query.videoId;

  if (!videoId) {
    return res.status(400).json({ error: "A video ID is required." });
  }

  // Placeholder data.
  // Replace this with a YouTube Data API request later.
  res.json({
    comments: [
      {
        id: "1",
        author: "ExampleUser",
        text: "This is an example comment."
      },
    ]
  });
});

app.listen(PORT, () => {
  console.log(`Node.js server running at http://localhost:${PORT}`);
});