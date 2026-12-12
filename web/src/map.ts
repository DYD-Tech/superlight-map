import "superlight-map/style.css";
import "./styles.css";
import "./langpicker.css";
import { mountShowcase } from "./components/Showcase";

const root = document.getElementById("app");
if (!root) throw new Error("Missing #app");
const showcase = mountShowcase(root);
// Handle for screenshots and the smoothness check (agent-workspace scripts).
(window as unknown as { superlightShowcase: typeof showcase }).superlightShowcase = showcase;
