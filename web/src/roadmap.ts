import "superlight-map/style.css";
import "./site.css";
import { mountRoadmapPage } from "./components/RoadmapPage";
import { applyLang, getLang } from "./i18n";

const lang = getLang();
applyLang(lang);
const page = mountRoadmapPage(document.getElementById("app")!, lang);
(window as unknown as { superlightPage: typeof page }).superlightPage = page;
