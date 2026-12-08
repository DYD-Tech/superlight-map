import "superlight-map/style.css";
import "./styles.css";
import { mountShowcase } from "./components/Showcase";

const root = document.getElementById("app");
if (!root) throw new Error("Missing #app");
mountShowcase(root);
