import { Game } from "./app/game.ts";
import { emblemSvg } from "./ui/logo.ts";

const find = <T extends HTMLElement>(selector: string): T => document.querySelector<T>(selector)!;

find<HTMLLinkElement & HTMLElement>("link[rel=icon]").href = `data:image/svg+xml,${encodeURIComponent(emblemSvg)}`;
new Game(find("#stage"), find("#ui")).start();
