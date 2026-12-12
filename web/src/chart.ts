import "superlight-map/style.css";
import "./site.css";
import { mountChartPage } from "./components/ChartPage";
import { applyLang, getLang } from "./i18n";

const lang = getLang();
applyLang(lang);
const page = mountChartPage(document.getElementById("app")!, lang);
// Handle for the headless checks and screenshots (agent-workspace scripts).
(window as unknown as { superlightChart: typeof page }).superlightChart = page;
