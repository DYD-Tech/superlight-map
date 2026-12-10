import "superlight-map/style.css";
import "./gallery.css";
import { mountGallery } from "./components/Gallery";

const root = document.getElementById("gallery");
if (!root) throw new Error("Missing #gallery");
const gallery = mountGallery(root);
(window as unknown as { superlightGallery: typeof gallery }).superlightGallery = gallery;
