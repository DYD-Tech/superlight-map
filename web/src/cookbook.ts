import "superlight-map/style.css";
import "./site.css";
import { mountCookbook } from "./components/Cookbook";
import { applyLang, getLang } from "./i18n";

const lang = getLang();
applyLang(lang);
const page = mountCookbook(document.getElementById("app")!, lang);
(window as unknown as { superlightPage: typeof page }).superlightPage = page;
