import { BlockWorldLayer } from "../../features/blocks/block-layer.js";

// Daratan blok (dirt), bidik + hancurkan, partikel. Digambar sebelum pemain (order 100).
export default { id: "blocks", pass: "scene", order: 50, create: ctx => new BlockWorldLayer(ctx) };
