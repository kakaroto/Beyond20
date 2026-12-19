"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadScripts } = require("./helpers/load.js");

function createRoll20Chat(names) {
    const txt = { value: "" };
    const speakers = [];
    const speakingas = { value: names[0], children: [] };
    for (const text of names) {
        speakingas.children.push({
            textContent: text,
            text: text.trim().replace(/ +/g, " "),
            set selected(value) { if (value) speakingas.value = text; }
        });
    }
    const button = { click: () => speakers.push(speakingas.value), after() {} };
    const chat = { querySelector: selector => selector === "textarea" ? txt : button };
    const r20 = loadScripts(["src/roll20/content-script.js"], {
        getDefaultSettings: () => ({}),
        getStoredSettings() {},
        sendCustomEvent() {},
        injectPageScript() {},
        initializeAlertify() {},
        alertQuickSettings() {},
        E: { img: () => ({}) },
        chrome: { runtime: { getURL: path => path, sendMessage() {}, onMessage: { addListener() {} } } },
        document: {
            getElementById: id => ({ "textchat-input": chat, speakingas })[id],
            querySelector: () => button
        }
    });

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
