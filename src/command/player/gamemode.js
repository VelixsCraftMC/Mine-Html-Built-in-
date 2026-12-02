import { literal } from "../syntax.js";
import { GAME_MODES, setGameMode } from "../../features/movement/gamemode.js";

function apply({ ctx, chat }, mode) {
  setGameMode(ctx, mode); // mode sama = tetap berhasil, seperti Java
  chat.system(`Set own game mode to ${GAME_MODES[mode]}`, "white");
}

const mode = id => literal(id, c => apply(c, id));

// /gamemode survival  |  /gamemode creative  |  /gamemode spectator
export default {
  id: "gamemode",
  category: "player",
  description: "Sets a player's game mode",
  usage: "/gamemode (survival|creative|spectator)",
  syntax: Object.keys(GAME_MODES).map(mode)
};
