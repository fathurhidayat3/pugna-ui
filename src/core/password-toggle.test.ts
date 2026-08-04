import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { PasswordToggle } from "./password-toggle.js";

let input: HTMLInputElement;
let button: HTMLButtonElement;
const created: PasswordToggle[] = [];

function attach(options?: Parameters<typeof PasswordToggle.attach>[1]) {
  const toggle = PasswordToggle.attach(button, options);
  created.push(toggle);
  return toggle;
}

beforeEach(() => {
  document.body.innerHTML = `
    <input id="pw" type="password" value="hunter2">
    <button type="button" aria-controls="pw" data-pg-password-toggle>eye</button>`;
  input = document.getElementById("pw") as HTMLInputElement;
  button = document.querySelector("button")!;
});

afterEach(() => {
  for (const t of created) t.detach();
  created.length = 0;
  document.body.innerHTML = "";
});

describe("PasswordToggle.attach", () => {
  it("finds the input through aria-controls", () => {
    const toggle = attach();
    expect(toggle.input).toBe(input);
  });

  it("throws a useful error when the input cannot be resolved", () => {
    button.removeAttribute("aria-controls");
    expect(() => PasswordToggle.attach(button)).toThrow(/aria-controls/);
  });

  it("gives the button a state and an accessible name up front", () => {
    attach();
    expect(button.getAttribute("aria-pressed")).toBe("false");
    expect(button.getAttribute("aria-label")).toBe("Show password");
  });
});

describe("toggling", () => {
  it("reveals and re-hides on click, keeping ARIA in step", () => {
    attach();

    button.click();
    expect(input.type).toBe("text");
    expect(button.getAttribute("aria-pressed")).toBe("true");
    expect(button.getAttribute("aria-label")).toBe("Hide password");

    button.click();
    expect(input.type).toBe("password");
    expect(button.getAttribute("aria-pressed")).toBe("false");
    expect(button.getAttribute("aria-label")).toBe("Show password");
  });

  it("emits pg:password-toggle:change with the new state", () => {
    attach();
    const seen: boolean[] = [];
    button.addEventListener("pg:password-toggle:change", (e) => {
      seen.push((e as CustomEvent<{ revealed: boolean }>).detail.revealed);
    });

    button.click();
    button.click();
    expect(seen).toEqual([true, false]);
  });

  it("accepts custom labels", () => {
    attach({ showLabel: "Tampilkan", hideLabel: "Sembunyikan" });
    expect(button.getAttribute("aria-label")).toBe("Tampilkan");
    button.click();
    expect(button.getAttribute("aria-label")).toBe("Sembunyikan");
  });

  it("does nothing when asked for the state it is already in", () => {
    const toggle = attach();
    const changed = vi.fn();
    button.addEventListener("pg:password-toggle:change", changed);
    toggle.reveal(false);
    expect(changed).not.toHaveBeenCalled();
  });
});

describe("detach", () => {
  it("restores the field to a password so no value is left exposed", () => {
    const toggle = attach();
    button.click();
    expect(input.type).toBe("text");

    toggle.detach();
    expect(input.type).toBe("password");
  });

  it("removes the ARIA it added rather than leaving it on the consumer's button", () => {
    const toggle = attach();
    toggle.detach();
    expect(button.hasAttribute("aria-pressed")).toBe(false);
    expect(button.hasAttribute("aria-label")).toBe(false);
  });

  it("stops responding to clicks", () => {
    const toggle = attach();
    toggle.detach();
    button.click();
    expect(input.type).toBe("password");
  });
});
