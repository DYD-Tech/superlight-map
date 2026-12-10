import "superlight-map/style.css";
import "./site.css";
import { mountCookbook } from "./components/Cookbook";
import { getLang, setLang } from "./i18n";

const lang = getLang();
setLang(lang);
const page = mountCookbook(document.getElementById("app")!, lang);
(window as unknown as { superlightPage: typeof page }).superlightPage = page;
