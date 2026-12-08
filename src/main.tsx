import "./capture/install";
import { injectSemiCreateRoot } from "./utils/semi-create-root";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";

injectSemiCreateRoot();

function mount() {
  const app = document.createElement("div");
  app.style.height = "0";
  document.body.appendChild(app);
  createRoot(app).render(<App />);
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", mount, { once: true });
} else {
  mount();
}