import React from "react";
import { createRoot } from "react-dom/client";
import "./styles/style.css";

function App() {
  return (
      <main className="container">
        <h1>YouTube Moderation Tool</h1>
        <p className="subtitle">Enter your youtube video!</p>

        <section className="panel">
          <label htmlFor="videoId">YouTube Video URL</label>

          <div className="input-row">
            <input
                id="videoId"
                placeholder="Example: dQw4w9WgXcQ"
            />

            <button>Load</button>
          </div>
        </section>

        <section className="panel">
          <h2>Comments</h2>

          <div className="comment">
            <strong>ExampleUser</strong>
            <p>This is an example comment.</p>
            <button className="small-button">Review</button>
          </div>

        </section>
      </main>
  );
}

createRoot(document.getElementById("root")).render(<App />);