"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadScripts } = require("./helpers/load.js");

function createRoll20Chat() {
    const posted = [];
    const txt = { value: "" };
    const speakingas = { value: "Lyra", children: [{ text: "Lyra" }] };
    const button = { click: () => posted.push(txt.value) };
    const r20 = loadScripts(
        [
            "src/common/constants.js",
            "src/common/utils.js",
            "src/common/settings.js",
            "src/roll20/content-script.js"
        ],
        {
            console,
            window: { location: { href: "https://app.roll20.net/editor/" } },
            CustomEvent: class CustomEvent { constructor(name, opts) { this.name = name; this.detail = opts?.detail; } },
            document: {
                getElementById: (id) => {
                    if (id === "textchat-input") {
                        return {
                            querySelector: (sel) => {
                                if (sel === "textarea") return txt;
                                if (sel === "button") return button;
                                return null;
                            }
                        };
                    }
                    if (id === "speakingas") return speakingas;
                    return null;
                },
                addEventListener: () => {},
                dispatchEvent: () => {},
                querySelector: () => ({ after: () => {} }),
                createElement: () => ({ remove: () => {}, setAttribute: () => {}, append: () => {} }),
                head: { appendChild: () => {} },
                documentElement: { appendChild: () => {} }
            },
            navigator: { userAgent: "Mozilla/5.0", platform: "MacIntel" },
            alertify: { set: () => {}, defaults: {}, dialog: () => {} },
            chrome: {
                runtime: {
                    getURL: (p) => p,
                    sendMessage: () => {},
                    onMessage: { addListener: () => {} }
                },
                storage: { local: { get: () => {}, set: () => {} }, sync: { get: () => {} } }
            },
            $: () => ({ length: 0, append: () => {}, on: () => {}, remove: () => {} })
        }
    );

    return { r20, posted };
}

test("Roll20 suppresses critical highlighting on every custom die", () => {
    const { r20 } = createRoll20Chat();
    const genRoll = r20.get("genRoll");
    const rolled = genRoll("1d20", { "": "+5", CUSTOM: "+1d4 +1d8 -1d4" });
    assert.equal(rolled, "[[1d20 +5 +1d4cs0cf0 +1d8cs0cf0 -1d4cs0cf0[CUSTOM]]]");
});

test("Roll20 keeps custom formulas together and replaces dice inside prose", async () => {
    const { r20, posted } = createRoll20Chat();
    const handleRoll = r20.get("handleRoll");
    const genRoll = r20.get("genRoll");

    assert.equal(genRoll("1d20ro<=1+5+1d4ro<=1"), "[[1d20ro<1+5+1d4ro<1]]");

    const cases = [
        { roll: "1d8", modifier: "+1d8", expectedR1: "[[1d8]]" },
        { roll: "2d4", modifier: "+2d4", expectedR1: "[[2d4]]" },
        { roll: "1d10", modifier: "+1d10", expectedR1: "[[1d10]]" },
        { roll: "4", modifier: "+4", expectedR1: "[[4]]" },
        { roll: "-2", modifier: "-2", expectedR1: "[[-2]]" },
        { roll: "-1d4", modifier: "-1d4", expectedR1: "[[-1d4]]" },
        { roll: "-1d6+1", modifier: "-1d6+1", expectedR1: "[[-1d6+1]]" },
        { roll: "-1d4-2", modifier: "-1d4-2", expectedR1: "[[-1d4-2]]" },
        { roll: "1d4-1d6", modifier: "+1d4-1d6", expectedR1: "[[1d4-1d6]]" },
        { roll: "1d20ro<=1+5+1d4", modifier: "1d20ro<=1+5+1d4", expectedR1: "[[1d20ro<1+5+1d4]]" },
        { roll: "1d20min10+5+1d4", modifier: "1d20min10+5+1d4", expectedR1: "[[{1d20, 0d0 + 10}kh1+5+1d4]]" },
        { roll: "1d20min10ro<=1+5", modifier: "1d20min10ro<=1+5", expectedR1: "[[{1d20ro<1, 0d0 + 10}kh1+5]]" },
        { roll: "Deals 2d6 fire damage", modifier: "Deals 2d6 fire damage", expectedR1: "Deals [[2d6]] fire damage" }
    ];

    for (const c of cases) {
        posted.length = 0;
        await handleRoll({
            type: "custom",
            name: "Test Custom",
            roll: c.roll,
            modifier: c.modifier,
            whisper: 0,
            character: { name: "Lyra", type: "Character", settings: {} }
        });
        assert.equal(posted.length, 1, `Expected 1 posted message for "${c.roll}"`);
        assert.ok(
            posted[0].includes(`{{r1=${c.expectedR1}}}`),
            `For "${c.roll}", expected {{r1=${c.expectedR1}}} in: ${posted[0]}`
        );
        assert.ok(
            posted[0].includes(`{{mod=${c.modifier}}}`),
            `For "${c.roll}", expected {{mod=${c.modifier}}} in: ${posted[0]}`
        );
    }

    const diceEnv = loadScripts(["src/common/dice.js"], { console });
    const DNDBRoll = diceEnv.get("DNDBRoll");
    for (const c of cases.slice(0, -1)) {
        const dndbRoll = new DNDBRoll(c.roll);
        await dndbRoll.roll();
        assert.ok(Number.isFinite(dndbRoll.total), `DNDBRoll("${c.roll}") must produce finite total, got ${dndbRoll.total}`);
    }
});
