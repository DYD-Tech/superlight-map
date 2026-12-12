import "superlight-map/style.css";
import "./site.css";
import { mountFamilyPage } from "./components/FamilyPage";
import { applyLang, getLang } from "./i18n";

const lang = getLang();
applyLang(lang);
const page = mountFamilyPage(document.getElementById("app")!, lang);
(window as unknown as { superlightPage: typeof page }).superlightPage = page;
