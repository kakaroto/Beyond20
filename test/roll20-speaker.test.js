"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadScripts } = require("./helpers/load.js");

function createRoll20Chat(names) {
    const txt = { value: "" };
    const speakers = [];
    const speakingas = { value: names[0], children: [] };
    for (const text of names) {
        speakingas.children.push({ text, set selected(value) { if (value) speakingas.value = text; } });
    }
    const button = {
        click() {
            speakers.push(speakingas.value);
        }
    };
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

    return { r20, speakers, speakingas };
}

test("Roll20 sends as the matching character and restores the selected speaker", () => {
    const { r20, speakers, speakingas } = createRoll20Chat(["GM", "Lyra Vale", "Aster"]);
    speakingas.value = "Aster";
    const post = r20.get("postChatMessage");
    post("save", "Lyra  Vale");
    assert.equal(speakingas.value, "Aster");
    post("save", "Aster");
    post("bonus", " lyra\u00a0Vale ");
    assert.deepEqual(speakers, ["Lyra Vale", "Aster", "Lyra Vale"]);
});

test("Roll20 prefers exact spacing and never guesses between ambiguous names", () => {
    const { r20, speakers } = createRoll20Chat(["GM", "A B", "A  B"]);
    const post = r20.get("postChatMessage");
    post("save", "A  B");
    post("bonus", "A   B");
    post("save", "Unknown");
    assert.deepEqual(speakers, ["A  B", "GM", "GM"]);
});
