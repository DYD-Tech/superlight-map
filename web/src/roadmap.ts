import "superlight-map/style.css";
import "./site.css";
import { mountRoadmapPage } from "./components/RoadmapPage";
import { getLang, setLang } from "./i18n";

const lang = getLang();
setLang(lang);
const page = mountRoadmapPage(document.getElementById("app")!, lang);
(window as unknown as { superlightPage: typeof page }).superlightPage = page;
