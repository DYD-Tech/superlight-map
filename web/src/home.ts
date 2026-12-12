import "superlight-map/style.css";
import "./site.css";
import { mountHome } from "./components/Home";
import { applyLang, getLang } from "./i18n";

const lang = getLang();
applyLang(lang);
const page = mountHome(document.getElementById("app")!, lang);
// Handle for the headless checks and screenshots (agent-workspace scripts).
(window as unknown as { superlightHome: typeof page }).superlightHome = page;
