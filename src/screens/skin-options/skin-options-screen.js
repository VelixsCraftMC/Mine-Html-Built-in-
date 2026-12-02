import { UiScreen, buttonRow } from "../../ui/ui-kit.js";

// Skin Customisation (Options > Skin Customisation...), memakai template UiScreen: jubah, jaket, lengan baju, celana, topi (ON/OFF)
// dan Main Hand (Right/Left). Perubahan langsung berlaku di model, tangan orang pertama, dan pratinjau lewat SkinProfile (ctx.profile), dan tersimpan.
export class SkinOptionsScreen extends UiScreen {
  constructor(ctx) {
    super(ctx, { title: "Skin Customisation" });
    const p = ctx.profile;
    const part = (key, name) => ({ label: () => `${name}: ${p.parts[key] ? "ON" : "OFF"}`, onClick: () => p.setPart(key, !p.parts[key]) });
    const hand = { label: () => `Main Hand: ${p.mainHand === "left" ? "Left" : "Right"}`, onClick: () => p.setMainHand(p.mainHand === "left" ? "right" : "left") };
    this.setBody([
      buttonRow([part("cape", "Cape"), part("jacket", "Jacket")]),
      buttonRow([part("leftSleeve", "Left Sleeve"), part("rightSleeve", "Right Sleeve")]),
      buttonRow([part("leftPants", "Left Trouser Leg"), part("rightPants", "Right Trouser Leg")]),
      buttonRow([part("hat", "Hat"), hand])
    ]);
    this.setFooter([{ label: "Done", onClick: () => ctx.screens.back() }]);
  }
}
