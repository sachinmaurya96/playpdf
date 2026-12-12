import { describe, expect, it } from "vitest";
import { addObjects, deleteObjects, getState, onBlockedEdit, reset, select, setLocked, undo, updateObjects } from "@/lib/studio/store";
import type { TextObject } from "@/lib/studio/types";

const text = (id: string): TextObject => ({
  id, pageId: "p", type: "text", x: 10, y: 10, w: 100, h: 20, rotation: 0, opacity: 1, text: "Hello", font: "Helvetica", size: 12,
  bold: false, italic: false, underline: false, color: "#000000", align: "left", lineHeight: 1.2, background: null,
});

describe("locking a Studio document", () => {
  it("refuses every change to the content, allows selecting, and unlocks again", () => {
    reset({ name: "Doc", sources: [], pages: [{ id: "p", docId: null, srcIndex: 0, rotation: 0, baseRotation: 0, width: 300, height: 400 }], objects: [], selection: [], selectedPages: [], dirty: false });
    addObjects([text("a")]);
    let blocked = 0;
    const stop = onBlockedEdit(() => blocked++);
    setLocked(true);
    expect(getState().selection).toEqual([]);
    const before = getState().objects;
    updateObjects(["a"], () => ({ text: "Changed" }));
    addObjects([text("b")]);
    deleteObjects(["a"]);
    undo();
    expect(getState().objects).toBe(before);
    expect(blocked).toBe(4);
    select(["a"]);
    expect(getState().selection).toEqual(["a"]);
    setLocked(false);
    updateObjects(["a"], () => ({ text: "Changed" }));
    expect((getState().objects[0] as TextObject).text).toBe("Changed");
    stop();
  });
});
