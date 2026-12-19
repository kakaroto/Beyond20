"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadScripts } = require("./helpers/load.js");

function dicePopup(recipients) {
    const clicks = [];
    const warnings = [];
    let label = recipients ? "Rolling to everyone" : "";
    const buttons = {
        diceRollButton: { click: () => clicks.push("roll") }
    };
    if (recipients) {
        buttons.diceRollToSelfButton = {
            click() {
                label = "Rolling to self";
                clicks.push("self");
            }
        };
    }
    const env = loadScripts(["src/dndbeyond/base/digital-dice-new.js"], {
        document: {
            querySelector(selector) {
                if (selector.includes("rollToLabel")) return recipients ? { textContent: label } : null;
                return Object.entries(buttons).find(([id]) => selector.includes(id))?.[1] || null;
            }
        },
        $: () => ({ length: 1, filter() { return this; }, first() { return this; }, text: () => label }),
        console: { warn: message => warnings.push(message) },
        setTimeout: callback => callback(),
        dndbeyondDiceRoller: { _settings: {} },
        sendCustomEvent() {}
    });
    return { manager: env.get("DigitalDiceManager"), clicks, warnings };
}

test("a solo dice popup rolls without a missing recipient warning", async () => {
    const { manager, clicks, warnings } = dicePopup(false);
    await manager._makeRoll({ whisper: false });
    assert.deepEqual(clicks, ["roll"]);
    assert.deepEqual(warnings, []);
});

test("a campaign whisper selects self before rolling", async () => {
    const { manager, clicks, warnings } = dicePopup(true);
    await manager._makeRoll({ whisper: true });
    assert.deepEqual(clicks, ["self", "roll"]);
    assert.deepEqual(warnings, []);
});
